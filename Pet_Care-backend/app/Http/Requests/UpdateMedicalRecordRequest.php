<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMedicalRecordRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'type' => ['sometimes', 'string', 'max:50'],
            'title' => ['sometimes', 'string', 'max:150'],
            'vaccine_name' => ['nullable', 'string', 'max:150'],
            'date' => ['sometimes', 'date'],
            'next_due_date' => ['nullable', 'date'],
            'vet_name' => ['nullable', 'string', 'max:150'],
            'clinic_name' => ['nullable', 'string', 'max:150'],
            'raw_text' => ['nullable', 'string', 'max:10000'],
            'file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,heic,pdf', 'max:10240'],
        ];
    }
}
