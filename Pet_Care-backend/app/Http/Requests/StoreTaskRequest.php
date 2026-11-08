<?php

namespace App\Http\Requests;

use App\Models\CareTask;
use App\Models\User;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class StoreTaskRequest extends FormRequest
{
    public function rules(): array
    {
        return self::rulesFor($this->user());
    }

    public static function rulesFor(?User $user): array
    {
        $household = $user?->activeHousehold();

        return [
            'pet_id' => ['required', 'integer', Rule::exists('pets', 'id')->where('household_id', $household?->id)],
            'assigned_user_id' => ['nullable', 'integer', Rule::exists('household_user', 'user_id')->where('household_id', $household?->id)],
            'type' => ['required', Rule::in(CareTask::TYPES)],
            'title' => ['required', 'string', 'max:150'],
            'due_at' => ['required', 'date', function (string $attribute, mixed $value, Closure $fail) {
                try {
                    if (Carbon::parse($value)->lt(now()->subMinute())) {
                        $fail('Choose a time in the future. That time has already passed.');
                    }
                } catch (\Throwable) {
                    // handled by the date rule
                }
            }],
            'auto_remind' => ['nullable', 'boolean'],
            'acknowledge_warnings' => ['nullable', 'boolean'],
            'task_id' => ['nullable', 'integer', Rule::exists('care_tasks', 'id')->whereIn('pet_id', $household ? $household->pets()->select('id') : [])],
            'repeat' => ['nullable', Rule::in(['once', 'daily', 'twice', 'weekdays', 'custom'])],
            'repeat_days' => ['nullable', 'array', 'required_if:repeat,custom'],
            'repeat_days.*' => ['integer', 'between:0,6'],
        ];
    }
}
