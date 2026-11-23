<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\MedicalRecord;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class NotificationController extends Controller
{
    /**
     * Index
     *
     * Only notifications belonging to the signed-in user.
     *
     * @group Notifications
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Request $request): JsonResponse
    {
        $rows = $request->user()->appNotifications()->whereNotNull('key')->latest()->limit(100)->get();
        $active = $this->withoutResolved($rows, $request->user())->take(30)->values();

        return response()->json([
            'data' => $active->map(fn (AppNotification $n) => [
                'id' => $n->id,
                'title' => $n->title,
                'body' => $n->body,
                'data' => $n->data,
                'read_at' => $n->read_at?->toIso8601String(),
                'created_at' => $n->created_at->toIso8601String(),
            ]),
            'unread' => $active->whereNull('read_at')->count(),
        ]);
    }

    /**
     * Read
     *
     * The notification must belong to the signed-in user.
     *
     * @group Notifications
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function read(Request $request, AppNotification $notification): JsonResponse
    {
        abort_unless($notification->user_id === $request->user()->id, 403);
        $notification->update(['read_at' => now()]);

        return response()->json(['ok' => true]);
    }

    /**
     * Read all
     *
     * Marks only the signed-in user notifications read.
     *
     * @group Notifications
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function readAll(Request $request): JsonResponse
    {
        $request->user()->appNotifications()->whereNull('read_at')->update(['read_at' => now()]);

        return response()->json(['ok' => true]);
    }

    /** Drops notifications whose task is done/deleted, pet was fed since, record date has passed, or invite was accepted/expired. */
    private function withoutResolved(Collection $rows, User $user): Collection
    {
        $ids = fn (string $field) => $rows->map(fn ($n) => $n->data[$field] ?? null)->filter()->unique();

        $openTasks = CareTask::whereIn('id', $ids('task_id'))->whereNull('completed_at')->pluck('id')->flip();
        $upcomingRecords = MedicalRecord::whereIn('id', $ids('record_id'))->whereDate('next_due_date', '>=', now()->toDateString())->pluck('id')->flip();
        $lastFed = FeedingLog::whereIn('pet_id', $ids('pet_id'))->selectRaw('pet_id, max(fed_at) as last_fed')->groupBy('pet_id')->pluck('last_fed', 'pet_id');
        $memberOf = $user->households()->whereIn('households.id', $ids('household_id'))->pluck('households.id')->flip();

        return $rows->filter(fn (AppNotification $n) => match ($n->data['kind'] ?? null) {
            'task' => $openTasks->has($n->data['task_id'] ?? 0),
            'record' => $upcomingRecords->has($n->data['record_id'] ?? 0),
            'feeding' => ! isset($lastFed[$n->data['pet_id'] ?? 0]) || $lastFed[$n->data['pet_id']] <= $n->created_at->toDateTimeString(),
            'household_invite' => $n->created_at->gt(now()->subDay()) && ! $memberOf->has($n->data['household_id'] ?? 0),
            'household_joined', 'household' => true,
            default => false,
        })->values();
    }
}
