<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePetRequest extends FormRequest
{
    public function bodyParameters(): array
    {
        return [
            'birth_year' => ['description' => 'Birth year only; do not send a non-empty legacy birthdate with it.', 'example' => 2022],
            'birthdate' => ['description' => 'Legacy exact date for older clients. Leave empty when supplying birth_year.', 'example' => null],
        ];
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100'],
            'species' => ['required', Rule::in(['dog', 'cat', 'other'])],
            'breed' => ['nullable', 'string', 'max:100'],
            'birthdate' => ['nullable', 'date', 'before_or_equal:today', Rule::prohibitedIf($this->filled('birth_year'))],
            'birth_year' => ['nullable', 'integer', 'between:1900,'.now()->year],
            'sex' => ['nullable', Rule::in(['male', 'female', 'unknown'])],
            'color' => ['nullable', 'string', 'max:100'],
            'microchip_number' => ['nullable', 'string', 'max:100'],
            'sterilized' => ['nullable', 'boolean'],
            'weight' => ['nullable', 'numeric', 'min:0', 'max:999'],
            'photo' => ['nullable', 'image', 'max:5120'],
        ];
    }
}
