<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MedicalRecordResource;
use App\Http\Resources\PetResource;
use App\Models\CareTask;
use App\Models\MedicalRecord;
use App\Services\CareFeed;
use App\Services\GamificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class DashboardController extends Controller
{
    public function __invoke(Request $request, GamificationService $gamification, CareFeed $care)
    {
        $household = $this->household($request);
        $petIds = $household->pets()->select('id');
        $window = $care->window($request->user());
        $user = $request->user();
        $feed = $care->upcoming($household, $user, [], 3, true, false);
        $upcoming = MedicalRecord::with('pet')->whereIn('pet_id', $petIds)
            ->whereNotNull('next_due_date')
            ->whereBetween('next_due_date', [$window['today'], Carbon::parse($window['today'])->addDays(30)->toDateString()])
            ->orderBy('next_due_date')->get();

        return response()->json([
            'household' => ['id' => $household->id, 'name' => $household->name, 'emoji' => $household->emoji],
            'counts' => [
                'pets' => $household->pets()->count(),
                'tasks_today' => CareTask::whereIn('pet_id', $petIds)->where('due_at', '>=', $window['today_end']->copy()->subDay())->where('due_at', '<', $window['today_end'])->count(),
                'upcoming_care' => $upcoming->count() + array_sum($feed['counts']),
            ],
            'streak' => $gamification->streakSummary($household, $user->effectiveTimezone(), $user),
            'xp' => $gamification->level($gamification->xp($household, $user)),
            'upcoming_care' => MedicalRecordResource::collection($upcoming),
            'care' => [
                'upcoming' => $feed['data'],
                'counts' => $feed['counts'],
                'recent' => $care->recent($household, $user, [], 3)['data'],
            ],
            'pets' => PetResource::collection($household->pets()->withCardData()->orderBy('name')->get()),
        ]);
    }
}
