<?php

use App\Jobs\SendPushNotification;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Notifications\HouseholdInviteCode;
use App\Notifications\PasswordResetCode;
use App\Notifications\VerifyEmailCode;
use App\Services\GoogleTokenVerifier;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

function authMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

function lastInviteCode(): ?string
{
    $code = null;
    Notification::assertSentOnDemand(
        HouseholdInviteCode::class,
        function ($notification) use (&$code) {
            $code = $notification->code;

            return true;
        }
    );

    return $code;
}

it('registers unverified and emails a 6-digit code', function () {
    Notification::fake();

    $this->postJson('/api/auth/register', [
        'name' => 'Coca', 'email' => 'coca@example.com', 'password' => 'secret-pass',
    ])->assertCreated()->assertJsonPath('user.email_verified', false);

    $user = User::where('email', 'coca@example.com')->first();
    expect($user->email_verified_at)->toBeNull();
    Notification::assertSentTo($user, VerifyEmailCode::class);
});

it('shows a clear error when registering with an existing email', function () {
    User::factory()->create(['email' => 'existing@gmail.com']);

    $this->postJson('/api/auth/register', [
        'name' => 'Another User',
        'email' => 'existing@gmail.com',
        'password' => 'secret-pass',
    ])->assertUnprocessable()
        ->assertJsonPath('errors.email.0', 'Unable to create an account with these details. Try signing in or resetting your password.');

    expect(User::where('email', 'existing@gmail.com')->count())->toBe(1);
});

it('verifies the email with the correct code and rejects wrong ones', function () {
    [$user] = authMember();
    Sanctum::actingAs($user);

    Cache::put("email_verify:{$user->id}", Hash::make('123456'));

    $this->postJson('/api/auth/email/verify', ['code' => '999999'])
        ->assertUnprocessable()->assertJsonValidationErrors('code');

    $this->postJson('/api/auth/email/verify', ['code' => '123456'])
        ->assertOk()->assertJsonPath('user.email_verified', true);
    expect($user->refresh()->email_verified_at)->not->toBeNull();
});

it('throttles resends with a cooldown', function () {
    Notification::fake();
    $user = User::factory()->unverified()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    Sanctum::actingAs($user->refresh());

    $this->postJson('/api/auth/email/resend')->assertOk();
    $this->postJson('/api/auth/email/resend')->assertUnprocessable();

    Notification::assertSentToTimes($user, VerifyEmailCode::class, 1);
});

it('signs in with Google and creates a verified account', function () {
    config(['petcare.google.client_ids' => ['web-client-id']]);
    $this->mock(GoogleTokenVerifier::class)->shouldReceive('verify')->with('good-token')->andReturn([
        'sub' => 'google-123', 'email' => 'new@gmail.com', 'email_verified' => true, 'name' => 'Google User',
    ]);

    $this->postJson('/api/auth/google', ['id_token' => 'good-token'])
        ->assertOk()
        ->assertJsonPath('user.email', 'new@gmail.com')
        ->assertJsonPath('user.email_verified', true)
        ->assertJsonStructure(['token', 'household' => ['id']]);

    expect(User::where('google_id', 'google-123')->exists())->toBeTrue();
});

it('links Google to an existing account with the same email', function () {
    config(['petcare.google.client_ids' => ['web-client-id']]);
    [$user] = authMember();
    $this->mock(GoogleTokenVerifier::class)->shouldReceive('verify')->andReturn([
        'sub' => 'google-456', 'email' => $user->email, 'email_verified' => true, 'name' => 'Same User',
    ]);

    $this->postJson('/api/auth/google', ['id_token' => 'any'])
        ->assertOk()->assertJsonPath('user.id', $user->id);

    $user->refresh();
    expect($user->google_id)->toBe('google-456');
    expect($user->email_verified_at)->not->toBeNull();
});

