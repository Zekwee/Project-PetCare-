<?php

use App\Models\CareTask;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;

function scheduleSetup(array $pet = []): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    $pet = Pet::factory()->create($pet + ['household_id' => $household->id, 'name' => 'Browny', 'species' => 'dog', 'birthdate' => now()->subYears(4), 'weight' => 20]);
    Sanctum::actingAs($user->refresh());

    return [$user, $pet];
}

function taskPayload(Pet $pet, string $utc, array $overrides = []): array
{
    return $overrides + ['pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Feed Browny', 'due_at' => Carbon::parse($utc, 'UTC')->toIso8601String()];
}

function existingTask(Pet $pet, string $utc, array $overrides = []): CareTask
{
    return CareTask::factory()->create($overrides + ['pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Feed Browny', 'due_at' => Carbon::parse($utc, 'UTC')]);
}

function codes(array $warnings): array
{
    return collect($warnings)->pluck('code')->all();
}

beforeEach(fn () => $this->travelTo(Carbon::parse('2026-10-13 00:00:00', 'UTC')));

it('warns when a second feeding is scheduled an hour after the first', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 07:00');

    $response = $this->postJson('/api/tasks', taskPayload($pet, '2026-10-14 08:00', ['title' => 'Second breakfast']))
        ->assertStatus(409)->assertJsonPath('code', 'schedule_warning');

    expect(codes($response->json('warnings')))->toContain('feeding_too_close')
        ->and($response->json('message'))->toContain('Browny')->toContain('7:00 AM')->toContain('1 h')->toContain('not veterinary advice');
    expect(CareTask::count())->toBe(1);
});

it('lets the user save anyway after acknowledging the warning', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 07:00');

    $this->postJson('/api/tasks', taskPayload($pet, '2026-10-14 08:00', ['acknowledge_warnings' => true]))
        ->assertCreated()->assertJsonPath('created_count', 1)
        ->assertJson(fn ($json) => $json->where('warnings.0.code', 'feeding_too_close')->etc());
    expect(CareTask::count())->toBe(2);
});

it('previews warnings without saving anything', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 07:00');

    $response = $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 08:00'))->assertOk();

    expect(codes($response->json('warnings')))->toBe(['feeding_too_close'])
        ->and($response->json('count'))->toBe(1);
    expect(CareTask::count())->toBe(1);
});

it('accepts feedings that are far enough apart', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 07:00');

    $this->postJson('/api/tasks', taskPayload($pet, '2026-10-14 18:00'))->assertCreated()->assertJsonPath('warnings', []);
});

it('warns when a day would have more feedings than usual for an adult pet', function () {
    [, $pet] = scheduleSetup();
    foreach (['06:00', '12:00', '18:00'] as $time) {
        existingTask($pet, "2026-10-14 $time");
    }

    $response = $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 23:00'))->assertOk();

    expect(codes($response->json('warnings')))->toBe(['feeding_too_many'])
        ->and($response->json('warnings.0.message'))->toContain('4 feedings')->toContain('up to 3 times');
});

it('uses more relaxed limits for young pets', function () {
    [, $pet] = scheduleSetup(['birthdate' => now()->subMonths(3), 'weight' => 5]);
    foreach (['06:00', '12:00', '18:00'] as $time) {
        existingTask($pet, "2026-10-14 $time");
    }

    $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 22:00'))->assertOk()->assertJsonPath('warnings', []);
    $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 14:00'))->assertOk()
        ->assertJson(fn ($json) => $json->where('warnings.0.code', 'feeding_too_close')->etc());
});

it('checks every day of a repeating schedule', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-16 07:00');

    $response = $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 08:00', ['repeat' => 'daily']))->assertOk();

    expect(codes($response->json('warnings')))->toBe(['feeding_too_close'])
        ->and($response->json('count'))->toBe(30);
});

it('counts feedings per day in the user\'s own timezone', function () {
    [$user, $pet] = scheduleSetup();
    $user->forceFill(['timezone' => 'Asia/Manila'])->save();
    // Manila Oct 15 00:30, 06:00 and 12:00 straddle two UTC dates but are one local day.
    foreach (['2026-10-14 16:30', '2026-10-14 22:00', '2026-10-15 04:00'] as $time) {
        existingTask($pet, $time);
    }

    // Manila Oct 15 18:00 is the 4th feeding of that local day (only the 2nd on the UTC date).
    $response = $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-15 10:00'))->assertOk();
    expect(codes($response->json('warnings')))->toBe(['feeding_too_many'])
        ->and($response->json('warnings.0.message'))->toContain('Oct 15');
});

it('gives only a cautious reminder, never a block, when it cannot judge', function () {
    [, $rabbit] = scheduleSetup(['species' => 'other', 'name' => 'Thumper']);
    existingTask($rabbit, '2026-10-14 07:00');

    $response = $this->postJson('/api/tasks', taskPayload($rabbit, '2026-10-14 08:00'))->assertCreated();
    expect(codes($response->json('warnings')))->toBe(['feeding_species'])
        ->and($response->json('warnings.0.level'))->toBe('info');

    [, $unknown] = scheduleSetup(['birthdate' => null, 'weight' => null]);
    $this->postJson('/api/tasks', taskPayload($unknown, '2026-10-14 08:00'))->assertCreated()
        ->assertJson(fn ($json) => $json->where('warnings.0.code', 'feeding_info_missing')->where('warnings.0.level', 'info')->etc());
});

