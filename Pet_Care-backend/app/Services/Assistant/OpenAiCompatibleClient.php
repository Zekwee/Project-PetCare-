<?php

namespace App\Services\Assistant;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use JsonException;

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

        $message = $response->json('choices.0.message');
        if (! is_array($message) || (isset($message['content']) && ! is_string($message['content']))) {
            throw new LlmUnavailableException('Assistant provider returned an invalid message.');
        }

        $rawCalls = $message['tool_calls'] ?? [];
        if (! is_array($rawCalls) || ! array_is_list($rawCalls) || count($rawCalls) > 20) {
            throw new LlmUnavailableException('Assistant provider returned invalid tool calls.');
        }

        $calls = [];
        foreach ($rawCalls as $call) {
            $function = is_array($call) ? ($call['function'] ?? null) : null;
            if (! is_array($function) || ! is_string($call['id'] ?? null) || blank($call['id'])
                || ! is_string($function['name'] ?? null) || blank($function['name'])) {
                throw new LlmUnavailableException('Assistant provider returned an invalid tool call.');
            }

            $json = $function['arguments'] ?? '{}';
            if (! is_string($json) || ! str_starts_with(ltrim($json), '{')) {
                throw new LlmUnavailableException('Assistant provider returned invalid tool arguments.');
            }
            try {
                $arguments = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
            } catch (JsonException $e) {
                throw new LlmUnavailableException('Assistant provider returned incomplete tool arguments.', 0, $e);
            }
            if (! is_array($arguments)) {
                throw new LlmUnavailableException('Assistant provider returned invalid tool arguments.');
            }
            $calls[] = ['id' => $call['id'], 'name' => $function['name'], 'arguments' => $arguments];
        }

        if ($calls === [] && blank($message['content'] ?? null)) {
            throw new LlmUnavailableException('Assistant provider returned an empty message.');
        }

        return ['content' => $message['content'] ?? null, 'tool_calls' => $calls];
    }
}
