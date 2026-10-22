<?php

namespace Database\Seeders;

use App\Models\Achievement;
use Illuminate\Database\Seeder;

class AchievementSeeder extends Seeder
{
    public const ALL = [
        ['first_steps', 'First Steps', 'Added your first pet', '🐾'],
        ['care_champion_2', '2-Day Care Champion', '2 days in a row', '🏅'],
        ['feeding_champion', 'Feeding Champion', '50 meals logged', '🥣'],
        ['record_keeper', 'Health Record Keeper', '5 records saved', '📋'],
        ['grooming_guru', 'Grooming Guru', '5 grooming tasks done', '✂️'],
        ['consistent_team', 'Consistent Care Team', 'Everyone pitched in', '🤝'],
    ];

    public function run(): void
    {
        foreach (self::ALL as [$key, $name, $description, $emoji]) {
            Achievement::updateOrCreate(['key' => $key], compact('name', 'description', 'emoji'));
        }
    }
}
