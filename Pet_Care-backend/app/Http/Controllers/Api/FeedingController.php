<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFeedingRequest;
use App\Http\Resources\FeedingLogResource;
use App\Models\Pet;
use App\Services\FeedingService;
use App\Services\GamificationService;
use Illuminate\Http\JsonResponse;

class FeedingController extends Controller
{
    /**
     * Index
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Feedings
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Pet $pet)
    {
        $this->authorize('view', $pet);

        return FeedingLogResource::collection($pet->feedingLogs()->with('user')->latest('fed_at')->paginate(20));
    }

    /**
     * Store
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Feedings
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function store(StoreFeedingRequest $request, Pet $pet, FeedingService $feeding, GamificationService $gamification): JsonResponse
    {
        $this->authorize('update', $pet);
        $result = $feeding->log($pet, $request->user(), (bool) $request->validated('force', false));

        if ($result['duplicate']) {
            return response()->json([
                'message' => "{$pet->name} was already fed.",
                'code' => 'already_fed',
                'last_feeding' => new FeedingLogResource($result['duplicate']),
            ], 409);
        }

        $gamification->evaluate($pet->household, $request->user());

        return (new FeedingLogResource($result['log']))->response()->setStatusCode(201);
    }
}
