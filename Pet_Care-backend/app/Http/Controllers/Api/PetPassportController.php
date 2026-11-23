<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pet;
use App\Support\PublicUrl;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class PetPassportController extends Controller
{
    /**
     * Pet passport
     *
     * Household members may view a personal pet passport and obtain its expiring PDF link.
     * It is not an official travel, ownership or veterinary certification.
     *
     * @group Pet Passport
     *
     * @authenticated
     *
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function show(Pet $pet)
    {
        Gate::authorize('view', $pet);

        return response()->json($this->details($pet) + [
            'download_url' => URL::temporarySignedRoute('pets.passport.download', now()->addMinutes(10), ['pet' => $pet->id]),
        ])->header('Cache-Control', 'private, no-store');
    }

    /**
     * Download pet passport
     *
     * Use the complete expiring download_url from the authenticated passport endpoint.
     * Treat this signed link as a credential. It does not require a separate bearer token.
     *
     * @group Pet Passport
     *
     * @unauthenticated
     *
     * @response 403 {"message":"Forbidden."}
     */
    public function download(Pet $pet)
    {
        $data = $this->details($pet);
        $data['photoPath'] = $pet->photo && Storage::disk('public')->exists($pet->photo)
            ? Storage::disk('public')->path($pet->photo) : null;

        return Pdf::loadView('pdf.pet-passport', $data)
            ->setPaper('a4')
            ->download(str($pet->name)->slug().'-pet-passport.pdf')
            ->header('Cache-Control', 'private, no-store');
    }

    private function details(Pet $pet): array
    {
        $pet->loadMissing('household');
        $owner = $pet->household->members()->wherePivot('role', 'owner')->orderBy('users.id')->first();
        $records = $pet->medicalRecords()->orderByDesc('date')->orderByDesc('id')
            ->get(['id', 'pet_id', 'type', 'title', 'vaccine_name', 'date', 'next_due_date', 'vet_name', 'clinic_name']);

        return [
            'reference' => 'PC-'.str_pad((string) $pet->id, 8, '0', STR_PAD_LEFT),
            'pet' => array_replace($pet->only(['id', 'name', 'species', 'breed', 'birth_year', 'sex', 'color', 'microchip_number', 'sterilized', 'weight', 'allergies', 'medications', 'conditions']), [
                'birth_year' => $pet->birth_year ?? $pet->birthdate?->year,
                'photo_url' => PublicUrl::for($pet->photo),
            ]),
            'household' => $pet->household->name,
            'owner' => ['name' => $owner?->name, 'email' => $owner?->email],
            'records' => $records,
            'generated_at' => now()->toIso8601String(),
            'notice' => 'Personal care record based on household entries. Not an official travel document or veterinary certification.',
        ];
    }
}
