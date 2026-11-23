<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Filters\V1\TaskFilter;
use App\Http\Requests\StoreTaskRequest;
use App\Http\Requests\UpdateTaskRequest;
use App\Http\Resources\CareTaskResource;
use App\Models\CareTask;
use App\Models\Pet;
use App\Services\CareScheduleValidator;
use App\Services\TaskCompletionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;

class TaskController extends Controller
{
    private const WITH = ['pet', 'assignee', 'completer'];

    private const DB_FORMAT = 'Y-m-d H:i:s';

    /**
     * Index
     *
     * All active-household members (owner, caregiver, helper). Lists and creation are scoped to the active household.
     *
     * @group Care Tasks
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Request $request, TaskFilter $filters)
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1'], 'per_page' => ['sometimes', 'integer', 'between:1,250']]);

        $query = CareTask::whereIn('pet_id', $this->household($request)->pets()->select('id'))
            ->with(self::WITH)
            ->filter($filters);

        // Default ordering; ?sort=... (whitelisted in TaskFilter) takes over when sent
        if (! $request->filled('sort')) {
            $query->orderBy('due_at');
        }
        $query->orderBy('id');

        return CareTaskResource::collection($query->paginate(min((int) $request->query('per_page', 50), 250)));
    }

    /**
     * Store
     *
     * All active-household members (owner, caregiver, helper). Lists and creation are scoped to the active household.
     *
     * @group Care Tasks
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function store(StoreTaskRequest $request, CareScheduleValidator $validator): JsonResponse
    {
        $plan = $this->plan($request, $validator);
        if ($plan['dates']->isEmpty()) {
            return response()->json(['message' => 'That task is already scheduled.', 'code' => 'duplicate_task'], 422);
        }
        if ($blocked = $this->unacknowledged($plan['warnings'], $request)) {
            return $blocked;
        }

        $data = collect($request->validated())->except(['repeat', 'repeat_days', 'acknowledge_warnings', 'task_id'])->all();
        $first = DB::transaction(function () use ($data, $plan) {
            $first = CareTask::create(array_merge($data, ['due_at' => $plan['dates']->first()->toIso8601String()]));
            if ($plan['dates']->count() > 1) {
                $now = now();
                CareTask::insert($plan['dates']->slice(1)->map(fn ($dueAt) => array_merge($data, [
                    'due_at' => $dueAt->format(self::DB_FORMAT),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]))->values()->all());
            }

            return $first;
        });

        return (new CareTaskResource($first->load(self::WITH)))
            ->additional(['created_count' => $plan['dates']->count(), 'skipped_duplicates' => $plan['duplicates'], 'warnings' => $plan['warnings']])
            ->response()->setStatusCode(201);
    }

    /** Dry run of {@see store()}: reports guidance and duplicates without saving anything. */
    /**
     * Check
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Care Tasks
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function check(StoreTaskRequest $request, CareScheduleValidator $validator): JsonResponse
    {
        $plan = $this->plan($request, $validator, $request->integer('task_id') ?: null);

        return response()->json(['warnings' => $plan['warnings'], 'duplicates' => $plan['duplicates'], 'count' => $plan['dates']->count()]);
    }

    /** @return array{dates: Collection<int, Carbon>, duplicates: int, warnings: array} */
    private function plan(StoreTaskRequest $request, CareScheduleValidator $validator, ?int $ignoreTaskId = null): array
    {
        $tz = $request->user()->effectiveTimezone();
        $pet = Pet::findOrFail($request->validated('pet_id'));
        $type = $request->validated('type');
        $title = trim($request->validated('title'));
        $dates = $this->occurrences($request, $tz);

        $taken = CareTask::where('pet_id', $pet->id)->where('type', $type)->where('title', $title)
            ->when($ignoreTaskId, fn ($q) => $q->whereKeyNot($ignoreTaskId))
            ->whereIn('due_at', $dates->map(fn ($d) => $d->format(self::DB_FORMAT))->all())
            ->pluck('due_at')->map(fn ($d) => $d->format(self::DB_FORMAT))->flip();
        $fresh = $dates->reject(fn ($d) => $taken->has($d->format(self::DB_FORMAT)))->values();

        return [
            'dates' => $fresh,
            'duplicates' => $dates->count() - $fresh->count(),
            'warnings' => $validator->check($pet, $type, $title, $fresh->all(), $tz, $ignoreTaskId),
        ];
    }

