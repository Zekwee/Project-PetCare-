<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMedicalRecordRequest;
use App\Http\Requests\UpdateMedicalRecordRequest;
use App\Http\Resources\MedicalRecordResource;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Services\GamificationService;
use App\Services\OcrService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class MedicalRecordController extends Controller
{
    public function index(Pet $pet)
    {
        $this->authorize('view', $pet);

        return MedicalRecordResource::collection($pet->medicalRecords()->latest('date')->paginate(20));
    }

    public function store(StoreMedicalRecordRequest $request, Pet $pet, GamificationService $gamification): JsonResponse
    {
        $this->authorize('update', $pet);
        $data = collect($request->validated())->except('file')->all();
        if ($request->hasFile('file')) {
            $data['file_path'] = $request->file('file')->store("records/{$pet->id}");
        }
        $data['type'] = $data['type'] ?? 'document';
        $record = $pet->medicalRecords()->create($data);
        $gamification->evaluate($pet->household, $request->user());

        return (new MedicalRecordResource($record))->response()->setStatusCode(201);
    }

    public function ocr(Request $request, Pet $pet, OcrService $ocr): JsonResponse
    {
        $this->authorize('update', $pet);
        $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,heic,pdf', 'max:10240'],
        ]);

        return response()->json($ocr->scan($request->file('file')));
    }

    public function show(MedicalRecord $record): MedicalRecordResource
    {
        $this->authorize('view', $record);

        return new MedicalRecordResource($record->load('pet'));
    }

    public function update(UpdateMedicalRecordRequest $request, MedicalRecord $record): MedicalRecordResource
    {
        $this->authorize('update', $record);
        $data = collect($request->validated())->except('file')->all();
        if ($request->hasFile('file')) {
            $record->file_path && Storage::disk()->delete($record->file_path);
            $data['file_path'] = $request->file('file')->store("records/{$record->pet_id}");
        }
        $record->update($data);

        return new MedicalRecordResource($record);
    }

    public function destroy(MedicalRecord $record): JsonResponse
    {
        $this->authorize('delete', $record);
        $record->file_path && Storage::disk()->delete($record->file_path);
        $record->delete();

        return response()->json(null, 204);
    }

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

    public function export(Request $request, Pet $pet)
    {
        $records = $pet->medicalRecords()->orderByDesc('date')->get()
            ->map(function ($record) {
                $record->scan_data_uri = null;
                if ($record->file_path && Storage::disk()->exists($record->file_path)) {
                    $mime = Storage::disk()->mimeType($record->file_path) ?? '';
                    if (str_starts_with($mime, 'image/')) {
                        $record->scan_data_uri = 'data:'.$mime.';base64,'.base64_encode(Storage::disk()->get($record->file_path));
                    }
                }

                return $record;
            });

        $pdf = Pdf::loadView('pdf.vet-summary', [
            'pet' => $pet->loadMissing('household'),
            'records' => $records,
            'exportedBy' => $request->query('by', 'Household member'),
            'generatedAt' => now(),
            'ageLabel' => $pet->birthdate
                ? (($y = floor($pet->birthdate->diffInYears(now()))) >= 1 ? $y.' yr'.($y > 1 ? 's' : '') : max((int) floor($pet->birthdate->diffInMonths(now())), 0).' mo')
                : null,
        ]);

        return $pdf->download(str($pet->name)->slug().'-vet-summary.pdf');
    }

    public function file(MedicalRecord $record)
    {
        abort_unless($record->file_path && Storage::disk()->exists($record->file_path), 404);

        return Storage::disk()->response($record->file_path);
    }
}
