<?php

namespace App\Providers;

use App\Services\Assistant\LlmClient;
use App\Services\Assistant\OpenAiCompatibleClient;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(LlmClient::class, OpenAiCompatibleClient::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('assistant', fn (Request $request) => Limit::perMinute(config('petcare.assistant.rate_limit_per_minute'))
            ->by($request->user()?->id ?: $request->ip()));

        // Public auth endpoints: key the bucket on the submitted email (lowercased)
        // when present so a rotating/spoofed client IP cannot open fresh buckets;
        // fall back to the IP for requests that carry no email.
        $emailOrIp = function (Request $request): string {
            $email = $request->input('email');

            return is_string($email) && $email !== '' ? Str::lower($email) : $request->ip();
        };

        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(5)->by($emailOrIp($request)));
        RateLimiter::for('register', fn (Request $request) => Limit::perMinute(10)->by($request->ip()));
        // Google submits an ID token, not an email; ignore unverified client email fields.
        RateLimiter::for('google', fn (Request $request) => Limit::perMinute(10)->by($request->ip()));
        RateLimiter::for('password-forgot', fn (Request $request) => Limit::perMinute(6)->by($emailOrIp($request)));
        RateLimiter::for('password-reset', fn (Request $request) => Limit::perMinute(10)->by($emailOrIp($request)));
    }
}
