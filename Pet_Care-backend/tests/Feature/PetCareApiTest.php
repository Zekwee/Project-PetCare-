<?php

use App\Models\Achievement;
use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use App\Services\Assistant\AssistantTools;
use App\Services\GamificationService;
use App\Support\PublicUrl;
use Database\Seeders\AchievementSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

function memberWithHousehold(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('registers, logs in and logs out', function () {
    $response = $this->postJson('/api/auth/register', [
        'name' => 'Coca', 'email' => 'coca@example.com', 'password' => 'secret-pass',
    ])->assertCreated()->assertJsonStructure(['token', 'user' => ['id', 'email'], 'household' => ['id', 'name']]);

    $this->postJson('/api/auth/login', ['email' => 'coca@example.com', 'password' => 'wrong'])->assertUnprocessable();
    $token = $this->postJson('/api/auth/login', ['email' => 'coca@example.com', 'password' => 'secret-pass'])->json('token');

    $this->withToken($token)->getJson('/api/auth/me')->assertOk()->assertJsonPath('user.email', 'coca@example.com');
    $this->withToken($response->json('token'))->postJson('/api/auth/logout')->assertOk();
});

it('requires authentication', function () {
    $this->getJson('/api/pets')->assertUnauthorized();
});

it('creates pets in the active household and switches households', function () {
    [$user, $household] = memberWithHousehold();
    Sanctum::actingAs($user);

    $this->postJson('/api/pets', ['name' => 'Browny', 'species' => 'dog', 'breed' => 'Golden Retriever'])
        ->assertCreated()->assertJsonPath('data.name', 'Browny');
    expect($household->pets()->count())->toBe(1);

    $second = $this->postJson('/api/households', ['name' => 'Beach House'])->assertCreated()->json('data.id');
    $this->getJson('/api/pets')->assertOk()->assertJsonCount(0, 'data');
    $this->postJson("/api/households/{$household->id}/switch")->assertOk();
    $this->getJson('/api/pets')->assertOk()->assertJsonCount(1, 'data');
    expect($second)->not->toBe($household->id);
});

it('serves uploaded pet photos through the API storage route', function () {
    Storage::fake('public');
    [$user] = memberWithHousehold();
    Sanctum::actingAs($user);

    $response = $this->postJson('/api/pets', [
        'name' => 'Browny',
        'species' => 'dog',
        'photo' => UploadedFile::fake()->image('browny.jpg'),
    ])->assertCreated();

    $photoUrl = $response->json('data.photo_url');
    expect($photoUrl)->toContain('/api/storage/pets/');

    $this->get(parse_url($photoUrl, PHP_URL_PATH))
        ->assertOk()
        ->assertHeader('content-type', 'image/jpeg');
});

it('does not expose medical record files through the public photo route', function () {
    Storage::fake('public');
    Storage::disk('public')->put('records/1/scan.jpg', 'private-bytes');

    $this->get('/api/storage/records/1/scan.jpg')->assertNotFound();
});

it('serves old local photos after the public disk switches to a bucket', function () {
    Storage::fake('public');
    Storage::fake('legacy_public');
    Storage::disk('legacy_public')->put('pets/1/old-photo.jpg', 'legacy-photo');
    config(['filesystems.disks.public.driver' => 's3']);

    $url = PublicUrl::for('pets/1/old-photo.jpg');

    expect($url)->toContain('/api/storage/pets/1/old-photo.jpg');
    $this->get(parse_url($url, PHP_URL_PATH))->assertOk()->assertStreamedContent('legacy-photo');
});

it('creates gallery thumbnails without requiring a local disk path', function () {
    Storage::fake('public');
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $this->postJson("/api/pets/{$pet->id}/photos", [
        'photo' => UploadedFile::fake()->image('gallery.jpg', 800, 600),
    ])->assertCreated();

    $photo = $pet->photos()->firstOrFail();
    expect($photo->thumb_path)->not->toBeNull();
    Storage::disk('public')->assertExists($photo->thumb_path);
});

it('cannot access another household\'s data', function () {
    [$user] = memberWithHousehold();
    [, $otherHousehold] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $otherHousehold->id]);
    $task = CareTask::factory()->create(['pet_id' => $pet->id]);
    $record = MedicalRecord::factory()->create(['pet_id' => $pet->id]);
    Sanctum::actingAs($user);

    $this->getJson("/api/pets/{$pet->id}")->assertForbidden();
    $this->putJson("/api/pets/{$pet->id}", ['name' => 'Hacked'])->assertForbidden();
    $this->deleteJson("/api/pets/{$pet->id}")->assertForbidden();
    $this->postJson("/api/pets/{$pet->id}/feedings")->assertForbidden();
    $this->getJson("/api/pets/{$pet->id}/records")->assertForbidden();
    $this->getJson("/api/tasks/{$task->id}")->assertForbidden();
    $this->postJson("/api/tasks/{$task->id}/complete")->assertForbidden();
    $this->getJson("/api/records/{$record->id}")->assertForbidden();
    $this->postJson("/api/households/{$otherHousehold->id}/switch")->assertForbidden();
    $this->postJson('/api/tasks', ['pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'x', 'due_at' => now()->toIso8601String()])
        ->assertUnprocessable()->assertJsonValidationErrors('pet_id');
    $this->getJson('/api/tasks')->assertOk()->assertJsonCount(0, 'data');
});

it('lets only the owner remove household members', function () {
    [$owner, $household] = memberWithHousehold();
    $caregiver = User::factory()->create(['current_household_id' => $household->id]);
    $helper = User::factory()->create(['current_household_id' => $household->id]);
    $household->members()->attach($caregiver->id, ['role' => 'caregiver']);
    $household->members()->attach($helper->id, ['role' => 'helper']);
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    $task = CareTask::factory()->create(['pet_id' => $pet->id, 'assigned_user_id' => $helper->id, 'due_at' => now()]);

    Sanctum::actingAs($caregiver);
    $this->deleteJson("/api/members/{$helper->id}")->assertForbidden();

    Sanctum::actingAs($owner);
    $this->deleteJson("/api/members/{$owner->id}")->assertUnprocessable();
    $this->deleteJson('/api/members/'.User::factory()->create()->id)->assertNotFound();
    $this->deleteJson("/api/members/{$helper->id}")->assertOk()->assertJsonPath('removed', true);

    expect($household->members()->whereKey($helper->id)->exists())->toBeFalse()
        ->and($household->members()->whereKey($caregiver->id)->exists())->toBeTrue()
        ->and($task->refresh()->assigned_user_id)->toBeNull();
});

it('rejects a duplicate feeding and reports who fed the pet', function () {
    [$user, $household] = memberWithHousehold();
    $mom = User::factory()->create(['name' => 'Mom']);
    $household->members()->attach($mom->id, ['role' => 'caregiver']);
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $mom->id, 'fed_at' => now()->subHour()]);
    Sanctum::actingAs($user);

    $this->postJson("/api/pets/{$pet->id}/feedings")
        ->assertConflict()
        ->assertJsonPath('code', 'already_fed')
        ->assertJsonPath('last_feeding.fed_by.name', 'Mom');
    expect($pet->feedingLogs()->count())->toBe(1);

    $this->postJson("/api/pets/{$pet->id}/feedings", ['force' => true])->assertCreated();
    expect($pet->feedingLogs()->count())->toBe(2);
});

