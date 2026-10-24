<?php

use App\Models\CareTask;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Models\XpEvent;
use App\Services\Assistant\LlmClient;
use Laravel\Sanctum\Sanctum;

function hardeningUser(): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    $pet = Pet::factory()->create(['household_id' => $household->id, 'name' => 'Browny']);
    Sanctum::actingAs($user->refresh());

    return [$user, $household, $pet];
}

it('filters tasks by an explicit time range so local days work in any timezone', function () {
    [, , $pet] = hardeningUser();
    $inside = CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => '2026-10-10T23:30:00Z', 'title' => 'Early local morning']);
    CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => '2026-10-11T17:00:00Z', 'title' => 'Next local day']);

    $response = $this->getJson('/api/tasks?'.http_build_query(['from' => '2026-10-10T16:00:00Z', 'to' => '2026-10-11T15:59:59Z']))->assertOk();

    expect($response->json('data'))->toHaveCount(1)->and($response->json('data.0.id'))->toBe($inside->id);
});

it('rejects completing a task whose due day has not arrived', function () {
    [, , $pet] = hardeningUser();
    $future = CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => now()->addDay()]);
    $today = CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => now()->addHour()]);

    $this->postJson("/api/tasks/{$future->id}/complete")->assertStatus(422);
    expect($future->refresh()->completed_at)->toBeNull();
    $this->postJson("/api/tasks/{$today->id}/complete")->assertOk();

    $listed = $this->getJson('/api/tasks?per_page=100')->assertOk()->json('data');
    expect(collect($listed)->firstWhere('id', $future->id)['can_complete'])->toBeFalse();
    expect(collect($listed)->firstWhere('id', $today->id)['can_complete'])->toBeTrue();
});

it('evaluates the not-due check in the user timezone so evening UTC tasks due tomorrow in Manila are blocked', function () {
    [, , $pet] = hardeningUser();
    $this->travelTo('2026-10-14T14:00:00Z'); // 10 PM Manila on Oct 14
    $tomorrowManila = CareTask::factory()->create(['pet_id' => $pet->id, 'due_at' => '2026-10-14T22:00:00Z']); // 6 AM Oct 15 in Manila, still Oct 14 in UTC

    $this->withHeader('X-Timezone', 'Asia/Manila')->postJson("/api/tasks/{$tomorrowManila->id}/complete")
        ->assertStatus(422)
        ->assertJsonPath('message', 'Task is not due until 2026-10-15');

    $listed = $this->withHeader('X-Timezone', 'Asia/Manila')->getJson('/api/tasks?per_page=100')->assertOk()->json('data');
    expect(collect($listed)->firstWhere('id', $tomorrowManila->id)['can_complete'])->toBeFalse();
});

it('awards XP only once even if a task is completed repeatedly', function () {
    [$user, $household, $pet] = hardeningUser();
    $task = CareTask::factory()->create(['pet_id' => $pet->id]);

    foreach (range(1, 3) as $_) {
        $this->postJson("/api/tasks/{$task->id}/complete")->assertOk();
    }

    expect(XpEvent::where('household_id', $household->id)->count())->toBe(1);
});

it('executes a confirmed assistant action only once when the confirmation is replayed', function () {
    hardeningUser();
    $due = now()->addDay()->toIso8601String();
    $llm = new class([['tool_calls' => [['id' => 'c1', 'name' => 'create_task', 'arguments' => ['pet' => 'Browny', 'type' => 'feeding', 'title' => 'Feed Browny', 'due_at' => $due]]]], ['content' => 'Done']]) implements LlmClient
    {
        public function __construct(private array $script) {}

        public function chat(array $messages, array $tools): array
        {
            return (array_shift($this->script) ?? ['content' => 'ok']) + ['content' => null, 'tool_calls' => []];
        }
    };
    app()->instance(LlmClient::class, $llm);

    $pending = $this->postJson('/api/assistant/messages', ['text' => 'Feed Browny tomorrow'])->assertOk();
    $payload = $pending->json('actions.0.payload');
    expect($payload['id'])->toBeString();

    $confirm = ['conversation_id' => $pending->json('conversation_id'), 'confirm' => ['id' => $payload['id'], 'tool' => $payload['tool'], 'arguments' => $payload['arguments'], 'approved' => true]];
    $this->postJson('/api/assistant/messages', $confirm)->assertOk()->assertJsonPath('actions.0.type', 'task_created');
    $this->postJson('/api/assistant/messages', $confirm)->assertOk()->assertJsonPath('actions', []);

    expect(CareTask::count())->toBe(1);
});

it('lets a failed confirmation be retried', function () {
    hardeningUser();
    app()->instance(LlmClient::class, new class implements LlmClient
    {
        public function chat(array $messages, array $tools): array
        {
            return ['content' => 'ok', 'tool_calls' => []];
        }
    });
    $confirm = ['confirm' => ['id' => 'abc', 'tool' => 'create_task', 'arguments' => ['pet' => 'Nobody', 'type' => 'feeding', 'title' => 'x', 'due_at' => now()->addDay()->toIso8601String()], 'approved' => true]];

    $this->postJson('/api/assistant/messages', $confirm)->assertUnprocessable();
    Pet::factory()->create(['household_id' => User::first()->current_household_id, 'name' => 'Nobody']);
    $this->postJson('/api/assistant/messages', $confirm)->assertOk()->assertJsonPath('actions.0.type', 'task_created');
});

it('expires API tokens', function () {
    expect(config('sanctum.expiration'))->toBeInt()->toBeGreaterThan(0);
});

it('rejects tokens older than the configured expiration', function () {
    $user = User::factory()->create();
    $token = $user->createToken('mobile');
    $token->accessToken->forceFill(['created_at' => now()->subMinutes(config('sanctum.expiration') + 5)])->save();

    $this->withToken($token->plainTextToken)->getJson('/api/auth/me')->assertUnauthorized();
});

it('hides internal model names when a record is not found', function () {
    hardeningUser();

    $this->getJson('/api/pets/999999')->assertNotFound()->assertExactJson(['message' => 'Resource not found.']);
});
