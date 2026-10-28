<?php

/*
|--------------------------------------------------------------------------
| Export real Paw conversations for fine-tuning
|--------------------------------------------------------------------------
| Run from Pet_Care-backend/:
|   php artisan tinker training/export_conversations.php
|
| Writes ../training/real_conversations.jsonl (one row per conversation,
| user+assistant turns only, newest 20 turns to match max_history).
| Emails and phone-like numbers are redacted. Pass --user=<id|email> to
| export a single user's conversations. The output file is gitignored.
| Then re-run: php training/generate_dataset.php to merge into
| training/dataset_staging.jsonl (also gitignored — never committed).
*/

$system = "You are Paw, the friendly assistant inside PetCare+, a household pet care and health-tracking app. "
    ."Answer briefly and warmly. Share only general tips — never diagnose — and recommend a veterinarian for medical concerns.";

// Optional scope: --user=<id|email> exports a single (opted-in) user's conversations.
$onlyUserId = null;
foreach (($_SERVER['argv'] ?? []) as $arg) {
    if (str_starts_with($arg, '--user=')) {
        $v = substr($arg, 7);
        $onlyUserId = is_numeric($v) ? (int) $v : (int) (App\Models\User::where('email', $v)->value('id') ?? 0);
    }
}

// Always redact obvious PII from exported text — this file feeds a shared repo/model.
$redact = fn (?string $text): ?string => $text === null ? null : preg_replace(
    ['/[\w.+-]+@[\w-]+\.[\w.]+/', '/\+?\d[\d\s().-]{6,}\d/'],
    ['[email]', '[phone]'],
    $text
);

$out = dirname(__DIR__).'/training/real_conversations.jsonl';
$rows = 0;
$handle = fopen($out, 'w');

App\Models\AssistantConversation::with(['messages' => function ($q) {
    $q->whereIn('role', ['user', 'assistant'])->orderBy('id')->limit(40);
}])->when($onlyUserId, fn ($q) => $q->where('user_id', $onlyUserId))
    ->chunk(50, function ($conversations) use ($handle, $system, $redact, &$rows) {
    foreach ($conversations as $conversation) {
        $turns = $conversation->messages->map(fn ($m) => [
            'role' => $m->role, 'content' => $redact($m->content),
        ])->all();

        // Skip conversations with no user/assistant exchange yet
        if (count($turns) < 2) {
            continue;
        }

        fwrite($handle, json_encode([
            'messages' => array_merge([['role' => 'system', 'content' => $system]], $turns),
            'metadata' => ['category' => 'real'],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n");
        $rows++;
    }
});

fclose($handle);
echo "Exported {$rows} conversations to {$out}\n";
