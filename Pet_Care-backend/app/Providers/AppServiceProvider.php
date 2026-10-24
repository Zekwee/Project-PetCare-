<?php

namespace App\Providers;

use App\Services\Assistant\LlmClient;
use App\Services\Assistant\OpenAiCompatibleClient;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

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
    }
}
