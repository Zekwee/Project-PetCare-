<?php

namespace App\Services;

use App\Models\FeedingLog;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class FeedingService
{
    public function recentFeeding(Pet $pet): ?FeedingLog
    {
        return $pet->feedingLogs()
            ->with('user')
            ->where('fed_at', '>=', now()->subHours(config('petcare.feeding_cooldown_hours')))
            ->latest('fed_at')
            ->first();
    }

    /** @return array{log: ?FeedingLog, duplicate: ?FeedingLog} */
    public function log(Pet $pet, User $user, bool $force = false): array
    {
        return DB::transaction(function () use ($pet, $user, $force) {
            Pet::whereKey($pet->id)->lockForUpdate()->first();
            $recent = $this->recentFeeding($pet);
            if ($recent && ! $force) {
                return ['log' => null, 'duplicate' => $recent];
            }

            return ['log' => $pet->feedingLogs()->create(['user_id' => $user->id, 'fed_at' => now()])->load('user'), 'duplicate' => null];
        });
    }
}
