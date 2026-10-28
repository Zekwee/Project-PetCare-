<?php

namespace App\Services;

use App\Models\Achievement;
use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\User;
use App\Models\XpEvent;
use App\Support\StreakCalculator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

class GamificationService
{
    /** Per-user-per-household daily XP ceiling so create→complete loops can't farm unbounded XP. */
    private const DAILY_XP_CAP = 200;

    public function awardTaskCompletion(CareTask $task, User $user, Household $household): XpEvent
    {
        $points = config('petcare.xp_per_type.'.$task->type) ?? config('petcare.xp_per_task');

        $quotaKey = "xp_daily:{$user->id}:{$household->id}:".now()->toDateString();
        Cache::add($quotaKey, 0, now()->endOfDay());
        $earnedToday = (int) Cache::get($quotaKey);
        $points = max(0, min($points, self::DAILY_XP_CAP - $earnedToday));
        if ($points > 0) {
            Cache::increment($quotaKey, $points);
        }

        $event = XpEvent::create([
            'household_id' => $household->id,
            'user_id' => $user->id,
            'points' => $points,
            'reason' => 'task_completed:'.$task->id,
        ]);
        $this->dayStats = [];
        $this->evaluate($household, $user);

        return $event;
    }

    public function xp(Household $household, ?User $user = null): int
    {
        return (int) $household->xpEvents()
            ->when($user, fn ($q) => $q->where('user_id', $user->id))
            ->sum('points');
    }

    public function level(int $xp): array
    {
        $levels = config('petcare.levels');
        $current = $levels[0];
        foreach ($levels as $level) {
            if ($xp >= $level['xp']) {
                $current = $level;
            }
        }
        $next = collect($levels)->firstWhere('level', $current['level'] + 1);

        return [
            'level' => $current['level'],
            'name' => $current['name'],
            'xp' => $xp,
            'current_level_xp' => $current['xp'],
            'next_level_xp' => $next['xp'] ?? null,
            'xp_to_next' => $next ? $next['xp'] - $xp : 0,
            'progress' => $next ? round($xp / $next['xp'], 2) : 1,
        ];
    }

    /** @var array<string, array> per request memo of qualifying-day stats */
    private array $dayStats = [];

    /**
     * Per local day: completed task count and which parts of the day were covered.
     * Each task counts once: rows are deduplicated by pet/type/title/due time and keyed by id.
     */
    private function dayStats(Household $household, string $tz, ?User $user = null): array
    {
        $key = $household->id.'|'.($user?->id ?? 'all').'|'.$tz;

        return $this->dayStats[$key] ??= $this->calculator()->days(
            $this->completedQuery($household, $user)
                ->where('completed_at', '>=', now()->subDays(400))
                ->toBase()
                ->get(['id', 'pet_id', 'type', 'title', 'due_at', 'completed_at'])
                ->unique(fn ($t) => implode('|', [$t->pet_id, $t->type, $t->title, $t->due_at]))
                ->map(fn ($t) => Carbon::parse($t->completed_at, config('app.timezone'))),
            $tz,
        );
    }

    private function calculator(): StreakCalculator
    {
        return StreakCalculator::fromConfig();
    }

    public function streak(Household $household, ?string $tz = null, ?User $user = null): int
    {
        $tz ??= config('app.timezone');

        return $this->calculator()->streak($this->dayStats($household, $tz, $user), now(), $tz);
    }

    /** @return array<int, bool> Monday..Sunday of the current local week; true when that day met the streak rule */
    public function week(Household $household, ?string $tz = null, ?User $user = null): array
    {
        $tz ??= config('app.timezone');
        $days = $this->dayStats($household, $tz, $user);
        $start = now()->setTimezone($tz)->startOfWeek();

        return collect(range(0, 6))->map(fn ($i) => $days[$start->copy()->addDays($i)->toDateString()]['qualified'] ?? false)->all();
    }

