<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Vet Visit Summary</title>
<style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'DejaVu Sans', sans-serif; color: #33241A; font-size: 12px; background: #FDFBF7; }
    .header { background: #F97316; color: #fff; padding: 22px 28px; }
    .brand { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.85; }
    .title { font-size: 24px; font-weight: bold; margin-top: 4px; }
    .subtitle { font-size: 11px; opacity: 0.9; margin-top: 4px; }
    .wrap { padding: 24px 28px; }
    .pet-card { border: 1px solid #F1E3D3; border-radius: 12px; padding: 16px 18px; background: #fff; margin-bottom: 20px; }
    .pet-name { font-size: 18px; font-weight: bold; color: #C2410C; }
    .pet-meta { color: #8A6F5C; font-size: 11px; margin-top: 4px; }
    .grid { width: 100%; margin-top: 12px; border-collapse: collapse; }
    .grid td { padding: 6px 0; }
    .label { color: #8A6F5C; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; }
    .value { font-size: 12px; font-weight: bold; }
    .section { font-size: 13px; font-weight: bold; margin: 8px 0 10px; color: #33241A; }
    table.records { width: 100%; border-collapse: collapse; background: #fff; }
    table.records th { background: #FBE9D6; color: #9A3412; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; text-align: left; padding: 8px 10px; }
    table.records td { padding: 9px 10px; border-bottom: 1px solid #F1E3D3; vertical-align: top; }
    .type { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 9px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
    .type-vaccination { background: #DCFCE7; color: #166534; }
    .type-medication { background: #DBEAFE; color: #1E40AF; }
    .type-document { background: #F1E3D3; color: #7C4A21; }
    .due { color: #C2410C; font-size: 10px; }
    .empty { text-align: center; color: #8A6F5C; padding: 28px 0; border: 1px dashed #F1E3D3; border-radius: 12px; }
    .scan { page-break-inside: avoid; margin-bottom: 18px; border: 1px solid #F1E3D3; border-radius: 12px; overflow: hidden; background: #fff; }
    .scan-head { background: #FBE9D6; padding: 9px 14px; }
    .scan-title { font-size: 12px; font-weight: bold; color: #9A3412; }
    .scan-sub { font-size: 10px; color: #8A6F5C; margin-top: 2px; }
    .scan-img { width: 100%; }
    .scan-missing { padding: 18px; text-align: center; color: #8A6F5C; font-size: 10px; }
    .footer { margin-top: 26px; padding-top: 12px; border-top: 1px solid #F1E3D3; color: #8A6F5C; font-size: 10px; text-align: center; }
</style>
</head>
<body>
<div class="header">
    <div class="brand">PetCare+</div>
    <div class="title">Vet Visit Summary</div>
    <div class="subtitle">Digital health records export</div>
</div>

<div class="wrap">
    <div class="pet-card">
        <div class="pet-name">{{ $pet->name }}</div>
        <div class="pet-meta">{{ ucfirst($pet->species) }}{{ $pet->breed ? ' · '.$pet->breed : '' }} · {{ $pet->household->name }}</div>
        <table class="grid">
            <tr>
                <td><div class="label">Age</div><div class="value">{{ $ageLabel ?? '—' }}</div></td>
                <td><div class="label">Weight</div><div class="value">{{ $pet->weight ? $pet->weight.' kg' : '—' }}</div></td>
                <td><div class="label">Records</div><div class="value">{{ $records->count() }}</div></td>
                <td><div class="label">Exported by</div><div class="value">{{ $exportedBy }}</div></td>
            </tr>
        </table>
        @if($pet->allergies || $pet->medications || $pet->conditions)
        <table class="grid">
            <tr>
                @if($pet->allergies)<td><div class="label">Allergies</div><div class="value">{{ $pet->allergies }}</div></td>@endif
                @if($pet->medications)<td><div class="label">Medications</div><div class="value">{{ $pet->medications }}</div></td>@endif
                @if($pet->conditions)<td><div class="label">Conditions</div><div class="value">{{ $pet->conditions }}</div></td>@endif
            </tr>
        </table>
        @endif
    </div>

    <div class="section">Medical records</div>

    @if($records->isEmpty())
        <div class="empty">No medical records on file.</div>
    @else
        <table class="records">
            <tr>
                <th style="width: 80px">Date</th>
                <th style="width: 90px">Type</th>
                <th>Title</th>
                <th style="width: 130px">Vet / Clinic</th>
                <th style="width: 85px">Next due</th>
            </tr>
            @foreach($records as $record)
            <tr>
                <td>{{ $record->date->format('M j, Y') }}</td>
                <td><span class="type type-{{ $record->type }}">{{ $record->type }}</span></td>
                <td>{{ $record->title }}</td>
                <td>{{ $record->vet_name ?? '—' }}{{ $record->clinic_name ? ' · '.$record->clinic_name : '' }}</td>
                <td>
                    @if($record->next_due_date)
                        <span class="due">{{ $record->next_due_date->format('M j, Y') }}</span>
                    @else
                        —
                    @endif
                </td>
            </tr>
            @endforeach
        </table>
    @endif

    @php $scans = $records->filter(fn ($r) => $r->scan_data_uri); @endphp
    @if($scans->isNotEmpty())
        <div class="section" style="page-break-before: always">Scanned documents ({{ $scans->count() }})</div>
        @foreach($scans as $record)
        <div class="scan">
            <div class="scan-head">
                <div class="scan-title">{{ $record->title }}</div>
                <div class="scan-sub">{{ ucfirst($record->type) }} · {{ $record->date->format('M j, Y') }}{{ $record->clinic_name ? ' · '.$record->clinic_name : '' }}</div>
            </div>
            <img class="scan-img" src="{{ $record->scan_data_uri }}">
        </div>
        @endforeach
    @endif

    <div class="footer">
        Generated {{ $generatedAt->format('F j, Y · g:i A') }} · PetCare+ — every paw deserves care
    </div>
</div>
</body>
</html>
