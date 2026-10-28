<?php

use App\Models\DeviceToken;
use App\Models\Household;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

function cleanupMember(): User
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);

    return $user->refresh();
}

it('unregisters the caller push token via DELETE /device-tokens', function () {
    $user = cleanupMember();
    Sanctum::actingAs($user);

    $this->postJson('/api/device-tokens', [
        'token' => 'ExponentPushToken[logout-1]', 'platform' => 'android',
    ])->assertCreated();
    expect(DeviceToken::count())->toBe(1);

    $this->deleteJson('/api/device-tokens', ['token' => 'ExponentPushToken[logout-1]'])
        ->assertSuccessful();

    expect(DeviceToken::count())->toBe(0);
});

it('does not remove another user\'s device token on delete', function () {
    $owner = cleanupMember();
    $other = cleanupMember();

    Sanctum::actingAs($owner);
    $this->postJson('/api/device-tokens', [
        'token' => 'ExponentPushToken[shared-device]', 'platform' => 'android',
    ])->assertCreated();

    Sanctum::actingAs($other);
    $this->deleteJson('/api/device-tokens', ['token' => 'ExponentPushToken[shared-device]'])
        ->assertSuccessful();

    expect(DeviceToken::where('user_id', $owner->id)->count())->toBe(1);
});

it('validates the token input on delete', function () {
    $user = cleanupMember();
    Sanctum::actingAs($user);

    $this->deleteJson('/api/device-tokens')->assertUnprocessable();
});

it('does not serve the framework welcome page at the root', function () {
    $this->get('/')->assertNoContent();
});
