<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CareTask;
use App\Services\CareFeed;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CareController extends Controller
{
    /**
     * Upcoming
     *
     * Only data belonging to the signed-in user or their active household. Household roles do not grant access to other households.
     *
     * @group Care Feed
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function upcoming(Request $request, CareFeed $feed): JsonResponse
    {
        $filters = $request->validate([
            'pet_id' => ['nullable', 'integer'],
            'type' => ['nullable', Rule::in(CareTask::TYPES)],
            'group' => ['nullable', Rule::in(['overdue', 'today', 'later'])],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
        ]);

        return response()->json($feed->upcoming($this->household($request), $request->user(), $filters, $filters['per_page'] ?? 20));
    }

    /**
     * Recent
     *
     * Only data belonging to the signed-in user or their active household. Household roles do not grant access to other households.
     *
     * @group Care Feed
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function recent(Request $request, CareFeed $feed): JsonResponse
    {
        $filters = $request->validate([
            'pet_id' => ['nullable', 'integer'],
            'type' => ['nullable', Rule::in(CareTask::TYPES)],
            'filter' => ['nullable', Rule::in(CareFeed::RECENT_FILTERS)],
            'days' => ['nullable', 'integer', 'between:1,365'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
        ]);

        return response()->json($feed->recent($this->household($request), $request->user(), $filters, $filters['per_page'] ?? 20));
    }
}
