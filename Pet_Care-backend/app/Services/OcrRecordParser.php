<?php

namespace App\Services;

/**
 * PHP port of the mobile parseScannedText() parser (src/utils/ocrFormat.js) so the
 * exported vet PDF renders the same structured "digital record from scan" view.
 */
// shortcut: mirrors petcare-mobile/src/utils/ocrFormat.js — the two parsers
// must stay in sync; merge into one source of truth when either changes.
class OcrRecordParser
{
    private const NOISE_LINE = '/(?:^https?:\/\/|^[a-z0-9.-]+\.(?:com|org|net|io)\/|gmail\b.*youtube|lastpass|express\s*vpn|imported\s+from|^clinic\s+name$|^dog\s+information$|^pet\s+medical\s+record$)/i';

    private const SECTION_HEADERS = '/^(?:vaccinations?|immunizations?|medical\s+history|recommended\s+immunization\s+schedule|vaccination\s+record|health\s+record)$/i';

    private const TABLE_HEADERS = '/^(?:vaccination\s+date\s+given|date\s+condition|age\s+recommended)/i';

    private const KNOWN_KEYS = "/^(?:pet'?s?\s+name|dog'?s?\s+name|cat'?s?\s+name|name|breed|species|age|date\s+of\s+birth|dob|birth\s*date|gender|sex|color|weight|pught|owner'?s?\s+name|owner|address|microchip|vet(?:erinarian)?|clinic|hospital)$/i";

    private const ISO_DATE = '/\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/';

