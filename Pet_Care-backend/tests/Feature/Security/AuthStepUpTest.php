<?php

use App\Models\Household;
use App\Models\User;
use App\Notifications\VerifyEmailCode;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

function stepUpMember(): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('requires current_password to change the account email', function () {
    Notification::fake();
    [$user] = stepUpMember();
    Sanctum::actingAs($user);

    $this->putJson('/api/auth/me', ['email' => 'attacker@example.com'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('current_password');

    expect($user->refresh()->email)->not->toBe('attacker@example.com');
});

it('rejects an email change when current_password is wrong', function () {
    Notification::fake();
    [$user] = stepUpMember();
    Sanctum::actingAs($user);

    $this->putJson('/api/auth/me', [
        'email' => 'attacker@example.com',
        'current_password' => 'not-the-password',
    ])->assertUnprocessable()->assertJsonValidationErrors('current_password');

    expect($user->refresh()->email)->not->toBe('attacker@example.com');
});

it('parks a new email as pending with the correct current_password and sends the code there', function () {
    Notification::fake();
    [$user] = stepUpMember();
    $oldEmail = $user->email;
    Sanctum::actingAs($user);

    $this->putJson('/api/auth/me', [
        'email' => 'new-addr@example.com',
        'current_password' => 'password',
    ])->assertOk()->assertJsonPath('user.email', $oldEmail)
        ->assertJsonPath('user.pending_email', 'new-addr@example.com')
        ->assertJsonPath('user.email_verified', true);

    // The old email stays verified; the code goes to the NEW address on demand.
    expect($user->refresh()->email_verified_at)->not->toBeNull();
    Notification::assertSentOnDemand(VerifyEmailCode::class, fn ($notification, $channels, $notifiable) =>
        ($notifiable->routes['mail'] ?? null) === 'new-addr@example.com');
});

it('still allows profile-only updates without current_password', function () {
    [$user] = stepUpMember();
    Sanctum::actingAs($user);

    $this->putJson('/api/auth/me', ['name' => 'Renamed'])
        ->assertOk()->assertJsonPath('user.name', 'Renamed');
});

it('rejects a password change with the wrong current_password and keeps sessions', function () {
    [$user] = stepUpMember();
    $token = $user->createToken('phone')->plainTextToken;

    $this->withToken($token)->putJson('/api/auth/me', [
        'password' => 'new-secret-123',
        'current_password' => 'wrong',
    ])->assertUnprocessable()->assertJsonValidationErrors('current_password');

    $this->withToken($token)->getJson('/api/auth/me')->assertOk();
});

it('revokes other tokens after a password change but keeps the current one', function () {
    [$user] = stepUpMember();
    $tokenA = $user->createToken('phone')->plainTextToken;
    $tokenB = $user->createToken('tablet')->plainTextToken;

    $this->withToken($tokenA)->putJson('/api/auth/me', [
        'password' => 'new-secret-123',
        'current_password' => 'password',
    ])->assertOk();

    // The resolved guard caches the user across requests in tests — reset it so
    // the next bearer token is actually re-checked against the database.
    Auth::forgetGuards();
    $this->withToken($tokenB)->getJson('/api/auth/me')->assertUnauthorized();
    Auth::forgetGuards();
    $this->withToken($tokenA)->getJson('/api/auth/me')->assertOk();
    expect($user->tokens()->count())->toBe(1);
});
