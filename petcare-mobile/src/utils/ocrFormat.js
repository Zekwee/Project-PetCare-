// shortcut: mirrored in Pet_Care-backend/app/Services/OcrRecordParser.php — the two
// parsers must stay in sync; merge into one source of truth when either changes.
const NOISE_LINE = /(?:^https?:\/\/|^[a-z0-9.-]+\.(?:com|org|net|io)\/|gmail\b.*youtube|lastpass|express\s*vpn|imported\s+from|^clinic\s+name$|^dog\s+information$|^pet\s+medical\s+record$)/i;

const SECTION_HEADERS = /^(?:vaccinations?|immunizations?|medical\s+history|recommended\s+immunization\s+schedule|vaccination\s+record|health\s+record)$/i;

const TABLE_HEADERS = /^(?:vaccination\s+date\s+given|date\s+condition|age\s+recommended)/i;

const KNOWN_KEYS = /^(?:pet'?s?\s+name|dog'?s?\s+name|cat'?s?\s+name|name|breed|species|age|date\s+of\s+birth|dob|birth\s*date|gender|sex|color|weight|pught|owner'?s?\s+name|owner|address|microchip|vet(?:erinarian)?|clinic|hospital)$/i;

const ISO_DATE = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g;

function normalizeKey(raw) {
  const cleaned = raw.replace(/[:\s]+$/, '').trim();
  if (/^pught$/i.test(cleaned)) return 'Weight';
  if (/^name$/i.test(cleaned)) return 'Pet Name';
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function normalizeValue(val) {
  return val.replace(/\b(\d+)\s*IbS\b/gi, '$1 lbs').trim();
}

function extractIsoDates(str) {
  const out = [];
  for (const m of str.matchAll(ISO_DATE)) {
    const y = m[1];
    const mo = String(m[2]).padStart(2, '0');
    const d = String(m[3]).padStart(2, '0');
    out.push(`${y}-${mo}-${d}`);
  }
  return out;
}

/**
 * Parses raw OCR text (including tab-delimited table output from OCR.space) into a
 * structured digital record model:
 * - fields: [{ label, value }]
 * - vaccinations: [{ name, date, next_due_date }]
 * - history: [{ date, condition, vet }]
 * - schedule: [{ age, recommended, optional }]
 * - notes: string[]
 */
function parseAiCardPayload(rawText) {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('__PETCARE_CARD_V1__')) return null;
  try {
    const jsonText = trimmed.slice('__PETCARE_CARD_V1__'.length).trim();
    const parsed = JSON.parse(jsonText);
    const tpl = parsed?.template;
    if (!tpl || typeof tpl !== 'object') return null;

    const fieldMap = [
      ['patient_name', 'Pet Name'],
      ['species', 'Species'],
      ['breed', 'Breed'],
      ['sex', 'Sex'],
      ['color', 'Color'],
      ['age_or_dob', 'Date of Birth / Age'],
      ['weight', 'Weight'],
      ['microchip', 'Microchip Number'],
      ['owner_name', 'Owner Name'],
      ['owner_contact', "Owner's Contact"],
      ['record_id', 'Record ID'],
    ];

    const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

    const fields = [];
    for (const [key, label] of fieldMap) {
      const value = str(tpl[key]);
      if (value) fields.push({ label, value });
    }

    // Overflow: anything the AI could not fit in a core slot is kept, never dropped.
    const extraFields = Array.isArray(tpl.extra_fields)
      ? tpl.extra_fields.map((f) => ({ label: str(f?.label), value: str(f?.value) })).filter((f) => f.label && f.value)
      : [];

    const customSections = Array.isArray(tpl.custom_sections)
      ? tpl.custom_sections
          .map((s) => {
            const columns = Array.isArray(s?.columns) ? s.columns.map(str) : [];
            const rows = Array.isArray(s?.rows) ? s.rows.filter(Array.isArray).map((r) => r.map(str)).filter((r) => r.some(Boolean)) : [];
            const items = Array.isArray(s?.items) ? s.items.map(str).filter(Boolean) : [];
            const text = str(s?.text);
            return { title: str(s?.title) || 'Other details', columns, rows, items, text };
          })
          .filter((s) => s.rows.length || s.items.length || s.text)
      : [];

    const vaccinations = Array.isArray(tpl.vaccinations)
      ? tpl.vaccinations
          .filter((v) => v && v.name)
          .map((v) => ({
            name: String(v.name),
            date: v.date_given || v.date || null,
            next_due_date: v.next_due_date || null,
            lot_no: v.lot_no || null,
            vet: v.vet || null,
          }))
      : [];

    const history = Array.isArray(tpl.medications_or_history)
      ? tpl.medications_or_history
          .filter((h) => h && h.item)
          .map((h) => ({
            date: h.date || null,
            condition: h.notes ? `${h.item} — ${h.notes}` : String(h.item),
            vet: h.vet || null,
          }))
      : [];

    const schedule = Array.isArray(tpl.schedule)
      ? tpl.schedule
          .filter((s) => s && s.age)
          .map((s) => ({
            age: String(s.age),
            recommended: String(s.recommended || ''),
            optional: String(s.optional || 'None'),
          }))
      : [];

    const notes = [];
    if (tpl.notes && typeof tpl.notes === 'string' && tpl.notes.trim()) {
      notes.push(tpl.notes.trim());
    }

    return {
      isAiCard: true,
      cardType: tpl.card_type || 'health_record',
      clinicName: tpl.clinic_name || null,
      clinicContact: tpl.clinic_contact || null,
      cardTitle: tpl.title || null,
      description: str(tpl.description) || null,
      vetName: tpl.vet_name || null,
      rawOcrText: parsed.raw || rawText,
      fields,
      extraFields,
      customSections,
      vaccinations,
      history,
      schedule,
      notes,
    };
  } catch {
    return null;
  }
}

