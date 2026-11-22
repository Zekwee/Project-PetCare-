<?php

use App\Models\AuditLog;
use App\Models\Household;
use App\Models\Pet;
use App\Models\User;
use App\Services\Assistant\AssistantTools;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

function auditMember(string $role = 'owner'): array
{
    $user = User::factory()->create();
    $household = Household::factory()->create();
    $household->members()->attach($user->id, ['role' => $role]);
    $user->update(['current_household_id' => $household->id]);

    return [$user->refresh(), $household];
}

it('records successful login without storing credentials or bearer tokens', function () {
    [$user] = auditMember();
    $response = $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'password']);
    $response->assertOk();
    $log = AuditLog::where('action', 'auth.login')->sole();
    expect($log->user_id)->toBe($user->id)->and($log->result)->toBe('success')
        ->and($log->household_id)->toBeNull()->and($log->fields)->toBe([]);
    expect($log->toJson())->not->toContain($user->email, 'password', $response->json('token'));
});

it('records failed login anonymously without submitted secrets', function () {
    [$user] = auditMember();
    $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'bad-password'])->assertUnprocessable();
    $log = AuditLog::sole();
    expect($log->action)->toBe('auth.login')->and($log->result)->toBe('failed')
        ->and($log->user_id)->toBeNull()->and($log->status_code)->toBe(422);
    expect($log->toJson())->not->toContain($user->email, 'bad-password');
});

it('records pet CRUD and only allowlisted field names', function () {
    [$user, $household] = auditMember();
    Sanctum::actingAs($user);
    $response = $this->postJson('/api/pets', ['name' => 'Audit Pet', 'species' => 'dog', 'conditions' => 'private health details']);
    $response->assertCreated();
    $pet = Pet::where('household_id', $household->id)->sole();
    $this->putJson('/api/pets/'.$pet->id, ['weight' => 12])->assertOk();
    $this->deleteJson('/api/pets/'.$pet->id)->assertNoContent();
    expect(AuditLog::orderBy('id')->pluck('action')->all())->toBe(['pet.created', 'pet.updated', 'pet.deleted']);
    foreach (AuditLog::all() as $log) {
        expect($log->subject_id)->toBe($pet->id)->and($log->household_id)->toBe($household->id);
        expect($log->toJson())->not->toContain('private health details', 'Audit Pet');
    }
});

it('does not create a successful log for validation failures', function () {
    [$user] = auditMember();
    Sanctum::actingAs($user);
    $this->postJson('/api/pets', [])->assertUnprocessable();
    expect(AuditLog::count())->toBe(0);
});

it('keeps household logs restricted to the active household owner', function () {
    [$owner, $home] = auditMember();
    [$other, $otherHome] = auditMember();
    AuditLog::create(['user_id' => $owner->id, 'household_id' => $home->id, 'action' => 'pet.created', 'result' => 'success', 'status_code' => 201, 'fields' => []]);
    AuditLog::create(['user_id' => $other->id, 'household_id' => $otherHome->id, 'action' => 'pet.created', 'result' => 'success', 'status_code' => 201, 'fields' => []]);
    AuditLog::create(['user_id' => $owner->id, 'household_id' => $home->id, 'action' => 'auth.login', 'result' => 'success', 'status_code' => 200, 'fields' => []]);
    Sanctum::actingAs($owner);
    $this->getJson('/api/audit-logs?household_id='.$otherHome->id)->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.household_id', $home->id)->assertJsonPath('data.0.action', 'pet.created');
    $home->members()->updateExistingPivot($owner->id, ['role' => 'caregiver']);
    $this->getJson('/api/audit-logs')->assertForbidden();
});

it('shows only personal authentication activity and exposes no write route', function () {
    [$user] = auditMember();
    [$other] = auditMember();
    foreach ([$user, $other] as $actor) {
        AuditLog::create(['user_id' => $actor->id, 'action' => 'auth.login', 'result' => 'success', 'status_code' => 200, 'fields' => []]);
    }
    $this->getJson('/api/auth/activity')->assertUnauthorized();
    Sanctum::actingAs($user);
    $this->getJson('/api/auth/activity?user_id='.$other->id)->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.user_id', $user->id);
    $this->postJson('/api/audit-logs', [])->assertStatus(405);
    $this->getJson('/api/audit-logs?per_page=1000')->assertUnprocessable();
});

it('supports the versioned audit endpoint', function () {
    [$user] = auditMember();
    Sanctum::actingAs($user);
    $this->postJson('/api/v1/pets', ['name' => 'Versioned', 'species' => 'cat'])->assertCreated();
    $this->getJson('/api/v1/audit-logs')->assertOk()->assertJsonCount(1, 'data');
});

it('records confirmed assistant writes without medical note contents', function () {
    [$user, $home] = auditMember();
    $pet = Pet::factory()->create(['household_id' => $home->id]);
    $tools = app(AssistantTools::class);
    $result = $tools->execute('add_medical_note', ['pet_id' => $pet->id, 'title' => 'Private medical note', 'date' => now()->toDateString()], $user);
    expect($result['ok'])->toBeTrue();
    $log = AuditLog::sole();
    expect($log->action)->toBe('record.created')->and($log->subject_id)->toBe($result['record_id'])
        ->and($log->household_id)->toBe($home->id);
    expect($log->toJson())->not->toContain('Private medical note');
});

it('records task and medical record requests and household invitations', function () {
    Notification::fake();
    [$user, $home] = auditMember();
    Sanctum::actingAs($user);
    $pet = Pet::factory()->create(['household_id' => $home->id]);
    $this->postJson('/api/tasks', ['pet_id' => $pet->id, 'type' => 'water', 'title' => 'Water', 'due_at' => now()->addHour()->toIso8601String()])->assertCreated();
    $this->postJson('/api/pets/'.$pet->id.'/records', ['title' => 'Private record', 'date' => now()->toDateString()])->assertCreated();
    $this->postJson('/api/households/invite', ['role' => 'caregiver'])->assertCreated();
    expect(AuditLog::orderBy('id')->pluck('action')->all())->toBe(['task.created', 'record.created', 'household.invite_created']);
});

it('preserves audit entries when an actor or household is deleted', function () {
    [$user, $home] = auditMember();
    $log = AuditLog::create(['user_id' => $user->id, 'household_id' => $home->id, 'action' => 'pet.deleted', 'result' => 'success', 'status_code' => 204, 'fields' => []]);
    $home->delete();
    $user->delete();
    expect($log->refresh()->user_id)->toBeNull()->and($log->household_id)->toBeNull();
});

it('rolls back the database mutation if its audit entry cannot be saved', function () {
    [$user, $home] = auditMember();
    Sanctum::actingAs($user);
    $event = 'eloquent.creating: '.AuditLog::class;
    Event::listen($event, function () {
        throw new RuntimeException('Audit write failed');
    });
    try {
        $this->postJson('/api/pets', ['name' => 'Rollback', 'species' => 'dog'])->assertStatus(500);
        expect(Pet::where('household_id', $home->id)->count())->toBe(0);
    } finally {
        Event::forget($event);
    }
});