it('rejects Google sign-in when the token is invalid or unconfigured', function () {
    config(['petcare.google.client_ids' => []]);
    $this->postJson('/api/auth/google', ['id_token' => 'x'])
        ->assertUnprocessable()->assertJsonValidationErrors('id_token');

    config(['petcare.google.client_ids' => ['web-client-id']]);
    $this->mock(GoogleTokenVerifier::class)->shouldReceive('verify')->andReturn(null);
    $this->postJson('/api/auth/google', ['id_token' => 'x'])
        ->assertUnprocessable()->assertJsonValidationErrors('id_token');
});

it('emails an invite code instead of instantly adding a member', function () {
    Notification::fake();
    [$owner, $household] = authMember();
    $invitee = User::factory()->create();
    Sanctum::actingAs($owner);

    $this->postJson('/api/members', ['email' => $invitee->email])
        ->assertCreated()->assertJson(['invited' => true, 'email' => $invitee->email]);

    expect($household->hasMember($invitee))->toBeFalse();
    Notification::assertSentOnDemand(HouseholdInviteCode::class);
});

it('lets the invited email accept and land on the shared household', function () {
    Notification::fake();
    [$owner, $household] = authMember();
    [$invitee, $ownHousehold] = authMember('caregiver');
    Sanctum::actingAs($owner);

    $this->postJson('/api/members', ['email' => $invitee->email])->assertCreated();
    $code = lastInviteCode();
    expect($code)->toStartWith('PC-');

    Sanctum::actingAs($invitee);
    $this->postJson('/api/households/invite/accept', ['code' => $code])
        ->assertOk()->assertJsonPath('household.id', $household->id);

    expect($household->hasMember($invitee))->toBeTrue();
    expect($invitee->refresh()->current_household_id)->toBe($household->id);
});

it('rejects an email invite accepted by a different account', function () {
    Notification::fake();
    [$owner] = authMember();
    [$other] = authMember();
    Sanctum::actingAs($owner);
    $this->postJson('/api/members', ['email' => 'target@example.com'])->assertCreated();
    $code = lastInviteCode();

    Sanctum::actingAs($other);
    $this->postJson('/api/households/invite/accept', ['code' => $code])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
});

it('still allows QR invites without an email to be accepted by anyone', function () {
    [$owner, $household] = authMember();
    [$joiner] = authMember();
    Sanctum::actingAs($owner);

    $code = $this->postJson('/api/households/invite', ['role' => 'helper'])
        ->assertCreated()->json('code');

    Sanctum::actingAs($joiner);
    $this->postJson('/api/households/invite/accept', ['code' => $code])
        ->assertOk()->assertJsonPath('household.id', $household->id);
});

it('consumes every invite on accept — email and QR codes are single-use', function () {
    Notification::fake();
    [$owner, $household] = authMember();
    [$invitee] = authMember('caregiver');
    [$invitee2] = authMember('caregiver');
    [$joiner1] = authMember('helper');
    [$joiner2] = authMember('helper');
    Sanctum::actingAs($owner);

    $this->postJson('/api/members', ['email' => $invitee->email])->assertCreated();
    $emailCode = lastInviteCode();
    $qrCode = $this->postJson('/api/households/invite', ['role' => 'helper'])
        ->assertCreated()->json('code');

    Sanctum::actingAs($invitee);
    $this->postJson('/api/households/invite/accept', ['code' => $emailCode])->assertOk();
    $this->postJson('/api/households/invite/accept', ['code' => $emailCode])
        ->assertUnprocessable()->assertJsonValidationErrors('code');

    Sanctum::actingAs($invitee2);
    $this->postJson('/api/households/invite/accept', ['code' => $emailCode])
        ->assertUnprocessable()->assertJsonValidationErrors('code');

    Sanctum::actingAs($joiner1);
    $this->postJson('/api/households/invite/accept', ['code' => $qrCode])->assertOk();
    Sanctum::actingAs($joiner2);
    $this->postJson('/api/households/invite/accept', ['code' => $qrCode])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
});

