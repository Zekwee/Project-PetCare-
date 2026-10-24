<?php

namespace App\Policies;

use App\Models\Pet;
use App\Models\User;

class PetPolicy
{
    public function view(User $user, Pet $pet): bool
    {
        return $pet->household->hasMember($user);
    }

    public function update(User $user, Pet $pet): bool
    {
        return $this->view($user, $pet);
    }

    public function delete(User $user, Pet $pet): bool
    {
        return $pet->household->members()->whereKey($user->id)->wherePivotIn('role', ['owner', 'caregiver'])->exists();
    }
}
