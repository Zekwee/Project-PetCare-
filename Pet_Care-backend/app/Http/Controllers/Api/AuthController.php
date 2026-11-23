<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DeleteAccountRequest;
use App\Http\Requests\ForgotPasswordRequest;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Http\Requests\ResetPasswordRequest;
use App\Http\Requests\UpdateProfileRequest;
use App\Http\Resources\HouseholdResource;
use App\Http\Resources\UserResource;
use App\Models\Household;
use App\Models\User;
use App\Services\EmailVerificationService;
use App\Services\GoogleTokenVerifier;
use App\Services\PasswordResetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

class AuthController extends Controller
{
    /**
     * Register
     *
     * Public registration. Returns a Sanctum token. Verification and household authorization still apply to subsequent requests.
     *
     * @group Authentication
     * @unauthenticated
     */
    public function register(RegisterRequest $request, EmailVerificationService $verification): JsonResponse
    {
        $data = $request->validated();
        $user = User::create(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password']]);
        $user = $this->onboard($user, $data['household_name'] ?? null);
        try {
            $verification->send($user);
        } catch (Throwable $e) {
            report($e);
        }

        return $this->session($user->refresh(), 'mobile', 201);
    }

    /**
     * Login
     *
     * Public password login. Requires an existing password-based account. Google-only accounts without a password must use Google Sign-In. Invalid credentials return 422.
     *
     * @group Authentication
     * @unauthenticated
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::where('email', $request->validated('email'))->first();
        if (! $user || ! $user->password || ! Hash::check($request->validated('password'), $user->password)) {
            throw ValidationException::withMessages(['email' => ['These credentials do not match our records.']]);
        }

        return $this->session($user, $request->validated('device_name') ?? 'mobile');
    }

    /**
     * Google
     *
     * Public Google sign-in using a verified SDK-issued ID token; never pass a Google password.
     *
     * @group Authentication
     * @unauthenticated
     */
    public function google(Request $request, GoogleTokenVerifier $google): JsonResponse
    {
        $data = $request->validate(['id_token' => ['required', 'string']]);
        if (empty(config('petcare.google.client_ids'))) {
            throw ValidationException::withMessages(['id_token' => ['Google sign-in is unavailable. Please try again later.']]);
        }

        $payload = $google->verify($data['id_token']);
        if (! $payload || ($payload['email_verified'] ?? false) !== true || empty($payload['email'])) {
            throw ValidationException::withMessages(['id_token' => ['Google sign-in failed. Please try again.']]);
        }

        $user = User::where('google_id', $payload['sub'])->first() ?? User::where('email', $payload['email'])->first();
        if ($user) {
            // Merging onto an unverified account: the Google-verified identity
            // owns the mailbox, so clear any squatter password and sessions.
            $wasUnverified = $user->email_verified_at === null;
            $user->forceFill([
                'google_id' => $payload['sub'],
                'email_verified_at' => $user->email_verified_at ?? now(),
            ]);
            if ($wasUnverified) {
                $user->forceFill(['password' => null]);
            }
            $user->save();
            if ($wasUnverified) {
                $user->tokens()->delete();
            }
        } else {
            $user = User::create([
                'name' => $payload['name'] ?? strstr($payload['email'], '@', true),
                'email' => $payload['email'],
                'password' => null,
                'google_id' => $payload['sub'],
            ]);
            $user = $this->onboard($user);
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        return $this->session($user->refresh(), 'google');
    }

    /**
     * Forgot password
     *
     * Public recovery request; always uses a generic response to avoid account enumeration.
     *
     * @group Authentication
     * @unauthenticated
     */
    public function forgotPassword(ForgotPasswordRequest $request, PasswordResetService $resets): JsonResponse
    {
        $user = User::where('email', $request->validated('email'))->first();
        if ($user) {
            try {
                $resets->send($user);
            } catch (ValidationException) {
                // Resend cooldown — keep the same generic response.
            } catch (Throwable $e) {
                report($e);
            }
        }

        return response()->json(['message' => 'If that email is registered, a reset code is on its way.']);
    }

    /**
     * Reset password
     *
     * Public recovery using a valid reset code and new password.
     *
     * @group Authentication
     * @unauthenticated
     */
    public function resetPassword(ResetPasswordRequest $request, PasswordResetService $resets): JsonResponse
    {
        $data = $request->validated();
        $user = User::where('email', $data['email'])->first();
        if (! $user) {
            throw ValidationException::withMessages(['code' => ['That code is wrong or expired. Request a new one and try again.']]);
        }

        $resets->verify($user, $data['code']);
        $user->forceFill([
            'password' => $data['password'],
            'email_verified_at' => $user->email_verified_at ?? now(),
        ])->save();
        $user->tokens()->delete();

        return response()->json(['message' => 'Password updated. You can log in with your new password.']);
    }

    /**
     * Resend verification
     *
     * Only the signed-in user; resend cooldown and daily mail limit apply.
     *
     * @group Authentication
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function resendVerification(Request $request, EmailVerificationService $verification): JsonResponse
    {
        $user = $request->user();
        if ($user->email_verified_at && ! Cache::has("pending_email:{$user->id}")) {
            return response()->json(['message' => 'Email already verified.']);
        }

        $verification->send($user);

        return response()->json(['message' => 'Verification code sent.']);
    }

    /**
     * Verify email
     *
     * Only the signed-in user; submit the actual six-digit code.
     *
     * @group Authentication
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function verifyEmail(Request $request, EmailVerificationService $verification): JsonResponse
    {
        $request->validate(['code' => ['required', 'string', 'size:6']]);
        $verification->verify($request->user(), $request->input('code'));

        return response()->json($this->payload($request->user()->refresh()));
    }

    /**
     * Me
     *
     * Only the signed-in user.
     *
     * @group Authentication
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function me(Request $request): JsonResponse
    {
        return response()->json($this->payload($request->user()));
    }

    /**
     * Update
     *
     * Only the signed-in user. Changing password or email requires current_password; profile-only changes do not.
     *
     * @group Authentication
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function update(UpdateProfileRequest $request, EmailVerificationService $verification): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $stepUp = ! empty($data['password'])
            || (isset($data['email']) && $data['email'] !== $user->email);
        if ($stepUp && ! Hash::check($data['current_password'] ?? '', (string) $user->password)) {
            throw ValidationException::withMessages(['current_password' => ['The current password you entered is incorrect.']]);
        }
        $user->update(collect($data)->only(['name', 'avatar', 'password'])->filter()->all());
        if (! empty($data['password'])) {
            // Rotating the password must evict every other session.
            $user->tokens()->whereKeyNot($user->currentAccessToken()->id)->delete();
        }
        // A new email is NOT applied yet — it stays pending until the code sent to that
        // address is verified, so an unproven address can never sit on the account.
        if (isset($data['email']) && $data['email'] !== $user->email) {
            Cache::put("pending_email:{$user->id}", $data['email'], now()->addDay());
            try {
                $verification->send($user->refresh());
            } catch (Throwable $e) {
                report($e);
            }
        }
        if ($request->hasFile('photo')) {
            $user->avatar_photo && Storage::disk('public')->delete($user->avatar_photo);
            $user->update(['avatar_photo' => $request->file('photo')->store('avatars', 'public')]);
        } elseif ($request->boolean('remove_photo') && $user->avatar_photo) {
            Storage::disk('public')->delete($user->avatar_photo);
            $user->update(['avatar_photo' => null]);
        }
        if ($request->hasFile('cover')) {
            $user->cover_photo && Storage::disk('public')->delete($user->cover_photo);
            $user->update(['cover_photo' => $request->file('cover')->store('covers', 'public')]);
        } elseif ($request->boolean('remove_cover') && $user->cover_photo) {
            Storage::disk('public')->delete($user->cover_photo);
            $user->update(['cover_photo' => null]);
        }

        return response()->json($this->payload($user->refresh()));
    }

    /**
     * Logout
     *
     * Revokes the current token and removes relevant push-device bindings.
     *
     * @group Authentication
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        // Drop push bindings so a shared device cannot keep receiving this account's
        // reminders after sign-out. Optionally scoped to one token via device_token.
        $user->deviceTokens()
            ->when($request->filled('device_token'), fn ($q) => $q->where('token', $request->input('device_token')))
            ->delete();
        $user->currentAccessToken()->delete();

        return response()->json(['message' => 'Logged out.']);
    }

    /**
     * Destroy
     *
     * Only the signed-in user. Password accounts require password; Google-only accounts require confirmation DELETE.
     *
     * @group Authentication
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function destroy(DeleteAccountRequest $request): JsonResponse
    {
        $user = $request->user();
        if ($user->password && ! Hash::check($request->validated('password'), $user->password)) {
            throw ValidationException::withMessages(['password' => ['The password you entered is incorrect.']]);
        }

        DB::transaction(function () use ($user) {
            foreach ($user->households()->get() as $household) {
                if ($household->members()->count() <= 1) {
                    $household->delete();

                    continue;
                }
                $wasOnlyOwner = $household->members()->whereKey($user->id)->wherePivot('role', 'owner')->exists()
                    && $household->members()->wherePivot('role', 'owner')->count() === 1;
                if ($wasOnlyOwner) {
                    $next = $household->members()->whereKeyNot($user->id)->orderByPivot('created_at')->first();
                    if ($next) {
                        $household->members()->updateExistingPivot($next->id, ['role' => 'owner']);
                    }
                }
            }

            if ($user->avatar_photo) {
                Storage::disk('public')->delete($user->avatar_photo);
            }
            if ($user->cover_photo) {
                Storage::disk('public')->delete($user->cover_photo);
            }
            $user->deviceTokens()->delete();
            $user->tokens()->delete();
            $user->delete();
        });

        return response()->json(['message' => 'Account deleted.']);
    }

    private function onboard(User $user, ?string $householdName = null): User
    {
        $household = Household::create(['name' => $householdName ?: $user->name."'s Home"]);
        $household->members()->attach($user->id, ['role' => 'owner']);
        $user->update(['current_household_id' => $household->id]);
        $user->notificationPreference()->create();

        return $user->refresh();
    }

    private function session(User $user, string $device, int $status = 200): JsonResponse
    {
        return response()->json($this->payload($user) + ['token' => $user->createToken($device)->plainTextToken], $status);
    }

    private function payload(User $user): array
    {
        return [
            'user' => new UserResource($user),
            'household' => ($h = $user->activeHousehold()) ? new HouseholdResource($h) : null,
        ];
    }
}
