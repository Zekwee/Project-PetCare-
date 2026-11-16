<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePetRequest;
use App\Http\Requests\UpdatePetRequest;
use App\Http\Resources\PetResource;
use App\Models\Pet;
use App\Services\GamificationService;
use App\Services\PetHealthRecommender;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PetController extends Controller
{
    public function index(Request $request)
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1'], 'per_page' => ['sometimes', 'integer', 'between:1,100']]);

        $query = $this->household($request)->pets()->withCardData()->orderBy('name');
        if ($species = $request->query('species')) {
            $query->where('species', $species);
        }

        return PetResource::collection($query->paginate(min((int) $request->query('per_page', 50), 100)));
    }

    public function store(StorePetRequest $request, GamificationService $gamification): JsonResponse
    {
        $household = $this->household($request);
        $data = collect($request->validated())->except('photo')->all();
        if ($request->hasFile('photo')) {
            $data['photo'] = $request->file('photo')->store('pets', 'public');
        }
        $pet = $household->pets()->create($data);
        $gamification->evaluate($household, $request->user());

        return (new PetResource($pet))->response()->setStatusCode(201);
    }

    public function show(Request $request, Pet $pet, PetHealthRecommender $recommender): PetResource
    {
        $this->authorize('view', $pet);
        $pet->setAttribute('recommendations', $recommender->for($pet, $request->user()));

        return new PetResource($pet);
    }

    public function update(UpdatePetRequest $request, Pet $pet, PetHealthRecommender $recommender): PetResource
    {
        $this->authorize('update', $pet);
        $data = collect($request->validated())->except('photo')->all();
        if ($request->hasFile('photo')) {
            $pet->photo && Storage::disk('public')->delete($pet->photo);
            $data['photo'] = $request->file('photo')->store('pets', 'public');
        }
        $pet->update($data);
        $pet->setAttribute('recommendations', $recommender->for($pet, $request->user()));

        return new PetResource($pet);
    }

    public function destroy(Pet $pet): JsonResponse
    {
        $this->authorize('delete', $pet);
        $pet->photo && Storage::disk('public')->delete($pet->photo);
        $pet->delete();

        return response()->json(null, 204);
    }
}
