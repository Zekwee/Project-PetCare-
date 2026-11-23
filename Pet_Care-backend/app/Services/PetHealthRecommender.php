<?php

namespace App\Services;

use App\Models\Pet;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Generates proactive, rule-based healthcare and routine recommendations for a pet using only
 * data recorded in the app (species, birthdate, weight, health info, medical records, and schedule).
 * All items are labeled as general guidance and never replace a veterinarian.
 */
class PetHealthRecommender
{
    /**
     * Member-controlled profile fields (names, health notes, record titles) can
     * carry newlines/control characters and are later interpolated into Paw AI
     * prompts — strip control chars and cap the length before use. Emoji
     * joiners (ZWJ/ZWNJ) are kept so names like "🐕‍🦺 Max" survive intact.
     */
    private function clean(?string $value): string
    {
        $stripped = preg_replace('/[\p{Cc}\p{Co}\p{Cn}\p{Zl}\p{Zp}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', ' ', (string) $value);

        return trim(mb_strimwidth($stripped ?? '', 0, 160, ''));
    }

    /**
     * @return array<int, array{
     *     key: string,
     *     level: string,
     *     category: string,
     *     title: string,
     *     message: string,
     *     action?: array{type: string, label: string, task_type?: string, task_title?: string, prompt?: string}
     * }>
     */
    public function for(Pet $pet, ?User $user = null): array
    {
        $tz = $user?->effectiveTimezone() ?? config('app.timezone');
        $today = now()->setTimezone($tz)->toDateString();
        $name = $this->clean($pet->name);
        $species = $this->clean($pet->species);
        $items = [];

        if (! blank($pet->medications)) {
            $hasMedicationTask = $pet->tasks()
                ->where('type', 'medication')
                ->whereNull('completed_at')
                ->where('due_at', '>=', now()->subHours(2))
                ->exists();

            if (! $hasMedicationTask) {
                $med = $this->clean($pet->medications);
                $items[] = [
                    'key' => 'medication_unscheduled',
                    'level' => 'warning',
                    'category' => 'medication',
                    'title' => 'Medication reminder not scheduled',
                    'message' => "{$name} has \"{$med}\" listed in Health Info, but no upcoming medication task is on the schedule. ".CareScheduleValidator::GUIDANCE,
                    'action' => [
                        'type' => 'schedule_task',
                        'label' => 'Schedule dose',
                        'task_type' => 'medication',
                        'task_title' => 'Give '.Str::limit($med, 40, ''),
                    ],
                ];
            }
        }

        $dueRecord = $pet->medicalRecords()
            ->whereNotNull('next_due_date')
            ->whereBetween('next_due_date', [
                Carbon::parse($today)->subDays(30)->toDateString(),
                Carbon::parse($today)->addDays(14)->toDateString(),
            ])
            ->orderBy('next_due_date')
            ->first();

        if ($dueRecord) {
            $dueDate = $dueRecord->next_due_date->toDateString();
            $overdue = $dueDate < $today;
            $formatted = $dueRecord->next_due_date->format('M j, Y');
            $recordTitle = $this->clean($dueRecord->title);
            $items[] = [
                'key' => 'record_due_soon',
                'level' => 'warning',
                'category' => 'vaccination',
                'title' => $overdue ? "{$recordTitle} is past due" : "{$recordTitle} due soon",
                'message' => $overdue
                    ? "{$name}'s {$recordTitle} was due on {$formatted}. Follow up with your vet and log the new record. ".CareScheduleValidator::GUIDANCE
                    : "{$name}'s next {$recordTitle} is due on {$formatted}. ".CareScheduleValidator::GUIDANCE,
                'action' => [
                    'type' => 'scan_record',
                    'label' => 'Log record',
                ],
            ];
        } else {
            $recentVaccine = $pet->medicalRecords()
                ->where('type', 'vaccination')
                ->where('date', '>=', Carbon::parse($today)->subYear()->toDateString())
                ->exists();

            if (! $recentVaccine) {
                $items[] = [
                    'key' => 'vaccine_missing',
                    'level' => 'info',
                    'category' => 'vaccination',
                    'title' => 'Vaccination check',
                    'message' => "No vaccination record is logged for {$name} in the past 12 months. Scan a vaccine card or ask your vet which boosters are due. ".CareScheduleValidator::GUIDANCE,
                    'action' => [
                        'type' => 'scan_record',
                        'label' => 'Scan vaccine card',
                    ],
                ];
            }
        }

        if (! blank($pet->allergies) || ! blank($pet->conditions)) {
            $notes = collect([
                ! blank($pet->allergies) ? 'Allergies: '.$this->clean($pet->allergies) : null,
                ! blank($pet->conditions) ? 'Conditions: '.$this->clean($pet->conditions) : null,
            ])->filter()->implode(' · ');

            $items[] = [
                'key' => 'health_watch',
                'level' => 'info',
                'category' => 'wellness',
                'title' => "Health watch for {$name}",
                'message' => "{$notes}. Keep food labels, treats, and medications aligned with your vet's advice. ".CareScheduleValidator::GUIDANCE,
                'action' => [
                    'type' => 'ask_paw',
                    'label' => 'Ask Paw AI',
                    'prompt' => "What general daily care tips help for my {$species} {$name} ({$notes})?",
                ],
            ];
        }

        if ($pet->birthdate) {
            $months = max((int) floor($pet->birthdate->diffInMonths(now())), 0);
            $years = (int) floor($pet->birthdate->diffInYears(now()));
            $seniorAge = $pet->species === 'cat' ? 10 : 7;

            if ($months < config('petcare.schedule_rules.young_months') && in_array($pet->species, ['dog', 'cat'], true)) {
                $items[] = [
                    'key' => 'age_stage',
                    'level' => 'tip',
                    'category' => 'nutrition',
                    'title' => "Young {$species} care ({$months} mo)",
                    'message' => "Growing {$species}s under 1 year usually need 3–4 smaller meals a day (at least 3 hours apart) and timely core booster shots. ".CareScheduleValidator::GUIDANCE,
                    'action' => [
                        'type' => 'schedule_task',
                        'label' => 'Schedule meal',
                        'task_type' => 'feeding',
                        'task_title' => "Feed {$name}",
                    ],
                ];
            } elseif ($years >= $seniorAge && in_array($pet->species, ['dog', 'cat'], true)) {
                $items[] = [
                    'key' => 'age_stage',
                    'level' => 'tip',
                    'category' => 'wellness',
                    'title' => "Senior wellness ({$years} yrs)",
                    'message' => "Older {$species}s benefit from wellness exams every 6 months, steady meal portions, and gentle joint and dental care. ".CareScheduleValidator::GUIDANCE,
                    'action' => [
                        'type' => 'ask_paw',
                        'label' => 'Ask Paw AI',
                        'prompt' => "Share gentle daily care tips for my senior {$species} {$name} ({$years} years old).",
                    ],
                ];
            } elseif (in_array($pet->species, ['dog', 'cat'], true)) {
                $weightNote = $pet->weight !== null && (float) $pet->weight < config('petcare.schedule_rules.small_weight_kg')
                    ? " Because {$name} is a small {$species} ({$pet->weight} kg), smaller and slightly more frequent meals can help."
                    : '';
                $items[] = [
                    'key' => 'age_stage',
                    'level' => 'tip',
                    'category' => 'nutrition',
                    'title' => "Adult {$species} routine ({$years} ".($years === 1 ? 'yr' : 'yrs').')',
                    'message' => "Most adult {$species}s do well with 2–3 regular meals a day (at least 4 hours apart), fresh water, and an annual wellness visit.{$weightNote} ".CareScheduleValidator::GUIDANCE,
                    'action' => [
                        'type' => 'ask_paw',
                        'label' => 'Ask Paw AI',
                        'prompt' => "What is a balanced daily care and feeding routine for my {$species} {$name}?",
                    ],
                ];
            }
        }

        if (($pet->birthdate === null && $pet->birth_year === null) || $pet->weight === null) {
            $missing = collect([
                $pet->birthdate === null && $pet->birth_year === null ? 'birth year' : null,
                $pet->weight === null ? 'weight' : null,
            ])->filter()->implode(' and ');

            $items[] = [
                'key' => 'profile_incomplete',
                'level' => 'info',
                'category' => 'profile',
                'title' => "Complete {$name}'s profile",
                'message' => "Add {$name}'s {$missing} so feeding frequency and healthcare recommendations can be tailored to their age and size.",
                'action' => [
                    'type' => 'edit_pet',
                    'label' => 'Add details',
                ],
            ];
        }

        return $items;
    }
}
