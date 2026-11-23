<?php

namespace App\Services\Assistant;

use App\Http\Requests\StoreMedicalRecordRequest;
use App\Http\Requests\StoreTaskRequest;
use App\Models\AuditLog;
use App\Models\CareTask;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Services\FeedingService;
use App\Services\GamificationService;
use App\Services\TaskCompletionService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class AssistantTools
{
    public const WRITE = ['create_task', 'create_tasks', 'complete_task', 'log_feeding', 'add_medical_note'];

    public const MAX_BATCH_TASKS = 10;

    public function __construct(private FeedingService $feeding, private GamificationService $gamification, private TaskCompletionService $completer) {}

    public function isWrite(string $tool): bool
    {
        return in_array($tool, self::WRITE, true);
    }

    public function isKnown(string $tool): bool
    {
        return in_array($tool, array_column($this->definitions(), 'name'), true);
    }

    /** @return array<int, array{name: string, description: string, parameters: array}> */
    public function definitions(): array
    {
        $pet = ['type' => 'string', 'description' => 'Name of a pet in the household'];
        $task = [
            'type' => 'object',
            'properties' => [
                'pet' => $pet,
                'type' => ['type' => 'string', 'enum' => CareTask::TYPES],
                'title' => ['type' => 'string'],
                'due_at' => ['type' => 'string', 'description' => 'ISO 8601 date-time'],
                'assignee' => ['type' => 'string', 'description' => 'Name of a household member (optional)'],
                'auto_remind' => ['type' => 'boolean', 'description' => 'If true, re-notify the household every hour until the task is done (optional)'],
            ],
            'required' => ['pet', 'type', 'title', 'due_at'],
        ];

        return [
            ['name' => 'create_task', 'description' => 'Create one care task for a pet. Requires user confirmation.', 'parameters' => $task],
            ['name' => 'create_tasks', 'description' => 'Create 1 to 10 care tasks together. Use when a message requests several tasks, including tasks for different household pets. Requires user confirmation for the entire batch.', 'parameters' => [
                'type' => 'object',
                'properties' => ['tasks' => ['type' => 'array', 'minItems' => 1, 'maxItems' => self::MAX_BATCH_TASKS, 'items' => $task]],
                'required' => ['tasks'],
            ]],
            ['name' => 'list_tasks', 'description' => 'List care tasks in a date range.', 'parameters' => [
                'type' => 'object',
                'properties' => [
                    'from' => ['type' => 'string', 'description' => 'Start date (YYYY-MM-DD), defaults to today'],
                    'to' => ['type' => 'string', 'description' => 'End date (YYYY-MM-DD), defaults to from'],
                    'pet' => $pet,
                ],
            ]],
            ['name' => 'complete_task', 'description' => 'Mark a task as done. Requires user confirmation.', 'parameters' => [
                'type' => 'object', 'properties' => ['task_id' => ['type' => 'integer']], 'required' => ['task_id'],
            ]],
            ['name' => 'log_feeding', 'description' => 'Log that a pet was fed. Checks for duplicate feedings. Requires user confirmation.', 'parameters' => [
                'type' => 'object', 'properties' => ['pet' => $pet], 'required' => ['pet'],
            ]],
            ['name' => 'add_medical_note', 'description' => 'Add a personal medical note or record for a pet. Requires user confirmation.', 'parameters' => [
                'type' => 'object',
                'properties' => [
                    'pet' => $pet,
                    'title' => ['type' => 'string'],
                    'date' => ['type' => 'string', 'description' => 'YYYY-MM-DD'],
                    'next_due_date' => ['type' => 'string', 'description' => 'YYYY-MM-DD (optional)'],
                ],
                'required' => ['pet', 'title', 'date'],
            ]],
            ['name' => 'get_pet_summary', 'description' => 'Get a summary of a pet: feeding, tasks and records.', 'parameters' => [
                'type' => 'object', 'properties' => ['pet' => $pet], 'required' => ['pet'],
            ]],
        ];
    }

    /**
     * Resolve names to ids and validate with the same rules as the REST endpoints.
     *
     * @return array<string, mixed> normalized arguments
     *
     * @throws ValidationException
     */
    public function validate(string $tool, array $args, User $user): array
    {
        $household = $user->activeHousehold();
        throw_unless($household, ValidationException::withMessages(['household' => ['No household found.']]));

        return match ($tool) {
            'create_task' => $this->validateCreateTask($args, $user, $household),
            'create_tasks' => $this->validateCreateTasks($args, $user, $household),
            'complete_task' => $this->validateComplete($args, $household),
            'log_feeding', 'get_pet_summary' => ['pet_id' => $this->petFromArgs($household, $args)->id],
            'add_medical_note' => $this->validateNote($args, $household),
            'list_tasks' => $this->validateList($args, $household),
            default => throw ValidationException::withMessages(['tool' => ["Unknown tool {$tool}."]]),
        };
    }

    public function execute(string $tool, array $normalized, User $user): array
    {
        $household = $user->activeHousehold();
        Log::info('assistant.tool', ['user_id' => $user->id, 'household_id' => $household?->id, 'tool' => $tool]);

        return DB::transaction(function () use ($tool, $normalized, $user, $household) {
            $result = match ($tool) {
                'create_task' => $this->createTask($normalized, $user),
                'create_tasks' => $this->createTasks($normalized, $user),
                'complete_task' => $this->completeTask($normalized, $user, $household),
                'log_feeding' => $this->logFeeding($normalized, $user),
                'add_medical_note' => $this->addNote($normalized, $user),
                'list_tasks' => $this->listTasks($normalized, $household),
                'get_pet_summary' => $this->petSummary($normalized, $user),
            };
            // Batch members use execute(create_task), including one audit entry per task.
            if ($tool !== 'create_tasks' && ($result['ok'] ?? false) && isset($result['action'])) {
                [$action, $type, $id] = match ($tool) {
                    'create_task' => ['task.created', 'task', $result['task_id']],
                    'complete_task' => ['task.completed', 'task', $result['task_id']],
                    'log_feeding' => ['feeding.logged', 'pet', $normalized['pet_id']],
                    'add_medical_note' => ['record.created', 'record', $result['record_id']],
                };
                AuditLog::create([
                    'user_id' => $user->id, 'household_id' => $household->id,
                    'action' => $action, 'subject_type' => $type, 'subject_id' => $id,
                    'result' => 'success', 'status_code' => 200, 'fields' => [],
                ]);
            }

            return $result;
        });
    }

    public function describe(string $tool, array $normalized, User $user): string
    {
        $pet = isset($normalized['pet_id']) ? Pet::find($normalized['pet_id']) : null;

        return match ($tool) {
            'create_tasks' => 'Create '.count($normalized['tasks'])." care tasks?\n".collect($normalized['tasks'])
                ->map(fn ($task) => '- '.$this->describe('create_task', $task, $user))->implode("\n"),
            'create_task' => sprintf(
                "Create '%s' for %s at %s%s%s?",
                $normalized['title'], $pet?->name,
                Carbon::parse($normalized['due_at'])->format('M j, g:i A'),
                isset($normalized['assigned_user_id']) ? ' for '.User::find($normalized['assigned_user_id'])?->name : '',
                ! empty($normalized['auto_remind']) ? ' — will remind everyone hourly until done' : '',
            ),
            'complete_task' => "Mark '".CareTask::find($normalized['task_id'])?->title."' as done?",
            'log_feeding' => "Log that {$pet?->name} was fed just now?",
            'add_medical_note' => sprintf(
                "Add '%s' to %s's records dated %s%s?",
                $normalized['title'], $pet?->name,
                Carbon::parse($normalized['date'])->format('M j, Y'),
                ! empty($normalized['next_due_date']) ? ' — next due '.Carbon::parse($normalized['next_due_date'])->format('M j, Y') : '',
            ),
            default => 'Continue?',
        };
    }

    private function validateCreateTask(array $args, User $user, Household $household): array
    {
        $pet = $this->petFromArgs($household, $args);
        $assignee = $this->memberFromArgs($household, $args);
        $data = [
            'pet_id' => $pet->id, 'assigned_user_id' => $assignee?->id,
            'type' => $args['type'] ?? null, 'title' => $args['title'] ?? null, 'due_at' => $args['due_at'] ?? null,
            'auto_remind' => (bool) ($args['auto_remind'] ?? false),
        ];

        return $this->check($data, StoreTaskRequest::rulesFor($user));
    }

    private function validateCreateTasks(array $args, User $user, Household $household): array
    {
        $data = $this->check($args, [
            'tasks' => ['required', 'array', 'list', 'min:1', 'max:'.self::MAX_BATCH_TASKS],
            'tasks.*' => ['required', 'array'],
        ]);

        return ['tasks' => array_map(fn ($task) => $this->validateCreateTask($task, $user, $household), $data['tasks'])];
    }

    private function validateComplete(array $args, Household $household): array
    {
        $data = $this->check($args, ['task_id' => ['required', 'integer']]);
        $exists = CareTask::whereIn('pet_id', $household->pets()->select('id'))->whereKey($data['task_id'])->exists();
        throw_unless($exists, ValidationException::withMessages(['task_id' => ['No such task in this household.']]));

        return $data;
    }

    private function validateNote(array $args, Household $household): array
    {
        $pet = $this->petFromArgs($household, $args);
        $data = ['title' => $args['title'] ?? null, 'date' => $args['date'] ?? null, 'next_due_date' => $args['next_due_date'] ?? null];

        return ['pet_id' => $pet->id] + $this->check($data, StoreMedicalRecordRequest::rulesFor());
    }

    private function validateList(array $args, Household $household): array
    {
        $out = $this->check($args, ['from' => ['nullable', 'date'], 'to' => ['nullable', 'date'], 'pet' => ['nullable', 'string']]);
        $out['pet_id'] = ! empty($args['pet_id']) || ! empty($args['pet']) ? $this->petFromArgs($household, $args)->id : null;

        return $out;
    }

    private function check(array $data, array $rules): array
    {
        return Validator::make($data, $rules)->validate();
    }

    /**
     * Prefer the normalized ids stored in a pending confirmation (so a rename
     * between proposal and approval cannot redirect the write); fall back to
     * resolving the raw name when no id was captured. Fails closed when the id
     * is no longer in the household.
     */
    private function petFromArgs(Household $household, array $args): Pet
    {
        if (! empty($args['pet_id'])) {
            $pet = $household->pets()->whereKey($args['pet_id'])->first();
            throw_unless($pet, ValidationException::withMessages(['pet' => ['That pet is no longer in this household.']]));

            return $pet;
        }

        return $this->resolvePet($household, $args['pet'] ?? null);
    }

    private function memberFromArgs(Household $household, array $args): ?User
    {
        if (! empty($args['assigned_user_id'])) {
            $member = $household->members()->whereKey($args['assigned_user_id'])->first();
            throw_unless($member, ValidationException::withMessages(['assignee' => ['That member is no longer in this household.']]));

            return $member;
        }

        return isset($args['assignee']) ? $this->resolveMember($household, $args['assignee']) : null;
    }

    private function resolvePet(Household $household, ?string $name): Pet
    {
        throw_if(blank($name), ValidationException::withMessages(['pet' => ['Which pet do you mean?']]));
        $pets = $household->pets()->get();
        $matches = $pets->filter(fn ($p) => strcasecmp($p->name, $name) === 0);
        if ($matches->isEmpty()) {
            $matches = $pets->filter(fn ($p) => str_contains(strtolower($p->name), strtolower($name)));
        }
        throw_if($matches->isEmpty(), ValidationException::withMessages(['pet' => ["No pet named '{$name}' in this household. Pets: ".$pets->pluck('name')->implode(', ').'.']]));
        throw_if($matches->count() > 1, ValidationException::withMessages(['pet' => ["'{$name}' could be: ".$matches->pluck('name')->implode(', ').'. Which one?']]));

        return $matches->first();
    }

    private function resolveMember(Household $household, string $name): User
    {
        $members = $household->members()->get();
        $matches = $members->filter(fn ($m) => str_contains(strtolower($m->name), strtolower($name)));
        $exact = $matches->filter(fn ($m) => strcasecmp($m->name, $name) === 0);
        $matches = $exact->count() === 1 ? $exact : $matches;
        throw_if($matches->isEmpty(), ValidationException::withMessages(['assignee' => ["No member named '{$name}'. Members: ".$members->pluck('name')->implode(', ').'.']]));
        throw_if($matches->count() > 1, ValidationException::withMessages(['assignee' => ["'{$name}' could be: ".$matches->pluck('name')->implode(', ').'. Which one?']]));

        return $matches->first();
    }

    private function createTask(array $n, User $user): array
    {
        $pet = Pet::findOrFail($n['pet_id']);
        Gate::forUser($user)->authorize('update', $pet);
        $task = CareTask::create($n);

        return ['ok' => true, 'task_id' => $task->id, 'title' => $task->title, 'due_at' => $task->due_at->toIso8601String(), 'action' => ['type' => 'task_created', 'label' => 'Task created', 'payload' => ['task_id' => $task->id, 'screen' => 'schedule', 'due_at' => $task->due_at->toIso8601String()]]];
    }

    private function createTasks(array $n, User $user): array
    {
        // execute() wraps the whole batch, including its audit entries, in one transaction.
        $tasks = array_map(fn ($task) => $this->execute('create_task', $task, $user), $n['tasks']);

        return [
            'ok' => true,
            'message' => count($tasks).' care tasks created.',
            'tasks' => array_map(function ($task) {
                unset($task['action']);

                return $task;
            }, $tasks),
            'action' => ['type' => 'tasks_created', 'label' => 'Care tasks created', 'payload' => ['screen' => 'schedule', 'task_ids' => array_column($tasks, 'task_id')]],
        ];
    }

    private function completeTask(array $n, User $user, Household $household): array
    {
        $task = CareTask::with('pet')->findOrFail($n['task_id']);
        Gate::forUser($user)->authorize('update', $task);
        $result = $this->completer->complete($task, $user, $user->effectiveTimezone());
        if (! $result['ok']) {
            return ['ok' => false, 'message' => "That task isn't due until {$result['not_due_until']} — it can't be marked done yet.", 'task_id' => $task->id];
        }
        if (! $result['claimed']) {
            return ['ok' => true, 'message' => 'That task was already done.', 'task_id' => $task->id];
        }

        return ['ok' => true, 'task_id' => $task->id, 'title' => $task->title, 'xp_awarded' => $result['xp']->points, 'action' => ['type' => 'task_completed', 'label' => 'Task completed', 'payload' => ['task_id' => $task->id, 'screen' => 'schedule']]];
    }

    private function logFeeding(array $n, User $user): array
    {
        $pet = Pet::findOrFail($n['pet_id']);
        Gate::forUser($user)->authorize('update', $pet);
        $result = $this->feeding->log($pet, $user);
        if ($result['duplicate']) {
            $d = $result['duplicate'];

            return ['ok' => false, 'already_fed' => true, 'message' => "{$pet->name} was already fed at {$d->fed_at->format('g:i A')} by {$d->user->name}. Nothing was logged."];
        }
        $this->gamification->evaluate($pet->household, $user);

        return ['ok' => true, 'message' => "Logged a feeding for {$pet->name}.", 'action' => ['type' => 'feeding_logged', 'label' => 'Feeding logged', 'payload' => ['pet_id' => $pet->id, 'screen' => 'home']]];
    }

    private function addNote(array $n, User $user): array
    {
        $pet = Pet::findOrFail($n['pet_id']);
        Gate::forUser($user)->authorize('update', $pet);
        $record = $pet->medicalRecords()->create(['type' => 'note', 'title' => $n['title'], 'date' => $n['date'], 'next_due_date' => $n['next_due_date'] ?? null]);

        return ['ok' => true, 'record_id' => $record->id, 'action' => ['type' => 'record_added', 'label' => 'Note added', 'payload' => ['pet_id' => $pet->id, 'screen' => 'pet']]];
    }

    private function listTasks(array $n, Household $household): array
    {
        $from = Carbon::parse($n['from'] ?? now())->startOfDay();
        $to = Carbon::parse($n['to'] ?? $n['from'] ?? now())->endOfDay();
        $tasks = CareTask::with(['pet', 'assignee'])->whereIn('pet_id', $household->pets()->select('id'))
            ->whereBetween('due_at', [$from, $to])->when($n['pet_id'] ?? null, fn ($q, $id) => $q->where('pet_id', $id))
            ->orderBy('due_at')->limit(25)->get();

        return ['tasks' => $tasks->map(fn ($t) => [
            'id' => $t->id, 'pet' => $t->pet->name, 'title' => $t->title, 'due_at' => $t->due_at->toIso8601String(),
            'done' => (bool) $t->completed_at, 'assignee' => $t->assignee?->name,
        ])->all()];
    }

    private function petSummary(array $n, User $user): array
    {
        $pet = Pet::findOrFail($n['pet_id']);
        Gate::forUser($user)->authorize('view', $pet);
        $last = $pet->lastFeeding();

        return [
            'name' => $pet->name, 'species' => $pet->species, 'breed' => $pet->breed, 'birthdate' => $pet->birthdate?->toDateString(),
            'birth_year' => $pet->birth_year, 'age_label' => $pet->ageLabel(), 'weight' => $pet->weight,
            'last_fed' => $last ? ['at' => $last->fed_at->toIso8601String(), 'by' => $last->user?->name] : null,
            'open_tasks' => $pet->tasks()->whereNull('completed_at')->orderBy('due_at')->limit(5)->get(['id', 'title', 'due_at'])->toArray(),
            'records' => $pet->medicalRecords()->latest('date')->limit(5)->get(['title', 'date', 'next_due_date'])->toArray(),
        ];
    }
}
