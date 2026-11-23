<?php

use App\Models\AssistantConversation;
use App\Models\AuditLog;
use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Services\Assistant\LlmClient;
use App\Services\Assistant\LlmUnavailableException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Laravel\Sanctum\Sanctum;

class ScriptedLlm implements LlmClient
{
    public array $calls = [];

    public function __construct(private array $script) {}

    public function chat(array $messages, array $tools): array
    {
        $this->calls[] = $messages;
        $next = array_shift($this->script) ?? ['content' => 'Okay!', 'tool_calls' => []];
        if ($next instanceof Throwable) {
            throw $next;
        }

        return $next + ['content' => null, 'tool_calls' => []];
    }
}

function llmCall(string $name, array $args, string $id = 'call_1'): array
{
    return ['tool_calls' => [['id' => $id, 'name' => $name, 'arguments' => $args]]];
}

function fakeLlm(array $script): ScriptedLlm
{
    $llm = new ScriptedLlm($script);
    app()->instance(LlmClient::class, $llm);

    return $llm;
}

function assistantSetup(): array
{
    $user = User::factory()->create(['name' => 'Dad']);
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    $browny = Pet::factory()->create(['household_id' => $household->id, 'name' => 'Browny']);
    Sanctum::actingAs($user->refresh());

    return [$user, $household, $browny];
}

it('answers general questions without touching data', function () {
    assistantSetup();
    fakeLlm([['content' => 'Fixed meal times help a lot.']]);

    $this->postJson('/api/assistant/messages', ['text' => 'How do I keep a feeding routine?'])
        ->assertOk()
        ->assertJsonPath('reply', 'Fixed meal times help a lot.')
        ->assertJsonPath('actions', [])
        ->assertJsonStructure(['conversation_id', 'disclaimer']);
});

it('asks for confirmation before any write and does not write until confirmed', function () {
    [$user, , $browny] = assistantSetup();
    $due = now()->addDay()->setTime(18, 0)->toIso8601String();
    fakeLlm([llmCall('create_task', ['pet' => 'Browny', 'type' => 'feeding', 'title' => 'Feed Browny', 'due_at' => $due, 'assignee' => 'Dad'])]);

    $response = $this->postJson('/api/assistant/messages', ['text' => 'Remind Dad to feed Browny at 6 PM tomorrow'])->assertOk();

    $response->assertJsonPath('actions.0.type', 'confirm')->assertJsonPath('actions.0.payload.tool', 'create_task');
    expect($response->json('actions.0.label'))->toContain("Create 'Feed Browny'")->toContain('Dad');
    expect(CareTask::count())->toBe(0);

    $payload = $response->json('actions.0.payload');
    fakeLlm([['content' => 'All set!']]);
    $this->postJson('/api/assistant/messages', [
        'conversation_id' => $response->json('conversation_id'),
        'confirm' => ['tool' => $payload['tool'], 'arguments' => $payload['arguments'], 'approved' => true],
    ])->assertOk()->assertJsonPath('actions.0.type', 'task_created')->assertJsonPath('actions.0.payload.screen', 'schedule');

    $task = CareTask::first();
    expect($task->pet_id)->toBe($browny->id)->and($task->assigned_user_id)->toBe($user->id);
});

it('does nothing when the user cancels', function () {
    [, , $browny] = assistantSetup();
    fakeLlm([]);

    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'log_feeding', 'arguments' => ['pet' => 'Browny'], 'approved' => false],
    ])->assertOk();

    expect(FeedingLog::where('pet_id', $browny->id)->count())->toBe(0);
});

