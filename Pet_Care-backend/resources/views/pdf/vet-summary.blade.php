<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Vet Visit Summary</title>
<style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'DejaVu Sans', sans-serif; color: #33241A; font-size: 11px; background: #FDFBF7; }
    .header { background: #F97316; color: #fff; padding: 14px 28px; }
    .brand { font-size: 10px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.85; }
    .title { font-size: 20px; font-weight: bold; margin-top: 2px; }
    .subtitle { font-size: 10px; opacity: 0.9; margin-top: 2px; }
    .wrap { padding: 14px 28px; }
    .pet-card { border: 1px solid #F1E3D3; border-radius: 12px; padding: 12px 14px; background: #fff; margin-bottom: 12px; }
    .pet-name { font-size: 16px; font-weight: bold; color: #C2410C; }
    .pet-meta { color: #8A6F5C; font-size: 10px; margin-top: 2px; }
    .grid { width: 100%; margin-top: 8px; border-collapse: collapse; }
    .grid td { padding: 3px 0; }
    .label { color: #8A6F5C; font-size: 9px; text-transform: uppercase; letter-spacing: 1px; }
    .value { font-size: 11px; font-weight: bold; }
    .section { font-size: 12px; font-weight: bold; margin: 6px 0 8px; color: #33241A; }
    table.records { width: 100%; border-collapse: collapse; background: #fff; }
    table.records th { background: #FBE9D6; color: #9A3412; font-size: 9px; text-transform: uppercase; letter-spacing: 1px; text-align: left; padding: 6px 8px; }
    table.records td { padding: 6px 8px; border-bottom: 1px solid #F1E3D3; vertical-align: top; }
    .type { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 9px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
    .type-vaccination { background: #DCFCE7; color: #166534; }
    .type-medication { background: #DBEAFE; color: #1E40AF; }
    .type-document { background: #F1E3D3; color: #7C4A21; }
    .due { color: #C2410C; font-size: 10px; }
    .empty { text-align: center; color: #8A6F5C; padding: 28px 0; border: 1px dashed #F1E3D3; border-radius: 12px; }
    .detail-card { border: 1px solid #F1E3D3; border-radius: 12px; background: #fff; margin-bottom: 10px; overflow: hidden; }
    .detail-head { background: #FBE9D6; padding: 7px 12px; }
    .detail-title { font-size: 11px; font-weight: bold; color: #9A3412; }
    .detail-sub { font-size: 9px; color: #8A6F5C; margin-top: 1px; }
    .detail-body { padding: 8px 12px; }
    .scan-section { margin-bottom: 8px; }
    .scan-label { font-size: 9px; font-weight: bold; color: #C2410C; letter-spacing: 1px; margin-bottom: 4px; }
    table.kv { width: 100%; border-collapse: collapse; }
    table.kv td { width: 33%; padding: 2px 8px 2px 0; vertical-align: top; }
    .kv-label { font-size: 8px; color: #8A6F5C; text-transform: uppercase; letter-spacing: 0.5px; }
    .kv-value { font-size: 10px; font-weight: bold; }
    table.rows { width: 100%; border-collapse: collapse; }
    table.rows td { padding: 4px 0; border-bottom: 1px solid #F1E3D3; vertical-align: top; font-size: 10px; }
    .chip { display: inline-block; background: #EFE8DC; border-radius: 6px; padding: 1px 6px; font-size: 9px; font-weight: bold; }
    .chip-orange { background: #FDE7C8; color: #C2410C; }
    .due-red { color: #DC2626; font-weight: bold; }
    .due-green { color: #10B981; font-weight: bold; }
    .footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #F1E3D3; color: #8A6F5C; font-size: 9px; text-align: center; }
</style>
</head>
<body>
<div class="header">
    <div class="brand">PetCare+</div>
    <div class="title">Medical Record Details</div>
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

    @php
        $today = now()->toDateString();
        $detailed = $records->filter(fn ($r) => $r->scan && (count($r->scan['fields']) || count($r->scan['vaccinations']) || count($r->scan['history']) || count($r->scan['schedule']) || count($r->scan['notes'] ?? [])));
    @endphp
    @if($detailed->isNotEmpty())
        <div class="section">Digital records from scan</div>
        @foreach($detailed as $record)
        <div class="detail-card">
            <div class="detail-head">
                <div class="detail-title">{{ $record->title }}</div>
                <div class="detail-sub">{{ ucfirst($record->type) }} · {{ $record->date->format('M j, Y') }}{{ $record->clinic_name ? ' · '.$record->clinic_name : '' }}</div>
            </div>
            <div class="detail-body">

                @if(count($record->scan['fields']))
                <div class="scan-section">
                    <div class="scan-label">PATIENT &amp; OWNER DETAILS</div>
                    <table class="kv">
                        @foreach(collect($record->scan['fields'])->chunk(3) as $pair)
                        <tr>
                            @foreach($pair as $f)
                            <td>
                                <div class="kv-label">{{ $f['label'] }}</div>
                                <div class="kv-value">{{ $f['value'] }}</div>
                            </td>
                            @endforeach
                            @if($pair->count() === 1)<td></td><td></td>@endif
                            @if($pair->count() === 2)<td></td>@endif
                        </tr>
                        @endforeach
                    </table>
                </div>
                @endif

                @if(count($record->scan['vaccinations']))
                <div class="scan-section">
                    <div class="scan-label">VACCINATIONS ({{ count($record->scan['vaccinations']) }})</div>
                    <table class="rows">
                        @foreach($record->scan['vaccinations'] as $v)
                        @php $expired = $v['next_due_date'] && $v['next_due_date'] < $today; @endphp
                        <tr>
                            <td style="width: 55%">
                                <div class="kv-value">{{ $v['name'] }}</div>
                                <div class="kv-label">Given: {{ \Carbon\Carbon::parse($v['date'])->format('M j, Y') }}</div>
                            </td>
                            <td>
                                @if($v['next_due_date'])
                                    <span class="{{ $expired ? 'due-red' : 'due-green' }}">{{ $expired ? 'Expired' : 'Valid until' }} {{ \Carbon\Carbon::parse($v['next_due_date'])->format('M j, Y') }}</span>
                                @else
                                    <span class="kv-label">Recorded</span>
                                @endif
                            </td>
                        </tr>
                        @endforeach
                    </table>
                </div>
                @endif

                @if(count($record->scan['history']))
                <div class="scan-section">
                    <div class="scan-label">MEDICAL HISTORY ({{ count($record->scan['history']) }})</div>
                    <table class="rows">
                        @foreach($record->scan['history'] as $h)
                        <tr>
                            <td style="width: 110px"><span class="chip">{{ \Carbon\Carbon::parse($h['date'])->format('M j, Y') }}</span></td>
                            <td>
                                <div class="kv-value">{{ $h['condition'] }}</div>
                                @if($h['vet'])<div class="kv-label">{{ $h['vet'] }}</div>@endif
                            </td>
                        </tr>
                        @endforeach
                    </table>
                </div>
                @endif

                @if(count($record->scan['schedule']))
                <div class="scan-section" style="margin-bottom: 0">
                    <div class="scan-label">IMMUNIZATION SCHEDULE ({{ count($record->scan['schedule']) }})</div>
                    <table class="rows">
                        @foreach($record->scan['schedule'] as $s)
                        <tr>
                            <td style="width: 110px"><span class="chip chip-orange">{{ $s['age'] }}</span></td>
                            <td>
                                <div class="kv-value">Recommended: <span style="font-weight: normal">{{ $s['recommended'] }}</span></div>
                                @if($s['optional'] && $s['optional'] !== 'None')
                                <div class="kv-label">Optional: {{ $s['optional'] }}</div>
                                @endif
                            </td>
                        </tr>
                        @endforeach
                    </table>
                </div>
                @endif

                @if(count($record->scan['notes'] ?? []))
                <div class="scan-section" style="margin-bottom: 0">
                    <div class="scan-label">ADDITIONAL INFORMATION</div>
                    @foreach($record->scan['notes'] as $note)
                        <div style="font-size: 10px; margin-bottom: 3px;">{{ $note }}</div>
                    @endforeach
                </div>
                @endif

            </div>
        </div>
        @endforeach
    @endif

    <div class="footer">
        Generated {{ $generatedAt->format('F j, Y · g:i A') }} · PetCare+ — every paw deserves care
    </div>
</div>
</body>
</html>
