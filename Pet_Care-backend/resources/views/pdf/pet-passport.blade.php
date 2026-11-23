<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>PetCare+ Pet Passport</title>
    <style>
        @page { margin: 36px; }
        body { font-family: DejaVu Sans, sans-serif; color: #33241A; font-size: 11px; line-height: 1.5; }
        h1 { color: #9A3412; font-size: 28px; margin: 0 0 8px; }
        h2 { font-size: 16px; margin: 24px 0 8px; }
        .notice { color: #634A3C; font-size: 10px; }
        .identity { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .identity td { padding: 7px 10px 7px 0; vertical-align: top; word-wrap: break-word; }
        .label { color: #634A3C; font-size: 9px; }
        .value { font-size: 12px; }
        .records { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .records th { background: #FBE9D6; text-align: left; padding: 8px; font-size: 10px; }
        .records td { padding: 8px; border-bottom: 1px solid #E8D8C8; vertical-align: top; word-wrap: break-word; }
        tr { page-break-inside: avoid; }
        thead { display: table-header-group; }
        .photo { width: 76px; height: 76px; object-fit: contain; float: right; }
    </style>
</head>
<body>
<h1>PetCare+ Pet Passport</h1>
<div>{{ $reference }} &middot; Generated {{ \Illuminate\Support\Carbon::parse($generated_at)->format('Y-m-d H:i') }} UTC</div>
<p class="notice">{{ $notice }}</p>
@if ($photoPath)<img class="photo" src="{{ $photoPath }}" alt="Pet photo">@endif
<h2>{{ $pet['name'] }}</h2>
<table class="identity">
    @foreach ([['Species', ucfirst($pet['species']), 'Breed', $pet['breed']], ['Birth year', $pet['birth_year'], 'Sex', $pet['sex']], ['Color / markings', $pet['color'], 'Weight (kg)', $pet['weight']], ['Microchip number', $pet['microchip_number'], 'Sterilized', $pet['sterilized'] === null ? null : ($pet['sterilized'] ? 'Yes (household entry)' : 'No (household entry)')], ['Household owner', $owner['name'], 'Owner email', $owner['email']], ['Household', $household, 'Allergies', $pet['allergies']], ['Conditions', $pet['conditions'], 'Medications', $pet['medications']]] as $row)
        <tr><td><div class="label">{{ $row[0] }}</div><div class="value">{{ $row[1] ?? 'Not recorded' }}</div></td><td><div class="label">{{ $row[2] }}</div><div class="value">{{ $row[3] ?? 'Not recorded' }}</div></td></tr>
    @endforeach
</table>
<h2>Vaccination &amp; care records</h2>
<p class="notice">Dates and vaccine names are recorded by the household. Confirm the next dose with your veterinarian. Empty details do not certify that a procedure was performed.</p>
<table class="records">
    <thead><tr><th style="width: 32%">Record / vaccine</th><th style="width: 17%">Date</th><th style="width: 17%">Next due</th><th>Veterinarian / clinic</th></tr></thead>
    <tbody>
    @forelse ($records as $record)
        <tr><td>{{ $record->title }}@if ($record->vaccine_name)<br>{{ $record->vaccine_name }}@endif<br><span class="notice">{{ ucfirst($record->type) }}</span></td><td>{{ $record->date?->toDateString() ?? 'Not recorded' }}</td><td>{{ $record->next_due_date?->toDateString() ?? 'Not recorded' }}</td><td>{{ $record->vet_name ?? 'Not recorded' }}<br>{{ $record->clinic_name ?? '' }}</td></tr>
    @empty
        <tr><td colspan="4">No medical records recorded yet.</td></tr>
    @endforelse
    </tbody>
</table>
</body>
</html>
