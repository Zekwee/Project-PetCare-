<?php

use App\Models\User;
use App\Services\GoogleTokenVerifier;

it('evicts squatter state when Google links an unverified account', function () {
    config(['petcare.google.client_ids' => ['web-client-id']]);
    $user = User::factory()->unverified()->create();
    $squatToken = $user->createToken('squat')->plainTextToken;

    $this->mock(GoogleTokenVerifier::class)->shouldReceive('verify')->andReturn([
        'sub' => 'google-victim', 'email' => $user->email, 'email_verified' => true, 'name' => 'Victim',
    ]);

    $this->postJson('/api/auth/google', ['id_token' => 'good-token'])
        ->assertOk()
        ->assertJsonPath('user.id', $user->id)
        ->assertJsonPath('user.email_verified', true)
        ->assertJsonStructure(['token']);

    $user->refresh();
    expect($user->google_id)->toBe('google-victim')
        ->and($user->password)->toBeNull();

    $this->withToken($squatToken)->getJson('/api/auth/me')->assertUnauthorized();
    $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'password'])
        ->assertUnprocessable();
});

it('keeps the password and sessions when Google links a verified account', function () {
    config(['petcare.google.client_ids' => ['web-client-id']]);
    $user = User::factory()->create();
    $existingToken = $user->createToken('phone')->plainTextToken;

    $this->mock(GoogleTokenVerifier::class)->shouldReceive('verify')->andReturn([
        'sub' => 'google-ok', 'email' => $user->email, 'email_verified' => true, 'name' => 'Same User',
    ]);

    $this->postJson('/api/auth/google', ['id_token' => 'any'])->assertOk();

    expect($user->refresh()->password)->not->toBeNull();
    $this->withToken($existingToken)->getJson('/api/auth/me')->assertOk();
});