    /** @return Collection<int, Carbon> up to 30 upcoming due dates (UTC) matching the repeat rule, evaluated in the user's timezone */
    private function occurrences(StoreTaskRequest $request, string $tz): Collection
    {
        $due = Carbon::parse($request->validated('due_at'))->utc();
        $repeat = $request->validated('repeat') ?? 'once';
        if ($repeat === 'once') {
            return collect([$due]);
        }

        $local = $due->copy()->setTimezone($tz);
        $weekdays = match ($repeat) {
            'daily' => range(0, 6),
            'weekdays' => range(1, 5),
            'twice' => array_values(array_unique([$local->dayOfWeek, ($local->dayOfWeek + 3) % 7])),
            default => collect($request->validated('repeat_days'))->map('intval')->unique()->all() ?: [$local->dayOfWeek],
        };

        $dates = collect();
        for ($i = 0; $i < 30 && $dates->count() < 30; $i++) {
            $candidate = $local->copy()->addDays($i);
            if (in_array($candidate->dayOfWeek, $weekdays, true)) {
                $dates->push($candidate->utc());
            }
        }

        return $dates;
    }

    private function unacknowledged(array $warnings, Request $request): ?JsonResponse
    {
        $blocking = collect($warnings)->where('level', CareScheduleValidator::WARNING);
        if ($blocking->isEmpty() || $request->boolean('acknowledge_warnings')) {
            return null;
        }

        return response()->json(['message' => $blocking->first()['message'], 'code' => 'schedule_warning', 'warnings' => $warnings], 409);
    }

    /**
     * Show
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Care Tasks
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function show(CareTask $task): CareTaskResource
    {
        $this->authorize('view', $task);

        return new CareTaskResource($task->load(self::WITH));
    }

    /**
     * Update
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Care Tasks
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function update(UpdateTaskRequest $request, CareTask $task, CareScheduleValidator $validator): CareTaskResource|JsonResponse
    {
        $this->authorize('update', $task);
        $data = collect($request->validated())->except('acknowledge_warnings')->all();

        $due = isset($data['due_at']) ? Carbon::parse($data['due_at'])->utc() : $task->due_at;
        $type = $data['type'] ?? $task->type;
        $pet = isset($data['pet_id']) && (int) $data['pet_id'] !== $task->pet_id ? Pet::findOrFail($data['pet_id']) : $task->pet;
        if ($pet->id !== $task->pet_id || $type !== $task->type || ! $due->equalTo($task->due_at)) {
            $warnings = $validator->check($pet, $type, $data['title'] ?? $task->title, [$due], $request->user()->effectiveTimezone(), $task->id);
            if ($blocked = $this->unacknowledged($warnings, $request)) {
                return $blocked;
            }
        }
        $task->update($data);

        return new CareTaskResource($task->load(self::WITH));
    }

    /**
     * Destroy
     *
     * Resource Policy delete: owner or caregiver of the resource household. Helpers cannot delete this resource.
     *
     * @group Care Tasks
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function destroy(Request $request, CareTask $task): JsonResponse
    {
        $this->authorize('delete', $task);

        // scope=series removes this task plus every still-open repeat sharing its
        // pet + type + title + time-of-day signature from this due date forward
        // ("this and future"). The time match keeps a same-title series at a
        // different hour (e.g. 8am vs 8pm meds) from being deleted with it.
        if ($request->query('scope') === 'series') {
            $timeClause = DB::getDriverName() === 'pgsql'
                ? 'CAST(due_at AS TIME) = CAST(? AS TIME)'
                : 'TIME(due_at) = TIME(?)';

            $deleted = CareTask::where('pet_id', $task->pet_id)
                ->where('type', $task->type)
                ->where('title', $task->title)
                ->whereRaw($timeClause, [$task->due_at])
                ->whereNull('completed_at')
                ->where('due_at', '>=', $task->due_at)
                ->delete();

            return response()->json(['deleted' => $deleted]);
        }

        $task->delete();

        return response()->json(null, 204);
    }

    /**
     * Complete
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Care Tasks
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function complete(Request $request, CareTask $task, TaskCompletionService $completer): JsonResponse
    {
        $this->authorize('update', $task);
        $result = $completer->complete($task, $request->user(), $request->user()->effectiveTimezone());
        if (! $result['ok']) {
            return response()->json(['message' => 'Task is not due until '.$result['not_due_until']], 422);
        }

        return response()->json([
            'task' => new CareTaskResource($task->load(self::WITH)),
            'xp_awarded' => $result['xp']?->points ?? 0,
        ]);
    }
}