it('allows feeding again after the cooldown', function () {
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => now()->subHours(config('petcare.feeding_cooldown_hours') + 1)]);
    Sanctum::actingAs($user);

    $this->postJson("/api/pets/{$pet->id}/feedings")->assertCreated();
});

it('awards XP and builds a streak when tasks are completed', function () {
    $this->seed(AchievementSeeder::class);
    $this->travelTo(Carbon::parse('2026-10-13 18:00:00', 'UTC'));
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    foreach ([[2, 8], [2, 13], [2, 19], [1, 8], [1, 13], [1, 19], [0, 8], [0, 13]] as [$daysAgo, $hour]) {
        $at = now()->subDays($daysAgo)->setTime($hour, 0);
        CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => $at, 'completed_at' => $at, 'completed_by' => $user->id]);
    }
    $task = CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => now()]);
    Sanctum::actingAs($user);

    $this->getJson('/api/dashboard')->assertJsonPath('streak.days', 2)->assertJsonPath('streak.today.qualified', false);

    $this->postJson("/api/tasks/{$task->id}/complete")->assertOk()->assertJsonPath('xp_awarded', config('petcare.xp_per_task'));
    $this->postJson("/api/tasks/{$task->id}/complete")->assertOk()->assertJsonPath('xp_awarded', 0);

    $dashboard = $this->getJson('/api/dashboard')->assertOk();
    $dashboard->assertJsonPath('streak.days', 3)->assertJsonPath('xp.xp', config('petcare.xp_per_task'));
    $this->getJson('/api/rewards')->assertOk()->assertJsonPath('badges.0.key', 'first_steps')->assertJsonPath('badges.0.unlocked', true);
});

