<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class DeleteAccountRequest extends FormRequest
{
    public function rules(): array
    {
        $hasPassword = (bool) $this->user()?->password;

        return [
            'password' => [$hasPassword ? 'required' : 'nullable', 'string'],
            'confirmation' => [$hasPassword ? 'nullable' : 'required', 'string', 'in:DELETE'],
        ];
    }

    public function messages(): array
    {
        return [
            'confirmation.in' => 'Type DELETE to confirm account deletion.',
        ];
    }
}
