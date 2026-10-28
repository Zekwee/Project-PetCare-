<?php

namespace App\Services;

use App\Models\User;
use App\Notifications\PasswordResetCode;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class PasswordResetService
{
    private const DAILY_MAIL_LIMIT = 5;

    public function send(User $user): void
    {
        $cooldownKey = "pw_reset_cooldown:{$user->id}";
        if (Cache::has($cooldownKey)) {
            throw ValidationException::withMessages(['code' => ['Please wait a moment before requesting a new code.']]);
        }

        // Per-recipient daily cap so one address cannot drain the shared sender quota.
        $dailyKey = "mail_daily:{$user->id}:".now()->toDateString();
        Cache::add($dailyKey, 0, now()->endOfDay());
        if (Cache::increment($dailyKey) > self::DAILY_MAIL_LIMIT) {
            throw ValidationException::withMessages(['code' => ['Please wait a moment before requesting a new code.']]);
        }

        $code = (string) random_int(100000, 999999);
        Cache::put("pw_reset:{$user->id}", Hash::make($code), now()->addMinutes(config('petcare.email_verification.code_ttl_minutes')));
        Cache::put($cooldownKey, true, now()->addSeconds(config('petcare.email_verification.resend_cooldown_seconds')));

        $user->notify(new PasswordResetCode($code));
    }

    public function verify(User $user, string $code): void
    {
        $key = "pw_reset:{$user->id}";
        $attemptsKey = "pw_reset_attempts:{$user->id}";
        $hash = Cache::get($key);
        if (! $hash || ! Hash::check($code, $hash)) {
            $attempts = (int) Cache::get($attemptsKey, 0) + 1;
            if ($attempts >= 5) {
                Cache::forget($key);
                Cache::forget($attemptsKey);
            } else {
                Cache::put($attemptsKey, $attempts, now()->addMinutes(config('petcare.email_verification.code_ttl_minutes')));
            }
            throw ValidationException::withMessages(['code' => ['That code is wrong or expired. Request a new one and try again.']]);
        }

        Cache::forget($key);
        Cache::forget($attemptsKey);
        Cache::forget("mail_daily:{$user->id}:".now()->toDateString());
    }
}