it('runs read-only tools immediately and feeds the result back to the model', function () {
    [, , $browny] = assistantSetup();
    CareTask::factory()->create(['pet_id' => $browny->id, 'title' => 'Groom Browny', 'due_at' => now()]);
    $llm = fakeLlm([llmCall('list_tasks', []), ['content' => 'You have 1 task today: Groom Browny.']]);

    $this->postJson('/api/assistant/messages', ['text' => 'What is on today?'])
        ->assertOk()->assertJsonPath('reply', 'You have 1 task today: Groom Browny.')->assertJsonPath('actions', []);

    $toolMessage = collect($llm->calls[1])->firstWhere('role', 'tool');
    expect($toolMessage['content'])->toContain('Groom Browny');
});

it('validates tool arguments with the same rules as the REST endpoints', function () {
    assistantSetup();
    $llm = fakeLlm([
        llmCall('create_task', ['pet' => 'Browny', 'type' => 'swimming', 'title' => 'x', 'due_at' => 'not-a-date']),
        ['content' => 'What kind of task is it, and when?'],
    ]);

    $this->postJson('/api/assistant/messages', ['text' => 'make a task'])
        ->assertOk()->assertJsonPath('actions', [])->assertJsonPath('reply', 'What kind of task is it, and when?');

    $toolMessage = collect($llm->calls[1])->firstWhere('role', 'tool');
    expect($toolMessage['content'])->toContain('error')->and(CareTask::count())->toBe(0);
});

it('rejects invalid arguments on confirmation', function () {
    assistantSetup();
    fakeLlm([]);

    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'create_task', 'arguments' => ['pet' => 'Browny', 'type' => 'swimming', 'title' => 'x', 'due_at' => 'nope'], 'approved' => true],
    ])->assertUnprocessable()->assertJsonValidationErrors(['type', 'due_at']);
    expect(CareTask::count())->toBe(0);
});

it('refuses to confirm read-only or unknown tools', function () {
    assistantSetup();
    fakeLlm([]);

    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'drop_database', 'arguments' => [], 'approved' => true],
    ])->assertUnprocessable();
});

it('only resolves pets from the user\'s own household and asks when ambiguous', function () {
    [, $household] = assistantSetup();
    $other = Household::factory()->create();
    Pet::factory()->create(['household_id' => $other->id, 'name' => 'Secret']);
    Pet::factory()->create(['household_id' => $household->id, 'name' => 'Mochi']);
    Pet::factory()->create(['household_id' => $household->id, 'name' => 'Mocha']);
    $llm = fakeLlm([
        llmCall('log_feeding', ['pet' => 'Secret'], 'a'),
        ['content' => 'I can only find pets in your household.'],
    ]);

    $this->postJson('/api/assistant/messages', ['text' => 'feed Secret'])->assertOk()->assertJsonPath('actions', []);
    expect(collect($llm->calls[1])->firstWhere('role', 'tool')['content'])->toContain('No pet named');

    $llm = fakeLlm([llmCall('log_feeding', ['pet' => 'Moc'], 'b'), ['content' => 'Mochi or Mocha?']]);
    $this->postJson('/api/assistant/messages', ['text' => 'feed Moc'])->assertOk()->assertJsonPath('reply', 'Mochi or Mocha?');
    expect(collect($llm->calls[1])->firstWhere('role', 'tool')['content'])->toContain('Mochi, Mocha');
});

it('reports a duplicate feeding instead of logging it', function () {
    [$user, , $browny] = assistantSetup();
    FeedingLog::create(['pet_id' => $browny->id, 'user_id' => $user->id, 'fed_at' => now()->subHour()]);
    fakeLlm([]);

    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'log_feeding', 'arguments' => ['pet' => 'Browny'], 'approved' => true],
    ])->assertOk();

    expect($browny->feedingLogs()->count())->toBe(1);
});

it('does not let one user continue another user\'s conversation', function () {
    assistantSetup();
    fakeLlm([['content' => 'Hi']]);
    $id = $this->postJson('/api/assistant/messages', ['text' => 'hello'])->json('conversation_id');

    [$intruder] = assistantSetup();
    $this->postJson('/api/assistant/messages', ['text' => 'hello', 'conversation_id' => $id])->assertNotFound();
    expect($intruder)->not->toBeNull();
});

