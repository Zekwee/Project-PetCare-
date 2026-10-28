<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Minimal member projection for the household member list — unlike {@see UserResource}
 * (which is for /auth/me) this never exposes account metadata like email, password
 * state, verification status, or household pointers to co-members.
 */
class HouseholdMemberResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'avatar' => $this->avatar,
            'avatar_photo_url' => $this->avatar_photo ? url('storage/'.$this->avatar_photo) : null,
            'role' => $this->whenPivotLoaded('household_user', fn () => $this->pivot->role),
        ];
    }
}
