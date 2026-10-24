<?php

use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;

function feedSetup(): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    $pet = Pet::factory()->create(['household_id' => $household->id, 'name' => 'Browny']);
    Sanctum::actingAs($user->refresh());

    return [$user, $pet];
}

function openTask(Pet $pet, string $utc, array $overrides = []): CareTask
{
    return CareTask::factory()->create($overrides + ['pet_id' => $pet->id, 'title' => 'Task '.uniqid(), 'due_at' => Carbon::parse($utc, 'UTC')]);
}

beforeEach(fn () => $this->travelTo(Carbon::parse('2026-10-13 12:00:00', 'UTC')));

it('lists open upcoming tasks grouped as overdue, today and later', function () {
    [, $pet] = feedSetup();
    openTask($pet, '2026-10-13 08:00', ['title' => 'Breakfast']);
    openTask($pet, '2026-10-13 18:00', ['title' => 'Dinner']);
    openTask($pet, '2026-10-15 09:00', ['title' => 'Grooming', 'type' => 'grooming']);

    $response = $this->getJson('/api/care/upcoming')->assertOk()
        ->assertJsonPath('counts', ['overdue' => 1, 'today' => 1, 'later' => 1])
        ->assertJsonPath('has_more', false);

    expect(collect($response->json('data'))->map(fn ($t) => [$t['title'], $t['group'], $t['status'], $t['pet_name']])->all())->toBe([
        ['Breakfast', 'overdue', 'overdue', 'Browny'],
        ['Dinner', 'today', 'upcoming', 'Browny'],
        ['Grooming', 'later', 'upcoming', 'Browny'],
    ]);
});

it('keeps completed, duplicate and outdated overdue tasks out of upcoming care', function () {
    [$user, $pet] = feedSetup();
    openTask($pet, '2026-10-13 18:00', ['title' => 'Dinner', 'type' => 'feeding']);
    openTask($pet, '2026-10-13 18:00', ['title' => 'Dinner', 'type' => 'feeding']); // exact duplicate
    openTask($pet, '2026-10-13 18:00', ['title' => 'Dinner', 'type' => 'water']); // same time, different care type: kept
    openTask($pet, '2026-10-13 09:00', ['title' => 'Already done', 'completed_at' => now(), 'completed_by' => $user->id]);
    openTask($pet, '2026-10-01 09:00', ['title' => 'Ancient overdue']);
    openTask($pet, '2026-10-12 09:00', ['title' => 'Yesterday overdue']);

    $titles = collect($this->getJson('/api/care/upcoming')->assertOk()->json('data'))->pluck('title', 'type')->all();
    $response = $this->getJson('/api/care/upcoming')->assertOk();

    expect($response->json('data'))->toHaveCount(3)
        ->and(collect($response->json('data'))->pluck('title')->all())->toEqualCanonicalizing(['Yesterday overdue', 'Dinner', 'Dinner'])
        ->and($response->json('counts'))->toBe(['overdue' => 1, 'today' => 2, 'later' => 0]);
});

it('never deletes outdated tasks: they show up as missed history', function () {
    [, $pet] = feedSetup();
    $old = openTask($pet, '2026-10-05 09:00', ['title' => 'Missed bath']);

    $this->getJson('/api/care/upcoming')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/care/recent?filter=missed')->assertOk()
        ->assertJsonPath('data.0.title', 'Missed bath')->assertJsonPath('data.0.status', 'missed')
        ->assertJsonPath('data.0.id', $old->id);
    expect(CareTask::find($old->id))->not->toBeNull();
});

it('paginates upcoming care without repeating items', function () {
    [, $pet] = feedSetup();
    foreach (range(1, 5) as $i) {
        openTask($pet, sprintf('2026-10-13 %02d:00', 12 + $i), ['title' => "Task $i"]);
    }

    $first = $this->getJson('/api/care/upcoming?per_page=2')->assertOk()->assertJsonPath('has_more', true);
    $second = $this->getJson('/api/care/upcoming?per_page=2&page=2')->assertOk()->assertJsonPath('has_more', true);
    $third = $this->getJson('/api/care/upcoming?per_page=2&page=3')->assertOk()->assertJsonPath('has_more', false);

    $ids = collect([$first, $second, $third])->flatMap(fn ($r) => collect($r->json('data'))->pluck('id'));
    expect($ids)->toHaveCount(5)->and($ids->unique())->toHaveCount(5)
        ->and($first->json('counts.today'))->toBe(5)
        ->and($second->json())->not->toHaveKey('records');
});

it('lists medical records that are due soon next to upcoming tasks', function () {
    [, $pet] = feedSetup();
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'title' => 'Rabies booster', 'next_due_date' => '2026-10-20']);
    MedicalRecord::factory()->create(['pet_id' => $pet->id, 'title' => 'Old', 'next_due_date' => '2026-09-01']);

    $this->getJson('/api/care/upcoming')->assertOk()->assertJsonCount(1, 'records')
        ->assertJsonPath('records.0.title', 'Rabies booster')->assertJsonPath('records.0.pet_name', 'Browny');
});

