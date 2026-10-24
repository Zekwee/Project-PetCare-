<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreDeviceTokenRequest;
use App\Http\Requests\UpdateNotificationPreferencesRequest;
use App\Models\DeviceToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationPreferenceController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json($this->preferences($request));
    }

    public function update(UpdateNotificationPreferencesRequest $request): JsonResponse
    {
        $request->user()->notificationPreference()->firstOrCreate()->update($request->validated());

        return response()->json($this->preferences($request));
    }

    public function storeDeviceToken(StoreDeviceTokenRequest $request): JsonResponse
    {
        DeviceToken::updateOrCreate(
            ['token' => $request->validated('token')],
            ['user_id' => $request->user()->id, 'platform' => $request->validated('platform')],
        );

        return response()->json(['message' => 'Device registered.'], 201);
    }

    private function preferences(Request $request): array
    {
        $pref = $request->user()->notificationPreference()->firstOrCreate()->refresh();

        return $pref->only(['feeding', 'medication', 'weekly_summary']);
    }
}
