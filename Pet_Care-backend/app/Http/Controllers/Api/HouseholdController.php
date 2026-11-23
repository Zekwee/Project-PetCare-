<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AddMemberRequest;
use App\Jobs\SendPushNotification;
use App\Http\Requests\StoreHouseholdRequest;
use App\Http\Resources\HouseholdMemberResource;
use App\Http\Resources\HouseholdResource;
use App\Models\AppNotification;
use App\Models\CareTask;
use App\Models\Household;
use App\Models\User;
use App\Notifications\HouseholdInviteCode;
use App\Services\OcrService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class HouseholdController extends Controller
{
    /**
     * Index
     *
     * Only households the signed-in user belongs to.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Request $request)
    {
        return HouseholdResource::collection($request->user()->households()->withCount(['members', 'pets'])->get())
            ->additional(['current_household_id' => $request->user()->activeHousehold()?->id]);
    }

    /**
     * Store
     *
     * Any authenticated user may create a household and becomes its owner.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function store(StoreHouseholdRequest $request): JsonResponse
    {
        $household = Household::create($request->validated());
        $household->members()->attach($request->user()->id, ['role' => 'owner']);
        $request->user()->update(['current_household_id' => $household->id]);

        return (new HouseholdResource($household))->response()->setStatusCode(201);
    }

    /**
     * Switch
     *
     * HouseholdPolicy view: membership of the selected household is required.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function switch(Request $request, Household $household): HouseholdResource
    {
        $this->authorize('view', $household);
        $request->user()->update(['current_household_id' => $household->id]);

        return new HouseholdResource($household->loadCount(['members', 'pets']));
    }

    /**
     * Members
     *
     * Lists members of the active household.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function members(Request $request)
    {
        return HouseholdMemberResource::collection($this->household($request)->members()->get());
    }

    /**
     * Add member
     *
     * Active household owner only. Verified email required. Sends an invitation; it does not silently add a member.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function addMember(AddMemberRequest $request): JsonResponse
    {
        $household = $this->household($request);
        abort_unless($household->members()->whereKey($request->user()->id)->wherePivot('role', 'owner')->exists(), 403, 'Only the household owner can add members.');

        $email = $request->validated('email');
        $member = User::where('email', $email)->first();
        abort_if($member && $household->hasMember($member), 422, 'That person is already in this household.');
        $role = $request->validated('role') ?? 'caregiver';

        $invite = $this->storeInvite($household, $request->user(), $role, $email);
        Notification::route('mail', $email)->notify(
            new HouseholdInviteCode($invite['code'], $household->name, $request->user()->name, (bool) $member)
        );

        if ($member) {
            $roleLabel = $role === 'helper' ? 'pet helper' : 'caregiver';
            SendPushNotification::dispatch(
                $member->id,
                "Invited to {$household->name} ".($household->emoji ?? '🏡'),
                "{$request->user()->name} invited you as {$roleLabel}. Check your email for the invite code — it expires in 24 hours.",
                ['kind' => 'household_invite', 'household_id' => $household->id, 'screen' => 'household'],
            );
        }

        return response()->json(['invited' => true, 'email' => $email], 201);
    }

    /**
     * Remove member
     *
     * Active household owner only. Cannot remove yourself or another owner.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function removeMember(Request $request, User $user): JsonResponse
    {
        $household = $this->household($request);
        abort_unless($household->members()->whereKey($request->user()->id)->wherePivot('role', 'owner')->exists(), 403, 'Only the household owner can remove members.');
        abort_if($user->is($request->user()), 422, 'You cannot remove yourself — create a new household or delete the account instead.');
        abort_unless($household->hasMember($user), 404, 'That person is not in this household.');
        abort_if($household->members()->whereKey($user->id)->wherePivot('role', 'owner')->exists(), 422, 'The household owner cannot be removed.');

        $household->members()->detach($user->id);
        $this->revokeInvites($household);

        CareTask::whereIn('pet_id', $household->pets()->select('id'))
            ->where('assigned_user_id', $user->id)
            ->whereNull('completed_at')
            ->update(['assigned_user_id' => null]);

        SendPushNotification::dispatch(
            $user->id,
            "Removed from {$household->name} ".($household->emoji ?? '🏡'),
            "{$request->user()->name} removed you from the household.",
            ['kind' => 'household_removed', 'household_id' => $household->id, 'screen' => 'household'],
        );

        return response()->json(['removed' => true]);
    }

    /**
     * Create invite
     *
     * Active household owner only. Verified email required. Returns a code/QR payload; does not send an email.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function createInvite(Request $request): JsonResponse
    {
        $household = $this->household($request);
        abort_unless($household->members()->whereKey($request->user()->id)->wherePivot('role', 'owner')->exists(), 403, 'Only the household owner can invite members.');

        $data = $request->validate([
            'role' => ['nullable', 'in:caregiver,helper'],
        ]);
        $role = $data['role'] ?? 'caregiver';
        $invite = $this->storeInvite($household, $request->user(), $role);

        return response()->json([
            'code' => $invite['code'],
            'qr_payload' => "PETCARE-INVITE:{$invite['code']}",
            'role' => $role,
            'inviter_name' => $request->user()->name,
            'expires_at' => $invite['expires_at'],
            'household' => new HouseholdResource($household->loadCount(['members', 'pets'])),
        ], 201);
    }

    /**
     * Preview invite
     *
     * Verified email required. Preview only; does not join the household.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function previewInvite(Request $request, OcrService $ocr): JsonResponse
    {
        $request->validate([
            'code' => ['nullable', 'string', 'max:100'],
            'file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,heic', 'max:10240'],
        ]);

        $rawCode = (string) $request->input('code', '');
        if ($rawCode === '' && $request->hasFile('file')) {
            // Cap scanned previews per user per day — OCR.space quota is shared app-wide
            // and this endpoint runs OCR before the invite code is even validated.
            $quotaKey = "ocr_prev:{$request->user()->id}:".now()->toDateString();
            Cache::add($quotaKey, 0, now()->endOfDay());
            if (Cache::increment($quotaKey) > 20) {
                throw ValidationException::withMessages([
                    'code' => ['Invalid or expired invite QR code. Ask the household owner for a fresh invite.'],
                ]);
            }
            $scan = $ocr->scan($request->file('file'));
            $rawCode = $scan['raw_text'] ?? '';
        }

        $code = $this->extractInviteCode($rawCode);
        $invite = $code ? Cache::get("hh_invite:{$code}") : null;
        if (! $invite) {
            throw ValidationException::withMessages([
                'code' => ['Invalid or expired invite QR code. Ask the household owner for a fresh invite.'],
            ]);
        }

        $household = Household::withCount(['members', 'pets'])->find($invite['household_id']);
        if (! $household) {
            throw ValidationException::withMessages(['code' => ['This household no longer exists.']]);
        }

        return response()->json([
            'code' => $invite['code'],
            'role' => $invite['role'],
            'inviter_name' => $invite['inviter_name'] ?? 'Household Owner',
            'already_member' => $household->hasMember($request->user()),
            'household' => new HouseholdResource($household),
        ]);
    }

    /**
     * Accept invite
     *
     * Explicit consent using a valid, single-use, unexpired invite; accepts the role stored with the invite.
     *
     * @group Households
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function acceptInvite(Request $request): JsonResponse
    {
        $request->validate([
            'code' => ['required', 'string', 'max:100'],
        ]);

        $code = $this->extractInviteCode((string) $request->input('code'));
        $invite = $code ? Cache::get("hh_invite:{$code}") : null;
        if (! $invite) {
            throw ValidationException::withMessages([
                'code' => ['Invalid or expired invite code. Ask the household owner for a fresh invite.'],
            ]);
        }

        $household = Household::find($invite['household_id']);
        if (! $household) {
            throw ValidationException::withMessages(['code' => ['This household no longer exists.']]);
        }

        $user = $request->user();
        if (isset($invite['email']) && strcasecmp((string) $invite['email'], (string) $user->email) !== 0) {
            throw ValidationException::withMessages(['code' => ['This invite was sent to a different email address. Sign in with that account to accept it.']]);
        }

        $role = $invite['role'] ?? 'caregiver';
        if (! $household->hasMember($user)) {
            $household->members()->attach($user->id, ['role' => $role]);
        }
        $user->update(['current_household_id' => $household->id]);

        // Every invite is single-use — a saved QR screenshot must not open the door again.
        Cache::forget("hh_invite:{$code}");
        $setKey = "hh_invites:{$household->id}";
        Cache::put($setKey, array_values(array_diff(Cache::get($setKey, []), [$code])), now()->addHours(24));
        $user->appNotifications()->where('key', "household-invite:{$household->id}")->delete();

        $roleLabel = $role === 'helper' ? 'Pet helper' : 'Caregiver';
        AppNotification::updateOrCreate(
            ['user_id' => $user->id, 'key' => "household-joined:{$household->id}:{$user->id}"],
            [
                'title' => "Joined {$household->name} ".($household->emoji ?? '🏡'),
                'body' => "Confirmation: You joined {$household->name} as {$roleLabel}. All pets and schedules are now synced.",
                'data' => ['kind' => 'household', 'household_id' => $household->id],
                'read_at' => null,
            ],
        );

        if (! empty($invite['inviter_id']) && (int) $invite['inviter_id'] !== (int) $user->id) {
            $via = isset($invite['email']) ? 'accepted your email invite' : 'scanned your QR invite';
            SendPushNotification::dispatch(
                $invite['inviter_id'],
                "{$user->name} joined {$household->name} ".($household->emoji ?? '🏡'),
                "{$user->name} {$via} and is now synced as {$roleLabel}.",
                ['kind' => 'household_joined', 'household_id' => $household->id, 'member_id' => $user->id, 'screen' => 'household'],
            );
        }

        return response()->json([
            'message' => "Joined {$household->name}! All pets and care schedules are now synced.",
            'role' => $role,
            'household' => new HouseholdResource($household->loadCount(['members', 'pets'])),
        ]);
    }

    private function storeInvite(Household $household, User $inviter, string $role, ?string $email = null): array
    {
        $alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        $code = 'PC-'.collect(range(1, 6))->map(fn () => $alphabet[random_int(0, strlen($alphabet) - 1)])->implode('');
        $expiresAt = now()->addHours(24);

        $invite = [
            'code' => $code,
            'household_id' => $household->id,
            'inviter_id' => $inviter->id,
            'inviter_name' => $inviter->name,
            'role' => $role,
            'expires_at' => $expiresAt->toIso8601String(),
        ];
        if ($email) {
            $invite['email'] = $email;
        }
        Cache::put("hh_invite:{$code}", $invite, $expiresAt);

        // Track issued codes per household so removing a member can revoke them.
        $setKey = "hh_invites:{$household->id}";
        Cache::put($setKey, array_values(array_unique([...Cache::get($setKey, []), $code])), $expiresAt);

        return $invite;
    }

    private function revokeInvites(Household $household): void
    {
        $setKey = "hh_invites:{$household->id}";
        foreach (Cache::get($setKey, []) as $code) {
            Cache::forget("hh_invite:{$code}");
        }
        Cache::forget($setKey);
    }

    private function extractInviteCode(string $input): ?string
    {
        $upper = Str::upper(trim($input));
        if (preg_match('/\bPC[-\s]*([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6})\b/', $upper, $m)) {
            return 'PC-'.$m[1];
        }
        $clean = preg_replace('/[^A-Z0-9]/', '', $upper);
        if (strlen($clean) === 6) {
            return 'PC-'.$clean;
        }

        return null;
    }
}