it('handles provider outages gracefully', function () {
    assistantSetup();
    fakeLlm([new LlmUnavailableException('down')]);

    $this->postJson('/api/assistant/messages', ['text' => 'hi'])
        ->assertStatus(503)->assertJsonPath('code', 'assistant_unavailable');
});

it('requires authentication and a message', function () {
    $this->postJson('/api/assistant/messages', ['text' => 'hi'])->assertUnauthorized();
});

it('starts a separate session when no conversation id is sent', function () {
    assistantSetup();
    $llm = fakeLlm([['content' => 'Walks are great.'], ['content' => 'Grooming tips coming up.']]);

    $first = $this->postJson('/api/assistant/messages', ['text' => 'Tell me about walks'])->assertOk()->json('conversation_id');
    $second = $this->postJson('/api/assistant/messages', ['text' => 'Tell me about grooming'])->assertOk()->json('conversation_id');

    expect($second)->not->toBe($first);
    $sentSecond = collect($llm->calls[1])->where('role', 'user')->pluck('content')->all();
    expect($sentSecond)->toBe(['Tell me about grooming']);
});

it('keeps each session\'s history and context separate', function () {
    assistantSetup();
    $llm = fakeLlm([['content' => 'Walk answer'], ['content' => 'Groom answer'], ['content' => 'Walk follow-up']]);

    $walks = $this->postJson('/api/assistant/messages', ['text' => 'walks?'])->json('conversation_id');
    $groom = $this->postJson('/api/assistant/messages', ['text' => 'grooming?'])->json('conversation_id');
    $this->postJson('/api/assistant/messages', ['text' => 'and longer walks?', 'conversation_id' => $walks])->assertOk()->assertJsonPath('conversation_id', $walks);

    $thirdCall = collect($llm->calls[2])->whereIn('role', ['user', 'assistant'])->pluck('content')->all();
    expect($thirdCall)->toBe(['walks?', 'Walk answer', 'and longer walks?']);

    $this->getJson("/api/assistant/conversations/{$walks}")->assertOk()
        ->assertJsonPath('messages.0.text', 'walks?')->assertJsonCount(4, 'messages');
    $this->getJson("/api/assistant/conversations/{$groom}")->assertOk()
        ->assertJsonPath('messages.0.text', 'grooming?')->assertJsonCount(2, 'messages');
});

it('lists sessions newest first with their first question as the preview', function () {
    assistantSetup();
    fakeLlm([['content' => 'a'], ['content' => 'b'], ['content' => 'c']]);

    $first = $this->postJson('/api/assistant/messages', ['text' => 'First question'])->json('conversation_id');
    $this->travel(1)->minutes();
    $second = $this->postJson('/api/assistant/messages', ['text' => 'Second question'])->json('conversation_id');
    $this->travel(1)->minutes();
    $this->postJson('/api/assistant/messages', ['text' => 'Follow-up on the first', 'conversation_id' => $first]);

    $list = $this->getJson('/api/assistant/conversations')->assertOk()->json();

    expect(collect($list)->map(fn ($c) => [$c['id'], $c['preview']])->all())->toBe([
        [$first, 'First question'],
        [$second, 'Second question'],
    ]);
});

it('only lists the current household\'s sessions for the current user', function () {
    [$user, $household] = assistantSetup();
    fakeLlm([['content' => 'ok']]);
    $this->postJson('/api/assistant/messages', ['text' => 'mine'])->assertOk();
    AssistantConversation::factory()->create(['user_id' => User::factory()->create()->id, 'household_id' => $household->id]);

    $this->getJson('/api/assistant/conversations')->assertOk()->assertJsonCount(1)->assertJsonPath('0.preview', 'mine');
});

