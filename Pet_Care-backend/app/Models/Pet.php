<?php

namespace App\Models;

use Database\Factories\PetFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\Storage;

class Pet extends Model
{
    /** @use HasFactory<PetFactory> */
    use HasFactory;

    protected $guarded = [];

    protected static function booted(): void
    {
        static::saving(function (Pet $pet) {
            // Legacy clients still send an exact date; year-only edits must not invent one.
            if ($pet->isDirty('birthdate') && ! $pet->isDirty('birth_year')) {
                $pet->birth_year = $pet->birthdate?->year;
            } elseif ($pet->isDirty('birth_year') && $pet->birthdate?->year !== $pet->birth_year) {
                $pet->birthdate = null;
            }
        });

        // DB-level cascadeOnDelete skips model events, so files are cleaned here
        // when a pet is deleted directly; Household::deleting routes through this too.
        static::deleting(function (Pet $pet) {
            $pet->photo && Storage::disk('public')->delete($pet->photo);
            Storage::disk('local')->deleteDirectory("records/{$pet->id}");
            Storage::disk('legacy_public')->deleteDirectory("records/{$pet->id}");
            Storage::disk('public')->deleteDirectory("records/{$pet->id}");
            Storage::disk('public')->deleteDirectory("pets/{$pet->id}");
        });
    }

    protected function casts(): array
    {
        return ['birthdate' => 'date', 'birth_year' => 'integer', 'sterilized' => 'boolean', 'weight' => 'decimal:2'];
    }

    public function ageLabel(): ?string
    {
        if ($this->birthdate) {
            $years = (int) floor($this->birthdate->diffInYears(now()));

            return $years >= 1 ? $years.' yr'.($years > 1 ? 's' : '')
                : max((int) floor($this->birthdate->diffInMonths(now())), 0).' mo';
        }

        if ($this->birth_year === null) {
            return null;
        }

        $years = max(now()->year - $this->birth_year, 0);

        return $years === 0 ? 'Under 1 yr (approx.)' : 'About '.$years.' yr'.($years > 1 ? 's' : '');
    }

    public function household(): BelongsTo
    {
        return $this->belongsTo(Household::class);
    }

    public function feedingLogs(): HasMany
    {
        return $this->hasMany(FeedingLog::class);
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(CareTask::class);
    }

    public function medicalRecords(): HasMany
    {
        return $this->hasMany(MedicalRecord::class);
    }

    public function photos(): HasMany
    {
        return $this->hasMany(PetPhoto::class);
    }

    public function latestFeeding(): HasOne
    {
        return $this->hasOne(FeedingLog::class)->ofMany('fed_at', 'max');
    }

    public function scopeWithCardData(Builder $query): void
    {
        $query->with('latestFeeding.user')->withExists([
            'tasks as task_due' => fn ($q) => $q->whereNull('completed_at')->where('due_at', '<=', now()),
        ]);
    }

    public function lastFeeding(): ?FeedingLog
    {
        return $this->feedingLogs()->with('user')->latest('fed_at')->first();
    }
}
