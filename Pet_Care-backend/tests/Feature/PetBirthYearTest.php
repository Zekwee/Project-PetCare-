<?php

use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Services\PetHealthRecommender;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo(now()->setDate(2026, 11, 23)->startOfDay());
    $this->birthYearUser = User::factory()->create();
    $this->birthYearHousehold = Household::factory()->create();
    $this->birthYearHousehold->members()->attach($this->birthYearUser, ['role' => 'owner']);
    $this->birthYearUser->update(['current_household_id' => $this->birthYearHousehold->id]);
    Sanctum::actingAs($this->birthYearUser);
});

it('creates a year-only profile without inventing a birthday', function () {
    $id = $this->postJson('/api/pets', ['name' => 'Mochi', 'species' => 'cat', 'birth_year' => '2022'])
        ->assertCreated()->assertJsonPath('data.birth_year', 2022)
        ->assertJsonPath('data.birthdate', null)->assertJsonPath('data.age_label', 'About 4 yrs')
        ->json('data.id');

    $this->assertDatabaseHas('pets', ['id' => $id, 'birth_year' => 2022, 'birthdate' => null]);
    $this->getJson("/api/pets/{$id}")->assertOk()->assertJsonPath('data.birth_year', 2022);
    $this->getJson('/api/v1/pets')->assertOk()->assertJsonPath('data.0.birth_year', 2022);
});

it('rejects invalid and future birth years', function ($year) {
    $this->postJson('/api/pets', ['name' => 'Mochi', 'species' => 'cat', 'birth_year' => $year])
        ->assertUnprocessable()->assertJsonValidationErrors('birth_year');
})->with([1899, 2027, '2022-04-01', 'cat', 2022.5]);

it('retains legacy birthday support and preserves it when its year is unchanged', function () {
    $id = $this->postJson('/api/pets', ['name' => 'Mochi', 'species' => 'cat', 'birthdate' => '2022-05-14'])
        ->assertCreated()->assertJsonPath('data.birth_year', 2022)
        ->assertJsonPath('data.birthdate', '2022-05-14')->json('data.id');

    $this->putJson("/api/pets/{$id}", ['birth_year' => 2022])->assertOk()
        ->assertJsonPath('data.birthdate', '2022-05-14');
    $this->putJson("/api/pets/{$id}", ['name' => 'Mochi Cat'])->assertOk()
        ->assertJsonPath('data.birthdate', '2022-05-14');
    $this->putJson("/api/pets/{$id}", ['birth_year' => 2021])->assertOk()
        ->assertJsonPath('data.birthdate', null)->assertJsonPath('data.birth_year', 2021);
    $this->putJson("/api/pets/{$id}", ['birthdate' => '2020-08-11'])->assertOk()
        ->assertJsonPath('data.birthdate', '2020-08-11')->assertJsonPath('data.birth_year', 2020);
});

it('clears both age fields when the birth year is cleared', function () {
    $pet = Pet::factory()->create(['household_id' => $this->birthYearHousehold->id, 'birthdate' => '2022-05-14']);
    $this->putJson("/api/pets/{$pet->id}", ['birth_year' => null])->assertOk()
        ->assertJsonPath('data.birthdate', null)->assertJsonPath('data.birth_year', null)
        ->assertJsonPath('data.age_label', null);
});

it('does not infer precise puppy months or a missing birth year for year-only profiles', function () {
    $pet = Pet::factory()->create([
        'household_id' => $this->birthYearHousehold->id, 'birthdate' => null,
        'birth_year' => 2026, 'weight' => 4,
    ]);
    expect($pet->ageLabel())->toBe('Under 1 yr (approx.)');
    $recommendations = collect(app(PetHealthRecommender::class)->for($pet, $this->birthYearUser));
    expect($recommendations->pluck('key')->all())->not->toContain('profile_incomplete', 'age_stage');
});

it('rejects ambiguous submissions with both a birthday and a birth year', function () {
    $this->postJson('/api/pets', [
        'name' => 'Mochi', 'species' => 'cat', 'birth_year' => 2021, 'birthdate' => '2022-05-14',
    ])->assertUnprocessable()->assertJsonValidationErrors('birthdate');
});

it('saves optional passport identity fields and preserves unknown sterilization', function () {
    $id = $this->postJson('/api/pets', [
        'name' => 'Mochi', 'species' => 'cat', 'birth_year' => 2022,
        'sex' => 'female', 'color' => 'Gray tabby', 'microchip_number' => 'TEST-001', 'sterilized' => null,
    ])->assertCreated()->assertJsonPath('data.sex', 'female')
        ->assertJsonPath('data.color', 'Gray tabby')->assertJsonPath('data.microchip_number', 'TEST-001')
        ->assertJsonPath('data.sterilized', null)->json('data.id');

    $this->putJson("/api/pets/{$id}", ['sterilized' => false])->assertOk()->assertJsonPath('data.sterilized', false);
    $this->putJson("/api/pets/{$id}", ['sterilized' => true])->assertOk()->assertJsonPath('data.sterilized', true);
    $this->putJson("/api/pets/{$id}", ['sterilized' => null, 'microchip_number' => null])->assertOk()
        ->assertJsonPath('data.sterilized', null)->assertJsonPath('data.microchip_number', null);

    Sanctum::actingAs(User::factory()->create());
    $this->getJson("/api/pets/{$id}")->assertForbidden();
    $this->putJson("/api/pets/{$id}", ['microchip_number' => 'CHANGED'])->assertForbidden();
    $this->assertDatabaseHas('pets', ['id' => $id, 'microchip_number' => null]);
});

it('validates passport fields rather than accepting arbitrary values', function () {
    $this->postJson('/api/pets', [
        'name' => 'Mochi', 'species' => 'cat', 'sex' => 'anything',
        'color' => str_repeat('c', 101), 'microchip_number' => str_repeat('0', 101), 'sterilized' => 'yes',
    ])->assertUnprocessable()->assertJsonValidationErrors(['sex', 'color', 'microchip_number', 'sterilized']);
});