export function parseScannedText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { fields: [], vaccinations: [], history: [], schedule: [], notes: [] };
  }

  const aiCard = parseAiCardPayload(rawText);
  if (aiCard) return aiCard;

  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\t+/g, '\t').trim())
    .filter(Boolean);

  const fields = [];
  const seenFieldKeys = new Set();
  const vaccinations = [];
  const history = [];
  const schedule = [];
  const notes = [];

  let section = 'info'; // 'info' | 'vaccinations' | 'history' | 'schedule'
  let pendingFragment = '';

  const addField = (rawKey, rawVal) => {
    const label = normalizeKey(rawKey);
    const value = normalizeValue(rawVal);
    if (!label || !value || /^clinic\s+name$/i.test(value)) return;
    const dedupeKey = `${label.toLowerCase()}:${value.toLowerCase()}`;
    if (seenFieldKeys.has(dedupeKey)) return;
    if (label === 'Breed' && fields.some((f) => f.label === 'Breed' && f.value.length >= value.length)) return;
    seenFieldKeys.add(dedupeKey);
    fields.push({ label, value });
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const flat = line.replace(/\t/g, ' ').replace(/\s+/g, ' ').trim();

    if (NOISE_LINE.test(flat)) continue;

    if (SECTION_HEADERS.test(flat)) {
      if (/vaccin/i.test(flat) && !/schedule/i.test(flat)) section = 'vaccinations';
      else if (/history/i.test(flat)) section = 'history';
      else if (/schedule/i.test(flat)) section = 'schedule';
      pendingFragment = '';
      continue;
    }

    if (TABLE_HEADERS.test(flat)) {
      if (/vaccination\s+date/i.test(flat)) section = 'vaccinations';
      else if (/condition/i.test(flat)) section = 'history';
      else if (/recommended/i.test(flat)) section = 'schedule';
      pendingFragment = '';
      continue;
    }

    const cells = line.split('\t').map((c) => c.trim()).filter(Boolean);
    const dates = extractIsoDates(flat);

    // 1. Check for Vaccination row: <Name> | <YYYY-MM-DD> | <YYYY-MM-DD>
    if (dates.length >= 2 && (section === 'vaccinations' || !/dr\./i.test(flat))) {
      const namePart = flat
        .replace(ISO_DATE, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (namePart) {
        vaccinations.push({
          name: namePart,
          date: dates[0],
          next_due_date: dates[1] >= dates[0] ? dates[1] : null,
        });
        continue;
      }
    }

    // 2. Check for Medical History row (has 1 ISO date and either in 'history' section or has Dr.)
    if (section === 'history') {
      if (dates.length === 1) {
        const date = dates[0];
        let vet = null;
        const vetMatch = flat.match(/\b(Dr\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/);
        if (vetMatch) vet = vetMatch[1];

        let condition = flat
          .replace(date, '')
          .replace(vet ?? '', '')
          .replace(/\s+/g, ' ')
          .trim();

        if (pendingFragment) {
          condition = `${pendingFragment} ${condition}`.trim();
          pendingFragment = '';
        }

        // Peek ahead if next line is a short continuation fragment without a date
        while (i + 1 < rawLines.length) {
          const nextFlat = rawLines[i + 1].replace(/\t/g, ' ').replace(/\s+/g, ' ').trim();
          if (
            extractIsoDates(nextFlat).length === 0 &&
            !SECTION_HEADERS.test(nextFlat) &&
            nextFlat.split(/\s+/).length <= 3 &&
            !/[-•]/.test(nextFlat)
          ) {
            condition = `${condition} ${nextFlat}`.trim();
            i++;
          } else {
            break;
          }
        }

        history.push({ date, condition: condition || 'Medical check', vet });
        continue;
      } else {
        pendingFragment = pendingFragment ? `${pendingFragment} ${flat}` : flat;
        continue;
      }
    }

    // 3. Check for Immunization Schedule table rows (e.g. "6-8 weeks | Distemper | Bordatella")
    if (section === 'schedule') {
      const ageMatch = flat.match(/^(\d+\s*-\s*\d+\s*(?:weeks|months|years)|every\s+\d+(?:-\d+)?\s*years?)\b/i);
      if (ageMatch) {
        const age = ageMatch[1];
        const restCells = cells.filter((c) => c.toLowerCase() !== age.toLowerCase());
        let recommended = restCells[0] ?? flat.slice(age.length).trim();
        let optional = restCells[1] ?? '';
        if (pendingFragment) {
          recommended = `${pendingFragment} ${recommended}`.trim();
          pendingFragment = '';
        }
        while (i + 1 < rawLines.length) {
          const nextFlat = rawLines[i + 1].replace(/\t/g, ' ').replace(/\s+/g, ' ').trim();
          if (!/^(\d+\s*-\s*\d+\s*(?:weeks|months|years)|every\s+\d+)/i.test(nextFlat) && !SECTION_HEADERS.test(nextFlat)) {
            if (nextFlat.endsWith(',')) {
              pendingFragment = nextFlat;
              i++;
              break;
            }
            optional = optional ? `${optional} ${nextFlat}` : nextFlat;
            i++;
          } else {
            break;
          }
        }
        schedule.push({
          age,
          recommended: recommended.replace(/,\s*$/, ''),
          optional: optional.replace(/,\s*$/, '') || 'None',
        });
        continue;
      } else {
        pendingFragment = pendingFragment ? `${pendingFragment} ${flat}` : flat;
        continue;
      }
    }

    // 4. Key-value pairs in 'info' section
    // Case A: Multiple key: value segments on the same line (e.g., "AGE: 4 years \t PUGHT: 32 IbS (14.5 kg)")
    const colonParts = cells.filter((c) => c.includes(':'));
    if (colonParts.length > 0) {
      for (const part of cells) {
        const idx = part.indexOf(':');
        if (idx !== -1) {
          const k = part.slice(0, idx).trim();
          const v = part.slice(idx + 1).trim();
          if (k && v) addField(k, v);
        }
      }
      continue;
    }

    // Case B: Tab-separated 2-cell key/value (e.g., "Dog's Name \t Chewy")
    if (cells.length === 2 && KNOWN_KEYS.test(cells[0])) {
      let val = cells[1];
      if (/^address$/i.test(cells[0]) && i + 1 < rawLines.length) {
        const nextCells = rawLines[i + 1].split('\t').map((c) => c.trim()).filter(Boolean);
        if (nextCells.length === 1 && !KNOWN_KEYS.test(nextCells[0]) && !SECTION_HEADERS.test(nextCells[0])) {
          val = `${val}, ${nextCells[0]}`;
          i++;
        }
      }
      addField(cells[0], val);
      continue;
    }

    if (flat.length > 2 && !/^[A-Z\s]+:$/.test(flat)) {
      notes.push(flat);
    }
  }

  return { fields, vaccinations, history, schedule, notes };
}

/**
 * Normalizes ANY scanned record — AI-structured (new) or rule-parsed raw OCR (old / AI offline) —
 * into ONE adaptive template model. Core slots are rendered in a fixed order; anything that does
 * not fit a core slot lands in `extraFields` / `customSections` / `otherText`, so no scan ever
 * "breaks" the template and no information is dropped.
 *
 * `fallback` = values the user confirmed on the record itself ({ title, clinicName, vetName, type }).
 */
const ANIMAL_LABEL = /^(?:pet\s*name|name|species|breed|sex|gender|colou?r|age|date\s+of\s+birth|dob|birth\s*date|date\s+of\s+birth\s*\/\s*age|weight|microchip|owner|owner'?s?\s+(?:name|contact)|address|record\s+id)/i;
const HEADER_LABEL = /^(?:clinic|hospital|vet(?:erinarian)?)$/i;

function inferDocType(parsed, fallbackType, rawText) {
  if (parsed.vaccinations.length || fallbackType === 'vaccination') return 'vaccination_card';
  if (/\brx\b|prescri|dosage|tablet|capsule/i.test(rawText) || fallbackType === 'medication') return 'prescription';
  if (/\b(?:cbc|hematology|chemistry|lab(?:oratory)?\s+result|urinalysis)\b/i.test(rawText)) return 'lab_result';
  if (parsed.history.length) return 'health_record';
  return 'other';
}

const UI_JUNK_LINE = /^(?:<\s*share|template\s+to\s+edit|free\s+animal\s+care|animal\s+information|vaccination\s+history|he\s+gut|villali|\d+\s+\d+|mari\s*n\d+.*|.*share\s*[•·]\s*save)$/i;
const CLINIC_HINT = /(?:animal\s+care|veterinary|vet\s+clinic|animal\s+clinic|animal\s+hospital|pet\s+care|pet\s+clinic)/i;

function reflowParagraphs(lines) {
  const cleaned = lines
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 2 && !UI_JUNK_LINE.test(l) && !/^[^\w]{1,3}$/.test(l));

  const paragraphs = [];
  let buf = '';
  for (const line of cleaned) {
    // Short standalone fragment without punctuation? Skip isolated OCR noise < 6 chars.
    if (line.length < 6 && !/[.!?]$/.test(line) && !buf) continue;
    if (!buf) {
      buf = line;
    } else if (/[.!?]$/.test(buf)) {
      paragraphs.push(buf);
      buf = line;
    } else {
      buf = `${buf} ${line}`;
    }
  }
  if (buf) paragraphs.push(buf);
  return paragraphs;
}

export function buildRecordCard(rawText, fallback = {}) {
  const parsed = parseScannedText(rawText);
  const ai = !!parsed.isAiCard;
  const text = typeof rawText === 'string' ? rawText : '';

  let animal = parsed.fields ?? [];
  let extraFields = parsed.extraFields ?? [];
  let clinicName = parsed.clinicName ?? null;
  let vetName = parsed.vetName ?? null;
  let cardTitle = parsed.cardTitle ?? null;
  let description = parsed.description ?? null;
  let otherText = [];

  if (!ai) {
    // Rule-based fields arrive as one flat list — route each into the right template slot.
    animal = [];
    extraFields = [];
    for (const f of parsed.fields) {
      if (HEADER_LABEL.test(f.label)) {
        if (/vet/i.test(f.label)) vetName = vetName ?? f.value;
        else clinicName = clinicName ?? f.value;
      } else if (ANIMAL_LABEL.test(f.label)) {
        animal.push(f);
      } else {
        extraFields.push(f);
      }
    }

    // If no Animal Information was extracted yet, surface the pet name from fallback so the table isn't blank.
    if (animal.length === 0 && fallback.petName) {
      animal.push({ label: 'Pet Name', value: fallback.petName });
    }

    // Smart header & paragraph reflow for messy un-AI'd scans
    const remaining = [];
    for (const line of parsed.notes) {
      const t = line.trim();
      if (!clinicName && CLINIC_HINT.test(t) && t.length < 60) {
        clinicName = t;
        continue;
      }
      if (!cardTitle && /(?:vaccination\s+card|health\s+card|certificate|medical\s+record)/i.test(t) && t.length < 60 && !UI_JUNK_LINE.test(t)) {
        cardTitle = t;
        continue;
      }
      remaining.push(t);
    }

    const paragraphs = reflowParagraphs(remaining);
    if (!description && paragraphs.length > 0 && paragraphs[0].length > 50) {
      description = paragraphs.shift();
    }
    otherText = paragraphs;
  }

  return {
    source: ai ? 'ai' : 'rules',
    docType: ai ? parsed.cardType : inferDocType(parsed, fallback.type, text),
    clinicName: clinicName || fallback.clinicName || null,
    clinicContact: parsed.clinicContact ?? null,
    title: cardTitle || fallback.title || null,
    description,
    vetName: vetName || fallback.vetName || null,
    animal,
    vaccinations: parsed.vaccinations,
    history: parsed.history,
    schedule: parsed.schedule,
    extraFields,
    customSections: parsed.customSections ?? [],
    summary: ai ? parsed.notes : [],
    otherText,
    rawOcrText: parsed.rawOcrText || text,
  };
}

/**
 * Expands a list of MedicalRecord items so that if a scanned record contains a multi-row
 * vaccination table in `raw_text`, each vaccine row is surfaced for the pet's Health Card.
 */
export function expandRecordsForHealthCard(records = []) {
  const rows = [];
  for (const r of records) {
    const parsed = r.raw_text ? parseScannedText(r.raw_text) : null;
    if (parsed && parsed.vaccinations.length > 1) {
      parsed.vaccinations.forEach((v, idx) => {
        rows.push({
          ...r,
          cardKey: `${r.id}-v${idx}`,
          title: v.name,
          date: v.date || r.date,
          next_due_date: v.next_due_date ?? null,
        });
      });
    } else {
      rows.push({ ...r, cardKey: String(r.id) });
    }
  }
  return rows;
}