    public function parse(?string $rawText): array
    {
        $empty = ['fields' => [], 'vaccinations' => [], 'history' => [], 'schedule' => [], 'notes' => []];
        if (! is_string($rawText) || trim($rawText) === '') {
            return $empty;
        }

        if (str_starts_with(trim($rawText), '__PETCARE_CARD_V1__')) {
            return $this->parseAiCard(trim($rawText)) ?? $empty;
        }

        $rawLines = [];
        foreach (preg_split('/\r?\n/', $rawText) as $l) {
            $l = trim(preg_replace('/\t+/', "\t", $l));
            if ($l !== '') {
                $rawLines[] = $l;
            }
        }

        $fields = [];
        $seenFieldKeys = [];
        $vaccinations = [];
        $history = [];
        $schedule = [];
        $notes = [];
        $section = 'info';
        $pendingFragment = '';

        $addField = function (string $rawKey, string $rawVal) use (&$fields, &$seenFieldKeys): void {
            $label = $this->normalizeKey($rawKey);
            $value = $this->normalizeValue($rawVal);
            if ($label === '' || $value === '' || preg_match('/^clinic\s+name$/i', $value)) {
                return;
            }
            $dedupeKey = mb_strtolower($label).':'.mb_strtolower($value);
            if (isset($seenFieldKeys[$dedupeKey])) {
                return;
            }
            if ($label === 'Breed') {
                foreach ($fields as $f) {
                    if ($f['label'] === 'Breed' && mb_strlen($f['value']) >= mb_strlen($value)) {
                        return;
                    }
                }
            }
            $seenFieldKeys[$dedupeKey] = true;
            $fields[] = ['label' => $label, 'value' => $value];
        };

        $count = count($rawLines);
        for ($i = 0; $i < $count; $i++) {
            $line = $rawLines[$i];
            $flat = trim(preg_replace('/\s+/', ' ', str_replace("\t", ' ', $line)));

            if (preg_match(self::NOISE_LINE, $flat)) {
                continue;
            }

            if (preg_match(self::SECTION_HEADERS, $flat)) {
                if (preg_match('/vaccin/i', $flat) && ! preg_match('/schedule/i', $flat)) {
                    $section = 'vaccinations';
                } elseif (preg_match('/history/i', $flat)) {
                    $section = 'history';
                } elseif (preg_match('/schedule/i', $flat)) {
                    $section = 'schedule';
                }
                $pendingFragment = '';

                continue;
            }

            if (preg_match(self::TABLE_HEADERS, $flat)) {
                if (preg_match('/vaccination\s+date/i', $flat)) {
                    $section = 'vaccinations';
                } elseif (preg_match('/condition/i', $flat)) {
                    $section = 'history';
                } elseif (preg_match('/recommended/i', $flat)) {
                    $section = 'schedule';
                }
                $pendingFragment = '';

                continue;
            }

            $cells = array_values(array_filter(array_map('trim', explode("\t", $line)), fn ($c) => $c !== ''));
            $dates = $this->extractIsoDates($flat);

            // 1. Vaccination row: <Name> | <YYYY-MM-DD> | <YYYY-MM-DD>
            if (count($dates) >= 2 && ($section === 'vaccinations' || ! preg_match('/dr\./i', $flat))) {
                $namePart = trim(preg_replace('/\s+/', ' ', preg_replace(self::ISO_DATE, '', $flat)));
                if ($namePart !== '') {
                    $vaccinations[] = [
                        'name' => $namePart,
                        'date' => $dates[0],
                        'next_due_date' => $dates[1] >= $dates[0] ? $dates[1] : null,
                    ];

                    continue;
                }
            }

            // 2. Medical history row
            if ($section === 'history') {
                if (count($dates) === 1) {
                    $date = $dates[0];
                    $vet = null;
                    if (preg_match('/\b(Dr\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/', $flat, $m)) {
                        $vet = $m[1];
                    }
                    $condition = trim(preg_replace('/\s+/', ' ', str_replace([$date, $vet ?? ''], '', $flat)));
                    if ($pendingFragment !== '') {
                        $condition = trim("{$pendingFragment} {$condition}");
                        $pendingFragment = '';
                    }
                    while ($i + 1 < $count) {
                        $nextFlat = trim(preg_replace('/\s+/', ' ', str_replace("\t", ' ', $rawLines[$i + 1])));
                        if (
                            count($this->extractIsoDates($nextFlat)) === 0
                            && ! preg_match(self::SECTION_HEADERS, $nextFlat)
                            && count(preg_split('/\s+/', $nextFlat)) <= 3
                            && ! preg_match('/[-•]/', $nextFlat)
                        ) {
                            $condition = trim("{$condition} {$nextFlat}");
                            $i++;
                        } else {
                            break;
                        }
                    }
                    $history[] = ['date' => $date, 'condition' => $condition !== '' ? $condition : 'Medical check', 'vet' => $vet];

                    continue;
                }
                $pendingFragment = $pendingFragment !== '' ? "{$pendingFragment} {$flat}" : $flat;

                continue;
            }

            // 3. Immunization schedule rows (e.g. "6-8 weeks | Distemper | Bordatella")
            if ($section === 'schedule') {
                if (preg_match('/^(\d+\s*-\s*\d+\s*(?:weeks|months|years)|every\s+\d+(?:-\d+)?\s*years?)\b/i', $flat, $m)) {
                    $age = $m[1];
                    $restCells = array_values(array_filter($cells, fn ($c) => mb_strtolower($c) !== mb_strtolower($age)));
                    $recommended = $restCells[0] ?? trim(substr($flat, strlen($age)));
                    $optional = $restCells[1] ?? '';
                    if ($pendingFragment !== '') {
                        $recommended = trim("{$pendingFragment} {$recommended}");
                        $pendingFragment = '';
                    }
                    while ($i + 1 < $count) {
                        $nextFlat = trim(preg_replace('/\s+/', ' ', str_replace("\t", ' ', $rawLines[$i + 1])));
                        if (
                            ! preg_match('/^(\d+\s*-\s*\d+\s*(?:weeks|months|years)|every\s+\d+)/i', $nextFlat)
                            && ! preg_match(self::SECTION_HEADERS, $nextFlat)
                        ) {
                            if (str_ends_with($nextFlat, ',')) {
                                $pendingFragment = $nextFlat;
                                $i++;
                                break;
                            }
                            $optional = $optional !== '' ? "{$optional} {$nextFlat}" : $nextFlat;
                            $i++;
                        } else {
                            break;
                        }
                    }
                    $schedule[] = [
                        'age' => $age,
                        'recommended' => preg_replace('/,\s*$/', '', $recommended),
                        'optional' => (preg_replace('/,\s*$/', '', $optional) !== '' ? preg_replace('/,\s*$/', '', $optional) : 'None'),
                    ];

                    continue;
                }
                $pendingFragment = $pendingFragment !== '' ? "{$pendingFragment} {$flat}" : $flat;

                continue;
            }

            // 4. Key-value pairs in 'info' section
            $hasColon = false;
            foreach ($cells as $c) {
                if (str_contains($c, ':')) {
                    $hasColon = true;
                    break;
                }
            }
            if ($hasColon) {
                foreach ($cells as $part) {
                    $idx = strpos($part, ':');
                    if ($idx !== false) {
                        $k = trim(substr($part, 0, $idx));
                        $v = trim(substr($part, $idx + 1));
                        if ($k !== '' && $v !== '') {
                            $addField($k, $v);
                        }
                    }
                }

                continue;
            }

            if (count($cells) === 2 && preg_match(self::KNOWN_KEYS, $cells[0])) {
                $val = $cells[1];
                if (preg_match('/^address$/i', $cells[0]) && $i + 1 < $count) {
                    $nextCells = array_values(array_filter(array_map('trim', explode("\t", $rawLines[$i + 1])), fn ($c) => $c !== ''));
                    if (count($nextCells) === 1 && ! preg_match(self::KNOWN_KEYS, $nextCells[0]) && ! preg_match(self::SECTION_HEADERS, $nextCells[0])) {
                        $val = "{$val}, {$nextCells[0]}";
                        $i++;
                    }
                }
                $addField($cells[0], $val);

                continue;
            }

            if (mb_strlen($flat) > 2 && ! preg_match('/^[A-Z\s]+:$/', $flat)) {
                $notes[] = $flat;
            }
        }

        return compact('fields', 'vaccinations', 'history', 'schedule', 'notes');
    }

