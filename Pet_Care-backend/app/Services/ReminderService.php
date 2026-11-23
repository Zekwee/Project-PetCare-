<?php

namespace App\Services;

use App\Jobs\SendPushNotification;
use App\Models\CareTask;
use App\Models\Household;
use App\Models\MedicalRecord;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

class ReminderService
{
    public function __construct(private GamificationService $gamification) {}

    /** @return int number of notifications queued */
    public function sendDue(): int
    {
        $sent = 0;
        // shortcut: full scan of every household+pet each minute — fine at small
        // scale; scope to due-only queries when household count grows large.
        foreach (Household::with(['members.notificationPreference', 'pets'])->get() as $household) {
            $sent += $this->feeding($household) + $this->tasks($household) + $this->records($household);
        }

        return $sent;
    }

    public function sendWeeklySummaries(): int
    {
        $sent = 0;
        foreach (Household::with('members.notificationPreference')->get() as $household) {
            $progress = $this->gamification->teamProgress($household);
            $streak = $this->gamification->streak($household);
            $body = "Your household finished {$progress['done']} of {$progress['total']} care tasks this week"
                .($streak > 0 ? " and has a {$streak}-day streak" : '').'. Nice teamwork!';
            foreach ($household->members as $member) {
                if ($member->notificationPreference?->weekly_summary) {
                    $this->push($member, 'Your week with PetCare+', $body, ['screen' => 'rewards']);
                    $sent++;
                }
            }
        }

        return $sent;
    }

    private function feeding(Household $household): int
    {
        $sent = 0;
        foreach ($household->pets as $pet) {
            $last = $pet->lastFeeding();
            if ($last && $last->fed_at->gt(now()->subHours(config('petcare.feeding_overdue_hours')))) {
                continue;
            }
            if (! Cache::add("reminder:feeding:{$pet->id}", 1, now()->addHour())) {
                continue;
            }
            foreach ($household->members as $member) {
                if ($member->notificationPreference?->feeding ?? true) {
                    $this->push($member, 'Mealtime check-in', "{$pet->name} could use a meal when you have a moment.", ['screen' => 'pet', 'pet_id' => $pet->id, 'kind' => 'feeding']);
                    $sent++;
                }
            }
        }

        return $sent;
    }

    private function tasks(Household $household): int
    {
        $sent = 0;
        $tasks = CareTask::with('pet')->whereIn('pet_id', $household->pets->pluck('id'))
            ->whereNull('completed_at')
            ->where(fn ($q) => $q->whereBetween('due_at', [now()->subMinutes(30), now()->addMinutes(30)])
                ->orWhere(fn ($q2) => $q2->where('auto_remind', true)->where('due_at', '<=', now())))
            ->get();

        foreach ($tasks as $task) {
            $throttle = $task->auto_remind ? now()->addHour() : now()->addDay();
            if (! Cache::add("reminder:task:{$task->id}", 1, $throttle)) {
                continue;
            }
            $isMedication = $task->type === 'medication';
            $recipients = $task->assigned_user_id ? $household->members->where('id', $task->assigned_user_id) : $household->members;
            foreach ($recipients as $member) {
                $enabled = $isMedication ? ($member->notificationPreference?->medication ?? true) : true;
                if ($enabled) {
                    $title = $isMedication ? 'Medication time' : 'Care task coming up';
                    $this->push($member, $title, "{$task->title} is due now.", ['screen' => 'schedule', 'date' => $task->due_at->toDateString(), 'kind' => 'task', 'task_id' => $task->id]);
                    $sent++;
                }
            }
        }

        return $sent;
    }

    private function records(Household $household): int
    {
        $sent = 0;
        $records = MedicalRecord::with('pet')->whereIn('pet_id', $household->pets->pluck('id'))
            // Include adjacent UTC dates; each member's calendar day is checked below.
            ->whereDate('next_due_date', '>=', now()->subDay()->toDateString())
            ->whereDate('next_due_date', '<=', now()->addDays(8)->toDateString())->get();

        foreach ($records as $record) {
            foreach ($household->members as $member) {
                $isVaccination = $record->type === 'vaccination';
                if ($isVaccination && ! ($member->notificationPreference?->vaccination ?? true)) {
                    continue;
                }
                if ($record->type === 'medication' && ! ($member->notificationPreference?->medication ?? true)) {
                    continue;
                }
                $today = now($member->effectiveTimezone())->startOfDay();
                // A date-only medical entry is interpreted in the recipient's timezone.
                $due = Carbon::parse($record->next_due_date->toDateString(), $member->effectiveTimezone());
                $days = (int) $today->diffInDays($due, false);
                $oneWeek = $isVaccination && $days === 7;
                if (! $oneWeek && ($days < 0 || $days > 3)) {
                    continue;
                }
                $phase = $oneWeek ? 'week' : $today->toDateString();
                $key = "reminder:record:{$record->id}:{$member->id}:{$due->toDateString()}:{$phase}";
                if (! Cache::add($key, 1, $due->copy()->addDay())) {
                    continue;
                }
                $label = $isVaccination ? ($record->vaccine_name ?: $record->title) : $record->title;
                $title = $oneWeek ? 'Vaccination due in one week' : 'Care coming up';
                $this->push($member, $title, "{$label} for {$record->pet->name} is due on {$due->format('M j')}. Follow the schedule recorded by your veterinarian.", ['screen' => 'pet', 'pet_id' => $record->pet_id, 'kind' => 'record', 'record_id' => $record->id]);
                $sent++;
            }
        }

        return $sent;
    }

    private function push(User $user, string $title, string $body, array $data): void
    {
        SendPushNotification::dispatch($user->id, $title, $body, $data);
    }
}
