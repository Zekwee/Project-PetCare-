<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AddMemberRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'email' => ['required', 'email'],
            'role' => ['nullable', Rule::in(['caregiver', 'helper'])],
        ];
    }

    public function messages(): array
    {
        return ['email.exists' => 'No PetCare+ account uses that email yet. Ask them to sign up first.'];
    }
}
