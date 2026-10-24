<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTaskRequest;
use App\Http\Requests\UpdateTaskRequest;
use App\Http\Resources\CareTaskResource;
use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\Pet;
use App\Services\CareScheduleValidator;
use App\Services\GamificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class TaskController extends Controller
{
    private const WITH = ['pet', 'assignee', 'completer'];

    private const DB_FORMAT = 'Y-m-d H:i:s';

    public function index(Request $request)
    {
        $query = CareTask::whereIn('pet_id', $this->household($request)->pets()->select('id'))
            ->with(self::WITH)->orderBy('due_at')->orderBy('id');
        if ($request->filled('from') && $request->filled('to')) {
            $query->whereBetween('due_at', [Carbon::parse($request->query('from')), Carbon::parse($request->query('to'))]);
        } elseif ($date = $request->query('date')) {
            $day = Carbon::parse($date);
            $query->whereBetween('due_at', [$day->copy()->startOfDay(), $day->copy()->endOfDay()]);
        }
        if ($request->filled('pet_id')) {
            $query->where('pet_id', $request->query('pet_id'));
        }

        return CareTaskResource::collection($query->paginate(min((int) $request->query('per_page', 50), 250)));
    }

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
        $first = CareTask::create(array_merge($data, ['due_at' => $plan['dates']->first()->toIso8601String()]));
        if ($plan['dates']->count() > 1) {
            $now = now();
            CareTask::insert($plan['dates']->slice(1)->map(fn ($dueAt) => array_merge($data, [
                'due_at' => $dueAt->format(self::DB_FORMAT),
                'created_at' => $now,
                'updated_at' => $now,
            ]))->values()->all());
        }

        return (new CareTaskResource($first->load(self::WITH)))
            ->additional(['created_count' => $plan['dates']->count(), 'skipped_duplicates' => $plan['duplicates'], 'warnings' => $plan['warnings']])
            ->response()->setStatusCode(201);
    }

    /** Dry run of {@see store()}: reports guidance and duplicates without saving anything. */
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

    public function show(CareTask $task): CareTaskResource
    {
        $this->authorize('view', $task);

        return new CareTaskResource($task->load(self::WITH));
    }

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

    public function destroy(CareTask $task): JsonResponse
    {
        $this->authorize('delete', $task);
        $task->delete();

        return response()->json(null, 204);
    }

    public function complete(Request $request, CareTask $task, GamificationService $gamification): JsonResponse
    {
        $this->authorize('update', $task);
        $tz = $request->user()->effectiveTimezone();
        if ($task->completed_at === null && $task->due_at->gt(now()->setTimezone($tz)->endOfDay()->utc())) {
            return response()->json(['message' => 'Task is not due until '.$task->due_at->copy()->setTimezone($tz)->toDateString()], 422);
        }
        $xp = null;
        $claimed = CareTask::whereKey($task->id)->whereNull('completed_at')
            ->update(['completed_at' => now(), 'completed_by' => $request->user()->id]);
        if ($claimed) {
            $task->refresh();
            if ($task->type === 'feeding') {
                FeedingLog::create([
                    'pet_id' => $task->pet_id,
                    'user_id' => $request->user()->id,
                    'fed_at' => $task->completed_at,
                ]);
            }
            $xp = $gamification->awardTaskCompletion($task, $request->user(), $task->pet->household);
        }

        return response()->json([
            'task' => new CareTaskResource($task->load(self::WITH)),
            'xp_awarded' => $xp?->points ?? 0,
        ]);
    }
}
