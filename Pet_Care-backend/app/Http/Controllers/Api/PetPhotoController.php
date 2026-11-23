<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pet;
use App\Models\PetPhoto;
use App\Support\PublicUrl;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PetPhotoController extends Controller
{
    private const THUMB_WIDTH = 480;

    /**
     * Index
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Pet Photos
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Pet $pet): JsonResponse
    {
        $this->authorize('view', $pet);

        return response()->json($pet->photos()->latest()->get()->map(function ($p) {
            $thumb = $this->ensureThumb($p);

            return [
                'id' => $p->id,
                'url' => PublicUrl::for($p->path),
                'thumb_url' => PublicUrl::for($thumb),
                'created_at' => $p->created_at->toIso8601String(),
            ];
        }));
    }

    /**
     * Store
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Pet Photos
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function store(Request $request, Pet $pet): JsonResponse
    {
        $this->authorize('update', $pet);
        $request->validate(['photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,heic', 'max:10240']]);

        $path = $request->file('photo')->store("pets/{$pet->id}/gallery", 'public');
        $photo = $pet->photos()->create(['path' => $path, 'thumb_path' => $this->makeThumb($path)]);

        return response()->json([
            'id' => $photo->id,
            'url' => PublicUrl::for($photo->path),
            'thumb_url' => PublicUrl::for($photo->thumb_path),
        ], 201);
    }

    /**
     * Destroy
     *
     * Photo deletion uses PetPolicy update. Any member of the pet household may delete a gallery photo; this differs from pet deletion.
     *
     * @group Pet Photos
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function destroy(PetPhoto $photo): JsonResponse
    {
        $this->authorize('update', $photo->pet);
        Storage::disk('public')->delete([$photo->path, $photo->thumb_path]);
        $photo->delete();

        return response()->json(null, 204);
    }

    // Photos uploaded before thumbnails existed get one generated on first view.
    private function ensureThumb(PetPhoto $photo): ?string
    {
        if ($photo->thumb_path) {
            return $photo->thumb_path;
        }
        try {
            $thumb = $this->makeThumb($photo->path);
            if ($thumb) {
                $photo->update(['thumb_path' => $thumb]);

                return $thumb;
            }
        } catch (\Throwable) {
            // fall through — callers just use the original
        }

        return null;
    }

    private function makeThumb(string $path): ?string
    {
        $contents = Storage::disk('public')->get($path);
        if (! is_string($contents)) {
            return null;
        }

        $info = @getimagesizefromstring($contents);
        if (! $info || $info[0] <= self::THUMB_WIDTH || $info[0] * $info[1] > 40_000_000) {
            return null; // unreadable format (e.g. HEIC), already small, or decompression-bomb-sized
        }

        $src = @imagecreatefromstring($contents);
        if (! $src) {
            return null;
        }

        $height = (int) round($info[1] * self::THUMB_WIDTH / $info[0]);
        $dst = imagecreatetruecolor(self::THUMB_WIDTH, $height);
        imagecopyresampled($dst, $src, 0, 0, 0, 0, self::THUMB_WIDTH, $height, $info[0], $info[1]);

        $thumbPath = preg_replace('/\.[a-z0-9]+$/i', '', $path).'_thumb.jpg';
        ob_start();
        $encoded = imagejpeg($dst, null, 75);
        $thumb = ob_get_clean();
        imagedestroy($src);
        imagedestroy($dst);

        if (! $encoded || ! is_string($thumb) || $thumb === '' || ! Storage::disk('public')->put($thumbPath, $thumb)) {
            return null;
        }

        return $thumbPath;
    }
}
