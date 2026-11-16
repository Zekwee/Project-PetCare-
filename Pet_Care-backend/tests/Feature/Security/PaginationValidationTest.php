<?php

use App\Models\Household;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

it('rejects invalid pagination before querying lists', function (string $endpoint, mixed $size) {
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    Sanctum::actingAs($user);

    $this->getJson('/api/'.$endpoint.'?per_page='.$size)->assertUnprocessable()->assertJsonValidationErrors('per_page');
    $this->getJson('/api/'.$endpoint.'?page=0')->assertUnprocessable()->assertJsonValidationErrors('page');
})->with([
    ['pets', 0], ['pets', -1], ['pets', 'abc'], ['pets', 101],
    ['tasks', 0], ['tasks', -1], ['tasks', 'abc'], ['tasks', 251],
]);
