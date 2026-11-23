<?php

use App\Services\Assistant\LlmUnavailableException;
use App\Services\Assistant\OpenAiCompatibleClient;
use Illuminate\Support\Facades\Http;

beforeEach(function () {
    config(['petcare.assistant.api_key' => 'test-only', 'petcare.assistant.base_url' => 'https://assistant.example.test/v1', 'petcare.assistant.model' => 'test']);
});

it('parses valid batch and parallel tool arguments from the provider', function () {
    Http::fake(['assistant.example.test/*' => Http::response(['choices' => [['message' => [
        'content' => null,
        'tool_calls' => [
            ['id' => 'batch', 'function' => ['name' => 'create_tasks', 'arguments' => '{"tasks":[{"pet":"Mochi"}]}']],
            ['id' => 'read', 'function' => ['name' => 'list_tasks', 'arguments' => '{}']],
        ],
    ]]]])]);
    $result = app(OpenAiCompatibleClient::class)->chat([], []);
    expect($result['tool_calls'])->toHaveCount(2);
    expect($result['tool_calls'][0]['arguments'])->toBe(['tasks' => [['pet' => 'Mochi']]]);
    expect($result['tool_calls'][1]['arguments'])->toBe([]);
});

it('reports invalid provider tool arguments as unavailable rather than causing a runtime error', function ($arguments) {
    Http::fake(['assistant.example.test/*' => Http::response(['choices' => [['message' => [
        'tool_calls' => [['id' => 'bad', 'function' => ['name' => 'create_tasks', 'arguments' => $arguments]]],
    ]]]])]);
    expect(fn () => app(OpenAiCompatibleClient::class)->chat([], []))->toThrow(LlmUnavailableException::class);
})->with(['truncated JSON' => ['{"tasks":['], 'scalar' => ['12'], 'array' => ['[]'], 'null' => ['null'], 'wrong type' => [42]]);

it('reports missing or malformed provider messages as unavailable', function ($message) {
    Http::fake(['assistant.example.test/*' => Http::response(['choices' => [['message' => $message]]])]);
    expect(fn () => app(OpenAiCompatibleClient::class)->chat([], []))->toThrow(LlmUnavailableException::class);
})->with(['null message' => [null], 'empty message' => [[]], 'malformed calls' => [['tool_calls' => 'not-a-list']], 'malformed call' => [['tool_calls' => [['function' => []]]]]]);