it('warns about medication doses that are too close together', function () {
    [, $pet] = scheduleSetup(['medications' => 'Apoquel']);
    existingTask($pet, '2026-10-14 08:00', ['type' => 'medication', 'title' => 'Apoquel']);

    $close = $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 10:00', ['type' => 'medication', 'title' => 'apoquel ']))->assertOk();
    expect(codes($close->json('warnings')))->toBe(['medication_too_close']);

    $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 20:00', ['type' => 'medication', 'title' => 'Apoquel']))->assertOk()->assertJsonPath('warnings', []);
    $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-14 10:00', ['type' => 'medication', 'title' => 'Vitamins']))->assertOk()->assertJsonPath('warnings', []);
});

it('reminds the user to check with the vet when no medications are listed', function () {
    [, $pet] = scheduleSetup();

    $this->postJson('/api/tasks', taskPayload($pet, '2026-10-14 08:00', ['type' => 'medication', 'title' => 'Mystery pill']))->assertCreated()
        ->assertJson(fn ($json) => $json->where('warnings.0.code', 'medication_unlisted')->where('warnings.0.level', 'info')->etc());
});

it('warns about grooming that follows too soon after the last one', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 10:00', ['type' => 'grooming', 'title' => 'Bath']);

    $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-15 10:00', ['type' => 'grooming', 'title' => 'Bath again']))->assertOk()
        ->assertJson(fn ($json) => $json->where('warnings.0.code', 'grooming_too_soon')->etc());
    $this->postJson('/api/tasks/check', taskPayload($pet, '2026-10-20 10:00', ['type' => 'grooming', 'title' => 'Bath again']))->assertOk()->assertJsonPath('warnings', []);
});

it('does not check care types that have no frequency rule', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 07:00', ['type' => 'water', 'title' => 'Fresh water']);

    $this->postJson('/api/tasks', taskPayload($pet, '2026-10-14 07:30', ['type' => 'water', 'title' => 'Refill']))->assertCreated()->assertJsonPath('warnings', []);
});

it('does not schedule the exact same task twice', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 07:00');

    $this->postJson('/api/tasks', taskPayload($pet, '2026-10-14 07:00'))->assertUnprocessable()->assertJsonPath('code', 'duplicate_task');
    expect(CareTask::count())->toBe(1);

    $response = $this->postJson('/api/tasks', taskPayload($pet, '2026-10-14 07:00', ['repeat' => 'daily', 'acknowledge_warnings' => true]))->assertCreated();
    expect($response->json('created_count'))->toBe(29)->and($response->json('skipped_duplicates'))->toBe(1);
    expect(CareTask::count())->toBe(30);
});

it('also checks when an existing task is moved, but not for other edits', function () {
    [, $pet] = scheduleSetup();
    existingTask($pet, '2026-10-14 07:00');
    $evening = existingTask($pet, '2026-10-14 18:00', ['title' => 'Dinner']);

    $this->putJson("/api/tasks/{$evening->id}", ['title' => 'Late dinner'])->assertOk();

    $this->putJson("/api/tasks/{$evening->id}", ['due_at' => Carbon::parse('2026-10-14 08:00', 'UTC')->toIso8601String()])
        ->assertStatus(409)->assertJsonPath('code', 'schedule_warning');
    expect($evening->refresh()->due_at->format('H:i'))->toBe('18:00');

    $this->putJson("/api/tasks/{$evening->id}", ['due_at' => Carbon::parse('2026-10-14 08:00', 'UTC')->toIso8601String(), 'acknowledge_warnings' => true])->assertOk();
    expect($evening->refresh()->due_at->format('H:i'))->toBe('08:00');
});

it('does not warn about the task being edited against itself', function () {
    [, $pet] = scheduleSetup();
    $task = existingTask($pet, '2026-10-14 07:00');

    $this->putJson("/api/tasks/{$task->id}", ['due_at' => Carbon::parse('2026-10-14 07:30', 'UTC')->toIso8601String()])->assertOk();
});

it('schedules repeating tasks on the weekdays of the user\'s timezone', function () {
    [$user, $pet] = scheduleSetup();
    $user->forceFill(['timezone' => 'Asia/Manila'])->save();
    // 2026-10-18 22:00 UTC is Monday 2026-10-19 06:00 in Manila.
    $this->postJson('/api/tasks', taskPayload($pet, '2026-10-18 22:00', ['type' => 'water', 'title' => 'Water', 'repeat' => 'weekdays']))->assertCreated();

    $days = CareTask::orderBy('due_at')->get()->map(fn ($t) => $t->due_at->copy()->setTimezone('Asia/Manila')->format('D'))->unique()->values()->all();
    expect($days)->toBe(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
});

it('rejects scheduling or moving a task to a time that has already passed today', function () {
    [, $pet] = scheduleSetup();
    $this->travelTo(Carbon::parse('2026-10-14 23:32:00', 'Asia/Manila')); // 11:32 PM Manila on Oct 14

    $pastToday = Carbon::parse('2026-10-14 12:30:00', 'Asia/Manila')->toIso8601String();
    $this->postJson('/api/tasks', ['pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Lunch', 'due_at' => $pastToday])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['due_at']);

    $upcoming = existingTask($pet, Carbon::parse('2026-10-14 23:50:00', 'Asia/Manila')->utc()->format('Y-m-d H:i:s'));
    $this->putJson("/api/tasks/{$upcoming->id}", ['due_at' => $pastToday])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['due_at']);
});