it('maps XP to levels', function () {
    $svc = app(GamificationService::class);
    expect($svc->level(240))->toMatchArray(['level' => 2, 'name' => 'Pet Friend', 'current_level_xp' => 200, 'next_level_xp' => 500, 'xp_to_next' => 260]);
    expect($svc->level(1400))->toMatchArray(['level' => 5, 'name' => 'Pet Guardian', 'current_level_xp' => 1400, 'next_level_xp' => 2000, 'xp_to_next' => 600]);
    expect($svc->level(2000))->toMatchArray(['level' => 6, 'next_level_xp' => 2700, 'xp_to_next' => 700]);
    expect($svc->level(50_049_900))->toMatchArray(['level' => 1000, 'name' => 'Ultimate Caretaker', 'next_level_xp' => null, 'xp_to_next' => 0]);
});

it('stores medical record files privately and serves them via signed URLs', function () {
    Storage::fake('local');
    Storage::fake('public');
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $url = $this->postJson("/api/pets/{$pet->id}/records", [
        'title' => 'Vaccination Card', 'date' => '2026-03-12', 'file' => UploadedFile::fake()->image('card.jpg'),
    ])->assertCreated()->json('data.file_url');

    $record = MedicalRecord::latest('id')->firstOrFail();
    Storage::disk('local')->assertExists($record->file_path);
    Storage::disk('public')->assertMissing($record->file_path);
    expect($url)->toContain('signature=');
    $this->get($url)->assertOk();
    $this->get(preg_replace('/signature=[^&]+/', 'signature=bad', $url))->assertForbidden();
    $this->postJson("/api/pets/{$pet->id}/records", [
        'title' => 'Bad', 'date' => '2026-03-12', 'file' => UploadedFile::fake()->create('evil.exe', 10),
    ])->assertUnprocessable()->assertJsonValidationErrors('file');
});

it('exports a pet medical records PDF only for household members', function () {
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'type' => 'vaccination', 'title' => 'Rabies Shot']);
    Sanctum::actingAs($user);

    $url = $this->getJson("/api/pets/{$pet->id}/records/export-url")
        ->assertOk()->json('url');
    expect($url)->toContain('signature=')->toContain('by=');

    $response = $this->get($url);
    $response->assertOk()->assertHeader('content-type', 'application/pdf');
    expect($response->headers->get('content-disposition'))->toContain('-medical-records.pdf');
    expect(substr($response->getContent(), 0, 4))->toBe('%PDF');
    $this->get(preg_replace('/signature=[^&]+/', 'signature=bad', $url))->assertForbidden();

    [$outsider] = memberWithHousehold();
    Sanctum::actingAs($outsider);
    $this->getJson("/api/pets/{$pet->id}/records/export-url")->assertForbidden();
});

it('stores notification preferences and device tokens', function () {
    [$user] = memberWithHousehold();
    Sanctum::actingAs($user);

    $this->putJson('/api/notification-preferences', ['weekly_summary' => true, 'feeding' => false])
        ->assertOk()->assertJson(['feeding' => false, 'weekly_summary' => true, 'medication' => true]);
    $this->postJson('/api/device-tokens', ['token' => 'ExponentPushToken[abc]'])->assertCreated();
    expect($user->deviceTokens()->count())->toBe(1);
    expect(Achievement::count())->toBe(0);
});

