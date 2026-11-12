<?php

use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

function ocrMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

function fakeOcrText(string $text): void
{
    Http::fake([
        'api.ocr.space/*' => Http::response([
            'IsErroredOnProcessing' => false,
            'ParsedResults' => [['ParsedText' => $text]],
        ]),
    ]);
}

it('extracts text and suggests record fields from a scanned document', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);
    config(['petcare.ocr.api_key' => 'test-key']);

    fakeOcrText("PAWS CLINIC\nRabies Vaccination Certificate\nDate given: 03/12/2026\nNext due: 03/12/2027\nAdministered by: Dr. Maria Santos");

    $this->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->image('card.jpg'),
    ])->assertOk()
        ->assertJsonPath('suggestions.type', 'vaccination')
        ->assertJsonPath('suggestions.date', '2026-03-12')
        ->assertJsonPath('suggestions.next_due_date', '2027-03-12')
        ->assertJsonPath('suggestions.vet_name', 'Dr. Maria Santos')
        ->assertJsonPath('suggestions.clinic_name', 'Paws Clinic')
        ->assertJsonStructure(['raw_text', 'suggestions' => ['title', 'date', 'next_due_date', 'type', 'vet_name', 'clinic_name']]);

    expect(MedicalRecord::count())->toBe(0);
});

it('returns a friendly error when the OCR provider fails', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);
    config(['petcare.ocr.api_key' => 'test-key']);

    Http::fake(['api.ocr.space/*' => Http::response(['IsErroredOnProcessing' => true, 'ErrorMessage' => ['bad image']])]);

    $this->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->image('blurry.jpg'),
    ])->assertUnprocessable()->assertJsonValidationErrors('file');
});

it('tells the user OCR is not configured when no key is set', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);
    config(['petcare.ocr.api_key' => null]);

    $this->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->image('doc.png'),
    ])->assertUnprocessable()->assertJsonValidationErrors('file');
});

it('forbids scanning documents for another household\'s pet', function () {
    [$user] = ocrMember();
    [, $other] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $other->id]);
    Sanctum::actingAs($user);

    $this->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->image('card.jpg'),
    ])->assertForbidden();
});

it('detects medication prescriptions and month-name dates from OCR text', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);
    config(['services.ocr.api_key' => 'test-key', 'petcare.ocr.api_key' => null]);

    fakeOcrText("VET CLINIC\nPrescription: Apoquel 16mg tablet\nIssued Jan 5, 2026\nValid until: Feb 5, 2026");

    $this->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->image('rx.jpg'),
    ])->assertOk()
        ->assertJsonPath('suggestions.type', 'medication')
        ->assertJsonPath('suggestions.date', '2026-01-05')
        ->assertJsonPath('suggestions.next_due_date', '2026-02-05')
        ->assertJsonPath('suggestions.title', 'Prescription: apoquel 16mg tablet');
});

it('rejects unsupported file types on the OCR endpoint', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $this->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->create('malware.exe', 10),
    ])->assertUnprocessable()->assertJsonValidationErrors('file');
});

it('automatically compresses images over 1 MB so OCR.space free tier accepts them', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);
    config(['services.ocr.api_key' => 'test-key']);

    fakeOcrText("VET CLINIC\nRabies Vaccination Card\nDate: 2026-04-10");

    // Build a valid PNG (~1.9 MB) that is over OCR.space's 1 MB limit but under the 10 MB upload cap.
    $img = imagecreatetruecolor(800, 800);
    ob_start();
    imagepng($img, null, 0);
    $png = (string) ob_get_clean();
    imagedestroy($img);
    if (strlen($png) < 1_100_000) {
        $png .= str_repeat("\0", 1_100_000 - strlen($png));
    }
    $tmp = tempnam(sys_get_temp_dir(), 'ocr_big_').'.png';
    file_put_contents($tmp, $png);
    $upload = new UploadedFile($tmp, 'camera_photo.png', 'image/png', null, true);
    expect($upload->getSize())->toBeGreaterThan(1_024 * 1_024);

    try {
        $this->postJson("/api/pets/{$pet->id}/records/ocr", ['file' => $upload])
            ->assertOk()
            ->assertJsonPath('suggestions.type', 'vaccination')
            ->assertJsonPath('suggestions.date', '2026-04-10');

        Http::assertSent(function ($request) {
            return strlen($request->body()) < 1_024 * 1_024;
        });
    } finally {
        @unlink($tmp);
    }
});

