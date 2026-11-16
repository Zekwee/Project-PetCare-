<?php

namespace App\Services;

use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\User;
use App\Support\DashboardCache;

/**
 * Single completion path shared by the REST endpoint and the Paw AI assistant
 * so the due-date gate, the atomic claim, the feeding log, and the XP award
 * can never drift apart.
 */
class TaskCompletionService
{
    public function __construct(private GamificationService $gamification) {}

    /**
     * @return array{ok: bool, not_due_until: ?string, claimed: bool, xp: ?object}
     */
    public function complete(CareTask $task, User $user, string $tz): array
    {
        if ($task->completed_at === null && $task->due_at->gt(now()->setTimezone($tz)->endOfDay()->utc())) {
            return ['ok' => false, 'not_due_until' => $task->due_at->copy()->setTimezone($tz)->toDateString(), 'claimed' => false, 'xp' => null];
        }

        $claimed = CareTask::whereKey($task->id)->whereNull('completed_at')
            ->update(['completed_at' => now(), 'completed_by' => $user->id]);

        if (! $claimed) {
            return ['ok' => true, 'not_due_until' => null, 'claimed' => false, 'xp' => null];
        }

        $task->refresh();
        if ($task->type === 'feeding') {
            FeedingLog::create([
                'pet_id' => $task->pet_id,
                'user_id' => $user->id,
                'fed_at' => $task->completed_at,
            ]);
        }

        $household = $task->pet->household;
        $xp = $this->gamification->awardTaskCompletion($task, $user, $household);
        DashboardCache::invalidate($household);

        return ['ok' => true, 'not_due_until' => null, 'claimed' => true, 'xp' => $xp];
    }
}
