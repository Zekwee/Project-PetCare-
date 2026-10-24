<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PetResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $last = $this->relationLoaded('latestFeeding') ? $this->latestFeeding : $this->lastFeeding();
        $overdue = ! $last || $last->fed_at->lt(now()->subHours(config('petcare.feeding_overdue_hours')));
        $taskDue = array_key_exists('task_due', $this->getAttributes())
            ? (bool) $this->task_due
            : $this->tasks()->whereNull('completed_at')->where('due_at', '<=', now())->exists();
        $status = $overdue ? ['key' => 'needs_feeding', 'label' => 'Needs feeding', 'ok' => false]
            : ($taskDue ? ['key' => 'task_due', 'label' => 'Care task due', 'ok' => false] : ['key' => 'fed', 'label' => 'Fed', 'ok' => true]);

        return [
            'id' => $this->id,
            'household_id' => $this->household_id,
            'name' => $this->name,
            'species' => $this->species,
            'breed' => $this->breed,
            'birthdate' => $this->birthdate?->toDateString(),
            'age_label' => $this->birthdate ? $this->ageLabel() : null,
            'weight' => $this->weight !== null ? (float) $this->weight : null,
            'allergies' => $this->allergies,
            'medications' => $this->medications,
            'conditions' => $this->conditions,
            'photo_url' => $this->photo ? url('storage/'.$this->photo) : null,
            'status' => $status,
            'last_fed' => $last ? ['at' => $last->fed_at->toIso8601String(), 'by' => $last->user?->name] : null,
            'recommendations' => $this->when(array_key_exists('recommendations', $this->getAttributes()), fn () => $this->getAttribute('recommendations')),
        ];
    }

    private function ageLabel(): string
    {
        $years = $this->birthdate->diffInYears(now());
        if ($years >= 1) {
            return floor($years).' yr'.(floor($years) > 1 ? 's' : '');
        }
        $months = max((int) floor($this->birthdate->diffInMonths(now())), 0);

        return $months.' mo';
    }
}