it('filters upcoming care by pet, type and group', function () {
    [$user, $pet] = feedSetup();
    $other = Pet::factory()->create(['household_id' => $pet->household_id, 'name' => 'Mimi']);
    openTask($pet, '2026-10-13 18:00', ['title' => 'Feed Browny']);
    openTask($other, '2026-10-13 18:00', ['title' => 'Groom Mimi', 'type' => 'grooming']);
    openTask($other, '2026-10-16 18:00', ['title' => 'Later Mimi', 'type' => 'grooming']);

    $this->getJson("/api/care/upcoming?pet_id={$other->id}")->assertOk()->assertJsonCount(2, 'data');
    $this->getJson('/api/care/upcoming?type=grooming&group=later')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Later Mimi');
    $this->getJson('/api/care/upcoming?type=nonsense')->assertUnprocessable();
});

it('does not show another household\'s care', function () {
    feedSetup();
    $stranger = Pet::factory()->create();
    openTask($stranger, '2026-10-13 18:00', ['title' => 'Not yours']);
    FeedingLog::create(['pet_id' => $stranger->id, 'user_id' => User::factory()->create()->id, 'fed_at' => now()]);

    $this->getJson('/api/care/upcoming')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/care/recent')->assertOk()->assertJsonCount(0, 'data');
});

it('merges completed tasks and feedings into recent care, newest first, with who did it', function () {
    [$user, $pet] = feedSetup();
    openTask($pet, '2026-10-13 07:00', ['title' => 'Morning walk', 'completed_at' => Carbon::parse('2026-10-13 07:30', 'UTC'), 'completed_by' => $user->id]);
    FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => Carbon::parse('2026-10-13 09:00', 'UTC')]);
    openTask($pet, '2026-10-12 07:00', ['title' => 'Yesterday task', 'completed_at' => Carbon::parse('2026-10-12 07:30', 'UTC'), 'completed_by' => $user->id]);
    openTask($pet, '2026-10-13 20:00', ['title' => 'Still open']);

    $response = $this->getJson('/api/care/recent')->assertOk();

    expect(collect($response->json('data'))->map(fn ($r) => [$r['kind'], $r['title'], $r['status'], $r['pet_name'], $r['by']['name']])->all())->toBe([
        ['feeding', 'Feeding logged', 'fed', 'Browny', $user->name],
        ['task', 'Morning walk', 'completed', 'Browny', $user->name],
        ['task', 'Yesterday task', 'completed', 'Browny', $user->name],
    ])->and($response->json('data.0.at'))->toBe('2026-10-13T09:00:00+00:00');
});

it('filters recent care and keeps older history reachable', function () {
    [$user, $pet] = feedSetup();
    openTask($pet, '2026-10-13 07:00', ['completed_at' => Carbon::parse('2026-10-13 07:30', 'UTC'), 'completed_by' => $user->id]);
    openTask($pet, '2026-08-01 07:00', ['title' => 'Old task', 'completed_at' => Carbon::parse('2026-08-01 07:30', 'UTC'), 'completed_by' => $user->id]);
    FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => Carbon::parse('2026-10-13 09:00', 'UTC')]);

    $this->getJson('/api/care/recent?filter=feedings')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.kind', 'feeding');
    $this->getJson('/api/care/recent?filter=tasks')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.kind', 'task');
    $this->getJson('/api/care/recent?type=feeding')->assertOk()->assertJsonCount(2, 'data');
    $this->getJson('/api/care/recent')->assertOk()->assertJsonCount(2, 'data');
    $this->getJson('/api/care/recent?days=365&filter=tasks')->assertOk()->assertJsonCount(2, 'data');
});

it('paginates recent care across tasks and feedings', function () {
    [$user, $pet] = feedSetup();
    foreach (range(1, 4) as $i) {
        FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => now()->subHours($i * 2)]);
        openTask($pet, '2026-10-13 06:00', ['completed_at' => now()->subHours($i * 2 + 1), 'completed_by' => $user->id]);
    }

    $keys = collect([1, 2, 3])->flatMap(fn ($page) => collect($this->getJson("/api/care/recent?per_page=3&page=$page")->assertOk()->json('data'))->pluck('key'));

    expect($keys)->toHaveCount(8)->and($keys->unique())->toHaveCount(8);
    $this->getJson('/api/care/recent?per_page=3&page=3')->assertJsonPath('has_more', false);
});

it('shows the next care items and the latest history on the dashboard in one request', function () {
    [$user, $pet] = feedSetup();
    openTask($pet, '2026-10-13 18:00', ['title' => 'Dinner']);
    FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => now()->subHour()]);

    $this->getJson('/api/dashboard')->assertOk()
        ->assertJsonPath('care.upcoming.0.title', 'Dinner')
        ->assertJsonPath('care.recent.0.kind', 'feeding')
        ->assertJsonPath('care.counts', ['overdue' => 0, 'today' => 1, 'later' => 0])
        ->assertJsonPath('counts.tasks_today', 1)
        ->assertJsonPath('counts.upcoming_care', 1);
});

it('does not issue more care feed queries as history grows', function () {
    [$user, $pet] = feedSetup();
    $count = function () {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/care/recent')->assertOk();
        $this->getJson('/api/care/upcoming')->assertOk();

        return count(DB::getQueryLog());
    };
    FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => now()->subHours(20)]);
    openTask($pet, '2026-10-13 18:30');
    $few = $count();
    foreach (range(1, 15) as $i) {
        FeedingLog::create(['pet_id' => $pet->id, 'user_id' => $user->id, 'fed_at' => now()->subHours($i)]);
        openTask($pet, sprintf('2026-10-13 18:%02d', $i));
    }

    expect($count())->toBe($few);
});
