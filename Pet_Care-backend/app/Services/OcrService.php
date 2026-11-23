<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class OcrService
{
    private const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

    private const DUE_KEYWORDS = 'due|expir|valid until|next|booster|revaccin|renew|follow.?up|return';

    /** OCR.space free tier enforces a 1,024 KB limit; stay safely below it. */
    private const MAX_OCR_BYTES = 900 * 1024;

    /** Resize high-res camera shots above ~350 KB so uploads to OCR.space finish in 2-3s. */
    private const FAST_UPLOAD_BYTES = 350 * 1024;

    private const MAX_OCR_DIMENSION = 1500;

    /** Reject decompression-bomb images (tiny file, huge declared pixels) before decoding. */
    private const MAX_OCR_PIXELS = 25_000_000;

    public function __construct(private OcrStructuringService $structurer) {}

    /** @return array{raw_text: string, suggestions: array{title: string, date: ?string, next_due_date: ?string, type: string}} */
    public function scan(UploadedFile $file): array
    {
        $config = array_replace(config('services.ocr', []), array_filter(config('petcare.ocr', []), fn ($v) => $v !== null));
        $provider = $config['provider'] ?? 'ocrspace';

        $text = match ($provider) {
            'ocrspace' => $this->extractWithOcrSpace($file, $config),
            default => throw ValidationException::withMessages(['file' => "Unsupported OCR provider [{$provider}]. Fill the fields in manually."]),
        };

        $suggestions = $this->suggest($text);
        $structured = $this->structurer?->structure($text);

        if ($structured) {
            $aiSuggestions = $structured['suggestions'] ?? [];
            foreach (['title', 'date', 'next_due_date', 'type', 'vet_name', 'clinic_name'] as $field) {
                $val = $aiSuggestions[$field] ?? null;
                if (is_string($val) && trim($val) !== '') {
                    $suggestions[$field] = trim($val);
                }
            }
            $text = $this->structurer->serializeStructuredRecord($structured['template'], $text);
        }

        return ['raw_text' => $text, 'suggestions' => $suggestions];
    }

    /**
     * Extract text via OCR.space. Additional providers (e.g. Google Cloud Vision) can be added as sibling methods
     * and dispatched from {@see scan()} without changing the controller or response shape.
     */
    private function extractWithOcrSpace(UploadedFile $file, array $config): string
    {
        if (blank($config['api_key'] ?? null)) {
            throw ValidationException::withMessages(['file' => 'Document scanning is not configured yet. Fill the fields in manually.']);
        }

        [$bytes, $filename] = $this->preparePayload($file);

        try {
            $response = Http::timeout(30)
                ->attach('file', $bytes, $filename)
                ->post($config['api_url'] ?? 'https://api.ocr.space/parse/image', [
                    'apikey' => $config['api_key'],
                    'language' => $config['language'] ?? 'eng',
                    'OCREngine' => 2,
                    'scale' => 'true',
                    'isTable' => 'true',
                ]);
        } catch (ConnectionException) {
            throw ValidationException::withMessages(['file' => "Can't reach the scanner right now. Fill the fields in manually."]);
        }

        $text = trim(collect($response->json('ParsedResults', []))->pluck('ParsedText')->implode("\n"));
        if ($response->failed() || $response->json('IsErroredOnProcessing') || $text === '') {
            throw ValidationException::withMessages(['file' => "We couldn't read that document. Try a clearer photo or fill it in manually."]);
        }

        return $text;
    }

    /**
     * Downscales and re-encodes images larger than {@see self::MAX_OCR_BYTES} to JPEG so OCR.space's
     * 1 MB free-tier limit is never exceeded by high-resolution phone camera photos.
     *
     * @return array{0: string, 1: string} [bytes, filename]
     */
    private function preparePayload(UploadedFile $file): array
    {
        $raw = $file->get();
        $name = $file->getClientOriginalName() ?: 'scan.jpg';

        if (strlen($raw) <= self::FAST_UPLOAD_BYTES) {
            return [$raw, $name];
        }

        if (! function_exists('imagecreatefromstring')) {
            if (strlen($raw) <= self::MAX_OCR_BYTES) {
                return [$raw, $name];
            }
            throw ValidationException::withMessages(['file' => 'File is over 1 MB and cannot be compressed for scanning. Fill the fields in manually.']);
        }

        // Check declared dimensions from the header before decoding — a small crafted
        // file can claim tens of thousands of pixels per side and exhaust memory in GD.
        $info = @getimagesizefromstring($raw);
        if ($info && $info[0] * $info[1] > self::MAX_OCR_PIXELS) {
            throw ValidationException::withMessages(['file' => 'Image is too large to auto-scan. Fill the fields in manually.']);
        }

        $image = @imagecreatefromstring($raw);
        if (! $image) {
            if (strlen($raw) <= self::MAX_OCR_BYTES) {
                return [$raw, $name];
            }
            throw ValidationException::withMessages(['file' => 'Files over 1 MB (such as large PDFs) cannot be auto-scanned on the free tier. Fill the fields in manually.']);
        }

        $image = $this->orientImage($image, $file);
        $maxSide = self::MAX_OCR_DIMENSION;

        foreach ([80, 68, 55, 42] as $quality) {
            $scaled = $this->scaleDown($image, $maxSide);
            ob_start();
            imagejpeg($scaled, null, $quality);
            $jpeg = (string) ob_get_clean();
            if ($scaled !== $image) {
                imagedestroy($scaled);
            }

            if (strlen($jpeg) <= self::MAX_OCR_BYTES) {
                imagedestroy($image);
                $base = pathinfo($name, PATHINFO_FILENAME) ?: 'scan';

                return [$jpeg, $base.'.jpg'];
            }
            $maxSide = (int) round($maxSide * 0.78);
        }

        imagedestroy($image);
        throw ValidationException::withMessages(['file' => 'Image is too large to auto-scan. Fill the fields in manually.']);
    }

    private function orientImage(\GdImage $image, UploadedFile $file): \GdImage
    {
        if (! function_exists('exif_read_data')) {
            return $image;
        }
        $exif = @exif_read_data($file->getRealPath());
        $orientation = (int) ($exif['Orientation'] ?? 1);
        $angle = match ($orientation) {
            3 => 180,
            6 => -90,
            8 => 90,
            default => 0,
        };
        if ($angle === 0) {
            return $image;
        }
        $rotated = @imagerotate($image, $angle, 0);
        if ($rotated) {
            imagedestroy($image);

            return $rotated;
        }

        return $image;
    }

    private function scaleDown(\GdImage $image, int $maxSide): \GdImage
    {
        $w = imagesx($image);
        $h = imagesy($image);
        $longest = max($w, $h);
        if ($longest <= $maxSide) {
            return $image;
        }
        $ratio = $maxSide / $longest;
        $targetW = max(1, (int) round($w * $ratio));
        $targetH = max(1, (int) round($h * $ratio));
        $canvas = imagecreatetruecolor($targetW, $targetH);
        $white = imagecolorallocate($canvas, 255, 255, 255);
        imagefilledrectangle($canvas, 0, 0, $targetW, $targetH, $white);
        imagecopyresampled($canvas, $image, 0, 0, 0, 0, $targetW, $targetH, $w, $h);

        return $canvas;
    }

    /** @return array{title: string, vaccine_name: ?string, date: ?string, next_due_date: ?string, type: string, vet_name: ?string, clinic_name: ?string} */
    private function suggest(string $text): array
    {
        $lines = preg_split('/\R/', $text) ?: [];
        $title = '';
        $date = null;
        $nextDue = null;
        $vetName = null;
        $clinicName = null;

        foreach ($lines as $line) {
            $line = trim(preg_replace('/\s+/', ' ', $line));
            if (strlen($line) < 4) {
                continue;
            }

            $dates = $this->datesIn($line);
            $isDueLine = (bool) preg_match('/'.self::DUE_KEYWORDS.'/i', $line);
            if (count($dates) >= 2 && $dates[1] >= $dates[0]) {
                $date ??= $dates[0];
                $nextDue ??= $dates[1];
            } else {
                if ($isDueLine && $nextDue === null && $dates) {
                    $nextDue = $dates[0];
                }
                if ($date === null && $dates && ! $isDueLine) {
                    $date = $dates[0];
                }
            }

            if ($vetName === null && preg_match('/\b(Dr\.?\s+[A-Z][a-z]+(?:\s+[A-Z]\.?)?(?:\s+[A-Z][a-z]+)+)/', $line, $vm)) {
                $vetName = trim($vm[1]);
            } elseif ($vetName === null && preg_match('/(?:veterinarian|administered by|attending vet)\s*[:\-]\s*(.+)$/i', $line, $vm)) {
                $vetName = mb_substr(trim($vm[1]), 0, 150);
            }

            if ($clinicName === null && preg_match('/(?:clinic|hospital|veterinary\s+center|animal\s+center|animal\s+hospital|vet\s+clinic)/i', $line) && ! preg_match('/[:\/]|^clinic\s+name$/i', $line)) {
                $clinicName = ucwords(strtolower(mb_substr($line, 0, 150)));
            } elseif ($clinicName === null && preg_match('/(?:clinic|hospital)\s*[:\-]\s*(.+)$/i', $line, $cm)) {
                $clinicName = mb_substr(trim($cm[1]), 0, 150);
            }

            $isTitleLine = (bool) preg_match('/vaccin|rabies|certificate|record|prescription|invoice|receipt|lab|result|health|card/i', $line);
            if ($title === '' && $isTitleLine && ! preg_match('/^\W*\d+[\d\s\-\/.:]*\W*$|https?:\/\/|\.com\//i', $line)) {
                $title = ucfirst(strtolower(mb_substr($line, 0, 150)));
            }
        }

        if ($date === null) {
            $all = collect($lines)->flatMap(fn ($l) => $this->datesIn($l));
            $date = $all->first();
        }

        // Only suggest a combination explicitly printed on the card. Several distinct
        // combinations may describe history, so leave the choice to the user then.
        preg_match_all('/\b([34])\s*[- ]?\s*in\s*[- ]?\s*1\b/i', $text, $combinations);
        $vaccineNames = array_values(array_unique(array_map(fn ($number) => $number.'-in-1', $combinations[1])));

        return [
            'title' => $title,
            'vaccine_name' => count($vaccineNames) === 1 && $this->guessType($text) === 'vaccination' ? $vaccineNames[0] : null,
            'date' => $date,
            'next_due_date' => $nextDue,
            'type' => $this->guessType($text),
            'vet_name' => $vetName,
            'clinic_name' => $clinicName,
        ];
    }

    private function guessType(string $text): string
    {
        if (preg_match('/vaccin|rabies|immuniz|dhpp|parvo|distemper|bordetella|anti-?rabies/i', $text)) {
            return 'vaccination';
        }
        if (preg_match('/\brx\b|prescri|dosage|tablet|capsule|antibiotic|medication|\b\d+\s?mg\b|deworm/i', $text)) {
            return 'medication';
        }

        return 'document';
    }

    /** @return string[] Y-m-d dates found in the line, in order */
    private function datesIn(string $line): array
    {
        $months = self::MONTHS;
        $dates = [];

        if (preg_match_all('/\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/', $line, $m, PREG_SET_ORDER)) {
            foreach ($m as $x) {
                $dates[] = $this->makeDate((int) $x[1], (int) $x[2], (int) $x[3]);
            }
        }
        if (preg_match_all('/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\b/', $line, $m, PREG_SET_ORDER)) {
            foreach ($m as $x) {
                $dates[] = $this->makeDate((int) $x[3], (int) $x[1], (int) $x[2]) ?? $this->makeDate((int) $x[3], (int) $x[2], (int) $x[1]);
            }
        }
        if (preg_match_all('/\b(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+('.$months.')\.?\s*,?\s*(\d{4})/i', $line, $m, PREG_SET_ORDER)) {
            foreach ($m as $x) {
                $dates[] = $this->makeDate((int) $x[3], $this->monthNumber($x[2]), (int) $x[1]);
            }
        }
        if (preg_match_all('/\b('.$months.')\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s*,?\s*(\d{4})/i', $line, $m, PREG_SET_ORDER)) {
            foreach ($m as $x) {
                $dates[] = $this->makeDate((int) $x[3], $this->monthNumber($x[1]), (int) $x[2]);
            }
        }

        return array_values(array_filter($dates));
    }

    private function monthNumber(string $name): int
    {
        return (int) date('n', strtotime($name.' 1'));
    }

    private function makeDate(int $year, int $month, int $day): ?string
    {
        return checkdate($month, $day, $year) ? sprintf('%04d-%02d-%02d', $year, $month, $day) : null;
    }
}