it('builds smart healthcare recommendations from the pet profile, records, and schedule', function () {
    [$user, $household] = memberWithHousehold();
    Sanctum::actingAs($user);

    $puppy = Pet::factory()->create([
        'household_id' => $household->id,
        'name' => 'Buddy',
        'species' => 'dog',
        'birthdate' => now()->subMonths(4),
        'weight' => null,
        'medications' => 'Apoquel daily',
        'allergies' => 'Chicken',
    ]);

    $recs = collect($this->getJson("/api/pets/{$puppy->id}")->assertOk()->json('data.recommendations'));
    expect($recs->pluck('key')->all())->toContain('medication_unscheduled', 'vaccine_missing', 'health_watch', 'age_stage', 'profile_incomplete');

    // Scheduling the medication task clears the unscheduled-medication warning.
    CareTask::factory()->create([
        'pet_id' => $puppy->id,
        'type' => 'medication',
        'title' => 'Give Apoquel',
        'due_at' => now()->addHours(2),
        'completed_at' => null,
    ]);

    $after = collect($this->getJson("/api/pets/{$puppy->id}")->assertOk()->json('data.recommendations'));
    expect($after->pluck('key')->all())->not->toContain('medication_unscheduled');
});

it('syncs a completed feeding task with the pet fed status for all members while keeping XP and streak individual', function () {
    $this->travelTo(Carbon::parse('2026-10-14 12:00:00', 'UTC'));
    [$ron, $household] = memberWithHousehold();
    $roommate = User::factory()->create(['name' => 'Alex', 'current_household_id' => $household->id]);
    $household->members()->attach($roommate->id, ['role' => 'caregiver']);
    $pet = Pet::factory()->create(['household_id' => $household->id, 'name' => 'Buddy']);

    foreach (['08:00', '12:00'] as $time) {
        $at = Carbon::parse("2026-10-14 {$time}", 'UTC');
        CareTask::factory()->create(['pet_id' => $pet->id, 'type' => 'water', 'due_at' => $at, 'completed_at' => $at, 'completed_by' => $ron->id]);
    }
    $dinner = CareTask::factory()->create([
        'pet_id' => $pet->id,
        'type' => 'feeding',
        'title' => 'Feed Buddy',
        'due_at' => Carbon::parse('2026-10-14 18:00:00', 'UTC'),
    ]);

    $this->travelTo(Carbon::parse('2026-10-14 18:05:00', 'UTC'));
    Sanctum::actingAs($ron);
    $this->postJson("/api/tasks/{$dinner->id}/complete")->assertOk()->assertJsonPath('xp_awarded', 10);

    // Ron has earned the XP and the 1-day streak.
    $this->getJson('/api/dashboard')->assertOk()
        ->assertJsonPath('xp.xp', 10)
        ->assertJsonPath('streak.days', 1)
        ->assertJsonPath('pets.0.status.key', 'fed');

    // Recent care "all" does not duplicate the feeding task as a second feeding row, but the feeding log is recorded.
    $this->getJson('/api/care/recent')->assertOk()->assertJsonCount(3, 'data');
    $this->getJson('/api/care/recent?filter=feedings')->assertOk()->assertJsonCount(1, 'data');

    // Roommate sees the synced pet "fed" status and shared household teamwork, but still has 0 personal XP and 0 personal streak.
    Sanctum::actingAs($roommate);
    $this->getJson('/api/dashboard')->assertOk()
        ->assertJsonPath('xp.xp', 0)
        ->assertJsonPath('streak.days', 0)
        ->assertJsonPath('pets.0.status.key', 'fed')
        ->assertJsonPath('pets.0.last_fed.by', $ron->name);
    $this->getJson('/api/rewards')->assertOk()
        ->assertJsonPath('xp.xp', 0)
        ->assertJsonPath('household_progress.done', 3);
});

