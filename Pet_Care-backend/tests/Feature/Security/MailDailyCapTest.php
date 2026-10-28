<?php

use App\Models\Household;
use App\Models\User;
use App\Notifications\PasswordResetCode;
use App\Notifications\VerifyEmailCode;
use App\Services\EmailVerificationService;
use App\Services\PasswordResetService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;

function capMember(bool $unverified = false): User
{
    $user = $unverified ? User::factory()->unverified()->create() : User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);

    return $user->refresh();
}

it('caps password reset emails at five per recipient per day', function () {
    Notification::fake();
    $user = capMember();
    $resets = app(PasswordResetService::class);

    foreach (range(1, 5) as $i) {
        Cache::forget("pw_reset_cooldown:{$user->id}");
        $resets->send($user);
    }
    Notification::assertSentToTimes($user, PasswordResetCode::class, 5);

    Cache::forget("pw_reset_cooldown:{$user->id}");
    expect(fn () => $resets->send($user))->toThrow(ValidationException::class);
    Notification::assertSentToTimes($user, PasswordResetCode::class, 5);
});

it('keeps the forgot-password response generic past the cap', function () {
    Notification::fake();
    $user = capMember();
    $generic = ['message' => 'If that email is registered, a reset code is on its way.'];

    foreach (range(1, 6) as $i) {
        Cache::forget("pw_reset_cooldown:{$user->id}");
        $this->postJson('/api/auth/password/forgot', ['email' => $user->email])
            ->assertOk()->assertJson($generic);
    }

    Notification::assertSentToTimes($user, PasswordResetCode::class, 5);
});

it('caps verification resends at five per day with a throttled response', function () {
    Notification::fake();
    $user = capMember(unverified: true);
    Sanctum::actingAs($user);

    foreach (range(1, 5) as $i) {
        Cache::forget("email_verify_cooldown:{$user->id}");
        $this->postJson('/api/auth/email/resend')->assertOk();
    }

    Cache::forget("email_verify_cooldown:{$user->id}");
    $this->postJson('/api/auth/email/resend')->assertUnprocessable();

    Notification::assertSentToTimes($user, VerifyEmailCode::class, 5);
});

it('clears the daily counter when a reset code is verified', function () {
    Notification::fake();
    $user = capMember();
    $resets = app(PasswordResetService::class);

    foreach (range(1, 5) as $i) {
        Cache::forget("pw_reset_cooldown:{$user->id}");
        $resets->send($user);
    }

    Cache::put("pw_reset:{$user->id}", Hash::make('123456'), now()->addMinutes(15));
    $resets->verify($user, '123456');

    Cache::forget("pw_reset_cooldown:{$user->id}");
    $resets->send($user);
    Notification::assertSentToTimes($user, PasswordResetCode::class, 6);
});

it('clears the daily counter when a verification code is verified', function () {
    Notification::fake();
    $user = capMember(unverified: true);
    $verification = app(EmailVerificationService::class);

    foreach (range(1, 5) as $i) {
        Cache::forget("email_verify_cooldown:{$user->id}");
        $verification->send($user);
    }

    Cache::put("email_verify:{$user->id}", Hash::make('654321'), now()->addMinutes(15));
    $verification->verify($user, '654321');

    Cache::forget("email_verify_cooldown:{$user->id}");
    $verification->send($user);
    Notification::assertSentToTimes($user, VerifyEmailCode::class, 6);
});
