<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Achievement;
use App\Services\GamificationService;
use Illuminate\Http\Request;

class RewardsController extends Controller
{
    /**
     * __invoke
     *
     * Only data belonging to the signed-in user or their active household. Household roles do not grant access to other households.
     *
     * @group Rewards
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function __invoke(Request $request, GamificationService $gamification)
    {
        $household = $this->household($request);
        $user = $request->user();
        $tz = $user->effectiveTimezone();
        $unlocked = $household->userAchievements()->where('user_id', $user->id)->pluck('unlocked_at', 'achievement_id');

        return response()->json([
            'xp' => $gamification->level($gamification->xp($household, $user)),
            'streak' => $gamification->streakSummary($household, $tz, $user),
            'badges' => Achievement::orderBy('id')->get()->map(fn ($a) => [
                'key' => $a->key,
                'name' => $a->name,
                'description' => $a->description,
                'emoji' => $a->emoji,
                'unlocked' => $unlocked->has($a->id),
                'unlocked_at' => $unlocked->get($a->id)?->toIso8601String(),
            ]),
            'weekly_goals' => $gamification->weeklyGoals($household, $tz, $user),
            'household_progress' => $gamification->teamProgress($household, $tz) + [
                'members' => $household->members()->get(['users.id', 'users.name', 'users.avatar']),
            ],
        ]);
    }
}
