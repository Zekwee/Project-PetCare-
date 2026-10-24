<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreFeedingRequest extends FormRequest
{
    public function rules(): array
    {
        return ['force' => ['sometimes', 'boolean']];
    }
}
