<?php

use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

function gateMember(bool $verified = true): array
{
    $user = $verified ? User::factory()->create() : User::factory()->unverified()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('blocks unverified users from mail-sending and spend routes', function () {
    [$user, $household] = gateMember(verified: false);
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $this->postJson('/api/members', ['email' => 'someone@example.com'])->assertForbidden();
    $this->postJson('/api/households/invite', ['role' => 'helper'])->assertForbidden();
    $this->postJson('/api/households/invite/preview', ['code' => 'PC-AAAAAA'])->assertForbidden();
    $this->postJson("/api/pets/{$pet->id}/records/ocr")->assertForbidden();
    $this->postJson('/api/assistant/messages', ['text' => 'hi'])->assertForbidden();

    // Reads and the email-verify flow itself stay open for unverified users.
    $this->getJson('/api/auth/me')->assertOk();
});

it('lets verified users through the verification gate', function () {
    Notification::fake();
    [$user] = gateMember();
    Sanctum::actingAs($user);

    $this->postJson('/api/households/invite', ['role' => 'helper'])->assertCreated();
});
