<?php

namespace App\Services\Assistant;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class OpenAiCompatibleClient implements LlmClient
{
    public function chat(array $messages, array $tools): array
    {
        $config = config('petcare.assistant');
        if (blank($config['api_key'])) {
            throw new LlmUnavailableException('Assistant API key is not configured.');
        }

        $body = [
            'model' => $config['model'],
            'messages' => $messages,
            'temperature' => 0.4,
        ];
        // OpenAI-compatible APIs reject an empty "tools" array — only send it when there are tools.
        if ($tools) {
            $body['tools'] = array_map(fn ($t) => ['type' => 'function', 'function' => $t], $tools);
        }

        try {
            $response = Http::withToken($config['api_key'])->acceptJson()->timeout(30)
                ->post(rtrim($config['base_url'], '/').'/chat/completions', $body);
        } catch (ConnectionException $e) {
            throw new LlmUnavailableException('Assistant provider unreachable.', 0, $e);
        }

        if ($response->failed()) {
            throw new LlmUnavailableException('Assistant provider error: HTTP '.$response->status());
        }

        $message = $response->json('choices.0.message', []);
        $calls = collect($message['tool_calls'] ?? [])->map(fn ($c) => [
            'id' => $c['id'],
            'name' => $c['function']['name'],
            'arguments' => json_decode($c['function']['arguments'] ?? '{}', true) ?: [],
        ])->all();

        return ['content' => $message['content'] ?? null, 'tool_calls' => $calls];
    }
}
