<?php

namespace App\Policies;

use App\Models\CareTask;
use App\Models\User;

class CareTaskPolicy
{
    public function view(User $user, CareTask $task): bool
    {
        return $task->pet->household->hasMember($user);
    }

    public function update(User $user, CareTask $task): bool
    {
        return $this->view($user, $task);
    }

    public function delete(User $user, CareTask $task): bool
    {
        return $task->pet->household->members()->whereKey($user->id)->wherePivotIn('role', ['owner', 'caregiver'])->exists();
    }
}