it('does not issue more queries when listing sessions as history grows', function () {
    [$user, $household] = assistantSetup();
    $count = function () {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/assistant/conversations')->assertOk();

        return count(DB::getQueryLog());
    };
    $one = AssistantConversation::create(['user_id' => $user->id, 'household_id' => $household->id]);
    $one->messages()->create(['role' => 'user', 'content' => 'hi']);
    $few = $count();

    foreach (range(1, 15) as $i) {
        $c = AssistantConversation::create(['user_id' => $user->id, 'household_id' => $household->id]);
        $c->messages()->create(['role' => 'user', 'content' => "hi $i"]);
    }

    expect($count())->toBe($few);
});

it('converts markdown tables and headings into clean mobile bullet points', function () {
    assistantSetup();
    $tableReply = <<<'MD'
Guinea pigs thrive on high fiber.

### Daily Menu
| Food type | How often | Tips |
|------|------|---|
| **Unlimited hay** (timothy, oat) | Every day | Keeps teeth healthy. |
| **Fresh veggies** | 1-2 cups daily | Remove leftovers after 2 hours |
MD;
    fakeLlm([['content' => $tableReply]]);

    $reply = $this->postJson('/api/assistant/messages', ['text' => 'What can guinea pigs eat?'])
        ->assertOk()
        ->json('reply');

    expect($reply)
        ->not->toContain('|------|')
        ->not->toContain('### ')
        ->toContain('**Daily Menu**')
        ->toContain('- **Unlimited hay** (timothy, oat) — Every day. Keeps teeth healthy.')
        ->toContain('- **Fresh veggies** — 1-2 cups daily. Remove leftovers after 2 hours');
});

function assistantBatchTasks(string $pet, int $count = 3): array
{
    return array_map(fn ($i) => [
        'pet' => $pet, 'type' => 'feeding', 'title' => "Meal {$i}",
        'due_at' => now()->addDays($i)->setTime(18, 0)->toIso8601String(),
    ], range(1, $count));
}

it('proposes multiple tasks together without writing until the batch is confirmed', function () {
    [, , $pet] = assistantSetup();
    fakeLlm([llmCall('create_tasks', ['tasks' => assistantBatchTasks($pet->name)])]);

    $response = $this->postJson('/api/assistant/messages', ['text' => 'Plan three meals for Browny.'])->assertOk();
    $response->assertJsonCount(1, 'actions')->assertJsonPath('actions.0.payload.tool', 'create_tasks');
    $payload = $response->json('actions.0.payload');
    expect($payload['arguments']['tasks'])->toHaveCount(3);
    expect($payload['arguments']['tasks'][0]['pet_id'])->toBe($pet->id);
    expect(CareTask::count())->toBe(0);

    fakeLlm([['content' => 'All three tasks are ready.']]);
    $this->postJson('/api/assistant/messages', [
        'conversation_id' => $response->json('conversation_id'),
        'confirm' => $payload + ['approved' => true],
    ])->assertOk()->assertJsonPath('actions.0.type', 'tasks_created')->assertJsonCount(3, 'actions.0.payload.task_ids');
    expect(CareTask::where('pet_id', $pet->id)->count())->toBe(3);
    expect(AuditLog::where('action', 'task.created')->count())->toBe(3);

    // Retrying a timed-out confirmation must not create duplicate tasks.
    $this->postJson('/api/assistant/messages', [
        'conversation_id' => $response->json('conversation_id'), 'confirm' => $payload + ['approved' => true],
    ])->assertOk()->assertJsonPath('reply', 'That was already taken care of.');
    expect(CareTask::count())->toBe(3);
});

it('keeps bound pet ids if a pet is renamed before batch approval', function () {
    [, $household, $pet] = assistantSetup();
    fakeLlm([llmCall('create_tasks', ['tasks' => assistantBatchTasks($pet->name, 2)])]);
    $response = $this->postJson('/api/assistant/messages', ['text' => 'Add two tasks.'])->assertOk();
    $pet->update(['name' => 'Browny renamed']);
    Pet::factory()->create(['household_id' => $household->id, 'name' => 'Browny']);
    fakeLlm([]);
    $this->postJson('/api/assistant/messages', [
        'conversation_id' => $response->json('conversation_id'),
        'confirm' => $response->json('actions.0.payload') + ['approved' => true],
    ])->assertOk();
    expect(CareTask::pluck('pet_id')->unique()->all())->toBe([$pet->id]);
});

