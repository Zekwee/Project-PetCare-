<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMedicalRecordRequest;
use App\Http\Requests\UpdateMedicalRecordRequest;
use App\Http\Resources\MedicalRecordResource;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Services\GamificationService;
use App\Services\OcrRecordParser;
use App\Services\OcrService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class MedicalRecordController extends Controller
{
    /**
     * Index
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Medical Records
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Pet $pet)
    {
        $this->authorize('view', $pet);

        return MedicalRecordResource::collection($pet->medicalRecords()->latest('date')->paginate(20));
    }

    /**
     * Store
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Medical Records
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function store(StoreMedicalRecordRequest $request, Pet $pet, GamificationService $gamification): JsonResponse
    {
        $this->authorize('update', $pet);
        $data = collect($request->validated())->except('file')->all();
        if ($request->hasFile('file')) {
            $path = $request->file('file')->store("records/{$pet->id}", 'local');
            if (! $path) {
                throw new \RuntimeException('Could not store the medical record file.');
            }
            $data['file_path'] = $path;
        }
        $data['type'] = $data['type'] ?? 'document';
        $record = $pet->medicalRecords()->create($data);
        $gamification->evaluate($pet->household, $request->user());

        return (new MedicalRecordResource($record))->response()->setStatusCode(201);
    }

    /**
     * Ocr
     *
     * Verified email required in addition to PetPolicy update and resource-household membership.
     *
     * @group Medical Records
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function ocr(Request $request, Pet $pet, OcrService $ocr): JsonResponse
    {
        $this->authorize('update', $pet);
        $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,heic,pdf', 'max:10240'],
        ]);

        return response()->json($ocr->scan($request->file('file')));
    }

    /**
     * Show
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Medical Records
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function show(MedicalRecord $record): MedicalRecordResource
    {
        $this->authorize('view', $record);

        return new MedicalRecordResource($record->load('pet'));
    }

    /**
     * Update
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Medical Records
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function update(UpdateMedicalRecordRequest $request, MedicalRecord $record): MedicalRecordResource
    {
        $this->authorize('update', $record);
        $data = collect($request->validated())->except('file')->all();
        if ($request->hasFile('file')) {
            $newPath = $request->file('file')->store("records/{$record->pet_id}", 'local');
            if (! $newPath) {
                throw new \RuntimeException('Could not store the medical record file.');
            }
            $record->file_path && $this->deleteRecordFile($record->file_path);
            $data['file_path'] = $newPath;
        }
        $record->update($data);

        return new MedicalRecordResource($record);
    }

    /**
     * Destroy
     *
     * Resource Policy delete: owner or caregiver of the resource household. Helpers cannot delete this resource.
     *
     * @group Medical Records
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function destroy(MedicalRecord $record): JsonResponse
    {
        $this->authorize('delete', $record);
        $record->file_path && $this->deleteRecordFile($record->file_path);
        $record->delete();

        return response()->json(null, 204);
    }

    /**
     * Export url
     *
     * Resource household membership required through the corresponding view/update Policy. Owner, caregiver and helper members may perform this operation.
     *
     * @group Medical Records
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function exportUrl(Request $request, Pet $pet): JsonResponse
    {
        $this->authorize('view', $pet);

        return response()->json([
            'url' => URL::temporarySignedRoute('records.export', now()->addMinutes(30), [
                'pet' => $pet->id,
                'by' => $request->user()->name,
            ]),
        ]);
    }

    /**
     * Export
     *
     * Signed PDF download. Requires the complete expiring URL returned by export-url.
     *
     * @group Medical Records
     * @unauthenticated
     * @response 403 {"message":"Forbidden."}
     */
    public function export(Request $request, Pet $pet, OcrRecordParser $parser)
    {
        $records = $pet->medicalRecords()->orderByDesc('date')->get()
            ->each(fn ($record) => $record->scan = $parser->parse($record->raw_text));

        $pdf = Pdf::loadView('pdf.vet-summary', [
            'pet' => $pet->loadMissing('household'),
            'records' => $records,
            'exportedBy' => $request->query('by', 'Household member'),
            'generatedAt' => now(),
            'ageLabel' => $pet->birthdate
                ? (($y = floor($pet->birthdate->diffInYears(now()))) >= 1 ? $y.' yr'.($y > 1 ? 's' : '') : max((int) floor($pet->birthdate->diffInMonths(now())), 0).' mo')
                : null,
        ]);

        return $pdf->download(str($pet->name)->slug().'-medical-records.pdf');
    }

    /**
     * File
     *
     * Signed download. Requires the complete expiring signed URL returned as file_url. Treat the link as a credential. A bearer token alone does not replace the signature.
     *
     * @group Medical Records
     * @unauthenticated
     * @response 403 {"message":"Forbidden."}
     */
    public function file(MedicalRecord $record)
    {
        abort_unless($record->file_path, 404);

        $disk = Storage::disk('local');
        if (! $disk->exists($record->file_path)) {
            $disk = Storage::disk('legacy_public');
        }
        abort_unless($disk->exists($record->file_path), 404);

        return $disk->response($record->file_path, null, [
            'Cache-Control' => 'private, no-store',
        ]);
    }

    private function deleteRecordFile(string $path): void
    {
        Storage::disk('local')->delete($path);
        Storage::disk('legacy_public')->delete($path);
        Storage::disk('public')->delete($path);
    }
}
