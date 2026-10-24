<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CareTaskResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $tz = $request->user()?->effectiveTimezone() ?? config('app.timezone');

        return [
            'id' => $this->id,
            'pet_id' => $this->pet_id,
            'pet_name' => $this->whenLoaded('pet', fn () => $this->pet->name),
            'type' => $this->type,
            'title' => $this->title,
            'due_at' => $this->due_at->toIso8601String(),
            'auto_remind' => (bool) $this->auto_remind,
            'xp' => config('petcare.xp_per_type.'.$this->type) ?? config('petcare.xp_per_task'),
            'can_complete' => ! $this->due_at->gt(now()->setTimezone($tz)->endOfDay()->utc()),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'assignee' => $this->whenLoaded('assignee', fn () => $this->assignee ? ['id' => $this->assignee->id, 'name' => $this->assignee->name] : null),
            'completed_by' => $this->whenLoaded('completer', fn () => $this->completer ? ['id' => $this->completer->id, 'name' => $this->completer->name] : null),
        ];
    }
}