it('persists extracted vet, clinic, and raw OCR text when saving a medical record', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $this->postJson("/api/pets/{$pet->id}/records", [
        'type' => 'vaccination',
        'title' => 'Rabies (1yr)',
        'date' => '2026-03-15',
        'next_due_date' => '2027-03-15',
        'vet_name' => 'Dr. Maria Santos',
        'clinic_name' => 'Greenfield Animal Hospital',
        'raw_text' => "PET MEDICAL RECORD\nRabies (1yr) | 2026-03-15 | 2027-03-15\nDr. Maria Santos",
    ])->assertCreated()
        ->assertJsonPath('data.type', 'vaccination')
        ->assertJsonPath('data.vet_name', 'Dr. Maria Santos')
        ->assertJsonPath('data.clinic_name', 'Greenfield Animal Hospital')
        ->assertJsonPath('data.raw_text', "PET MEDICAL RECORD\nRabies (1yr) | 2026-03-15 | 2027-03-15\nDr. Maria Santos");
});

it('uses AI structuring when configured to format messy OCR text into a vet card template', function () {
    [$user, $household] = ocrMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);
    config([
        'petcare.ocr.api_key' => 'test-key',
        'petcare.assistant.api_key' => 'groq-test-key',
    ]);

    $this->mock(\App\Services\Assistant\LlmClient::class, function ($mock) {
        $mock->shouldReceive('chat')->once()->andReturn([
            'content' => json_encode([
                'suggestions' => [
                    'title' => 'Animal Care Vaccination Card',
                    'date' => '2026-01-06',
                    'next_due_date' => '2027-01-06',
                    'type' => 'vaccination',
                    'vet_name' => 'Dr. Elena Cruz',
                    'clinic_name' => 'PetPalace Animal Care',
                ],
                'template' => [
                    'card_type' => 'vaccination_card',
                    'clinic_name' => 'PetPalace Animal Care',
                    'clinic_contact' => 'Marikina City',
                    'title' => 'Animal Care Vaccination Card',
                    'patient_name' => 'Pikachu',
                    'vaccinations' => [
                        ['name' => 'Anti-Rabies', 'date_given' => '2026-01-06', 'next_due_date' => '2027-01-06', 'lot_no' => 'RB-22', 'vet' => 'Dr. Elena Cruz'],
                    ],
                    'notes' => 'Official pet immunization record.',
                ],
            ]),
            'tool_calls' => [],
        ]);
    });

    fakeOcrText("PetPalace Animal Care\n55 177\nMarin00041y\nAnimal Care Vaccination Card");

    $res = $this->postJson("/api/pets/{$pet->id}/records/ocr", [
        'file' => UploadedFile::fake()->image('card.jpg'),
    ])->assertOk()
        ->assertJsonPath('suggestions.clinic_name', 'PetPalace Animal Care')
        ->assertJsonPath('suggestions.vet_name', 'Dr. Elena Cruz')
        ->assertJsonPath('suggestions.date', '2026-01-06');

    expect($res->json('raw_text'))->toStartWith('__PETCARE_CARD_V1__');

    $parsed = app(\App\Services\OcrRecordParser::class)->parse($res->json('raw_text'));
    expect($parsed['fields'])->toHaveCount(3);
    expect($parsed['vaccinations'])->toHaveCount(1);
    expect($parsed['notes'])->toContain('Official pet immunization record.');
});
