<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'email_verified' => $this->email_verified_at !== null,
            'pending_email' => \Illuminate\Support\Facades\Cache::get("pending_email:{$this->id}"),
            'has_password' => $this->password !== null,
            'avatar' => $this->avatar,
            'avatar_photo_url' => \App\Support\PublicUrl::for($this->avatar_photo),
            'cover_photo_url' => \App\Support\PublicUrl::for($this->cover_photo),
            'role' => $this->whenPivotLoaded('household_user', fn () => $this->pivot->role),
            'current_household_id' => $this->current_household_id,
            'timezone' => $this->timezone,
        ];
    }
}
