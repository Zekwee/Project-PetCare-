<?php

namespace App\Jobs;

use App\Models\DeviceToken;
use App\Models\User;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class SendPushNotification implements ShouldQueue
{
    use Queueable;

    /** Retry transient Expo/provider failures instead of dropping the push silently. */
    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [10, 60, 300];

    public function __construct(public int $userId, public string $title, public string $body, public array $data = []) {}

    public function handle(): void
    {
        $user = User::find($this->userId);
        if (! $user) {
            return;
        }

        // Keep one in-app copy per subject (task/pet/record) so repeats replace instead of piling up.
        $key = match ($this->data['kind'] ?? null) {
            'task' => 'task:'.($this->data['task_id'] ?? ''),
            'feeding' => 'feeding:'.($this->data['pet_id'] ?? ''),
            'record' => 'record:'.($this->data['record_id'] ?? ''),
            'household_invite' => 'household-invite:'.($this->data['household_id'] ?? ''),
            'household_joined' => 'household-member-joined:'.($this->data['household_id'] ?? '').':'.($this->data['member_id'] ?? ''),
            default => null,
        };
        if ($key) {
            $user->appNotifications()->where('key', $key)->delete();
        }
        $user->appNotifications()->create([
            'key' => $key,
            'title' => $this->title,
            'body' => $this->body,
            'data' => $this->data,
        ]);

        $messages = $user->deviceTokens()->pluck('token')->map(fn ($token) => [
            'to' => $token, 'title' => $this->title, 'body' => $this->body, 'data' => $this->data,
            'sound' => 'hxh_gi_notification.mp3', 'channelId' => 'reminders-v2', 'priority' => 'high',
        ])->values()->all();

        if (! $messages) {
            return;
        }

        $response = Http::acceptJson()->timeout(10)->post(config('petcare.expo_push_url'), $messages);
        $status = $response->status();
        if ($status === 429 || $response->serverError()) {
            Log::warning('push.request_error', [
                'user_id' => $this->userId,
                'http_status' => $status,
                'retrying' => true,
            ]);
            throw new RuntimeException("Expo push request failed with HTTP {$status}.");
        }
        if ($response->failed()) {
            Log::warning('push.request_error', [
                'user_id' => $this->userId,
                'http_status' => $status,
                'retrying' => false,
            ]);

            return;
        }

        $tickets = $response->json('data');
        if (! is_array($tickets)) {
            Log::warning('push.invalid_response', [
                'user_id' => $this->userId,
                'http_status' => $status,
            ]);

            return;
        }

        foreach ($tickets as $i => $ticket) {
            if (! is_array($ticket) || ! isset($messages[$i])) {
                Log::warning('push.invalid_ticket', ['user_id' => $this->userId, 'ticket_index' => $i]);

                continue;
            }
            if (($ticket['details']['error'] ?? null) === 'DeviceNotRegistered') {
                DeviceToken::where('token', $messages[$i]['to'])->delete();
            } elseif (($ticket['status'] ?? 'ok') !== 'ok') {
                Log::warning('push.ticket_error', ['user_id' => $this->userId, 'ticket' => $ticket]);
            }
        }
    }
}
