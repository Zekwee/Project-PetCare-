<?php

namespace Database\Factories;

use App\Models\Pet;
use Illuminate\Database\Eloquent\Factories\Factory;

class CareTaskFactory extends Factory
{
    public function definition(): array
    {
        return [
            'pet_id' => Pet::factory(),
            'type' => 'feeding',
            'title' => 'Feed '.fake()->firstName(),
            'due_at' => now()->addHour(),
        ];
    }
}
