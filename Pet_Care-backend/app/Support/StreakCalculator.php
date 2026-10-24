<?php

namespace App\Support;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * A day counts toward the streak only when at least `minTasks` completed care tasks
 * were finished that local day AND every configured part of the day (morning,
 * afternoon, evening) has at least one of them.
 */
final class StreakCalculator
{
    /** @param array<string, array{0: int, 1: int}> $periods name => [startHour, endHour) in local time */
    public function __construct(private array $periods, private int $minTasks) {}

    public static function fromConfig(): self
    {
        return new self(config('petcare.streak.periods'), (int) config('petcare.streak.min_tasks'));
    }

    public function minTasks(): int
    {
        return $this->minTasks;
    }

    /** @return array<int, string> */
    public function periodNames(): array
    {
        return array_keys($this->periods);
    }

    public function periodOf(CarbonInterface $local): string
    {
        foreach ($this->periods as $name => [$from, $to]) {
            if ($local->hour >= $from && $local->hour < $to) {
                return $name;
            }
        }

        return array_key_last($this->periods);
    }

    /**
     * @param  iterable<CarbonInterface>  $completions  one entry per distinct completed task
     * @return array<string, array{count: int, periods: array<string, bool>, qualified: bool}> keyed by local Y-m-d
     */
    public function days(iterable $completions, string $tz): array
    {
        $days = [];
        foreach ($completions as $at) {
            $local = Carbon::instance($at)->setTimezone($tz);
            $key = $local->toDateString();
            $days[$key] ??= ['count' => 0, 'periods' => array_fill_keys($this->periodNames(), false), 'qualified' => false];
            $days[$key]['count']++;
            $days[$key]['periods'][$this->periodOf($local)] = true;
        }

        foreach ($days as &$day) {
            $day['qualified'] = $this->qualifies($day);
        }

        return $days;
    }

    /** @param array{count: int, periods: array<string, bool>} $day */
    public function qualifies(array $day): bool
    {
        return $day['count'] >= $this->minTasks && ! in_array(false, $day['periods'], true);
    }

    public function emptyDay(): array
    {
        return ['count' => 0, 'periods' => array_fill_keys($this->periodNames(), false), 'qualified' => false];
    }

    /** Consecutive qualifying days ending today, or yesterday while today is still in progress. */
    public function streak(array $days, CarbonInterface $now, string $tz): int
    {
        $cursor = Carbon::instance($now)->setTimezone($tz)->startOfDay();
        if (! ($days[$cursor->toDateString()]['qualified'] ?? false)) {
            $cursor->subDay();
        }
        $streak = 0;
        while ($days[$cursor->toDateString()]['qualified'] ?? false) {
            $streak++;
            $cursor->subDay();
        }

        return $streak;
    }

    public function describe(string $tz): string
    {
        $parts = collect($this->periods)->map(fn ($range, $name) => match ($name) {
            'morning' => 'morning (before '.$this->hour($range[1]).')',
            'afternoon' => 'afternoon ('.$this->hour($range[0]).'-'.$this->hour($range[1]).')',
            default => $name.' ('.$this->hour($range[0]).' onward)',
        })->values()->implode(', ');

        return "A day counts when you complete at least {$this->minTasks} care tasks, with at least one in each part of the day: {$parts}. Only completed tasks count, and each task counts once. Days follow your local time ({$tz}).";
    }

    private function hour(int $h): string
    {
        return ($h % 12 ?: 12).($h % 24 >= 12 ? ' PM' : ' AM');
    }
}
