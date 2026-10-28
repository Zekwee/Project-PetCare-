<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreDeviceTokenRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'token' => ['required', 'string', 'max:255', 'regex:/^ExponentPushToken\[.+\]$/'],
            'platform' => ['nullable', 'string', 'max:20'],
        ];
    }
}
