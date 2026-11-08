<?php

namespace App\Http\Filters\V1;

use Illuminate\Support\Carbon;

/**
 * The filters allowed on the tasks endpoint: GET /api/tasks (and /api/v1/tasks).
 * Unknown parameters are ignored by QueryFilter, so clients cannot reach other columns.
 */
class TaskFilter extends QueryFilter
{
    /**
     * Public sort names mapped to real columns (never trust raw input for orderBy).
     * ?sort=due_at asc, ?sort=-due_at desc, comma-separated for multiple.
     */
    protected array $sortable = [
        'due_at'     => 'due_at',
        'dueAt'      => 'due_at',
        'title'      => 'title',
        'type'       => 'type',
        'created_at' => 'created_at',
        'createdAt'  => 'created_at',
    ];

    /**
     * ?pet_id=3 — only tasks of one pet (household scoping stays in the controller).
     */
    public function pet_id($value): void
    {
        $this->builder->where('pet_id', $value);
    }

    /**
     * ?from=2026-01-01 — tasks due on or after this moment (combines with to).
     */
    public function from($value): void
    {
        $this->builder->where('due_at', '>=', Carbon::parse($value));
    }

    /**
     * ?to=2026-01-31 — tasks due on or before this moment (combines with from).
     */
    public function to($value): void
    {
        $this->builder->where('due_at', '<=', Carbon::parse($value));
    }

    /**
     * ?date=2026-01-15 — tasks due anywhere within that day.
     */
    public function date($value): void
    {
        $day = Carbon::parse($value);
        $this->builder->whereBetween('due_at', [$day->copy()->startOfDay(), $day->copy()->endOfDay()]);
    }

    /**
     * ?type=feeding,medication — one or several task types.
     */
    public function type($value): void
    {
        $this->builder->whereIn('type', explode(',', $value));
    }

    /**
     * ?completed=1 — only finished tasks; ?completed=0 — only pending ones.
     */
    public function completed($value): void
    {
        if (filter_var($value, FILTER_VALIDATE_BOOLEAN)) {
            $this->builder->whereNotNull('completed_at');
        } else {
            $this->builder->whereNull('completed_at');
        }
    }

    /**
     * ?sort=due_at | ?sort=-due_at | ?sort=type,due_at
     * Only whitelisted columns are applied; anything else is ignored.
     */
    public function sort($value): void
    {
        foreach (explode(',', $value) as $column) {
            $column = trim($column);
            $direction = 'asc';

            if (str_starts_with($column, '-')) {
                $direction = 'desc';
                $column = substr($column, 1);
            }

            if (! isset($this->sortable[$column])) {
                continue;
            }

            $this->builder->orderBy($this->sortable[$column], $direction);
        }
    }
}