    /** @return array{days: int, week: array<int, bool>, today: array, rule: string, timezone: string} */
    public function streakSummary(Household $household, ?string $tz = null, ?User $user = null): array
    {
        $tz ??= config('app.timezone');
        $calc = $this->calculator();
        $today = $this->dayStats($household, $tz, $user)[now()->setTimezone($tz)->toDateString()] ?? $calc->emptyDay();

        return [
            'days' => $this->streak($household, $tz, $user),
            'week' => $this->week($household, $tz, $user),
            'today' => $today + ['target' => $calc->minTasks()],
            'rule' => $calc->describe($tz),
            'timezone' => $tz,
        ];
    }

    public function weeklyGoals(Household $household, ?string $tz = null, ?User $user = null): array
    {
        $tz ??= config('app.timezone');
        $start = now()->setTimezone($tz)->startOfWeek()->utc();
        $end = now()->setTimezone($tz)->endOfWeek()->utc();
        $tasks = CareTask::whereIn('pet_id', $household->pets()->select('id'))->whereBetween('due_at', [$start, $end]);
        $total = (clone $tasks)->count();
        $done = (clone $tasks)->whereNotNull('completed_at')
            ->when($user, fn ($q) => $q->where('completed_by', $user->id))
            ->count();
        $records = MedicalRecord::whereIn('pet_id', $household->pets()->select('id'))->whereBetween('created_at', [$start, $end])->count();
        $steady = collect($this->week($household, $tz, $user))->filter()->count();

        return [
            ['key' => 'daily_tasks', 'title' => 'Complete daily care tasks', 'current' => $done, 'target' => max($total, 1)],
            ['key' => 'records', 'title' => "Add or review a pet's health records", 'current' => min($records, 2), 'target' => 2],
            ['key' => 'routine', 'title' => 'Keep a steady routine', 'current' => $steady, 'target' => 7],
        ];
    }

    public function teamProgress(Household $household, ?string $tz = null): array
    {
        $tz ??= config('app.timezone');
        $start = now()->setTimezone($tz)->startOfWeek()->utc();
        $end = now()->setTimezone($tz)->endOfWeek()->utc();
        $tasks = CareTask::whereIn('pet_id', $household->pets()->select('id'))->whereBetween('due_at', [$start, $end]);

        return ['done' => (clone $tasks)->whereNotNull('completed_at')->count(), 'total' => (clone $tasks)->count()];
    }

    public function evaluate(Household $household, User $user): void
    {
        $petIds = $household->pets()->select('id');
        $weekStart = now()->setTimezone($user->effectiveTimezone())->startOfWeek()->utc();
        $memberIds = $household->members()->pluck('users.id');
        $contributors = $this->completedQuery($household)->where('completed_at', '>=', $weekStart)->distinct()->pluck('completed_by');

        $checks = [
            'first_steps' => $household->pets()->count() >= 1,
            'care_champion_2' => $this->streak($household, $user->effectiveTimezone(), $user) >= 2,
            'feeding_champion' => FeedingLog::whereIn('pet_id', $petIds)->where('user_id', $user->id)->count() >= 50,
            'record_keeper' => MedicalRecord::whereIn('pet_id', $petIds)->count() >= 5,
            'grooming_guru' => $this->completedQuery($household, $user)->where('type', 'grooming')->count() >= 5,
            'consistent_team' => $memberIds->count() > 1 && $memberIds->diff($contributors)->isEmpty(),
        ];

        foreach (array_keys(array_filter($checks)) as $key) {
            $achievement = Achievement::where('key', $key)->first();
            if ($achievement) {
                $household->userAchievements()->firstOrCreate(
                    ['user_id' => $user->id, 'achievement_id' => $achievement->id],
                    ['unlocked_at' => now()],
                );
            }
        }
    }

    private function completedQuery(Household $household, ?User $user = null)
    {
        return CareTask::whereIn('pet_id', $household->pets()->select('id'))
            ->whereNotNull('completed_at')
            ->when($user, fn ($q) => $q->where('completed_by', $user->id));
    }
}
