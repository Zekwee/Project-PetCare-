<?php

use App\Models\Household;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

function throttleMember(): User
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);

    return $user->refresh();
}

it('throttles login per email even when X-Forwarded-For rotates', function () {
    $user = User::factory()->create();

    foreach (range(1, 5) as $i) {
        $this->withHeaders(['X-Forwarded-For' => "203.0.113.$i"])
            ->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'wrong-pass'])
            ->assertUnprocessable();
    }

    $this->withHeaders(['X-Forwarded-For' => '203.0.113.250'])
        ->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'wrong-pass'])
        ->assertTooManyRequests();

    // A different email from an already-used "IP" still gets through â€” the
    // bucket is keyed on the email, not the spoofable client IP.
    $this->withHeaders(['X-Forwarded-For' => '203.0.113.1'])
        ->postJson('/api/auth/login', ['email' => 'someone-else@example.com', 'password' => 'x'])
        ->assertUnprocessable();
});

it('throttles profile updates at 30 per minute', function () {
    $user = throttleMember();
    Sanctum::actingAs($user);

    foreach (range(1, 30) as $i) {
        $this->putJson('/api/auth/me', ['name' => "Name {$i}"])->assertOk();
    }
    $this->putJson('/api/auth/me', ['name' => 'Overflow'])->assertTooManyRequests();
});

it('throttles pet creation at 30 per minute', function () {
    $user = throttleMember();
    Sanctum::actingAs($user);

    foreach (range(1, 30) as $i) {
        $this->postJson('/api/pets', ['name' => "Pet {$i}", 'species' => 'dog'])->assertCreated();
    }
    $this->postJson('/api/pets', ['name' => 'Overflow', 'species' => 'dog'])->assertTooManyRequests();
});

it('throttles device token registration at 10 per minute', function () {
    $user = throttleMember();
    Sanctum::actingAs($user);

    foreach (range(1, 10) as $i) {
        $this->postJson('/api/device-tokens', [
            'token' => "ExponentPushToken[t{$i}]", 'platform' => 'android',
        ])->assertCreated();
    }
    $this->postJson('/api/device-tokens', [
        'token' => 'ExponentPushToken[t11]', 'platform' => 'android',
    ])->assertTooManyRequests();
});


it('throttles Google sign-in even when a caller changes an unused email field', function () {
    config(['petcare.google.client_ids' => []]);
    foreach (range(1, 10) as $i) {
        $this->postJson('/api/auth/google', ['id_token' => 'invalid', 'email' => "user{$i}@example.com"])->assertUnprocessable();
    }
    $this->postJson('/api/auth/google', ['id_token' => 'invalid', 'email' => 'another@example.com'])->assertTooManyRequests()->assertHeader('Retry-After');
});
