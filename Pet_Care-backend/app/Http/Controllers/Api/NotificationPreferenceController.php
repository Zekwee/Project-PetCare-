<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreDeviceTokenRequest;
use App\Http\Requests\UpdateNotificationPreferencesRequest;
use App\Models\AppNotification;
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
        $token = $request->validated('token');
        $previous = DeviceToken::where('token', $token)->first();

        DeviceToken::updateOrCreate(
            ['token' => $token],
            ['user_id' => $request->user()->id, 'platform' => $request->validated('platform')],
        );

        // The token was silently rebound from another account — alert the previous owner.
        if ($previous && $previous->user_id !== $request->user()->id) {
            AppNotification::updateOrCreate(
                ['user_id' => $previous->user_id, 'key' => "device-token-moved:{$previous->id}"],
                [
                    'title' => 'This device signed in on another account',
                    'body' => 'This device was registered for PetCare+ notifications on a different account. If that was not you, sign in again on this device to restore notifications.',
                    // NotificationController drops rows whose data.kind has no resolver — 'household' always renders.
                    'data' => ['kind' => 'household'],
                    'read_at' => null,
                ],
            );
        }

        return response()->json(['message' => 'Device registered.'], 201);
    }

    public function destroyDeviceToken(Request $request): JsonResponse
    {
        $data = $request->validate(['token' => ['required', 'string', 'max:255']]);
        $request->user()->deviceTokens()->where('token', $data['token'])->delete();

        return response()->json(['message' => 'Device unregistered.']);
    }

    private function preferences(Request $request): array
    {
        $pref = $request->user()->notificationPreference()->firstOrCreate()->refresh();

        return $pref->only(['feeding', 'medication', 'weekly_summary']);
    }
}
