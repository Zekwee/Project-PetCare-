<?php

namespace App\Services;

use App\Http\Resources\CareTaskResource;
use App\Models\CareTask;
use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Read models for "Upcoming Care" (open tasks) and "Recent Care" (history).
 *
 * Upcoming only shows tasks that are still actionable: open, not older than the overdue window and
 * not an exact duplicate of another open task. Older open tasks are never deleted; they surface as
 * "missed" in the history instead.
 */
class CareFeed
{
    public const RECENT_FILTERS = ['all', 'tasks', 'feedings', 'missed'];

    /** @return array{now: Carbon, today_end: Carbon, overdue_from: Carbon, horizon: Carbon, today: string} all UTC except `today` (local Y-m-d) */
    public function window(User $user): array
    {
        $tz = $user->effectiveTimezone();
        $startOfToday = now()->setTimezone($tz)->startOfDay();

        return [
            'now' => now(),
            'today_end' => $startOfToday->copy()->addDay()->utc(),
            'overdue_from' => $startOfToday->copy()->subDays(config('petcare.care.overdue_days'))->utc(),
            'horizon' => $startOfToday->copy()->addDays(config('petcare.care.upcoming_days') + 1)->utc(),
            'today' => $startOfToday->toDateString(),
        ];
    }

    private function upcomingQuery(Household $household, User $user, array $filters): Builder
    {
        $w = $this->window($user);

        return CareTask::query()
            ->whereIn('pet_id', $household->pets()->select('id'))
            ->whereNull('completed_at')
            ->where('due_at', '>=', $w['overdue_from'])->where('due_at', '<', $w['horizon'])
            ->whereNotExists(fn ($q) => $q->from('care_tasks as d')
                ->whereColumn('d.pet_id', 'care_tasks.pet_id')->whereColumn('d.type', 'care_tasks.type')
                ->whereColumn('d.title', 'care_tasks.title')->whereColumn('d.due_at', 'care_tasks.due_at')
                ->whereNull('d.completed_at')->whereColumn('d.id', '<', 'care_tasks.id')->select(DB::raw(1)))
            ->when($filters['pet_id'] ?? null, fn ($q, $id) => $q->where('pet_id', $id))
            ->when($filters['type'] ?? null, fn ($q, $type) => $q->where('type', $type));
    }

    /** @return array{data: array, has_more: bool, page: int, counts?: array, records?: array} */
    public function upcoming(Household $household, User $user, array $filters = [], int $perPage = 20, bool $extras = true, bool $withRecords = true): array
    {
        $w = $this->window($user);
        $query = $this->upcomingQuery($household, $user, $filters);

        $group = $filters['group'] ?? null;
        $query->when($group === 'overdue', fn ($q) => $q->where('due_at', '<', $w['now']))
            ->when($group === 'today', fn ($q) => $q->where('due_at', '>=', $w['now'])->where('due_at', '<', $w['today_end']))
            ->when($group === 'later', fn ($q) => $q->where('due_at', '>=', $w['today_end']));

        $page = $query->with(['pet', 'assignee'])->orderBy('due_at')->orderBy('id')->simplePaginate($perPage);

        $result = [
            'data' => $page->getCollection()->map(function (CareTask $t) use ($w) {
                $group = $t->due_at->lt($w['now']) ? 'overdue' : ($t->due_at->lt($w['today_end']) ? 'today' : 'later');

                return (new CareTaskResource($t))->resolve() + ['group' => $group, 'status' => $group === 'overdue' ? 'overdue' : 'upcoming'];
            })->all(),
            'has_more' => $page->hasMorePages(),
            'page' => $page->currentPage(),
        ];

        if ($extras) {
            $counts = $this->upcomingQuery($household, $user, $filters)->toBase()->selectRaw(
                'COALESCE(SUM(CASE WHEN due_at < ? THEN 1 ELSE 0 END), 0) as overdue, '
                .'COALESCE(SUM(CASE WHEN due_at >= ? AND due_at < ? THEN 1 ELSE 0 END), 0) as today, '
                .'COALESCE(SUM(CASE WHEN due_at >= ? THEN 1 ELSE 0 END), 0) as later',
                [$w['now'], $w['now'], $w['today_end'], $w['today_end']],
            )->first();
            $result['counts'] = ['overdue' => (int) $counts->overdue, 'today' => (int) $counts->today, 'later' => (int) $counts->later];

            if ($withRecords && $page->currentPage() === 1) {
                $result['records'] = MedicalRecord::with('pet')->whereIn('pet_id', $household->pets()->select('id'))
                    ->when($filters['pet_id'] ?? null, fn ($q, $id) => $q->where('pet_id', $id))
                    ->whereBetween('next_due_date', [$w['today'], Carbon::parse($w['today'])->addDays(30)->toDateString()])
                    ->orderBy('next_due_date')->limit(20)->get()
                    ->map(fn (MedicalRecord $r) => [
                        'id' => $r->id, 'pet_id' => $r->pet_id, 'pet_name' => $r->pet->name, 'title' => $r->title,
                        'type' => $r->type, 'next_due_date' => $r->next_due_date->toDateString(),
                    ])->all();
            }
        }

        return $result;
    }

