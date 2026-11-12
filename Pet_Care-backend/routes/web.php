<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

Route::get('/', fn () => response()->noContent());

// Serves uploaded public photos directly in cloud environments (like Laravel Cloud)
// where symlinks to storage/app/public aren't served by Nginx directly.
Route::get('/storage/{path}', function (string $path) {
    $disk = Storage::disk('public');
    abort_unless($disk->exists($path), 404);

    return response()->file($disk->path($path), [
        'Cache-Control' => 'public, max-age=86400',
    ]);
})->where('path', '.*');
