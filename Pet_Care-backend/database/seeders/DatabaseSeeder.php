<?php

namespace Database\Seeders;

use App\Models\CareTask;
use App\Models\FeedingLog;
use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\User;
use App\Models\XpEvent;
use App\Services\GamificationService;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(AchievementSeeder::class);

        $home = Household::create(['name' => 'Happy Paws Home', 'emoji' => '🏡']);
        $beach = Household::create(['name' => 'Beach House', 'emoji' => '🌴']);

        $mom = User::factory()->create(['name' => 'Mom', 'email' => 'mom@example.com', 'avatar' => '👩', 'current_household_id' => $home->id]);
        $dad = User::factory()->create(['name' => 'Dad', 'email' => 'dad@example.com', 'avatar' => '👨', 'current_household_id' => $home->id]);
        $mia = User::factory()->create(['name' => 'Mia', 'email' => 'mia@example.com', 'avatar' => '👧', 'current_household_id' => $home->id]);

        $home->members()->attach([$mom->id => ['role' => 'owner'], $dad->id => ['role' => 'caregiver'], $mia->id => ['role' => 'helper']]);
        $beach->members()->attach([$mom->id => ['role' => 'owner'], $dad->id => ['role' => 'caregiver']]);

        $browny = Pet::create(['household_id' => $home->id, 'name' => 'Browny', 'species' => 'dog', 'breed' => 'Golden Retriever', 'birthdate' => now()->subYears(3), 'weight' => 28]);
        $mochi = Pet::create(['household_id' => $home->id, 'name' => 'Mochi', 'species' => 'cat', 'breed' => 'Persian', 'birthdate' => now()->subYears(2), 'weight' => 4.2]);
        $luna = Pet::create(['household_id' => $home->id, 'name' => 'Luna', 'species' => 'dog', 'breed' => 'Shih Tzu', 'birthdate' => now()->subYear(), 'weight' => 6.5]);
        $oreo = Pet::create(['household_id' => $home->id, 'name' => 'Oreo', 'species' => 'cat', 'breed' => 'Domestic Shorthair', 'birthdate' => now()->subYears(4), 'weight' => 4.8]);

        FeedingLog::create(['pet_id' => $browny->id, 'user_id' => $mom->id, 'fed_at' => now()->subHours(8)]);
        FeedingLog::create(['pet_id' => $mochi->id, 'user_id' => $dad->id, 'fed_at' => now()->subHours(11)]);
        FeedingLog::create(['pet_id' => $luna->id, 'user_id' => $dad->id, 'fed_at' => now()->subHours(8)]);
        FeedingLog::create(['pet_id' => $oreo->id, 'user_id' => $mia->id, 'fed_at' => now()->subHours(8)]);

        $day = now()->startOfDay();
        $tasks = [
            [$browny, $mom, 'feeding', 'Feed Browny', 7.5, true],
            [$mochi, $dad, 'water', "Refill Mochi's water", 8.5, true],
            [$oreo, $mia, 'medication', "Give Oreo's medication", 12, false],
            [$luna, $mom, 'grooming', 'Groom Luna at home', 15, false],
            [$browny, $mom, 'records', 'Review vaccination records', 17, false],
            [$mochi, $dad, 'cleaning', "Clean the pets' living area", 18.5, false],
        ];
        foreach ($tasks as [$pet, $user, $type, $title, $hour, $done]) {
            CareTask::create([
                'pet_id' => $pet->id, 'assigned_user_id' => $user->id, 'type' => $type, 'title' => $title,
                'due_at' => $day->copy()->addMinutes((int) ($hour * 60)),
                'completed_at' => $done ? $day->copy()->addMinutes((int) ($hour * 60)) : null,
                'completed_by' => $done ? $user->id : null,
            ]);
        }

        foreach (range(1, 6) as $daysAgo) {
            CareTask::create([
                'pet_id' => $browny->id, 'assigned_user_id' => $mom->id, 'type' => 'feeding', 'title' => 'Feed Browny',
                'due_at' => $day->copy()->subDays($daysAgo)->addHours(8), 'completed_at' => $day->copy()->subDays($daysAgo)->addHours(8), 'completed_by' => $mom->id,
            ]);
        }

        MedicalRecord::create(['pet_id' => $browny->id, 'type' => 'vaccination', 'title' => 'Rabies vaccine', 'date' => '2026-03-12', 'next_due_date' => '2027-03-12']);
        MedicalRecord::create(['pet_id' => $browny->id, 'type' => 'vaccination', 'title' => 'Booster shot', 'date' => '2026-03-12', 'next_due_date' => '2026-10-15']);
        MedicalRecord::create(['pet_id' => $browny->id, 'type' => 'summary', 'title' => 'Health Summary', 'date' => '2026-01-08']);

        XpEvent::create(['household_id' => $home->id, 'user_id' => $mom->id, 'points' => 240, 'reason' => 'seed']);

        app(GamificationService::class)->evaluate($home, $mom);
    }
}
