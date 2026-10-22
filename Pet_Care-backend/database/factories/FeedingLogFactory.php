<?php

namespace Database\Factories;

use App\Models\Pet;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

class FeedingLogFactory extends Factory
{
    public function definition(): array
    {
        return ['pet_id' => Pet::factory(), 'user_id' => User::factory(), 'fed_at' => now()];
    }
}
