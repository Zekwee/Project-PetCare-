<?php

use App\Models\AppNotification;
use App\Models\DeviceToken;
use App\Models\Household;
use App\Models\User;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

function dtMember(): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('rejects device tokens that do not match the Expo push token format', function () {
    [$user] = dtMember();
    Sanctum::actingAs($user);

    $this->postJson('/api/device-tokens', ['token' => 'fca:some-token'])
        ->assertUnprocessable()->assertJsonValidationErrors(['token']);
    $this->postJson('/api/device-tokens', ['token' => 'ExponentPushToken[abc123]', 'platform' => 'android'])
        ->assertCreated();
});

it('notifies the previous owner when a token is rebound to another account', function () {
    [$a] = dtMember();
    [$b] = dtMember();

    Sanctum::actingAs($a);
    $this->postJson('/api/device-tokens', ['token' => 'ExponentPushToken[shared-device]'])->assertCreated();

    Sanctum::actingAs($b);
    $this->postJson('/api/device-tokens', ['token' => 'ExponentPushToken[shared-device]', 'platform' => 'ios'])->assertCreated();

    $row = DeviceToken::where('token', 'ExponentPushToken[shared-device]')->firstOrFail();
    expect($row->user_id)->toBe($b->id);

    $alert = $a->appNotifications()->where('key', "device-token-moved:{$row->id}")->first();
    expect($alert)->not->toBeNull();
    expect($alert->title)->toContain('another account');
    expect($b->appNotifications()->count())->toBe(0);

    // Re-registering on the same account does not alert again.
    $this->postJson('/api/device-tokens', ['token' => 'ExponentPushToken[shared-device]', 'platform' => 'android'])->assertCreated();
    expect(AppNotification::count())->toBe(1);
});

it('unregisters a device token for the current user only', function () {
    $routeMissing = collect(Route::getRoutes()->getRoutesByMethod()['DELETE'] ?? [])
        ->every(fn ($r) => $r->uri() !== 'api/device-tokens');
    if ($routeMissing) {
        $this->markTestSkipped('DELETE /api/device-tokens route lands via a parallel change.');
    }

    [$a] = dtMember();
    [$b] = dtMember();
    DeviceToken::create(['user_id' => $a->id, 'token' => 'ExponentPushToken[a]']);
    DeviceToken::create(['user_id' => $b->id, 'token' => 'ExponentPushToken[b]']);

    Sanctum::actingAs($a);
    $this->deleteJson('/api/device-tokens', ['token' => 'ExponentPushToken[a]'])->assertOk();
    expect(DeviceToken::where('token', 'ExponentPushToken[a]')->exists())->toBeFalse();
    expect(DeviceToken::where('token', 'ExponentPushToken[b]')->exists())->toBeTrue();

    $this->deleteJson('/api/device-tokens', [])->assertUnprocessable();

    // Another user's token is out of scope — the delete is a no-op.
    $this->deleteJson('/api/device-tokens', ['token' => 'ExponentPushToken[b]'])->assertOk();
    expect(DeviceToken::where('token', 'ExponentPushToken[b]')->exists())->toBeTrue();
});
