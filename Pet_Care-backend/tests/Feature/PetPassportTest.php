<?php

use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Facades\URL;
use Laravel\Sanctum\Sanctum;

function passportSetup(): array
{
    $owner = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($owner, ['role' => 'owner']);
    $owner->update(['current_household_id' => $household->id]);
    $pet = Pet::factory()->create(['household_id' => $household->id, 'birthdate' => null, 'birth_year' => 2022]);

    return [$owner, $pet];
}

it('protects passport data from unauthenticated and unrelated users', function () {
    [, $pet] = passportSetup();
    $this->getJson("/api/pets/{$pet->id}/passport")->assertUnauthorized();
    Sanctum::actingAs(User::factory()->create());
    $this->getJson("/api/pets/{$pet->id}/passport")->assertForbidden();
});

it('returns only the requested household passport and a signed download link', function () {
    [$owner, $pet] = passportSetup();
    [, $other] = passportSetup();
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'type' => 'vaccination', 'title' => 'Vaccine entry', 'vaccine_name' => '4-in-1']);
    MedicalRecord::factory()->create(['pet_id' => $other->id, 'title' => 'Other household record']);
    Sanctum::actingAs($owner);
    $response = $this->getJson("/api/pets/{$pet->id}/passport")->assertOk()
        ->assertJsonPath('pet.birth_year', 2022)
        ->assertJsonPath('pet.sterilized', null)
        ->assertJsonPath('owner.name', $owner->name)
        ->assertJsonPath('records.0.vaccine_name', '4-in-1')
        ->assertJsonCount(1, 'records');
    expect($response->json('download_url'))->toContain('signature=');
    expect($response->json('pet'))->not->toHaveKey('birthdate');
    expect($response->json('records.0'))->not->toHaveKeys(['raw_text', 'file_path']);
    $this->getJson("/api/v1/pets/{$pet->id}/passport")->assertOk();
});

it('requires an unexpired untampered signature for passport PDFs', function () {
    [, $pet] = passportSetup();
    [, $other] = passportSetup();
    $this->get("/api/pets/{$pet->id}/passport/download")->assertForbidden();
    $url = URL::temporarySignedRoute('pets.passport.download', now()->addMinute(), ['pet' => $pet->id]);
    $this->get(str_replace("/pets/{$pet->id}/", "/pets/{$other->id}/", $url))->assertForbidden();
    $this->travel(2)->minutes();
    $this->get($url)->assertForbidden();
});

it('renders a private PDF with unknown fields and long record titles', function () {
    [, $pet] = passportSetup();
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'title' => str_repeat('Recorded vaccine ', 10)]);
    $url = URL::temporarySignedRoute('pets.passport.download', now()->addMinutes(10), ['pet' => $pet->id]);
    $response = $this->get($url)->assertOk()->assertHeader('Content-Type', 'application/pdf');
    expect($response->getContent())->toStartWith('%PDF-');
    expect($response->headers->get('Cache-Control'))->toContain('private')->toContain('no-store');
});
