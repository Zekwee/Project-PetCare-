<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pet;
use App\Models\PetPhoto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PetPhotoController extends Controller
{
    public function index(Pet $pet): JsonResponse
    {
        $this->authorize('view', $pet);

        return response()->json($pet->photos()->latest()->get()->map(fn ($p) => [
            'id' => $p->id,
            'url' => Storage::disk('public')->url($p->path),
            'created_at' => $p->created_at->toIso8601String(),
        ]));
    }

    public function store(Request $request, Pet $pet): JsonResponse
    {
        $this->authorize('update', $pet);
        $request->validate(['photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,heic', 'max:10240']]);

        $photo = $pet->photos()->create(['path' => $request->file('photo')->store("pets/{$pet->id}/gallery", 'public')]);

        return response()->json(['id' => $photo->id, 'url' => Storage::disk('public')->url($photo->path)], 201);
    }

    public function destroy(PetPhoto $photo): JsonResponse
    {
        $this->authorize('update', $photo->pet);
        Storage::disk('public')->delete($photo->path);
        $photo->delete();

        return response()->json(null, 204);
    }
}
