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
