<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePetRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100'],
            'species' => ['required', Rule::in(['dog', 'cat', 'other'])],
            'breed' => ['nullable', 'string', 'max:100'],
            'birthdate' => ['nullable', 'date', 'before_or_equal:today'],
            'weight' => ['nullable', 'numeric', 'min:0', 'max:999'],
            'photo' => ['nullable', 'image', 'max:5120'],
        ];
    }
}
