<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class NotificationPreference extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['feeding' => 'boolean', 'medication' => 'boolean', 'weekly_summary' => 'boolean'];
    }
}
