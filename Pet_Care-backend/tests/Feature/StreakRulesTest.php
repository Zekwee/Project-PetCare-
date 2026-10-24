<?php

use App\Models\CareTask;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;

function streakSetup(?string $timezone = null): array
{
    $user = User::factory()->create(['timezone' => $timezone]);
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user->refresh());

    return [$user, $pet];
}

function done(Pet $pet, User $user, string $utc, array $overrides = []): CareTask
{
    $at = Carbon::parse($utc, 'UTC');

    return CareTask::factory()->create($overrides + [
        'pet_id' => $pet->id, 'title' => 'Task '.uniqid(), 'due_at' => $at, 'completed_at' => $at, 'completed_by' => $user->id,
    ]);
}

beforeEach(fn () => $this->travelTo(Carbon::parse('2026-10-13 20:00:00', 'UTC')));

it('counts a day only with three completed tasks across morning, afternoon and evening', function () {
    [$user, $pet] = streakSetup();
    foreach (['08:00', '13:00', '19:00'] as $time) {
        done($pet, $user, "2026-10-13 $time");
    }

    $this->getJson('/api/dashboard')->assertOk()
        ->assertJsonPath('streak.days', 1)
        ->assertJsonPath('streak.today.count', 3)
        ->assertJsonPath('streak.today.qualified', true)
        ->assertJsonPath('streak.today.periods', ['morning' => true, 'afternoon' => true, 'evening' => true])
        ->assertJsonPath('streak.week.1', true);
});

it('does not count three tasks done in the same part of the day', function () {
    [$user, $pet] = streakSetup();
    foreach (['07:00', '08:00', '09:00'] as $time) {
        done($pet, $user, "2026-10-13 $time");
    }

    $this->getJson('/api/dashboard')->assertOk()
        ->assertJsonPath('streak.days', 0)
        ->assertJsonPath('streak.today.count', 3)
        ->assertJsonPath('streak.today.qualified', false);
});

it('ignores scheduled and incomplete tasks', function () {
    [$user, $pet] = streakSetup();
    done($pet, $user, '2026-10-13 08:00');
    done($pet, $user, '2026-10-13 13:00');
    CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => Carbon::parse('2026-10-13 19:00', 'UTC'), 'completed_at' => null]);

    $this->getJson('/api/dashboard')->assertOk()
        ->assertJsonPath('streak.today.count', 2)
        ->assertJsonPath('streak.today.periods.evening', false)
        ->assertJsonPath('streak.days', 0);
});

it('counts the same task only once even when it is completed again or duplicated', function () {
    [$user, $pet] = streakSetup();
    done($pet, $user, '2026-10-13 08:00');
    done($pet, $user, '2026-10-13 13:00');
    $evening = CareTask::factory()->create(['pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Dinner', 'due_at' => Carbon::parse('2026-10-13 19:00', 'UTC')]);
    $this->postJson("/api/tasks/{$evening->id}/complete")->assertOk();
    $this->postJson("/api/tasks/{$evening->id}/complete")->assertOk()->assertJsonPath('xp_awarded', 0);

    // A duplicate row of the same task, completed in the same part of the day, must not add to the count.
    CareTask::factory()->create(['pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Dinner', 'due_at' => Carbon::parse('2026-10-13 19:00', 'UTC'), 'completed_at' => Carbon::parse('2026-10-13 19:30', 'UTC'), 'completed_by' => $user->id]);

    $this->getJson('/api/dashboard')->assertOk()->assertJsonPath('streak.today.count', 3)->assertJsonPath('streak.days', 1);
    $this->getJson('/api/dashboard')->assertOk()->assertJsonPath('streak.today.count', 3);
});

it('uses the user\'s timezone to decide which day a task belongs to', function () {
    // Now is 2026-10-13 20:00 UTC = 2026-10-14 04:00 in Manila.
    [$user, $pet] = streakSetup('Asia/Manila');
    foreach (['2026-10-13 22:00', '2026-10-14 03:00'] as $time) {
        done($pet, $user, $time); // Manila: Oct 14 06:00 and 11:00 (both morning)
    }
    done($pet, $user, '2026-10-13 23:00'); // Manila: Oct 14 07:00 (morning)

    $this->getJson('/api/dashboard')->assertOk()
        ->assertJsonPath('streak.timezone', 'Asia/Manila')
        ->assertJsonPath('streak.today.count', 3)
        ->assertJsonPath('streak.today.periods.afternoon', false);
});

it('qualifies a day in the user\'s timezone that would not qualify in UTC', function () {
    [$user, $pet] = streakSetup('Asia/Manila');
    // UTC: all on Oct 13 in UTC; Manila: Oct 14 08:00 / 13:00 / 19:00.
    foreach (['2026-10-14 00:00', '2026-10-14 05:00', '2026-10-14 11:00'] as $time) {
        done($pet, $user, $time);
    }
    $this->travelTo(Carbon::parse('2026-10-14 12:00:00', 'UTC'));

    $this->getJson('/api/dashboard')->assertOk()->assertJsonPath('streak.days', 1);
});

it('remembers the timezone sent by the app and ignores invalid ones', function () {
    [$user] = streakSetup();

    $this->getJson('/api/dashboard', ['X-Timezone' => 'Not/AZone'])->assertOk();
    expect($user->refresh()->timezone)->toBeNull();

    $this->getJson('/api/dashboard', ['X-Timezone' => 'Asia/Manila'])->assertOk()->assertJsonPath('streak.timezone', 'Asia/Manila');
    expect($user->refresh()->timezone)->toBe('Asia/Manila');
});

it('explains how the streak is calculated', function () {
    streakSetup();

    $this->getJson('/api/rewards')->assertOk()->assertJsonPath('streak.today.target', 3)
        ->assertJson(fn ($json) => $json->where('streak.rule', fn ($rule) => str_contains($rule, 'at least 3 care tasks'))->etc());
});
