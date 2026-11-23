<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\URL;

class MedicalRecordResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'pet_id' => $this->pet_id,
            'pet_name' => $this->whenLoaded('pet', fn () => $this->pet->name),
            'type' => $this->type,
            'title' => $this->title,
            'vaccine_name' => $this->vaccine_name,
            'date' => $this->date->toDateString(),
            'next_due_date' => $this->next_due_date?->toDateString(),
            'vet_name' => $this->vet_name,
            'clinic_name' => $this->clinic_name,
            'raw_text' => $this->raw_text,
            'file_url' => $this->file_path ? URL::temporarySignedRoute('records.file', now()->addMinutes(10), ['record' => $this->id]) : null,
        ];
    }
}
