<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MedicalRecordResource;
use App\Http\Resources\PetResource;
use App\Models\CareTask;
use App\Models\MedicalRecord;
use App\Services\CareFeed;
use App\Services\GamificationService;
use App\Support\DashboardCache;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

class DashboardController extends Controller
{
    /**
     * __invoke
     *
     * Only data belonging to the signed-in user or their active household. Household roles do not grant access to other households.
     *
     * @group Dashboard
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function __invoke(Request $request, GamificationService $gamification, CareFeed $care)
    {
        $household = $this->household($request);
        $user = $request->user();
        $tz = $user->effectiveTimezone();

        // Cache the computed dashboard for 15 seconds per household + user + timezone.
        // Prevents re-scanning 400 days of task logs on rapid app opens / pull-to-refresh,
        // making Home Screen load instantly (under ~200ms).
        $cacheKey = DashboardCache::key($household, $user, $tz);

        $payload = Cache::remember($cacheKey, 15, function () use ($household, $user, $tz, $gamification, $care) {
            $petIds = $household->pets()->select('id');
            $window = $care->window($user);
            $feed = $care->upcoming($household, $user, [], 3, true, false);
            $upcoming = MedicalRecord::with('pet')->whereIn('pet_id', $petIds)
                ->whereNotNull('next_due_date')
                ->whereBetween('next_due_date', [$window['today'], Carbon::parse($window['today'])->addDays(30)->toDateString()])
                ->orderBy('next_due_date')->get();

            return [
                'household' => ['id' => $household->id, 'name' => $household->name, 'emoji' => $household->emoji],
                'counts' => [
                    'pets' => $household->pets()->count(),
                    'tasks_today' => CareTask::whereIn('pet_id', $petIds)->where('due_at', '>=', $window['today_end']->copy()->subDay())->where('due_at', '<', $window['today_end'])->count(),
                    'upcoming_care' => $upcoming->count() + array_sum($feed['counts']),
                ],
                'streak' => $gamification->streakSummary($household, $tz, $user),
                'xp' => $gamification->level($gamification->xp($household, $user)),
                'upcoming_care' => MedicalRecordResource::collection($upcoming)->resolve(),
                'care' => [
                    'upcoming' => $feed['data'],
                    'counts' => $feed['counts'],
                    'recent' => $care->recent($household, $user, [], 3)['data'],
                ],
                'pets' => PetResource::collection($household->pets()->withCardData()->orderBy('name')->get())->resolve(),
            ];
        });

        return response()->json($payload);
    }
}
