<?php

use App\Models\CareTask;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Services\Assistant\AssistantTools;
use App\Services\Assistant\LlmClient;
use Laravel\Sanctum\Sanctum;

class SecurityScriptedLlm implements LlmClient
{
    public function __construct(private array $script) {}

    public function chat(array $messages, array $tools): array
    {
        $next = array_shift($this->script) ?? ['content' => 'Okay!', 'tool_calls' => []];

        return $next + ['content' => null, 'tool_calls' => []];
    }
}

function secAssistantSetup(): array
{
    $user = User::factory()->create(['name' => 'Dad']);
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => 'owner']);
    $user->update(['current_household_id' => $household->id]);
    $pet = Pet::factory()->create(['household_id' => $household->id, 'name' => 'Ginger']);
    Sanctum::actingAs($user->refresh());

    return [$user, $household, $pet];
}

function secFakeLlm(array $script): void
{
    app()->instance(LlmClient::class, new SecurityScriptedLlm($script));
}

function secLlmCall(string $name, array $args, string $id = 'call_1'): array
{
    return ['tool_calls' => [['id' => $id, 'name' => $name, 'arguments' => $args]]];
}

it('discloses auto_remind fan-out and due dates in the confirm label', function () {
    [, , $pet] = secAssistantSetup();
    $tools = app(AssistantTools::class);
    $user = User::first();

    $label = $tools->describe('create_task', [
        'pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Feed Ginger',
        'due_at' => now()->addDay()->toIso8601String(), 'auto_remind' => true,
    ], $user);
    expect($label)->toContain('hourly')->toContain('until done');

    $quiet = $tools->describe('create_task', [
        'pet_id' => $pet->id, 'type' => 'feeding', 'title' => 'Feed Ginger',
        'due_at' => now()->addDay()->toIso8601String(), 'auto_remind' => false,
    ], $user);
    expect($quiet)->not->toContain('hourly');

    $note = $tools->describe('add_medical_note', [
        'pet_id' => $pet->id, 'title' => 'Rabies shot', 'date' => '2026-01-10', 'next_due_date' => '2027-01-10',
    ], $user);
    expect($note)->toContain('Jan 10, 2026')->toContain('next due Jan 10, 2027');
});

it('surfaces auto_remind on the pending confirm card via the API', function () {
    secAssistantSetup();
    secFakeLlm([
        secLlmCall('create_task', [
            'pet' => 'Ginger', 'type' => 'feeding', 'title' => 'Feed Ginger',
            'due_at' => now()->addDay()->toIso8601String(), 'auto_remind' => true,
        ]),
    ]);

    $response = $this->postJson('/api/assistant/messages', ['text' => 'Keep reminding us until Ginger is fed'])->assertOk();

    expect($response->json('actions.0.label'))->toContain('hourly');
    expect(CareTask::count())->toBe(0);
});

it('binds a pending confirm to the resolved pet id, not the name', function () {
    [, , $ginger] = secAssistantSetup();
    $due = now()->addDay()->toIso8601String();
    secFakeLlm([
        secLlmCall('create_task', ['pet' => 'Ginger', 'type' => 'feeding', 'title' => 'Feed', 'due_at' => $due]),
    ]);

    $response = $this->postJson('/api/assistant/messages', ['text' => 'Feed Ginger tomorrow'])->assertOk();
    $payload = $response->json('actions.0.payload');

    expect($payload['arguments']['pet_id'])->toBe($ginger->id);

    // Rename-swap between proposal and confirm: another pet now owns the name
    // "Ginger", but the write must still land on the originally described pet.
    $ginger->update(['name' => 'Miso']);
    Pet::factory()->create(['household_id' => $ginger->household_id, 'name' => 'Ginger']);

    secFakeLlm([['content' => 'Done!']]);
    $this->postJson('/api/assistant/messages', [
        'conversation_id' => $response->json('conversation_id'),
        'confirm' => ['tool' => $payload['tool'], 'arguments' => $payload['arguments'], 'approved' => true],
    ])->assertOk();

    $task = CareTask::firstOrFail();
    expect($task->pet_id)->toBe($ginger->id);
    expect($task->pet->name)->toBe('Miso');
});

it('fails closed when the confirmed pet id is not in the household', function () {
    secAssistantSetup();
    $outsider = Pet::factory()->create(); // different household via factory
    secFakeLlm([]);

    $this->postJson('/api/assistant/messages', [
        'confirm' => ['tool' => 'log_feeding', 'arguments' => ['pet_id' => $outsider->id], 'approved' => true],
    ])->assertUnprocessable();
});
