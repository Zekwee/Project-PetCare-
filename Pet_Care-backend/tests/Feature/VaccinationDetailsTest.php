<?php

use App\Jobs\SendPushNotification;
use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

function vaccinationHousehold(array $preferences = [], string $timezone = 'Asia/Manila'): array
{
    $user = User::factory()->create(['timezone' => $timezone]);
    $user->notificationPreference()->create(['feeding' => false] + $preferences);
    $household = Household::factory()->create();
    $household->members()->attach($user, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    $pet = Pet::factory()->create(['household_id' => $household->id]);

    return [$user, $pet];
}

beforeEach(fn () => Cache::flush());

it('saves a vaccine combination and allows correction without changing the record identity', function () {
    [$user, $pet] = vaccinationHousehold();
    $this->actingAs($user, 'sanctum');
    $created = $this->postJson("/api/pets/{$pet->id}/records", [
        'type' => 'vaccination', 'title' => 'Clinic vaccination card', 'vaccine_name' => '3-in-1',
        'date' => '2026-11-01', 'next_due_date' => '2026-12-01',
    ])->assertCreated()->assertJsonPath('data.vaccine_name', '3-in-1');
    $id = $created->json('data.id');
    $this->patchJson("/api/records/{$id}", ['vaccine_name' => '4-in-1'])
        ->assertOk()->assertJsonPath('data.id', $id)->assertJsonPath('data.vaccine_name', '4-in-1');
    $this->patchJson("/api/records/{$id}", ['vaccine_name' => str_repeat('x', 151)])
        ->assertUnprocessable()->assertJsonValidationErrors('vaccine_name');
    $this->patchJson("/api/records/{$id}", ['vaccine_name' => null])
        ->assertOk()->assertJsonPath('data.vaccine_name', null);
});

it('queues the one-week vaccine reminder once for the recorded due date', function () {
    Bus::fake();
    $this->travelTo(Carbon::parse('2026-11-23 10:00:00', 'Asia/Manila'));
    [$user, $pet] = vaccinationHousehold();
    $record = MedicalRecord::factory()->create([
        'pet_id' => $pet->id, 'vaccine_name' => '4-in-1', 'next_due_date' => '2026-11-30',
    ]);
    $this->artisan('petcare:send-reminders')->assertSuccessful();
    $this->artisan('petcare:send-reminders')->assertSuccessful();

    Bus::assertDispatchedTimes(SendPushNotification::class, 1);
    Bus::assertDispatched(SendPushNotification::class, fn ($job) => $job->userId === $user->id
        && $job->title === 'Vaccination due in one week'
        && str_contains($job->body, '4-in-1') && $job->data['record_id'] === $record->id);

    $this->travel(1)->days();
    $this->artisan('petcare:send-reminders')->assertSuccessful();
    Bus::assertDispatchedTimes(SendPushNotification::class, 1);
});

it('uses the recipient calendar date and preserves reminders nearer the due date', function () {
    Bus::fake();
    $this->travelTo(Carbon::parse('2026-11-23 17:30:00', 'UTC'));
    [, $pet] = vaccinationHousehold(); // November 24 in Manila.
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'next_due_date' => '2026-12-01']);
    $this->artisan('petcare:send-reminders')->assertSuccessful();
    Bus::assertDispatchedTimes(SendPushNotification::class, 1);

    $this->travel(4)->days();
    $this->artisan('petcare:send-reminders')->assertSuccessful();
    Bus::assertDispatchedTimes(SendPushNotification::class, 2);
    Bus::assertDispatched(SendPushNotification::class, fn ($job) => $job->title === 'Care coming up');
});

it('honors the vaccination toggle and does not apply one-week reminders to other documents', function () {
    Bus::fake();
    $this->travelTo(Carbon::parse('2026-11-23 10:00:00', 'Asia/Manila'));
    [$user, $pet] = vaccinationHousehold(['vaccination' => false]);
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'next_due_date' => '2026-11-30']);
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'next_due_date' => '2026-11-25']);
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'type' => 'document', 'next_due_date' => '2026-11-30']);
    $this->artisan('petcare:send-reminders')->assertSuccessful();
    Bus::assertNotDispatched(SendPushNotification::class);
    $this->actingAs($user, 'sanctum')->putJson('/api/notification-preferences', ['vaccination' => true])
        ->assertOk()->assertJsonPath('vaccination', true);
    $this->artisan('petcare:send-reminders')->assertSuccessful();
    Bus::assertDispatchedTimes(SendPushNotification::class, 2);
});

it('can remind again for a corrected due date without repeating the old date', function () {
    Bus::fake();
    $this->travelTo(Carbon::parse('2026-11-23 10:00:00', 'Asia/Manila'));
    [, $pet] = vaccinationHousehold();
    $record = MedicalRecord::factory()->create(['pet_id' => $pet->id, 'next_due_date' => '2026-11-30']);
    $this->artisan('petcare:send-reminders');
    $record->update(['next_due_date' => '2026-12-01']);
    $this->travel(1)->days();
    $this->artisan('petcare:send-reminders');
    Bus::assertDispatchedTimes(SendPushNotification::class, 2);
});

it('suggests only an explicit unambiguous vaccine combination from OCR', function (string $text, ?string $expected) {
    [$user, $pet] = vaccinationHousehold();
    config(['petcare.ocr.api_key' => 'test-key']);
    Http::fake(['api.ocr.space/*' => Http::response([
        'IsErroredOnProcessing' => false,
        'ParsedResults' => [['ParsedText' => $text]],
    ])]);
    $this->actingAs($user, 'sanctum')->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->image('vaccine-card.jpg'),
    ])->assertOk()->assertJsonPath('suggestions.vaccine_name', $expected);
})->with([
    ['Vaccination card: 3 in 1. Date given: 2026-11-01', '3-in-1'],
    ['Vaccination card: 4-in-1. Date given: 2026-11-01', '4-in-1'],
    ['Vaccination history: 3-in-1; later 4-in-1. Date given: 2026-11-01', null],
    ['Vaccination card: Rabies. Date given: 2026-11-01', null],
]);