    private function normalizeKey(string $raw): string
    {
        $cleaned = trim(preg_replace('/[:\s]+$/', '', $raw));
        if (preg_match('/^pught$/i', $cleaned)) {
            return 'Weight';
        }
        if (preg_match('/^name$/i', $cleaned)) {
            return 'Pet Name';
        }

        return implode(' ', array_map(
            fn ($w) => mb_strtoupper(mb_substr($w, 0, 1)).mb_strtolower(mb_substr($w, 1)),
            preg_split('/\s+/', $cleaned)
        ));
    }

    private function normalizeValue(string $val): string
    {
        return trim(preg_replace('/\b(\d+)\s*IbS\b/i', '$1 lbs', $val));
    }

    private function parseAiCard(string $rawText): ?array
    {
        $json = trim(substr($rawText, strlen('__PETCARE_CARD_V1__')));
        $decoded = json_decode($json, true);
        $tpl = is_array($decoded) ? ($decoded['template'] ?? null) : null;
        if (! is_array($tpl)) {
            return null;
        }

        $fieldMap = [
            'clinic_name' => 'Clinic',
            'clinic_contact' => 'Clinic Address',
            'patient_name' => 'Pet Name',
            'species' => 'Species',
            'breed' => 'Breed',
            'sex' => 'Sex',
            'color' => 'Color',
            'age_or_dob' => 'Age / DOB',
            'weight' => 'Weight',
            'microchip' => 'Microchip',
            'owner_name' => 'Owner',
            'owner_contact' => 'Owner Contact',
            'record_id' => 'Record ID',
            'vet_name' => 'Veterinarian',
        ];

        $fields = [];
        foreach ($fieldMap as $key => $label) {
            if (! empty($tpl[$key]) && is_string($tpl[$key])) {
                $fields[] = ['label' => $label, 'value' => trim($tpl[$key])];
            }
        }
        // Overflow key/values that did not fit a core slot.
        foreach ((array) ($tpl['extra_fields'] ?? []) as $f) {
            if (is_array($f) && filled($f['label'] ?? null) && filled($f['value'] ?? null)) {
                $fields[] = ['label' => (string) $f['label'], 'value' => (string) $f['value']];
            }
        }

        $vaccinations = [];
        foreach ((array) ($tpl['vaccinations'] ?? []) as $v) {
            if (! is_array($v) || empty($v['name'])) {
                continue;
            }
            $vaccinations[] = [
                'name' => (string) $v['name'],
                'date' => $v['date_given'] ?? ($v['date'] ?? null),
                'next_due_date' => $v['next_due_date'] ?? null,
            ];
        }

        $history = [];
        foreach ((array) ($tpl['medications_or_history'] ?? []) as $h) {
            if (! is_array($h) || empty($h['item'])) {
                continue;
            }
            $history[] = [
                'date' => $h['date'] ?? now()->toDateString(),
                'condition' => trim($h['item'].(! empty($h['notes']) ? ' — '.$h['notes'] : '')),
                'vet' => $h['vet'] ?? null,
            ];
        }

        $schedule = [];
        foreach ((array) ($tpl['schedule'] ?? []) as $s) {
            if (! is_array($s) || empty($s['age'])) {
                continue;
            }
            $schedule[] = [
                'age' => (string) $s['age'],
                'recommended' => (string) ($s['recommended'] ?? ''),
                'optional' => (string) ($s['optional'] ?? 'None'),
            ];
        }

        $notes = [];
        if (! empty($tpl['description']) && is_string($tpl['description'])) {
            $notes[] = trim($tpl['description']);
        }
        if (! empty($tpl['notes']) && is_string($tpl['notes'])) {
            $notes[] = trim($tpl['notes']);
        }
        // Overflow sections (tables / lists / paragraphs) flattened to readable lines for the PDF.
        foreach ((array) ($tpl['custom_sections'] ?? []) as $sec) {
            if (! is_array($sec)) {
                continue;
            }
            $title = trim((string) ($sec['title'] ?? 'Other details'));
            $lines = [];
            if (filled($sec['text'] ?? null)) {
                $lines[] = (string) $sec['text'];
            }
            foreach ((array) ($sec['items'] ?? []) as $item) {
                if (is_scalar($item) && trim((string) $item) !== '') {
                    $lines[] = '• '.$item;
                }
            }
            $columns = array_values(array_filter((array) ($sec['columns'] ?? []), 'is_scalar'));
            foreach ((array) ($sec['rows'] ?? []) as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $cells = [];
                foreach (array_values($row) as $i => $cell) {
                    if (is_scalar($cell) && trim((string) $cell) !== '') {
                        $cells[] = isset($columns[$i]) ? "{$columns[$i]}: {$cell}" : (string) $cell;
                    }
                }
                if ($cells) {
                    $lines[] = implode(' · ', $cells);
                }
            }
            if ($lines) {
                $notes[] = $title.' — '.implode('; ', $lines);
            }
        }

        return compact('fields', 'vaccinations', 'history', 'schedule', 'notes');
    }

    private function extractIsoDates(string $str): array
    {
        $out = [];
        if (preg_match_all(self::ISO_DATE, $str, $matches, PREG_SET_ORDER)) {
            foreach ($matches as $m) {
                $out[] = sprintf('%s-%02d-%02d', $m[1], (int) $m[2], (int) $m[3]);
            }
        }

        return $out;
    }
}
