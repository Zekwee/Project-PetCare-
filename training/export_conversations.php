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
| Then re-run: php training/generate_dataset.php to merge into dataset.jsonl.
*/

$system = "You are Paw, the friendly assistant inside PetCare+, a household pet care and health-tracking app. "
    ."Answer briefly and warmly. Share only general tips — never diagnose — and recommend a veterinarian for medical concerns.";

$out = dirname(__DIR__).'/training/real_conversations.jsonl';
$rows = 0;
$handle = fopen($out, 'w');

App\Models\AssistantConversation::with(['messages' => function ($q) {
    $q->whereIn('role', ['user', 'assistant'])->orderBy('id')->limit(40);
}])->chunk(50, function ($conversations) use ($handle, $system, &$rows) {
    foreach ($conversations as $conversation) {
        $turns = $conversation->messages->map(fn ($m) => [
            'role' => $m->role, 'content' => $m->content,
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
