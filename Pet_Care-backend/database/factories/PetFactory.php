<?php

namespace Database\Factories;

use App\Models\Household;
use Illuminate\Database\Eloquent\Factories\Factory;

class PetFactory extends Factory
{
    public function definition(): array
    {
        return [
            'household_id' => Household::factory(),
            'name' => fake()->firstName(),
            'species' => fake()->randomElement(['dog', 'cat']),
            'breed' => fake()->word(),
            'birthdate' => fake()->dateTimeBetween('-8 years', '-6 months'),
            'weight' => fake()->randomFloat(1, 2, 30),
        ];
    }
}
