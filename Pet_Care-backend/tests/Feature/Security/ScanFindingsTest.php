<?php

use App\Models\DeviceToken;
use App\Models\Household;
use App\Models\User;
use App\Notifications\PasswordResetCode;
use App\Notifications\VerifyEmailCode;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

function sfMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

// #1 — a changed email must stay pending until the new address is verified.
it('keeps the old email until the new one is verified', function () {
    Notification::fake();
    [$user] = sfMember();
    Sanctum::actingAs($user);
    $oldEmail = $user->email;

    $this->putJson('/api/auth/me', [
        'email' => 'new@example.com',
        'current_password' => 'password',
    ])->assertOk();

    expect($user->refresh()->email)->toBe($oldEmail);

    // The code must go to the NEW address via an on-demand notification.
    $code = null;
    Notification::assertSentOnDemand(VerifyEmailCode::class, function ($notification, $channels, $notifiable) use (&$code) {
        $code = $notification->code;

        return ($notifiable->routes['mail'] ?? null) === 'new@example.com';
    });
    expect($code)->not->toBeNull();

    $this->postJson('/api/auth/email/verify', ['code' => '000000'])->assertUnprocessable();
    expect($user->refresh()->email)->toBe($oldEmail);

    $this->postJson('/api/auth/email/verify', ['code' => $code])->assertOk();
    expect($user->refresh()->email)->toBe('new@example.com');
});

// #2 — the per-account failure budget survives newly issued codes and rejects
// even a correct code once it is spent. Tested at service level so the
// per-minute route throttle (a separate defense) does not answer first.
it('locks out password reset after 10 failed attempts across fresh codes', function () {
    Notification::fake();
    [$user] = sfMember();
    $resets = app(\App\Services\PasswordResetService::class);

    $latestCode = null;
    $issueCode = function () use ($user, $resets, &$latestCode) {
        Cache::forget("pw_reset_cooldown:{$user->id}");
        $resets->send($user);
        Notification::assertSentTo($user, PasswordResetCode::class, function ($n) use (&$latestCode) {
            $latestCode = $n->code;

            return true;
        });
    };
    $badAttempt = function () use ($user, $resets) {
        try {
            $resets->verify($user, '000000');
            $this->fail('Expected a ValidationException for a wrong code.');
        } catch (\Illuminate\Validation\ValidationException) {
            expect(true)->toBeTrue();
        }
    };

    // 10 failed attempts spread over several freshly issued codes.
    $issueCode();
    $badAttempt();
    $badAttempt();
    $badAttempt();
    $badAttempt(); // budget 4 — per-code counter at 4
    $issueCode();
    $badAttempt(); // budget 5 — per-code counter hits 5, code burned
    $issueCode();
    $badAttempt();
    $badAttempt();
    $badAttempt();
    $badAttempt(); // budget 9 — per-code counter at 4
    $issueCode();
    $badAttempt(); // budget 10 — per-code counter hits 5, code burned

    // The 11th attempt is rejected even with the correct code.
    $issueCode();
    try {
        $resets->verify($user, $latestCode);
        $this->fail('Expected a ValidationException — the failure budget must reject even a correct code.');
    } catch (\Illuminate\Validation\ValidationException) {
        expect(true)->toBeTrue();
    }
});

// #3 — a QR invite dies after one successful accept.
it('makes QR invites single-use', function () {
    [$owner, $household] = sfMember();
    Sanctum::actingAs($owner);
    $code = $this->postJson('/api/households/invite', ['role' => 'caregiver'])
        ->assertCreated()->json('code');

    [$first] = sfMember('helper');
    Sanctum::actingAs($first);
    $this->postJson('/api/households/invite/accept', ['code' => $code])->assertOk();

    [$second] = sfMember('helper');
    Sanctum::actingAs($second);
    $this->postJson('/api/households/invite/accept', ['code' => $code])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
    expect($household->hasMember($second->refresh()))->toBeFalse();
});

// #3 — a removed member cannot walk back in with a code they already used.
it('blocks re-entry after removal even with the consumed code', function () {
    [$owner, $household] = sfMember();
    Sanctum::actingAs($owner);
    $code = $this->postJson('/api/households/invite', ['role' => 'caregiver'])
        ->assertCreated()->json('code');

    [$member] = sfMember('caregiver');
    Sanctum::actingAs($member);
    $this->postJson('/api/households/invite/accept', ['code' => $code])->assertOk();

    Sanctum::actingAs($owner);
    $this->deleteJson("/api/members/{$member->id}")->assertOk();

    Sanctum::actingAs($member);
    $this->postJson('/api/households/invite/accept', ['code' => $code])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
    expect($household->hasMember($member->refresh()))->toBeFalse();
});

// #4 — rotating/spoofed X-Forwarded-For cannot reopen the login throttle bucket.
it('still throttles logins keyed by email despite spoofed forwarded IPs', function () {
    $user = User::factory()->create();

    for ($i = 0; $i < 10; $i++) {
        $this->withHeaders(['X-Forwarded-For' => "10.20.30.{$i}"])
            ->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'wrong-password']);
    }

    $this->withHeaders(['X-Forwarded-For' => '10.20.30.99'])
        ->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'wrong-password'])
        ->assertStatus(429);
});

// #5 — sign-out drops the caller's push bindings.
it('deletes the caller device tokens on logout', function () {
    [$user] = sfMember();
    DeviceToken::create(['user_id' => $user->id, 'token' => 'ExponentPushToken[logout]', 'platform' => 'android']);
    Sanctum::actingAs($user);

    $this->postJson('/api/auth/logout')->assertOk();
    expect(DeviceToken::count())->toBe(0);
});

it('deletes device tokens on account deletion', function () {
    [$user] = sfMember();
    DeviceToken::create(['user_id' => $user->id, 'token' => 'ExponentPushToken[del]', 'platform' => 'android']);
    Sanctum::actingAs($user);

    $this->deleteJson('/api/auth/me', ['password' => 'password'])->assertOk();
    expect(DeviceToken::count())->toBe(0);
});
