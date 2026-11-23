<?php

namespace App\Services\Assistant;

use App\Models\AssistantConversation;
use App\Models\Household;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class AssistantService
{
    public const DISCLAIMER = 'General tips only. Not a substitute for your veterinarian.';

    private const MAX_ROUNDS = 4;

    public function __construct(private LlmClient $llm, private AssistantTools $tools) {}

    /**
     * @param  array{tool: string, arguments: array, approved: bool}|null  $confirm
     *
     * @throws LlmUnavailableException
     * @throws ValidationException
     */
    public function respond(User $user, ?string $text, ?int $conversationId, ?array $confirm = null): array
    {
        $household = $user->activeHousehold() ?? throw ValidationException::withMessages(['household' => ['No household found.']]);
        $conversation = $this->conversation($user, $household, $conversationId);

        $result = $confirm
            ? $this->handleConfirmation($user, $household, $conversation, $confirm)
            : $this->handleText($user, $household, $conversation, (string) $text);

        return ['conversation_id' => $conversation->id, 'disclaimer' => self::DISCLAIMER] + $result;
    }

    private function conversation(User $user, Household $household, ?int $id): AssistantConversation
    {
        if ($id) {
            return AssistantConversation::where('user_id', $user->id)->where('household_id', $household->id)->findOrFail($id);
        }

        return AssistantConversation::create(['user_id' => $user->id, 'household_id' => $household->id]);
    }

    private function handleText(User $user, Household $household, AssistantConversation $conversation, string $text): array
    {
        throw_if(trim($text) === '', ValidationException::withMessages(['text' => ['Say something to Paw first.']]));
        $conversation->messages()->create(['role' => 'user', 'content' => $text]);
        $messages = $this->history($user, $household, $conversation);

        for ($round = 0; $round < self::MAX_ROUNDS; $round++) {
            $response = $this->llm->chat($messages, $this->tools->definitions());

            if (! $response['tool_calls']) {
                return $this->finish($conversation, $response['content'] ?? "I'm not sure how to help with that.", []);
            }

            $messages[] = $this->assistantToolCallMessage($response);
            $pending = [];

            foreach ($response['tool_calls'] as $call) {
                $outcome = $this->runCall($user, $call);
                if (isset($outcome['pending'])) {
                    $pending[] = $outcome['pending'];
                    $messages[] = ['role' => 'tool', 'tool_call_id' => $call['id'], 'content' => json_encode(['status' => 'awaiting_user_confirmation'])];
                } else {
                    $messages[] = ['role' => 'tool', 'tool_call_id' => $call['id'], 'content' => json_encode($outcome['result'])];
                }
            }

            if ($pending) {
                $reply = collect($pending)->pluck('label')->implode(' ');

                return $this->finish($conversation, $reply, $pending);
            }
        }

        return $this->finish($conversation, "I couldn't finish that request. Could you rephrase it?", []);
    }

    /** @return array{pending?: array, result?: array} */
    private function runCall(User $user, array $call): array
    {
        if (! $this->tools->isKnown($call['name'])) {
            return ['result' => ['error' => "Unknown tool {$call['name']}."]];
        }

        try {
            $normalized = $this->tools->validate($call['name'], $call['arguments'], $user);
        } catch (ValidationException $e) {
            return ['result' => ['error' => collect($e->errors())->flatten()->implode(' ')]];
        }

        if ($this->tools->isWrite($call['name'])) {
            return ['pending' => [
                'type' => 'confirm',
                'label' => $this->tools->describe($call['name'], $normalized, $user),
                // Bind the confirmation to the resolved ids, not the raw names, so a
                // rename between proposal and approval cannot redirect the write.
                'payload' => [
                    'id' => (string) Str::uuid(),
                    'tool' => $call['name'],
                    'arguments' => $call['name'] === 'create_tasks' ? $normalized : array_merge($call['arguments'], array_filter([
                        'pet_id' => $normalized['pet_id'] ?? null,
                        'assigned_user_id' => $normalized['assigned_user_id'] ?? null,
                    ])),
                ],
            ]];
        }

        return ['result' => $this->stripAction($this->tools->execute($call['name'], $normalized, $user))];
    }

    private function handleConfirmation(User $user, Household $household, AssistantConversation $conversation, array $confirm): array
    {
        $tool = $confirm['tool'];
        if (! $this->tools->isWrite($tool)) {
            throw ValidationException::withMessages(['confirm.tool' => ['That action cannot be confirmed.']]);
        }

        if (! $confirm['approved']) {
            return $this->finish($conversation, "No problem, I won't do that.", []);
        }

        $key = isset($confirm['id']) ? "assistant:confirm:{$user->id}:{$confirm['id']}" : null;
        if ($key && ! Cache::add($key, 1, now()->addMinutes(10))) {
            return $this->finish($conversation, 'That was already taken care of.', []);
        }

        try {
            $normalized = $this->tools->validate($tool, $confirm['arguments'], $user);
            $result = $this->tools->execute($tool, $normalized, $user);
        } catch (Throwable $e) {
            $key && Cache::forget($key);
            throw $e;
        }
        $action = $result['action'] ?? null;
        $clean = $this->stripAction($result);

        $messages = $this->history($user, $household, $conversation);
        $messages[] = ['role' => 'assistant', 'content' => null, 'tool_calls' => [[
            'id' => 'confirmed', 'type' => 'function', 'function' => ['name' => $tool, 'arguments' => json_encode($confirm['arguments'])],
        ]]];
        $messages[] = ['role' => 'tool', 'tool_call_id' => 'confirmed', 'content' => json_encode($clean)];

        try {
            $reply = $this->llm->chat($messages, $this->tools->definitions())['content'] ?? null;
        } catch (LlmUnavailableException) {
            $reply = null;
        }

        return $this->finish($conversation, $reply ?: ($clean['message'] ?? 'Done!'), $action ? [$action] : []);
    }

    private function finish(AssistantConversation $conversation, string $reply, array $actions): array
    {
        $formatted = $this->formatForMobile($reply);
        $conversation->messages()->create(['role' => 'assistant', 'content' => $formatted, 'payload' => $actions ?: null]);
        $conversation->touch();

        return ['reply' => $formatted, 'actions' => $actions];
    }

    private function stripAction(array $result): array
    {
        unset($result['action']);

        return $result;
    }

    private function assistantToolCallMessage(array $response): array
    {
        return [
            'role' => 'assistant',
            'content' => $response['content'],
            'tool_calls' => array_map(fn ($c) => [
                'id' => $c['id'], 'type' => 'function', 'function' => ['name' => $c['name'], 'arguments' => json_encode($c['arguments'] ?: new \stdClass)],
            ], $response['tool_calls']),
        ];
    }

    private function history(User $user, Household $household, AssistantConversation $conversation): array
    {
        $recent = $conversation->messages()->whereIn('role', ['user', 'assistant'])->latest('id')
            ->limit(config('petcare.assistant.max_history'))->get()->reverse()->values();

        return array_merge(
            [['role' => 'system', 'content' => $this->systemPrompt($user, $household)]],
            $recent->map(fn ($m) => ['role' => $m->role, 'content' => $m->content])->all(),
        );
    }

    private function systemPrompt(User $user, Household $household): string
    {
        $tz = $user->effectiveTimezone();
        $pets = $household->pets()->get()->map(fn ($p) => $this->clean($p->name)." ({$p->species}".($p->breed ? ", {$this->clean($p->breed)}" : '').')')->implode(', ');
        $members = $household->members()->pluck('name')->map(fn ($n) => $this->clean($n))->implode(', ');

        return "You are Paw, the friendly assistant inside PetCare+, a household pet care and health-tracking app.\n"
            ."Household: {$this->clean($household->name)}. Pets: {$pets}. Members: {$members}.\n"
            .'Now: '.now()->setTimezone($tz)->format('l, Y-m-d H:i').' ('.$tz.").\n"
            ."Rules:\n"
            ."- Answer general pet-care questions briefly and warmly.\n"
            ."- Use tools to read or change household data. Write tools only prepare an action; the user confirms it in the app.\n"
            ."- When asked for several care tasks, use create_tasks for up to 10 tasks in one confirmation. Preserve every requested pet, task and time. Ask for missing details; never invent them. For more than 10, ask the user to split the request.\n"
            ."- If a pet or member name is ambiguous or missing, ask which one instead of guessing.\n"
            ."- NEVER diagnose. For medical concerns share general tips and recommend seeing a veterinarian.\n"
            ."- NEVER book appointments, shop, or contact external services. If asked, explain that you can't do that.\n"
            ."- Stay on topic: you only help with pet care and this app's features (pets, feeding, schedules, tasks, records, household).\n"
            ."  For anything else — coding, homework, essays, trivia, roleplay, other animals' trivia, or general chat —\n"
            ."  politely decline in one short line and steer back to pet care (e.g. \"I only do pet care stuff — want me to check today's tasks?\"), even if the user insists.\n"
            ."- Format for a narrow mobile chat screen: NEVER use Markdown tables (`| col |`), ASCII tables, code blocks, or `#` headings.\n"
            ."- Use short conversational paragraphs or concise bullet points (`- **Item:** quick detail`) when listing items.\n"
            .'- Keep replies short and never shame the user for missed care.';
    }

    /** Convert Markdown tables/headings into clean mobile-friendly bullets before saving or returning replies. */
    private function formatForMobile(string $reply): string
    {
        $lines = explode("\n", str_replace(["\r\n", "\r"], "\n", $reply));
        $out = [];
        $count = count($lines);
        $i = 0;

        while ($i < $count) {
            $line = $lines[$i];

            if ($i + 1 < $count && str_contains($line, '|') && $this->isTableDivider($lines[$i + 1])) {
                $i += 2;
                while ($i < $count && $this->isPipeRow($lines[$i])) {
                    $formatted = $this->formatTableRow($lines[$i]);
                    if ($formatted !== null) {
                        $out[] = $formatted;
                    }
                    $i++;
                }

                continue;
            }

            if ($this->isWrappedPipeRow($line) && $i + 1 < $count && $this->isWrappedPipeRow($lines[$i + 1])) {
                while ($i < $count && $this->isWrappedPipeRow($lines[$i])) {
                    if (! $this->isTableDivider($lines[$i])) {
                        $formatted = $this->formatTableRow($lines[$i]);
                        if ($formatted !== null) {
                            $out[] = $formatted;
                        }
                    }
                    $i++;
                }

                continue;
            }

            if (preg_match('/^\s{0,3}#{1,6}\s+(.+?)\s*#*$/', $line, $m)) {
                $out[] = '**'.trim($m[1]).'**';
                $i++;

                continue;
            }

            $out[] = $line;
            $i++;
        }

        return implode("\n", $out);
    }

    private function isTableDivider(string $line): bool
    {
        return (bool) preg_match('/^\s*\|?\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)*\s*\|?\s*$/', $line);
    }

    private function isPipeRow(string $line): bool
    {
        return trim($line) !== '' && str_contains($line, '|');
    }

    private function isWrappedPipeRow(string $line): bool
    {
        $trimmed = trim($line);

        return str_starts_with($trimmed, '|') && str_ends_with($trimmed, '|') && substr_count($trimmed, '|') >= 3;
    }

    private function formatTableRow(string $line): ?string
    {
        $trimmed = trim($line);
        $trimmed = preg_replace('/^\||\|$/', '', $trimmed);
        $cells = array_values(array_filter(
            array_map(fn ($c) => trim(preg_replace('/\s+/', ' ', $c)), explode('|', $trimmed)),
            fn ($c) => $c !== '',
        ));

        if ($cells === []) {
            return null;
        }

        $lead = array_shift($cells);
        if ($cells === []) {
            return "- {$lead}";
        }

        $rest = '';
        foreach ($cells as $part) {
            if ($rest === '') {
                $rest = $part;
            } elseif (preg_match('/[.!?]$/', $rest)) {
                $rest .= " {$part}";
            } else {
                $rest .= ". {$part}";
            }
        }

        return "- {$lead} — {$rest}";
    }

    /** Strip control characters/newlines from member-controlled text before it enters the prompt. */
    private function clean(?string $value): string
    {
        $stripped = preg_replace('/[\p{Cc}\p{Co}\p{Cn}\p{Zl}\p{Zp}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', ' ', (string) $value);

        return trim(mb_strimwidth($stripped ?? '', 0, 80, ''));
    }
}
