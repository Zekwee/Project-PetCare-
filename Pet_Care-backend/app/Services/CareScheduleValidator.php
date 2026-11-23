<?php

namespace App\Services;

use App\Models\CareTask;
use App\Models\Pet;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Sanity checks for care schedules. Everything here is general guidance derived only from data the
 * app already has (species, birthdate, weight, health info and the existing schedule); it never
 * blocks on its own and is not veterinary advice.
 */
class CareScheduleValidator
{
    public const WARNING = 'warning';

    public const INFO = 'info';

    public const GUIDANCE = 'General guidance only, not veterinary advice. Ask your vet if you are unsure.';

    /** Pets whose feeding frequency we can reason about; other species vary too much. */
    private const FEEDING_SPECIES = ['dog', 'cat'];

    /**
     * @param  array<int, Carbon|string>  $dueDates  every occurrence about to be created (or the single edited time)
     * @return array<int, array{code: string, level: string, message: string}>
     */
    public function check(Pet $pet, string $type, string $title, array $dueDates, string $tz, ?int $ignoreTaskId = null): array
    {
        $new = collect($dueDates)->map(fn ($d) => Carbon::parse($d)->setTimezone($tz))->sort()->values();
        if ($new->isEmpty()) {
            return [];
        }

        $existing = $this->existing($pet, $type, $new, $tz, $ignoreTaskId);
        $issues = collect();

        match ($type) {
            'feeding' => $this->feeding($pet, $new, $existing, $issues),
            'medication' => $this->medication($pet, $title, $new, $existing, $issues),
            'grooming' => $this->grooming($pet, $new, $existing, $issues),
            default => null,
        };

        return $issues->values()->all();
    }

    /** @return Collection<int, object{id: int, title: string, at: Carbon}> */
    private function existing(Pet $pet, string $type, Collection $new, string $tz, ?int $ignoreTaskId): Collection
    {
        $pad = max(config('petcare.schedule_rules.grooming_min_gap_days'), 1);
        $from = $new->first()->copy()->startOfDay()->subDays($pad)->utc();
        $to = $new->last()->copy()->endOfDay()->addDays($pad)->utc();

        return CareTask::where('pet_id', $pet->id)->where('type', $type)
            ->whereBetween('due_at', [$from, $to])
            ->when($ignoreTaskId, fn ($q) => $q->whereKeyNot($ignoreTaskId))
            ->toBase()->get(['id', 'title', 'due_at'])
            ->map(fn ($t) => (object) ['id' => $t->id, 'title' => $t->title, 'at' => Carbon::parse($t->due_at, config('app.timezone'))->setTimezone($tz)]);
    }

    private function isYoung(Pet $pet): bool
    {
        return $pet->birthdate && $pet->birthdate->diffInMonths(now()) < config('petcare.schedule_rules.young_months');
    }

