<?php

namespace App\Services\Assistant;

interface LlmClient
{
    /**
     * @param  array<int, array<string, mixed>>  $messages  OpenAI-style chat messages
     * @param  array<int, array<string, mixed>>  $tools  function definitions (name, description, parameters)
     * @return array{content: ?string, tool_calls: array<int, array{id: string, name: string, arguments: array}>}
     *
     * @throws LlmUnavailableException
     */
    public function chat(array $messages, array $tools): array;
}
