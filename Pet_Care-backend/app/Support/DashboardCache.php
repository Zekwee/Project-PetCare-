<?php

namespace App\Support;

use App\Models\Household;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class DashboardCache
{
    public static function key(Household $household, User $user, string $timezone): string
    {
        $version = Cache::get(self::versionKey($household), '0');

        return "dash:h{$household->id}:v{$version}:u{$user->id}:{$timezone}";
    }

    public static function invalidate(Household $household): void
    {
        Cache::put(self::versionKey($household), (string) Str::uuid(), now()->addYears(10));
    }

    private static function versionKey(Household $household): string
    {
        return "dash:version:h{$household->id}";
    }
}
