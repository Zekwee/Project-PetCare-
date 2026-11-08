<?php

namespace App\Services;

use App\Models\User;
use App\Notifications\VerifyEmailCode;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

class EmailVerificationService
{
    private const DAILY_MAIL_LIMIT = 5;

    /** Max failed verify attempts per account per 24h — survives code re-issues. */
    private const FAIL_BUDGET = 10;

    public function send(User $user, ?string $to = null): void
    {
        $cooldownKey = "email_verify_cooldown:{$user->id}";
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
        Cache::put("email_verify:{$user->id}", Hash::make($code), now()->addMinutes(config('petcare.email_verification.code_ttl_minutes')));
        Cache::put($cooldownKey, true, now()->addSeconds(config('petcare.email_verification.resend_cooldown_seconds')));

        // A pending email change gets the code at the NEW address, not the account's current one.
        $to ??= Cache::get("pending_email:{$user->id}");
        if ($to && strcasecmp($to, (string) $user->email) !== 0) {
            Notification::route('mail', $to)->notify(new VerifyEmailCode($code));
        } else {
            $user->notify(new VerifyEmailCode($code));
        }
    }

    public function verify(User $user, string $code): void
    {
        $key = "email_verify:{$user->id}";
        $attemptsKey = "email_verify_attempts:{$user->id}";

        // Per-account failure budget: atomic increment BEFORE the hash check, and it is
        // NOT cleared when a new code is issued — fresh codes cannot reset it.
        $budgetKey = "email_verify_fails:{$user->id}";
        Cache::add($budgetKey, 0, now()->addHours(24));
        if (Cache::increment($budgetKey) > self::FAIL_BUDGET) {
            Cache::forget($key);
            Cache::forget($attemptsKey);
            throw ValidationException::withMessages(['code' => ['Too many attempts. Try again tomorrow.']]);
        }

        $hash = Cache::get($key);
        if (! $hash || ! Hash::check($code, $hash)) {
            Cache::add($attemptsKey, 0, now()->addMinutes(config('petcare.email_verification.code_ttl_minutes')));
            if (Cache::increment($attemptsKey) >= 5) {
                Cache::forget($key);
                Cache::forget($attemptsKey);
            }
            throw ValidationException::withMessages(['code' => ['That code is wrong or expired. Tap resend to get a new one.']]);
        }

        // A verified pending email becomes the account email; the old address stays until this point.
        $pending = Cache::pull("pending_email:{$user->id}");
        if ($pending) {
            if (User::where('email', $pending)->whereKeyNot($user->id)->exists()) {
                throw ValidationException::withMessages(['email' => ['That email is already in use by another account.']]);
            }
            $user->forceFill(['email' => $pending, 'email_verified_at' => now()])->save();
        } else {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        Cache::forget($key);
        Cache::forget($attemptsKey);
        Cache::forget($budgetKey);
        Cache::forget("mail_daily:{$user->id}:".now()->toDateString());
    }
}
