<?php

namespace App\Http\Requests;

use App\Models\CareTask;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class UpdateTaskRequest extends FormRequest
{
    public function rules(): array
    {
        // Scope checks to the task's own household — a member of two households must not
        // re-parent a task onto the other household's pet or assignee.
        $household = $this->route('task')?->pet->household ?? $this->user()?->activeHousehold();

        return [
            'pet_id' => ['sometimes', 'integer', Rule::exists('pets', 'id')->where('household_id', $household?->id)],
            'assigned_user_id' => ['nullable', 'integer', Rule::exists('household_user', 'user_id')->where('household_id', $household?->id)],
            'type' => ['sometimes', Rule::in(CareTask::TYPES)],
            'title' => ['sometimes', 'string', 'max:150'],
            'due_at' => ['sometimes', 'date', function (string $attribute, mixed $value, Closure $fail) {
                try {
                    $due = Carbon::parse($value);
                    $current = $this->route('task')?->due_at;
                    if ((! $current || ! $due->equalTo($current)) && $due->lt(now()->subMinute())) {
                        $fail('Choose a time in the future. That time has already passed.');
                    }
                } catch (\Throwable) {
                    // handled by the date rule
                }
            }],
            'acknowledge_warnings' => ['nullable', 'boolean'],
        ];
    }
}
