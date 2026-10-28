<?php

use App\Models\Household;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

function mrMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('does not leak account metadata in the household member list', function () {
    [$owner, $household] = mrMember();
    [$helper] = mrMember('helper');
    $household->members()->attach($helper->id, ['role' => 'helper']);
    Sanctum::actingAs($owner);

    $members = $this->getJson('/api/members')->assertOk()->json('data');
    expect($members)->toHaveCount(2);

    foreach ($members as $m) {
        expect($m)->toHaveKeys(['id', 'name', 'avatar', 'avatar_photo_url', 'role'])
            ->not->toHaveKeys([
                'email', 'email_verified', 'has_password',
                'current_household_id', 'timezone', 'cover_photo_url',
            ]);
    }

    expect(collect($members)->firstWhere('id', $helper->id)['role'])->toBe('helper');
});

it('applies the reduced member shape to the lowest-privilege role too', function () {
    [$helperOwner, $household] = mrMember('helper');
    Sanctum::actingAs($helperOwner);

    $members = $this->getJson('/api/members')->assertOk()->json('data');
    expect(collect($members)->flatMap(fn ($m) => array_keys($m))->unique()->all())
        ->not->toContain('email', 'has_password', 'email_verified', 'current_household_id', 'timezone');
});
