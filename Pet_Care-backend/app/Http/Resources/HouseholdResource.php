<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class HouseholdResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'emoji' => $this->emoji,
            'role' => $this->whenPivotLoaded('household_user', fn () => $this->pivot->role),
            'members_count' => $this->whenCounted('members'),
            'pets_count' => $this->whenCounted('pets'),
        ];
    }
}