    private function feeding(Pet $pet, Collection $new, Collection $existing, Collection $issues): void
    {
        $rules = config('petcare.schedule_rules');

        if (! in_array($pet->species, self::FEEDING_SPECIES, true)) {
            $issues->push($this->issue('feeding_species', self::INFO, "Feeding routines vary a lot for a {$pet->species}, so we can't check how often {$pet->name} should eat. ".self::GUIDANCE));

            return;
        }

        $relaxed = $this->isYoung($pet) || ($pet->weight !== null && (float) $pet->weight < $rules['small_weight_kg']);
        $gap = $relaxed ? $rules['feeding_min_gap_hours_young'] : $rules['feeding_min_gap_hours'];
        $max = $relaxed ? $rules['feeding_max_per_day_young'] : $rules['feeding_max_per_day'];
        $who = $this->isYoung($pet) ? "young {$pet->species}s" : "{$pet->species}s";

        $tooClose = [];
        $tooMany = [];
        foreach ($new as $at) {
            $others = $existing->reject(fn ($e) => $e->at->equalTo($at));
            $near = $others->first(fn ($e) => abs($e->at->diffInMinutes($at)) < $gap * 60);
            if ($near) {
                $tooClose[$at->toDateString()] = [$near, $at];
            }
            $sameDay = $others->filter(fn ($e) => $e->at->isSameDay($at))->count() + 1;
            if ($sameDay > $max) {
                $tooMany[$at->toDateString()] = $sameDay;
            }
        }

        if ($tooClose) {
            [$near, $at] = array_values($tooClose)[0];
            $issues->push($this->issue('feeding_too_close', self::WARNING, sprintf(
                '%s already has a feeding at %s on %s, only %s from this one. Feedings less than %d hours apart may be too frequent for %s.%s %s',
                $pet->name, $near->at->format('g:i A'), $near->at->format('M j'), $this->span($near->at->diffInMinutes($at)), $gap, $who, $this->more($tooClose), self::GUIDANCE,
            )));
        }

        if ($tooMany) {
            $day = array_key_first($tooMany);
            $issues->push($this->issue('feeding_too_many', self::WARNING, sprintf(
                'That would be %d feedings for %s on %s. Most %s are fed up to %d times a day.%s %s',
                $tooMany[$day], $pet->name, Carbon::parse($day)->format('M j'), $who, $max, $this->more($tooMany), self::GUIDANCE,
            )));
        }

        if ($pet->birthdate === null && $pet->birth_year === null && $pet->weight === null) {
            $issues->push($this->issue('feeding_info_missing', self::INFO, "Add {$pet->name}'s birth year and weight in the pet profile so feeding checks can be more specific. ".self::GUIDANCE));
        }
    }

    private function medication(Pet $pet, string $title, Collection $new, Collection $existing, Collection $issues): void
    {
        $gap = config('petcare.schedule_rules.medication_min_gap_hours');
        $same = $existing->filter(fn ($e) => mb_strtolower(trim($e->title)) === mb_strtolower(trim($title)));

        $close = [];
        foreach ($new as $at) {
            $near = $same->first(fn ($e) => ! $e->at->equalTo($at) && abs($e->at->diffInMinutes($at)) < $gap * 60);
            if ($near) {
                $close[$at->toDateString()] = [$near, $at];
            }
        }

        if ($close) {
            [$near, $at] = array_values($close)[0];
            $issues->push($this->issue('medication_too_close', self::WARNING, sprintf(
                '"%s" is already scheduled for %s at %s, only %s from this one. Doses close together can be unsafe, so check the timing with your vet.%s %s',
                trim($title), $pet->name, $near->at->format('g:i A'), $this->span($near->at->diffInMinutes($at)), $this->more($close), self::GUIDANCE,
            )));
        }

        if (blank($pet->medications)) {
            $issues->push($this->issue('medication_unlisted', self::INFO, "No medications are listed in {$pet->name}'s health info. Double-check the dose and timing with your vet. ".self::GUIDANCE));
        }
    }

    private function grooming(Pet $pet, Collection $new, Collection $existing, Collection $issues): void
    {
        $days = config('petcare.schedule_rules.grooming_min_gap_days');
        $soon = [];
        foreach ($new as $at) {
            $near = $existing->first(fn ($e) => ! $e->at->equalTo($at) && abs($e->at->diffInDays($at)) < $days);
            if ($near) {
                $soon[$at->toDateString()] = [$near, $at];
            }
        }

        if ($soon) {
            [$near] = array_values($soon)[0];
            $issues->push($this->issue('grooming_too_soon', self::WARNING, sprintf(
                '%s already has grooming on %s. Grooming again within %d days may be more often than needed and can irritate some pets\' skin.%s %s',
                $pet->name, $near->at->format('M j'), $days, $this->more($soon), self::GUIDANCE,
            )));
        }
    }

    private function issue(string $code, string $level, string $message): array
    {
        return ['code' => $code, 'level' => $level, 'message' => $message];
    }

    private function more(array $conflicts): string
    {
        return count($conflicts) > 1 ? ' (and '.(count($conflicts) - 1).' more day'.(count($conflicts) > 2 ? 's' : '').')' : '';
    }

    private function span(float $minutes): string
    {
        $minutes = (int) round(abs($minutes));

        return $minutes < 60 ? $minutes.' min' : rtrim(rtrim(number_format($minutes / 60, 1), '0'), '.').' h';
    }
}
