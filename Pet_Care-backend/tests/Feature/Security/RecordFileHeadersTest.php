<?php

use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

function rfMember(): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('mints short-lived file urls and streams files with no-store caching', function () {
    Storage::fake('local');
    [$user, $household] = rfMember();
    Sanctum::actingAs($user);

    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Storage::disk()->put("records/{$pet->id}/scan.jpg", 'img-bytes');
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'file_path' => "records/{$pet->id}/scan.jpg"]);

    $index = $this->getJson("/api/pets/{$pet->id}/records")->assertOk();
    $url = $index->json('data.0.file_url');
    expect($url)->not->toBeNull();

    // Bearer URLs now live ~10 minutes instead of 30.
    parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
    $expires = (int) ($query['expires'] ?? 0);
    expect($expires)->toBeGreaterThan(time() + 400)
        ->toBeLessThanOrEqual(time() + 610);

    // The file response must not be cached/shared by intermediaries.
    $cacheControl = $this->get($url)->assertOk()->headers->get('Cache-Control');
    expect($cacheControl)->toContain('no-store');
});