it('pushes an invite notification to registered members only', function () {
    Notification::fake();
    Bus::fake();
    [$owner, $household] = authMember();
    [$invitee] = authMember('caregiver');
    Sanctum::actingAs($owner);

    $this->postJson('/api/members', ['email' => $invitee->email])->assertCreated();

    Bus::assertDispatchedTimes(SendPushNotification::class, 1);
    Bus::assertDispatched(SendPushNotification::class, fn ($job) => $job->userId === $invitee->id
        && ($job->data['kind'] ?? null) === 'household_invite'
        && ($job->data['household_id'] ?? null) === $household->id);

    $this->postJson('/api/members', ['email' => 'nobody@example.com'])->assertCreated();
    Bus::assertDispatchedTimes(SendPushNotification::class, 1);
});

it('shows the invite in-app until it is accepted', function () {
    Notification::fake();
    Http::fake(['*' => Http::response(['data' => []])]);
    [$owner, $household] = authMember();
    [$invitee] = authMember('caregiver');
    Sanctum::actingAs($owner);

    $this->postJson('/api/members', ['email' => $invitee->email])->assertCreated();
    $code = lastInviteCode();

    Sanctum::actingAs($invitee);
    $listed = $this->getJson('/api/notifications')->assertOk()->json();
    expect($listed['data'])->toHaveCount(1)
        ->and($listed['data'][0]['data']['kind'])->toBe('household_invite')
        ->and($listed['unread'])->toBe(1);

    $this->postJson('/api/households/invite/accept', ['code' => $code])->assertOk();

    $after = $this->getJson('/api/notifications')->assertOk()->json();
    expect(collect($after['data'])->pluck('data.kind')->all())
        ->not->toContain('household_invite');
});

it('confirms to the inviter when an email invite is accepted', function () {
    Notification::fake();
    Http::fake(['*' => Http::response(['data' => []])]);
    [$owner, $household] = authMember();
    [$invitee] = authMember('caregiver');
    Sanctum::actingAs($owner);

    $this->postJson('/api/members', ['email' => $invitee->email])->assertCreated();
    $code = lastInviteCode();

    Sanctum::actingAs($invitee);
    $this->postJson('/api/households/invite/accept', ['code' => $code])->assertOk();

    Sanctum::actingAs($owner);
    $listed = $this->getJson('/api/notifications')->assertOk()->json();
    $joined = collect($listed['data'])->firstWhere('data.kind', 'household_joined');
    expect($joined)->not->toBeNull()
        ->and($joined['title'])->toContain("{$invitee->name} joined")
        ->and($joined['body'])->toContain('accepted your email invite')
        ->and($joined['data']['household_id'])->toBe($household->id);
});

it('emails a reset code without leaking whether the email exists', function () {
    Notification::fake();
    $user = User::factory()->create();

    $generic = ['message' => 'If that email is registered, a reset code is on its way.'];
    $this->postJson('/api/auth/password/forgot', ['email' => $user->email])->assertOk()->assertJson($generic);
    $this->postJson('/api/auth/password/forgot', ['email' => 'ghost@example.com'])->assertOk()->assertJson($generic);
    $this->postJson('/api/auth/password/forgot', [])->assertUnprocessable();

    Notification::assertSentTimes(PasswordResetCode::class, 1);
    Notification::assertSentTo($user, PasswordResetCode::class);
});

it('resets the password with the emailed code and revokes old tokens', function () {
    Notification::fake();
    [$user] = authMember();
    $oldToken = $user->createToken('mobile')->plainTextToken;

    $this->postJson('/api/auth/password/forgot', ['email' => $user->email])->assertOk();
    $code = null;
    Notification::assertSentTo($user, PasswordResetCode::class, function ($n) use (&$code) {
        $code = $n->code;

        return true;
    });

    $this->postJson('/api/auth/password/reset', [
        'email' => $user->email, 'code' => '000000',
        'password' => 'new-password-123', 'password_confirmation' => 'new-password-123',
    ])->assertUnprocessable()->assertJsonValidationErrors('code');

    $this->postJson('/api/auth/password/reset', [
        'email' => $user->email, 'code' => $code,
        'password' => 'new-password-123', 'password_confirmation' => 'new-password-123',
    ])->assertOk();

    expect(Hash::check('new-password-123', $user->refresh()->password))->toBeTrue()
        ->and($user->tokens()->count())->toBe(0);

    $this->withToken($oldToken)->getJson('/api/auth/me')->assertUnauthorized();
    $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'new-password-123'])->assertOk();
});