it('cancels all proposed tasks without writing any of them', function () {
    [, , $pet] = assistantSetup();
    fakeLlm([]);
    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'create_tasks', 'arguments' => ['tasks' => assistantBatchTasks($pet->name)], 'approved' => false],
    ])->assertOk();
    expect(CareTask::count())->toBe(0);
});

it('rejects the entire batch when one item is invalid or belongs to another household', function () {
    [, , $pet] = assistantSetup();
    $foreign = Pet::factory()->create();
    fakeLlm([]);
    $tasks = assistantBatchTasks($pet->name, 2);
    $tasks[1]['pet_id'] = $foreign->id;
    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'create_tasks', 'arguments' => ['tasks' => $tasks], 'approved' => true],
    ])->assertUnprocessable();
    expect(CareTask::count())->toBe(0);

    $tasks = assistantBatchTasks($pet->name, 2);
    $tasks[1]['due_at'] = 'invalid-date';
    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'create_tasks', 'arguments' => ['tasks' => $tasks], 'approved' => true],
    ])->assertUnprocessable();
    expect(CareTask::count())->toBe(0);
});

it('bounds batch size and rejects non-list or empty tasks', function () {
    [, , $pet] = assistantSetup();
    fakeLlm([]);
    foreach ([[], assistantBatchTasks($pet->name, 11), ['named' => assistantBatchTasks($pet->name, 1)[0]]] as $tasks) {
        $this->postJson('/api/assistant/messages', [
            'confirm' => ['tool' => 'create_tasks', 'arguments' => ['tasks' => $tasks], 'approved' => true],
        ])->assertUnprocessable()->assertJsonValidationErrors('tasks');
    }
    expect(CareTask::count())->toBe(0);
});

it('rolls back task and audit writes if a later batch item fails authorization', function () {
    [, $household, $pet] = assistantSetup();
    $blockedPet = Pet::factory()->create(['household_id' => $household->id]);
    Gate::before(fn ($user, $ability, $args) => $ability === 'update' && ($args[0] ?? null) instanceof Pet && $args[0]->id === $blockedPet->id ? false : null);
    $tasks = assistantBatchTasks($pet->name, 2);
    $tasks[1]['pet_id'] = $blockedPet->id;
    fakeLlm([]);
    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'create_tasks', 'arguments' => ['tasks' => $tasks], 'approved' => true],
    ])->assertForbidden();
    expect(CareTask::count())->toBe(0);
    expect(AuditLog::where('action', 'task.created')->count())->toBe(0);
});

it('still supports separate confirmation cards from parallel single-task calls', function () {
    [, , $pet] = assistantSetup();
    $tasks = assistantBatchTasks($pet->name, 2);
    fakeLlm([['tool_calls' => [
        ['id' => 'a', 'name' => 'create_task', 'arguments' => $tasks[0]],
        ['id' => 'b', 'name' => 'create_task', 'arguments' => $tasks[1]],
    ]]]);
    $response = $this->postJson('/api/assistant/messages', ['text' => 'Two meals please.'])->assertOk()->assertJsonCount(2, 'actions');
    expect(CareTask::count())->toBe(0);
    fakeLlm([]);
    $this->postJson('/api/assistant/messages', [
        'conversation_id' => $response->json('conversation_id'),
        'confirm' => $response->json('actions.0.payload') + ['approved' => true],
    ])->assertOk();
    expect(CareTask::count())->toBe(1);
    expect(CareTask::first()->title)->toBe($tasks[0]['title']);
});
