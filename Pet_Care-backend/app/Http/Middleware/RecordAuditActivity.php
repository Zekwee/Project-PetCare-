<?php

namespace App\Http\Middleware;

use App\Models\AuditLog;
use App\Models\User;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class RecordAuditActivity
{
    private const ACTIONS = [
        'AuthController@login' => 'auth.login',
        'AuthController@google' => 'auth.google_login',
        'AuthController@register' => 'auth.register',
        'AuthController@logout' => 'auth.logout',
        'AuthController@update' => 'auth.profile_updated',
        'PetController@store' => 'pet.created',
        'PetController@update' => 'pet.updated',
        'PetController@destroy' => 'pet.deleted',
        'TaskController@store' => 'task.created',
        'TaskController@update' => 'task.updated',
        'TaskController@destroy' => 'task.deleted',
        'TaskController@complete' => 'task.completed',
        'MedicalRecordController@store' => 'record.created',
        'MedicalRecordController@update' => 'record.updated',
        'MedicalRecordController@destroy' => 'record.deleted',
        'HouseholdController@store' => 'household.created',
        'HouseholdController@createInvite' => 'household.invite_created',
        'HouseholdController@addMember' => 'household.email_invited',
        'HouseholdController@acceptInvite' => 'household.invite_accepted',
        'HouseholdController@removeMember' => 'household.member_removed',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $action = self::ACTIONS[class_basename($request->route()->getActionName())] ?? null;
        if (! $action) {
            return $next($request);
        }

        try {
            // The database change and its success entry commit together.
            return DB::transaction(function () use ($request, $next, $action) {
                $response = $next($request);
                if ($response->isSuccessful() || in_array($action, ['auth.login', 'auth.google_login'])) {
                    $this->record($request, $response->getStatusCode(), $action, $response);
                }

                return $response;
            });
        } catch (ValidationException $e) {
            if (in_array($action, ['auth.login', 'auth.google_login'])) {
                $this->record($request, 422, $action);
            }
            throw $e;
        }
    }

    private function record(Request $request, int $status, string $action, ?Response $response = null): void
    {
        $success = $status >= 200 && $status < 300;
        $body = $response ? json_decode($response->getContent(), true) : [];
        $user = $request->user();
        if (str_starts_with($action, 'auth.') && ! $user && $success) {
            $user = User::find(data_get($body, 'user.id'));
        }
        // Failed public logins are anonymous: never attribute a submitted email to a victim.
        if (! $success) {
            $user = null;
        }
        $auth = str_starts_with($action, 'auth.');
        $household = ! $auth && $user ? $user->fresh()?->activeHousehold() : null;
        $subject = null;
        foreach (['pet', 'task', 'record', 'user'] as $parameter) {
            if (($value = $request->route($parameter)) instanceof Model) {
                $subject = $value->getKey();
                break;
            }
        }
        $subject ??= data_get($body, 'data.id', data_get($body, 'id'));
        // Store allowlisted field NAMES only, never request/response values or files.
        $fields = array_values(array_intersect(array_keys($request->all()), [
            'name', 'species', 'breed', 'birthdate', 'birth_year', 'sex', 'color', 'microchip_number', 'sterilized', 'weight', 'type', 'title', 'vaccine_name',
            'due_at', 'auto_remind', 'assigned_user_id', 'repeat', 'repeat_days',
            'date', 'next_due_date', 'avatar', 'photo', 'cover', 'remove_photo', 'remove_cover', 'role',
        ]));
        AuditLog::create([
            'user_id' => $user?->id,
            'household_id' => $household?->id,
            'action' => $action,
            'subject_type' => explode('.', $action)[0],
            'subject_id' => is_numeric($subject) ? $subject : null,
            'result' => $success ? 'success' : 'failed',
            'status_code' => $status,
            'fields' => $fields,
        ]);
    }
}
