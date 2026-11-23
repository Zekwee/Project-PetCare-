<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\PetController;
use Knuckles\Scribe\Extracting\Strategies\Responses\ResponseCalls;

it('generates documentation without executing response calls', function () {
    expect(config('scribe.auth.enabled'))->toBeTrue()
        ->and(config('scribe.auth.default'))->toBeTrue()
        ->and(config('scribe.auth.use_value'))->toBeNull();
    foreach (config('scribe.strategies.responses') as $strategy) {
        expect(is_array($strategy) ? $strategy[0] : $strategy)->not->toBe(ResponseCalls::class);
    }
});

it('documents public login separately from protected and role restricted resources', function () {
    expect((new ReflectionMethod(AuthController::class, 'login'))->getDocComment())->toContain('@unauthenticated', 'Google-only');
    expect((new ReflectionMethod(PetController::class, 'destroy'))->getDocComment())->toContain('@authenticated', 'Helpers cannot delete', '@response 403');
    expect((new ReflectionMethod(AuditLogController::class, 'index'))->getDocComment())->toContain('owner only', '@response 401');
});
