<?php

use App\Models\Household;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;

function irMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('revokes outstanding QR invites when a member is removed', function () {
    [$owner, $household] = irMember();
    [$member] = irMember('caregiver');
    $household->members()->attach($member->id, ['role' => 'caregiver']);
    Sanctum::actingAs($owner);

    $code = $this->postJson('/api/households/invite', ['role' => 'caregiver'])
        ->assertCreated()->json('code');
    expect(Cache::get("hh_invite:{$code}"))->not->toBeNull();

    $this->deleteJson("/api/members/{$member->id}")->assertOk();
    expect(Cache::get("hh_invite:{$code}"))->toBeNull();

    // The saved QR code can no longer be used to re-enter the household.
    [$joiner] = irMember('helper');
    Sanctum::actingAs($joiner);
    $this->postJson('/api/households/invite/accept', ['code' => $code])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
    $this->postJson('/api/households/invite/preview', ['code' => $code])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
    expect($household->hasMember($joiner->refresh()))->toBeFalse();
});

it('keeps QR invites working when nobody was removed', function () {
    [$owner, $household] = irMember();
    Sanctum::actingAs($owner);

    $code = $this->postJson('/api/households/invite', ['role' => 'helper'])
        ->assertCreated()->json('code');

    [$joiner] = irMember('helper');
    Sanctum::actingAs($joiner);
    $this->postJson('/api/households/invite/accept', ['code' => $code])
        ->assertOk()->assertJsonPath('household.id', $household->id);
});
