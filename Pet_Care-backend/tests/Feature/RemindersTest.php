<?php

use App\Jobs\SendPushNotification;
use App\Models\CareTask;
use App\Models\DeviceToken;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

function householdWithMember(array $prefs = []): array
{
    $user = User::factory()->create();
    $user->notificationPreference()->create($prefs);
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);

    return [$user, $household];
}

beforeEach(fn () => Cache::flush());

it('queues a friendly feeding reminder and respects the feeding toggle', function () {
    Bus::fake();
    [, $household] = householdWithMember(['feeding' => true]);
    [, $quietHousehold] = householdWithMember(['feeding' => false]);
    Pet::factory()->create(['household_id' => $household->id, 'name' => 'Mochi']);
    Pet::factory()->create(['household_id' => $quietHousehold->id]);

    $this->artisan('petcare:send-reminders')->assertSuccessful();

    Bus::assertDispatchedTimes(SendPushNotification::class, 1);
    Bus::assertDispatched(SendPushNotification::class, fn ($job) => str_contains($job->body, 'Mochi') && ! str_contains(strtolower($job->body), 'late'));
});

it('stores an in-app notification record when a reminder is sent', function () {
    Http::fake(['*' => Http::response(['data' => []])]);
    [$user, $household] = householdWithMember();
    Pet::factory()->create(['household_id' => $household->id]);

    $this->artisan('petcare:send-reminders')->assertSuccessful();

    $row = $user->appNotifications()->first();
    expect($user->appNotifications()->count())->toBe(1)
        ->and($row->title)->toBe('Mealtime check-in')
        ->and($row->data['screen'])->toBe('pet')
        ->and($row->read_at)->toBeNull();

    $listed = $this->actingAs($user, 'sanctum')->getJson('/api/notifications')->assertOk()->json();
    expect($listed['unread'])->toBe(1)->and($listed['data'])->toHaveCount(1);

    $this->actingAs($user, 'sanctum')->postJson("/api/notifications/{$row->id}/read")->assertOk();
    expect($row->refresh()->read_at)->not->toBeNull();
});

it('keeps one in-app row per task and hides it once the task is done', function () {
    Http::fake(['*' => Http::response(['data' => []])]);
    [$user, $household] = householdWithMember(['feeding' => false]);
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    $task = CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => now()->addMinutes(5)]);

    foreach (range(1, 3) as $_) {
        SendPushNotification::dispatchSync($user->id, 'Care task coming up', 'x is due now.', ['screen' => 'schedule', 'kind' => 'task', 'task_id' => $task->id]);
    }
    expect($user->appNotifications()->count())->toBe(1);

    $this->actingAs($user, 'sanctum');
    expect($this->getJson('/api/notifications')->json('data'))->toHaveCount(1);

    $task->update(['completed_at' => now()]);
    $listed = $this->getJson('/api/notifications')->assertOk()->json();
    expect($listed['data'])->toBeEmpty()->and($listed['unread'])->toBe(0);
});

it('hides a mealtime notification once the pet has been fed', function () {
    Http::fake(['*' => Http::response(['data' => []])]);
    [$user, $household] = householdWithMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    SendPushNotification::dispatchSync($user->id, 'Mealtime check-in', 'hungry', ['screen' => 'pet', 'pet_id' => $pet->id, 'kind' => 'feeding']);

    $this->actingAs($user, 'sanctum');
    expect($this->getJson('/api/notifications')->json('data'))->toHaveCount(1);

    $pet->feedingLogs()->create(['user_id' => $user->id, 'fed_at' => now()->addMinute()]);
    expect($this->getJson('/api/notifications')->json('data'))->toBeEmpty();
});

it('does not repeat a reminder inside the throttle window', function () {
    Bus::fake();
    [, $household] = householdWithMember();
    Pet::factory()->create(['household_id' => $household->id]);

    $this->artisan('petcare:send-reminders');
    $this->artisan('petcare:send-reminders');

    Bus::assertDispatchedTimes(SendPushNotification::class, 1);
});

it('skips medication reminders when the medication toggle is off', function () {
    Bus::fake();
    [$user, $household] = householdWithMember(['medication' => false, 'feeding' => false]);
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    CareTask::factory()->create(['pet_id' => $pet->id, 'type' => 'medication', 'assigned_user_id' => $user->id, 'due_at' => now()->addMinutes(10)]);

    $this->artisan('petcare:send-reminders');

    Bus::assertNotDispatched(SendPushNotification::class);
});

it('sends weekly summaries only to opted-in members', function () {
    Bus::fake();
    householdWithMember(['weekly_summary' => true]);
    householdWithMember(['weekly_summary' => false]);

    $this->artisan('petcare:send-reminders --weekly')->assertSuccessful();

    Bus::assertDispatchedTimes(SendPushNotification::class, 1);
});

it('posts to Expo push and drops unregistered tokens', function () {
    Http::fake(['*' => Http::response(['data' => [['status' => 'error', 'details' => ['error' => 'DeviceNotRegistered']]]])]);
    [$user] = householdWithMember();
    DeviceToken::create(['user_id' => $user->id, 'token' => 'ExponentPushToken[dead]']);

    SendPushNotification::dispatchSync($user->id, 'Hi', 'Hello');

    Http::assertSentCount(1);
    expect(DeviceToken::count())->toBe(0);
});

it('logs and retries transient Expo request failures', function () {
    Http::fake(['*' => Http::response([], 503)]);
    [$user] = householdWithMember();
    DeviceToken::create(['user_id' => $user->id, 'token' => 'ExponentPushToken[test]']);
    Log::shouldReceive('warning')->once()->with('push.request_error', [
        'user_id' => $user->id,
        'http_status' => 503,
        'retrying' => true,
    ]);

    expect(fn () => SendPushNotification::dispatchSync($user->id, 'Hi', 'Hello'))
        ->toThrow(RuntimeException::class, 'HTTP 503');
});

it('logs permanent Expo request failures without retrying', function () {
    Http::fake(['*' => Http::response([], 400)]);
    [$user] = householdWithMember();
    DeviceToken::create(['user_id' => $user->id, 'token' => 'ExponentPushToken[test]']);
    Log::shouldReceive('warning')->once()->with('push.request_error', [
        'user_id' => $user->id,
        'http_status' => 400,
        'retrying' => false,
    ]);

    SendPushNotification::dispatchSync($user->id, 'Hi', 'Hello');

    Http::assertSentCount(1);
    expect(DeviceToken::count())->toBe(1);
});
