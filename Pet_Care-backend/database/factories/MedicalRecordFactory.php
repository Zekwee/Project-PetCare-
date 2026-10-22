<?php

namespace Database\Factories;

use App\Models\Pet;
use Illuminate\Database\Eloquent\Factories\Factory;

class MedicalRecordFactory extends Factory
{
    public function definition(): array
    {
        return ['pet_id' => Pet::factory(), 'type' => 'vaccination', 'title' => 'Rabies vaccine', 'date' => now()->subMonths(3)];
    }
}
