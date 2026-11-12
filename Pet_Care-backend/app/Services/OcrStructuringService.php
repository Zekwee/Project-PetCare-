<?php

namespace App\Services;

use App\Services\Assistant\LlmClient;
use Illuminate\Support\Facades\Log;
use Throwable;

class OcrStructuringService
{
    public function __construct(private LlmClient $llm) {}

    /**
     * Uses the configured LLM (Groq) to parse noisy OCR text into a clean,
     * standard veterinary health / vaccination card structure.
     *
     * Returns null when the LLM key is missing, unavailable, or fails to produce valid JSON,
     * allowing OcrService to fall back cleanly to regex/rule-based extraction.
     *
     * @return array{
     *   suggestions: array{
     *     title?: ?string,
     *     date?: ?string,
     *     next_due_date?: ?string,
     *     type?: ?string,
     *     vet_name?: ?string,
     *     clinic_name?: ?string
     *   },
     *   template: array{
     *     card_type?: string,
     *     clinic_name?: ?string,
     *     clinic_contact?: ?string,
     *     title?: ?string,
     *     patient_name?: ?string,
     *     species?: ?string,
     *     breed?: ?string,
     *     sex?: ?string,
     *     age_or_dob?: ?string,
     *     weight?: ?string,
     *     owner_name?: ?string,
     *     record_id?: ?string,
     *     vet_name?: ?string,
     *     vaccinations?: array<int, array{name: string, date_given: ?string, next_due_date: ?string, lot_no: ?string, vet: ?string}>,
     *     medications_or_history?: array<int, array{date: ?string, item: string, notes: ?string, vet: ?string}>,
     *     schedule?: array<int, array{age: string, recommended: string, optional: ?string}>,
     *     notes?: ?string
     *   }
     * }|null
     */
    public function structure(string $rawText): ?array
    {
        if (blank(config('petcare.assistant.api_key')) || trim($rawText) === '') {
            return null;
        }
        // Skip live LLM calls during unit/feature tests unless explicitly mocked via Http::fake or container mock.
        if (app()->runningUnitTests() && ! app()->bound('ocr.ai.force')) {
            // If LlmClient is bound to a custom/mock instance, allow it; otherwise skip real network calls in tests.
            if (get_class($this->llm) === \App\Services\Assistant\OpenAiCompatibleClient::class) {
                return null;
            }
        }

        $today = now()->toDateString();

        $systemPrompt = <<<PROMPT
You are a veterinary medical record parser for a pet-care app.
Given noisy OCR text scanned from a veterinary vaccination card, prescription, or pet health record, clean up OCR typos and extract structured data into a single valid JSON object (no markdown fences, no commentary).

The app renders every document in ONE adaptive template: fixed core slots (clinic header, title, animal information, vaccination history, medical history, schedule) plus overflow slots (extra_fields, custom_sections) for anything that does not fit.

Rules:
- NEVER drop information. If a piece of data matches a core slot, put it there. If it does not (e.g. lab values, deworming table, diet plan, insurance no., allergies, signature line, any unusual table), put key/value facts in "extra_fields" and tables/lists/paragraphs in "custom_sections". Use [] when there is nothing.
- Fix obvious OCR character errors only when unmistakable (e.g. "IbS" -> "lbs", "pught" -> "Weight"). Never invent clinical facts, doses, or dates that are not in the text.
- Today is {$today}. In "suggestions" and in vaccination/history dates, return null for impossible dates (e.g. a vaccine "given" decades in the future). Keep "age_or_dob" exactly as printed.
- All structured dates must be YYYY-MM-DD, or null if missing/uncertain.
- "type" is one of: "vaccination", "medication", "document".
- "card_type" is one of: "vaccination_card", "health_record", "prescription", "lab_result", "other".
- custom_sections "kind" is one of: "table" (use columns + rows, every row same length as columns), "list" (use items), "text" (use text).
- Return ONLY JSON matching this exact structure:
{
  "suggestions": {
    "title": "short clean record title (max 120 chars)",
    "date": "YYYY-MM-DD or null",
    "next_due_date": "YYYY-MM-DD or null",
    "type": "vaccination|medication|document",
    "vet_name": "veterinarian name or null",
    "clinic_name": "clinic or hospital name or null"
  },
  "template": {
    "card_type": "vaccination_card|health_record|prescription|lab_result|other",
    "clinic_name": "string or null",
    "clinic_contact": "address / phone / email from the header or null",
    "title": "document heading or card title or null",
    "description": "the document's intro/purpose paragraph, cleaned, or null",
    "patient_name": "pet name or null",
    "species": "Dog/Cat/etc or null",
    "breed": "string or null",
    "sex": "string or null",
    "color": "string or null",
    "age_or_dob": "string exactly as printed or null",
    "weight": "string or null",
    "microchip": "microchip number or null",
    "owner_name": "string or null",
    "owner_contact": "owner phone/address or null",
    "record_id": "card/reference number or null",
    "vet_name": "string or null",
    "extra_fields": [
      {"label": "field name as printed", "value": "value"}
    ],
    "custom_sections": [
      {"title": "section heading", "kind": "table|list|text", "columns": ["col1", "col2"], "rows": [["a", "b"]], "items": ["..."], "text": "..."}
    ],
    "vaccinations": [
      {"name": "vaccine name", "date_given": "YYYY-MM-DD or null", "next_due_date": "YYYY-MM-DD or null", "lot_no": "string or null", "vet": "string or null"}
    ],
    "medications_or_history": [
      {"date": "YYYY-MM-DD or null", "item": "condition or medication", "notes": "dosage/details or null", "vet": "string or null"}
    ],
    "schedule": [
      {"age": "age milestone", "recommended": "vaccines", "optional": "string or null"}
    ],
    "notes": "clean 1-2 sentence summary of any certificate text or care instructions, or null"
  }
}
PROMPT;

        try {
            $response = $this->llm->chat([
                ['role' => 'system', 'content' => $systemPrompt],
                ['role' => 'user', 'content' => mb_substr($rawText, 0, 6000)],
            ], []);
        } catch (Throwable $e) {
            Log::info('OCR AI structuring skipped', ['error' => $e->getMessage()]);

            return null;
        }

        $content = trim((string) ($response['content'] ?? ''));
        if ($content === '') {
            return null;
        }

        // Strip markdown code fences if the model wrapped the JSON.
        $content = preg_replace('/^```(?:json)?\s*|\s*```$/i', '', $content);
        $decoded = json_decode($content, true);

        if (! is_array($decoded) || ! isset($decoded['template']) || ! is_array($decoded['template'])) {
            return null;
        }

        return $decoded;
    }

    /**
     * Serializes the AI-structured template into a normalized, human-readable text payload
     * wrapped with a marker so mobile (`ScannedDocumentView`) and PDF export can render
     * an official vet card template cleanly, while still keeping the original raw OCR text.
     */
    public function serializeStructuredRecord(array $template, string $rawText): string
    {
        // raw_text column is validated at max:10000 — shrink the embedded OCR copy until it fits.
        foreach ([5000, 2500, 800, 0] as $rawLimit) {
            $payload = json_encode([
                'v' => 1,
                'template' => $template,
                'raw' => mb_substr($rawText, 0, $rawLimit),
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

            if ($payload && mb_strlen($payload) <= 9900) {
                return "__PETCARE_CARD_V1__\n{$payload}";
            }
        }

        return $rawText;
    }
}

