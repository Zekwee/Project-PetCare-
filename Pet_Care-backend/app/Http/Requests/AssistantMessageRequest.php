<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AssistantMessageRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'text' => ['nullable', 'string', 'max:1000'],
            'conversation_id' => ['nullable', 'integer'],
            'confirm' => ['nullable', 'array'],
            'confirm.id' => ['nullable', 'string', 'max:64'],
            'confirm.tool' => ['required_with:confirm', 'string'],
            'confirm.arguments' => ['required_with:confirm', 'array'],
            'confirm.approved' => ['required_with:confirm', 'boolean'],
        ];
    }
}
