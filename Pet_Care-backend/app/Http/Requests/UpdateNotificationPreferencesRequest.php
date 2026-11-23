<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateNotificationPreferencesRequest extends FormRequest
{
    public function rules(): array
    {
        return ['feeding' => ['sometimes', 'boolean'], 'medication' => ['sometimes', 'boolean'], 'vaccination' => ['sometimes', 'boolean'], 'weekly_summary' => ['sometimes', 'boolean']];
    }
}
