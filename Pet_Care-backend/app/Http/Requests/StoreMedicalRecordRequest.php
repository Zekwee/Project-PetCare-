<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMedicalRecordRequest extends FormRequest
{
    public function rules(): array
    {
        return self::rulesFor() + ['file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,heic,pdf', 'max:10240']];
    }

    public static function rulesFor(): array
    {
        return [
            'type' => ['nullable', 'string', 'max:50'],
            'title' => ['required', 'string', 'max:150'],
            'vaccine_name' => ['nullable', 'string', 'max:150'],
            'date' => ['required', 'date'],
            'next_due_date' => ['nullable', 'date', 'after_or_equal:date'],
            'vet_name' => ['nullable', 'string', 'max:150'],
            'clinic_name' => ['nullable', 'string', 'max:150'],
            'raw_text' => ['nullable', 'string', 'max:10000'],
        ];
    }
}
