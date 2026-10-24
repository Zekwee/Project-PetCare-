<?php

return [
    'feeding_cooldown_hours' => (int) env('PETCARE_FEEDING_COOLDOWN_HOURS', 4),
    'feeding_overdue_hours' => (int) env('PETCARE_FEEDING_OVERDUE_HOURS', 10),
    'xp_per_task' => (int) env('PETCARE_XP_PER_TASK', 10),
    'xp_per_type' => [
        'feeding' => 10,
        'water' => 10,
        'medication' => 20,
        'grooming' => 15,
        'cleaning' => 10,
        'records' => 15,
    ],
    'streak' => [
        'min_tasks' => 3,
        'periods' => ['morning' => [0, 12], 'afternoon' => [12, 17], 'evening' => [17, 24]],
    ],
    'care' => [
        'overdue_days' => 2,
        'upcoming_days' => 14,
        'recent_days' => 30,
    ],
    'schedule_rules' => [
        'young_months' => 12,
        'small_weight_kg' => 4,
        'feeding_min_gap_hours' => 4,
        'feeding_min_gap_hours_young' => 3,
        'feeding_max_per_day' => 3,
        'feeding_max_per_day_young' => 4,
        'medication_min_gap_hours' => 4,
        'grooming_min_gap_days' => 3,
    ],
    'levels' => [
        ['level' => 1, 'name' => 'New Caretaker', 'xp' => 0],
        ['level' => 2, 'name' => 'Pet Friend', 'xp' => 100],
        ['level' => 3, 'name' => 'Caring Companion', 'xp' => 200],
        ['level' => 4, 'name' => 'Pet Pro', 'xp' => 300],
        ['level' => 5, 'name' => 'Pet Guardian', 'xp' => 500],
    ],
    'assistant' => [
        'provider' => env('ASSISTANT_PROVIDER', 'openai'),
        'api_key' => env('ASSISTANT_API_KEY'),
        'base_url' => env('ASSISTANT_BASE_URL', 'https://api.openai.com/v1'),
        'model' => env('ASSISTANT_MODEL', 'gpt-4o-mini'),
        'max_history' => (int) env('ASSISTANT_MAX_HISTORY', 20),
        'rate_limit_per_minute' => (int) env('ASSISTANT_RATE_LIMIT', 20),
    ],
    'google' => [
        'client_ids' => array_filter(array_map('trim', explode(',', (string) env('GOOGLE_CLIENT_IDS', '')))),
    ],
    'email_verification' => [
        'code_ttl_minutes' => (int) env('EMAIL_CODE_TTL', 15),
        'resend_cooldown_seconds' => (int) env('EMAIL_CODE_COOLDOWN', 60),
    ],
    'ocr' => [
        'provider' => env('OCR_PROVIDER', 'ocrspace'),
        'api_key' => env('OCR_API_KEY'),
        'api_url' => env('OCR_API_URL', 'https://api.ocr.space/parse/image'),
        'language' => env('OCR_LANGUAGE', 'eng'),
    ],
    'expo_push_url' => env('EXPO_PUSH_URL', 'https://exp.host/--/api/v2/push/send'),
];
