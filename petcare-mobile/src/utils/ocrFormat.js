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
export function parseScannedText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { fields: [], vaccinations: [], history: [], schedule: [], notes: [] };
  }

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
 * Expands a list of MedicalRecord items so that if a scanned record contains a multi-row
 * vaccination table in `raw_text`, each vaccine row is surfaced for the Digital eHealth Card.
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
