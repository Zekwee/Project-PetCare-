<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;

class PublicUrl
{
    /**
     * Absolute URL for a file on the "public" disk.
     *
     * Local dev (local driver, no PUBLIC_DISK_URL): build it from the incoming
     * request host via url('storage/…') so a phone on the LAN hits
     * 192.168.x.x:8000 — APP_URL=localhost would point at the phone itself.
     * S3/cloud disks resolve their own absolute URLs.
     */
    public static function for(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        if (config('filesystems.disks.public.driver') === 'local' && ! config('filesystems.disks.public.url')) {
            return url('api/storage/'.$path);
        }

        return Storage::disk('public')->url($path);
    }
}
