<?php

use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Services\OcrService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

function oaMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('caps QR preview OCR scans at 20 per user per day', function () {
    [$user] = oaMember();
    Sanctum::actingAs($user);

    $this->mock(OcrService::class)
        ->shouldReceive('scan')->once()
        ->andReturn(['raw_text' => 'a photo of a cat, no code', 'suggestions' => []]);

    // Simulate 19 scans already used today — the next is the last allowed one.
    Cache::put("ocr_prev:{$user->id}:".now()->toDateString(), 19, now()->endOfDay());

    $this->postJson('/api/households/invite/preview', [
        'file' => UploadedFile::fake()->image('qr.png'),
    ])->assertUnprocessable()->assertJsonValidationErrors('code');

    // 21st — blocked by the daily cap before OCR runs (mock expects scan exactly once).
    $this->postJson('/api/households/invite/preview', [
        'file' => UploadedFile::fake()->image('qr.png'),
    ])->assertUnprocessable()->assertJsonValidationErrors('code');
});

it('does not consume OCR quota when a code is supplied directly', function () {
    [$user] = oaMember();
    Sanctum::actingAs($user);

    $this->mock(OcrService::class)->shouldReceive('scan')->never();
    Cache::put("ocr_prev:{$user->id}:".now()->toDateString(), 99, now()->endOfDay());

    $this->postJson('/api/households/invite/preview', ['code' => 'PC-XXXXXX'])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
});

it('rejects decompression-bomb images before decoding them', function () {
    [$user, $household] = oaMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);
    config(['petcare.ocr.api_key' => 'test-key']);
    Http::fake();

    // Tiny valid PNG whose IHDR declares 20000x20000, padded past the 350 KB fast path.
    $img = imagecreatetruecolor(4, 4);
    ob_start();
    imagepng($img);
    $png = (string) ob_get_clean();
    imagedestroy($img);
    $png = substr_replace($png, pack('N', 20000), 16, 4); // IHDR width
    $png = substr_replace($png, pack('N', 20000), 20, 4); // IHDR height
    $png .= str_repeat("\0", 400 * 1024 - strlen($png));

    $tmp = tempnam(sys_get_temp_dir(), 'ocr_bomb_').'.png';
    file_put_contents($tmp, $png);
    $upload = new UploadedFile($tmp, 'bomb.png', 'image/png', null, true);

    try {
        $this->postJson("/api/pets/{$pet->id}/records/ocr", ['file' => $upload])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
        Http::assertNothingSent();
    } finally {
        @unlink($tmp);
    }
});
