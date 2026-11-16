<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;

class PublicUrl
{
    /**
     * Absolute URL for a file on the "public" disk.
     *
     * Local dev uses the incoming request host for phones on the LAN. Legacy
     * local files keep using the API route after production moves to a bucket.
     */
    public static function for(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        if (config('filesystems.disks.public.driver') === 'local' && ! config('filesystems.disks.public.url')) {
            return url('api/storage/'.$path);
        }

        if (Storage::disk('legacy_public')->exists($path)) {
            return url('api/storage/'.$path);
        }

        return Storage::disk('public')->url($path);
    }
}
