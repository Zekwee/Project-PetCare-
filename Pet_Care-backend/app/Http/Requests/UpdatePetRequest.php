<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePetRequest extends FormRequest
{
    public function bodyParameters(): array
    {
        return [
            'birth_year' => ['description' => 'Birth year only; null clears the stored year and old precise date.', 'example' => 2022],
            'birthdate' => ['description' => 'Legacy exact date for older clients. Leave empty when supplying birth_year.', 'example' => null],
        ];
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:100'],
            'species' => ['sometimes', Rule::in(['dog', 'cat', 'other'])],
            'breed' => ['nullable', 'string', 'max:100'],
            'birthdate' => ['nullable', 'date', 'before_or_equal:today', Rule::prohibitedIf($this->filled('birth_year'))],
            'birth_year' => ['nullable', 'integer', 'between:1900,'.now()->year],
            'sex' => ['nullable', Rule::in(['male', 'female', 'unknown'])],
            'color' => ['nullable', 'string', 'max:100'],
            'microchip_number' => ['nullable', 'string', 'max:100'],
            'sterilized' => ['nullable', 'boolean'],
            'weight' => ['nullable', 'numeric', 'min:0', 'max:999'],
            'allergies' => ['nullable', 'string', 'max:500'],
            'medications' => ['nullable', 'string', 'max:500'],
            'conditions' => ['nullable', 'string', 'max:500'],
            'photo' => ['nullable', 'image', 'max:5120'],
        ];
    }
}
