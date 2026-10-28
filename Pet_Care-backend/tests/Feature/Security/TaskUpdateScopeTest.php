<?php

use App\Models\CareTask;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

// User is a member of TWO households; household A is the active one.
function tsDualUser(): array
{
    $user = User::factory()->create();
    $a = Household::factory()->create();
    $b = Household::factory()->create();
    $a->members()->attach($user->id, ['role' => 'owner']);
    $b->members()->attach($user->id, ['role' => 'caregiver']);
    $user->update(['current_household_id' => $a->id]);

    return [$user->refresh(), $a, $b];
}

it('rejects re-parenting a task onto another household\'s pet or member', function () {
    [$user, $a, $b] = tsDualUser();
    $petA = Pet::factory()->create(['household_id' => $a->id]);
    $petB = Pet::factory()->create(['household_id' => $b->id]);
    $memberA = User::factory()->create();
    $a->members()->attach($memberA->id, ['role' => 'helper']);
    $task = CareTask::factory()->create(['pet_id' => $petB->id]);
    Sanctum::actingAs($user);

    $this->putJson("/api/tasks/{$task->id}", ['pet_id' => $petA->id])
        ->assertUnprocessable()->assertJsonValidationErrors('pet_id');

    $this->putJson("/api/tasks/{$task->id}", ['assigned_user_id' => $memberA->id])
        ->assertUnprocessable()->assertJsonValidationErrors('assigned_user_id');

    expect($task->refresh()->pet_id)->toBe($petB->id)
        ->and($task->assigned_user_id)->toBeNull();
});

it('still allows updating a task within its own household when another household is active', function () {
    [$user, $a, $b] = tsDualUser();
    $petB = Pet::factory()->create(['household_id' => $b->id]);
    $memberB = User::factory()->create();
    $b->members()->attach($memberB->id, ['role' => 'helper']);
    $task = CareTask::factory()->create(['pet_id' => $petB->id]);
    Sanctum::actingAs($user);

    $this->putJson("/api/tasks/{$task->id}", [
        'title' => 'Evening feed',
        'assigned_user_id' => $memberB->id,
    ])->assertOk()->assertJsonPath('data.title', 'Evening feed');

    expect($task->refresh()->assigned_user_id)->toBe($memberB->id);
});