    /**
     * History of completed tasks and feedings (newest first), or the missed tasks that fell out of Upcoming.
     *
     * @return array{data: array, has_more: bool, page: int}
     */
    public function recent(Household $household, User $user, array $filters = [], int $perPage = 20): array
    {
        $filter = in_array($filters['filter'] ?? 'all', self::RECENT_FILTERS, true) ? ($filters['filter'] ?? 'all') : 'all';
        $days = min(max((int) ($filters['days'] ?? config('petcare.care.recent_days')), 1), 365);
        $since = now()->subDays($days);
        $petIds = $household->pets()->select('id');
        $petId = $filters['pet_id'] ?? null;
        $type = $filters['type'] ?? null;

        $tasks = fn (string $status) => DB::table('care_tasks as t')
            ->whereIn('t.pet_id', $petIds)
            ->when($petId, fn ($q) => $q->where('t.pet_id', $petId))
            ->when($type, fn ($q) => $q->where('t.type', $type))
            ->select(DB::raw("'task' as kind"), 't.id', 't.pet_id', 't.type', 't.title', DB::raw("'{$status}' as status"))
            ->addSelect($status === 'completed'
                ? ['t.completed_at as at', 't.completed_by as user_id']
                : ['t.due_at as at', DB::raw('NULL as user_id')]);

        $parts = [];
        if (in_array($filter, ['all', 'tasks'], true)) {
            $parts[] = $tasks('completed')->whereNotNull('t.completed_at')->where('t.completed_at', '>=', $since);
        }
        if ($filter === 'missed') {
            $w = $this->window($user);
            $parts[] = $tasks('missed')->whereNull('t.completed_at')->where('t.due_at', '<', $w['overdue_from'])->where('t.due_at', '>=', $since);
        }
        if (in_array($filter, ['all', 'feedings'], true) && (! $type || $type === 'feeding')) {
            $parts[] = DB::table('feeding_logs as f')
                ->whereIn('f.pet_id', $petIds)
                ->when($petId, fn ($q) => $q->where('f.pet_id', $petId))
                ->where('f.fed_at', '>=', $since)
                ->when($filter === 'all', fn ($q) => $q->whereNotExists(fn ($sub) => $sub->from('care_tasks as ct')
                    ->whereColumn('ct.pet_id', 'f.pet_id')
                    ->where('ct.type', 'feeding')
                    ->whereColumn('ct.completed_at', 'f.fed_at')
                    ->select(DB::raw(1))))
                ->select(
                    DB::raw("'feeding' as kind"), 'f.id', 'f.pet_id', DB::raw("'feeding' as type"),
                    DB::raw("'Feeding logged' as title"), DB::raw("'fed' as status"), 'f.fed_at as at', 'f.user_id',
                );
        }

        if (! $parts) {
            return ['data' => [], 'has_more' => false, 'page' => 1];
        }

        $union = array_shift($parts);
        foreach ($parts as $part) {
            $union->unionAll($part);
        }
        $page = DB::query()->fromSub($union, 'c')->orderByDesc('at')->orderBy('kind')->orderByDesc('id')->simplePaginate($perPage);

        $rows = $page->getCollection();
        $pets = Pet::whereIn('id', $rows->pluck('pet_id')->unique())->pluck('name', 'id');
        $users = User::whereIn('id', $rows->pluck('user_id')->filter()->unique())->pluck('name', 'id');

        return [
            'data' => $rows->map(fn ($r) => [
                'key' => "{$r->kind}-{$r->id}",
                'kind' => $r->kind,
                'id' => $r->id,
                'pet_id' => $r->pet_id,
                'pet_name' => $pets[$r->pet_id] ?? null,
                'type' => $r->type,
                'title' => $r->title,
                'status' => $r->status,
                'at' => Carbon::parse($r->at, config('app.timezone'))->toIso8601String(),
                'by' => $r->user_id ? ['id' => $r->user_id, 'name' => $users[$r->user_id] ?? null] : null,
            ])->all(),
            'has_more' => $page->hasMorePages(),
            'page' => $page->currentPage(),
        ];
    }
}
