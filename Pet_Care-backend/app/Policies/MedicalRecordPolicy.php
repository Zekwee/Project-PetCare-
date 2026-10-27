<?php

namespace App\Policies;

use App\Models\MedicalRecord;
use App\Models\User;

class MedicalRecordPolicy
{
    public function view(User $user, MedicalRecord $record): bool
    {
        return $record->pet->household->hasMember($user);
    }

    public function update(User $user, MedicalRecord $record): bool
    {
        return $this->view($user, $record);
    }

    public function delete(User $user, MedicalRecord $record): bool
    {
        return $record->pet->household->members()->whereKey($user->id)->wherePivotIn('role', ['owner', 'caregiver'])->exists();
    }
}
