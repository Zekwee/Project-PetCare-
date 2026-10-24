<?php

namespace App\Services;

use App\Models\User;
use App\Notifications\VerifyEmailCode;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class EmailVerificationService
{
    public function send(User $user): void
    {
        $cooldownKey = "email_verify_cooldown:{$user->id}";
        if (Cache::has($cooldownKey)) {
            throw ValidationException::withMessages(['code' => ['Please wait a moment before requesting a new code.']]);
        }

        $code = (string) random_int(100000, 999999);
        Cache::put("email_verify:{$user->id}", Hash::make($code), now()->addMinutes(config('petcare.email_verification.code_ttl_minutes')));
        Cache::put($cooldownKey, true, now()->addSeconds(config('petcare.email_verification.resend_cooldown_seconds')));

        $user->notify(new VerifyEmailCode($code));
    }

    public function verify(User $user, string $code): void
    {
        $hash = Cache::get("email_verify:{$user->id}");
        if (! $hash || ! Hash::check($code, $hash)) {
            throw ValidationException::withMessages(['code' => ['That code is wrong or expired. Tap resend to get a new one.']]);
        }

        Cache::forget("email_verify:{$user->id}");
        $user->forceFill(['email_verified_at' => now()])->save();
    }
}
