<?php

use App\Http\Middleware\RecordAuditActivity;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // Runs after the other routes are registered
        then: function () {
            // Version 1 of the API: every URL also answers under /api/v1.
            // The unversioned /api/* URLs stay live so existing app builds keep working.
            Route::middleware('api')
                ->prefix('api/v1')
                ->name('v1.')
                ->group(base_path('routes/api.php'));
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->appendToGroup('api', RecordAuditActivity::class);
        // Only trust forwarded headers from real proxies, per deployment.
        // TRUSTED_PROXIES = comma-separated CIDRs (or * for a trusted-egress host like
        // Laravel Cloud). Unset locally — otherwise a caller-controlled
        // X-Forwarded-For header spoofs the client IP and defeats per-IP throttles.
        $proxies = env('TRUSTED_PROXIES');
        $middleware->trustProxies(
            at: $proxies === null || trim((string) $proxies) === '' ? [] : array_map('trim', explode(',', (string) $proxies)),
        );
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Don't leak internal model names ("No query results for model [App\Models\Pet]") to API clients.
        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*') && $e->getPrevious() instanceof ModelNotFoundException) {
                return response()->json(['message' => 'Resource not found.'], 404);
            }
        });
    })->create();