it('invalidates a reset code after five failed attempts', function () {
    Notification::fake();
    [$user] = authMember();

    $this->postJson('/api/auth/password/forgot', ['email' => $user->email])->assertOk();
    $code = null;
    Notification::assertSentTo($user, PasswordResetCode::class, function ($n) use (&$code) {
        $code = $n->code;

        return true;
    });

    foreach (range(1, 5) as $i) {
        $this->postJson('/api/auth/password/reset', [
            'email' => $user->email, 'code' => '000000',
            'password' => 'new-password-123', 'password_confirmation' => 'new-password-123',
        ])->assertUnprocessable();
    }

    $this->postJson('/api/auth/password/reset', [
        'email' => $user->email, 'code' => $code,
        'password' => 'new-password-123', 'password_confirmation' => 'new-password-123',
    ])->assertUnprocessable()->assertJsonValidationErrors('code');
});

it('invalidates an email verification code after five failed attempts', function () {
    Notification::fake();
    $this->postJson('/api/auth/register', [
        'name' => 'New User', 'email' => 'lockout@example.com',
        'password' => 'password123', 'password_confirmation' => 'password123',
    ])->assertCreated();

    $code = null;
    Notification::assertSentTo(
        User::where('email', 'lockout@example.com')->firstOrFail(),
        \App\Notifications\VerifyEmailCode::class,
        function ($n) use (&$code) {
            $code = $n->code;

            return true;
        }
    );

    $user = User::where('email', 'lockout@example.com')->firstOrFail();
    $token = $user->createToken('mobile')->plainTextToken;

    foreach (range(1, 5) as $i) {
        $this->withToken($token)->postJson('/api/auth/email/verify', ['code' => '000000'])->assertUnprocessable();
    }

    $this->withToken($token)->postJson('/api/auth/email/verify', ['code' => $code])->assertUnprocessable();
    expect($user->refresh()->email_verified_at)->toBeNull();
});

it('deletes a sole-owner account along with its household and pets', function () {
    [$user, $household] = authMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $this->deleteJson('/api/auth/me', ['password' => 'wrong-password'])
        ->assertUnprocessable()->assertJsonValidationErrors('password');
    expect(User::find($user->id))->not->toBeNull();

    $this->deleteJson('/api/auth/me', ['password' => 'password'])->assertOk();
    expect(User::find($user->id))->toBeNull()
        ->and(Household::find($household->id))->toBeNull()
        ->and(Pet::find($pet->id))->toBeNull()
        ->and($user->tokens()->count())->toBe(0);
});

it('keeps a shared household and promotes another member on account deletion', function () {
    [$user, $household] = authMember();
    [$member] = authMember('caregiver');
    $household->members()->attach($member->id, ['role' => 'caregiver']);
    Sanctum::actingAs($user);

    $this->deleteJson('/api/auth/me', ['password' => 'password'])->assertOk();

    $household->refresh();
    expect($household->hasMember($member))->toBeTrue()
        ->and($household->members()->whereKey($member->id)->first()->pivot->role)->toBe('owner')
        ->and($household->hasMember($user))->toBeFalse();
});

it('lets a Google-only account delete with a DELETE confirmation', function () {
    $user = User::factory()->create(['password' => null, 'google_id' => 'google-xyz']);
    Sanctum::actingAs($user);

    $this->deleteJson('/api/auth/me', ['confirmation' => 'nope'])
        ->assertUnprocessable()->assertJsonValidationErrors('confirmation');
    $this->deleteJson('/api/auth/me', ['confirmation' => 'DELETE'])->assertOk();

    expect(User::find($user->id))->toBeNull();
});
