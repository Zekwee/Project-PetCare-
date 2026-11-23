<?php

use App\Http\Controllers\Api\AssistantController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CareController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\FeedingController;
use App\Http\Controllers\Api\HouseholdController;
use App\Http\Controllers\Api\MedicalRecordController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\NotificationPreferenceController;
use App\Http\Controllers\Api\PetController;
use App\Http\Controllers\Api\PetPassportController;
use App\Http\Controllers\Api\PetPhotoController;
use App\Http\Controllers\Api\RewardsController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Middleware\SyncUserTimezone;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

Route::get('/health',
    /**
     * Health check
     *
     * @group Utility
     *
     * @unauthenticated
     */
    function () {
        return response()->json([
            'status' => 'ok',
            'service' => config('app.name'),
            'timestamp' => now()->toIso8601String(),
        ]);
    })->name('api.health');

// Public route to serve uploaded pet & avatar photos reliably in cloud environments
// without depending on Nginx static /storage symlinks.
Route::get('/storage/{path}',
    /**
     * Public pet and profile media
     *
     * Public media only. Private records are blocked. Use signed file URLs for medical documents.
     *
     * @group Utility
     *
     * @unauthenticated
     */
    function (string $path) {
        abort_if(str_starts_with($path, 'records/'), 404);

        $disk = Storage::disk('public');
        if (! $disk->exists($path)) {
            $disk = Storage::disk('legacy_public');
        }
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, null, [
            'Cache-Control' => 'public, max-age=86400',
        ]);
    })->where('path', '.*')->name('api.storage');

Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:register');
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::post('/auth/google', [AuthController::class, 'google'])->middleware('throttle:google');
Route::post('/auth/password/forgot', [AuthController::class, 'forgotPassword'])->middleware('throttle:password-forgot');
Route::post('/auth/password/reset', [AuthController::class, 'resetPassword'])->middleware('throttle:password-reset');

Route::get('/records/{record}/file', [MedicalRecordController::class, 'file'])
    ->middleware('signed')->name('records.file');
Route::get('/pets/{pet}/records/export', [MedicalRecordController::class, 'export'])
    ->middleware('signed')->name('records.export');
Route::get('/pets/{pet}/passport/download', [PetPassportController::class, 'download'])
    ->middleware('signed')->name('pets.passport.download');

Route::middleware(['auth:sanctum', SyncUserTimezone::class])->group(function () {
    Route::get('/audit-logs', [AuditLogController::class, 'index']);
    Route::get('/auth/activity', [AuditLogController::class, 'authentication']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/email/resend', [AuthController::class, 'resendVerification'])->middleware('throttle:6,1');
    Route::post('/auth/email/verify', [AuthController::class, 'verifyEmail'])->middleware('throttle:10,1');
    Route::put('/auth/me', [AuthController::class, 'update'])->middleware('throttle:30,1');
    Route::delete('/auth/me', [AuthController::class, 'destroy'])->middleware('throttle:10,1');
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    Route::get('/households', [HouseholdController::class, 'index']);
    Route::post('/households', [HouseholdController::class, 'store']);
    Route::post('/households/{household}/switch', [HouseholdController::class, 'switch']);
    Route::post('/households/invite', [HouseholdController::class, 'createInvite'])->middleware(['throttle:10,1', 'verified']);
    Route::post('/households/invite/preview', [HouseholdController::class, 'previewInvite'])->middleware(['throttle:10,1', 'verified']);
    Route::post('/households/invite/accept', [HouseholdController::class, 'acceptInvite'])->middleware('throttle:10,1');
    Route::get('/members', [HouseholdController::class, 'members']);
    Route::post('/members', [HouseholdController::class, 'addMember'])->middleware(['throttle:10,1', 'verified']);
    Route::delete('/members/{user}', [HouseholdController::class, 'removeMember'])->middleware('throttle:10,1');

    Route::apiResource('pets', PetController::class)->middlewareFor('store', 'throttle:30,1');
    Route::get('/pets/{pet}/passport', [PetPassportController::class, 'show']);
    Route::get('/pets/{pet}/photos', [PetPhotoController::class, 'index']);
    Route::post('/pets/{pet}/photos', [PetPhotoController::class, 'store'])->middleware('throttle:30,1');
    Route::delete('/photos/{photo}', [PetPhotoController::class, 'destroy']);
    Route::get('/pets/{pet}/feedings', [FeedingController::class, 'index']);
    Route::post('/pets/{pet}/feedings', [FeedingController::class, 'store'])->middleware('throttle:30,1');
    Route::get('/pets/{pet}/records', [MedicalRecordController::class, 'index']);
    Route::post('/pets/{pet}/records', [MedicalRecordController::class, 'store'])->middleware('throttle:30,1');
    Route::post('/pets/{pet}/records/ocr', [MedicalRecordController::class, 'ocr'])->middleware(['throttle:30,1', 'verified']);
    Route::get('/pets/{pet}/records/export-url', [MedicalRecordController::class, 'exportUrl']);

    Route::post('/tasks/check', [TaskController::class, 'check']);
    Route::apiResource('tasks', TaskController::class)->middlewareFor('store', 'throttle:60,1');
    Route::post('/tasks/{task}/complete', [TaskController::class, 'complete'])->middleware('throttle:60,1');

    Route::get('/records/{record}', [MedicalRecordController::class, 'show']);
    Route::match(['put', 'patch', 'post'], '/records/{record}', [MedicalRecordController::class, 'update']);
    Route::delete('/records/{record}', [MedicalRecordController::class, 'destroy']);

    Route::get('/care/upcoming', [CareController::class, 'upcoming']);
    Route::get('/care/recent', [CareController::class, 'recent']);

    Route::get('/dashboard', DashboardController::class);
    Route::get('/rewards', RewardsController::class);

    Route::get('/assistant/conversations', [AssistantController::class, 'index']);
    Route::get('/assistant/conversations/{conversation}', [AssistantController::class, 'show']);
    Route::post('/assistant/messages', [AssistantController::class, 'store'])->middleware(['throttle:assistant', 'verified']);

    Route::get('/notification-preferences', [NotificationPreferenceController::class, 'show']);
    Route::put('/notification-preferences', [NotificationPreferenceController::class, 'update']);
    Route::post('/device-tokens', [NotificationPreferenceController::class, 'storeDeviceToken'])->middleware('throttle:10,1');
    Route::delete('/device-tokens', [NotificationPreferenceController::class, 'destroyDeviceToken']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
    Route::post('/notifications/{notification}/read', [NotificationController::class, 'read']);
});
