<?php

use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

function queryCount(callable $request): int
{
    DB::flushQueryLog();
    DB::enableQueryLog();
    $request();

    return count(DB::getQueryLog());
}

function seededHousehold(int $pets): User
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    Pet::factory()->count($pets)->create(['household_id' => $household->id])->each(function ($pet) use ($user) {
        FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => now()->subHour()]);
        CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => now()->subMinute()]);
    });

    return $user->refresh();
}

it('does not issue more dashboard queries as the number of pets grows', function () {
    Sanctum::actingAs(seededHousehold(2));
    $few = queryCount(fn () => $this->getJson('/api/dashboard')->assertOk());

    Sanctum::actingAs(seededHousehold(12));
    $many = queryCount(fn () => $this->getJson('/api/dashboard')->assertOk());

    expect($many)->toBe($few);
});

it('does not issue more pet list queries as the number of pets grows', function () {
    Sanctum::actingAs(seededHousehold(2));
    $few = queryCount(fn () => $this->getJson('/api/pets')->assertOk());

    Sanctum::actingAs(seededHousehold(12));
    $many = queryCount(fn () => $this->getJson('/api/pets')->assertOk());

    expect($many)->toBe($few);
});
