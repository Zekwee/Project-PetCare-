<?php

use App\Support\StreakCalculator;
use Illuminate\Support\Carbon;

function calc(): StreakCalculator
{
    return new StreakCalculator(['morning' => [0, 12], 'afternoon' => [12, 17], 'evening' => [17, 24]], 3);
}

function at(string $utc): Carbon
{
    return Carbon::parse($utc, 'UTC');
}

it('does not count a day with three tasks in the same part of the day', function () {
    $days = calc()->days([at('2026-10-13 07:00'), at('2026-10-13 08:00'), at('2026-10-13 09:00')], 'UTC');

    expect($days['2026-10-13'])->toMatchArray(['count' => 3, 'qualified' => false])
        ->and($days['2026-10-13']['periods'])->toBe(['morning' => true, 'afternoon' => false, 'evening' => false]);
});

it('does not count a day with fewer than three tasks', function () {
    $days = calc()->days([at('2026-10-13 08:00'), at('2026-10-13 19:00')], 'UTC');

    expect($days['2026-10-13']['qualified'])->toBeFalse();
});

it('does not count four tasks that miss a part of the day', function () {
    $days = calc()->days([at('2026-10-13 06:00'), at('2026-10-13 08:00'), at('2026-10-13 18:00'), at('2026-10-13 20:00')], 'UTC');

    expect($days['2026-10-13']['qualified'])->toBeFalse();
});

it('counts a day with tasks in the morning, afternoon and evening', function () {
    $days = calc()->days([at('2026-10-13 08:00'), at('2026-10-13 13:00'), at('2026-10-13 19:00')], 'UTC');

    expect($days['2026-10-13']['qualified'])->toBeTrue();
});

it('uses the boundary hours of each part of the day', function () {
    $calc = calc();

    expect($calc->periodOf(at('2026-10-13 11:59')))->toBe('morning')
        ->and($calc->periodOf(at('2026-10-13 12:00')))->toBe('afternoon')
        ->and($calc->periodOf(at('2026-10-13 16:59')))->toBe('afternoon')
        ->and($calc->periodOf(at('2026-10-13 17:00')))->toBe('evening')
        ->and($calc->periodOf(at('2026-10-13 23:59')))->toBe('evening');
});

it('groups days and parts of the day by the local timezone, not UTC', function () {
    // 2026-10-13 23:30 UTC is already 07:30 on Oct 14 in Manila (UTC+8).
    $times = [at('2026-10-13 23:30'), at('2026-10-14 05:00'), at('2026-10-14 10:00')];

    $manila = calc()->days($times, 'Asia/Manila');
    expect($manila)->toHaveKey('2026-10-14')->and($manila)->not->toHaveKey('2026-10-13')
        ->and($manila['2026-10-14']['count'])->toBe(3)
        ->and($manila['2026-10-14']['periods'])->toBe(['morning' => true, 'afternoon' => true, 'evening' => true]);

    $utc = calc()->days($times, 'UTC');
    expect($utc)->toHaveKeys(['2026-10-13', '2026-10-14'])->and($utc['2026-10-13']['qualified'])->toBeFalse();
});

function qualifiedDay(string $date): array
{
    return [at("$date 08:00"), at("$date 13:00"), at("$date 19:00")];
}

it('counts consecutive qualifying days ending today', function () {
    $times = [...qualifiedDay('2026-10-11'), ...qualifiedDay('2026-10-12'), ...qualifiedDay('2026-10-13')];
    $calc = calc();

    expect($calc->streak($calc->days($times, 'UTC'), at('2026-10-13 20:00'), 'UTC'))->toBe(3);
});

it('keeps yesterday\'s streak alive while today is still in progress', function () {
    $times = [...qualifiedDay('2026-10-11'), ...qualifiedDay('2026-10-12'), at('2026-10-13 08:00')];
    $calc = calc();

    expect($calc->streak($calc->days($times, 'UTC'), at('2026-10-13 09:00'), 'UTC'))->toBe(2);
});

it('breaks the streak on a day that misses the rule', function () {
    $times = [...qualifiedDay('2026-10-10'), at('2026-10-11 07:00'), at('2026-10-11 08:00'), at('2026-10-11 09:00'), ...qualifiedDay('2026-10-12'), ...qualifiedDay('2026-10-13')];
    $calc = calc();

    expect($calc->streak($calc->days($times, 'UTC'), at('2026-10-13 20:00'), 'UTC'))->toBe(2);
});

it('is zero without any qualifying day', function () {
    $calc = calc();

    expect($calc->streak([], at('2026-10-13 20:00'), 'UTC'))->toBe(0);
});

it('explains the rule in plain words', function () {
    expect(calc()->describe('Asia/Manila'))
        ->toContain('at least 3 care tasks')->toContain('morning')->toContain('afternoon')->toContain('evening')->toContain('Asia/Manila');
});
