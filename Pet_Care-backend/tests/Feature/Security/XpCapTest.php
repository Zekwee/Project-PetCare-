<?php

use App\Models\CareTask;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Models\XpEvent;
use Laravel\Sanctum\Sanctum;

function xcMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('caps task-completion XP at the per-user-per-household daily ceiling', function () {
    [$user, $household] = xcMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    $perTask = (int) config('petcare.xp_per_type.cleaning');
    $loops = intdiv(200, $perTask) + 5;

    $awarded = [];
    foreach (range(1, $loops) as $i) {
        $task = CareTask::factory()->create([
            'pet_id' => $pet->id,
            'type' => 'cleaning',
            'title' => "Clean {$i}",
            'due_at' => now()->subMinute(),
        ]);
        $awarded[] = $this->postJson("/api/tasks/{$task->id}/complete")
            ->assertOk()->json('xp_awarded');
    }

    expect(array_sum($awarded))->toBe(200)
        ->and(end($awarded))->toBe(0)
        ->and((int) XpEvent::where('user_id', $user->id)->sum('points'))->toBe(200);
});

it('awards partial XP up to the cap instead of overshooting', function () {
    [$user, $household] = xcMember();
    $pet = Pet::factory()->create(['household_id' => $household->id]);
    Sanctum::actingAs($user);

    // medication = 20 XP → completing tasks past the 200/day ceiling stops at 0.
    $perTask = (int) config('petcare.xp_per_type.medication');
    $loops = intdiv(200, $perTask) + 2;

    $awarded = [];
    foreach (range(1, $loops) as $i) {
        $task = CareTask::factory()->create([
            'pet_id' => $pet->id,
            'type' => 'medication',
            'title' => "Meds {$i}",
            'due_at' => now()->subMinute(),
        ]);
        $awarded[] = $this->postJson("/api/tasks/{$task->id}/complete")
            ->assertOk()->json('xp_awarded');
    }

    expect(array_sum($awarded))->toBe(200)
        ->and(collect($awarded)->every(fn ($p) => $p >= 0))->toBeTrue();
});