it('switches a newly registered member to the shared household and supports QR invite preview and confirmation', function () {
    [$ron, $cocaHome] = memberWithHousehold('owner');
    Pet::factory()->create(['household_id' => $cocaHome->id, 'name' => 'Coca']);

    // Pot registers first, which gives Pot an empty default household ("Pot's Home").
    [$pot] = memberWithHousehold('owner');
    expect($pot->current_household_id)->not->toBe($cocaHome->id);

    // Owner generates a QR invite for a helper.
    Sanctum::actingAs($ron);
    $invite = $this->postJson('/api/households/invite', ['role' => 'helper'])
        ->assertCreated()
        ->assertJsonStructure(['code', 'qr_payload', 'role', 'inviter_name', 'household'])
        ->json();

    // Pot scans/verifies the QR code and receives the confirmation preview before joining.
    Sanctum::actingAs($pot);
    $this->postJson('/api/households/invite/preview', ['code' => $invite['qr_payload']])
        ->assertOk()
        ->assertJsonPath('code', $invite['code'])
        ->assertJsonPath('role', 'helper')
        ->assertJsonPath('household.id', $cocaHome->id);

    // Pot confirms joining the household -> active household switches to coca's home and Coca appears!
    $this->postJson('/api/households/invite/accept', ['code' => $invite['code']])
        ->assertOk()
        ->assertJsonPath('household.id', $cocaHome->id);

    expect($pot->refresh()->current_household_id)->toBe($cocaHome->id);
    $this->getJson('/api/pets')->assertOk()->assertJsonPath('data.0.name', 'Coca');
    $this->getJson('/api/notifications')->assertOk()->assertJsonPath('unread', 1);
});

it('deletes a recurring task series while keeping completed and unrelated tasks', function () {
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $first = CareTask::factory()->create(['pet_id' => $pet->id, 'title' => 'Feed Buddy', 'type' => 'feeding', 'due_at' => now()->addDay()]);
    CareTask::factory()->create(['pet_id' => $pet->id, 'title' => 'Feed Buddy', 'type' => 'feeding', 'due_at' => now()->addDays(2)]);
    $completed = CareTask::factory()->create(['pet_id' => $pet->id, 'title' => 'Feed Buddy', 'type' => 'feeding', 'due_at' => now()->addDays(3), 'completed_at' => now()]);
    $unrelated = CareTask::factory()->create(['pet_id' => $pet->id, 'title' => 'Groom Buddy', 'type' => 'grooming', 'due_at' => now()->addDay()]);

    $this->deleteJson("/api/tasks/{$first->id}?scope=series")
        ->assertOk()->assertJsonPath('deleted', 2);

    expect(CareTask::where('title', 'Feed Buddy')->count())->toBe(1)
        ->and(CareTask::find($unrelated->id))->not->toBeNull();

    $this->deleteJson("/api/tasks/{$completed->id}")->assertNoContent();
    expect(CareTask::where('pet_id', $pet->id)->count())->toBe(1);
});

it('keeps a same-title series at a different hour when deleting with scope=series', function () {
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $morning = CareTask::factory()->create(['pet_id' => $pet->id, 'title' => 'Evening meds', 'type' => 'medication', 'due_at' => now()->addDay()->setTime(8, 0)]);
    CareTask::factory()->create(['pet_id' => $pet->id, 'title' => 'Evening meds', 'type' => 'medication', 'due_at' => now()->addDays(2)->setTime(8, 0)]);
    $eveningSeries = CareTask::factory()->create(['pet_id' => $pet->id, 'title' => 'Evening meds', 'type' => 'medication', 'due_at' => now()->addDay()->setTime(20, 0)]);

    $this->deleteJson("/api/tasks/{$morning->id}?scope=series")
        ->assertOk()->assertJsonPath('deleted', 2);

    expect(CareTask::find($eveningSeries->id))->not->toBeNull()
        ->and(CareTask::where('title', 'Evening meds')->count())->toBe(1);
});

it('completes tasks through the assistant with the same gates and feeding log as REST', function () {
    [$user, $household] = memberWithHousehold();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $feeding = CareTask::factory()->create(['pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Dinner', 'due_at' => now()->subHour()]);
    $future = CareTask::factory()->create(['pet_id' => $pet->id, 'type' => 'grooming', 'title' => 'Bath', 'due_at' => now()->addDays(3)]);

    $tools = app(AssistantTools::class);

    $refused = $tools->execute('complete_task', ['task_id' => $future->id], $user);
    expect($refused['ok'])->toBeFalse()->and($future->refresh()->completed_at)->toBeNull();

    $done = $tools->execute('complete_task', ['task_id' => $feeding->id], $user);
    expect($done['ok'])->toBeTrue()
        ->and($feeding->refresh()->completed_at)->not->toBeNull()
        ->and(FeedingLog::where('pet_id', $pet->id)->count())->toBe(1);
});
