import { CheckCircle2, ChevronDown, ChevronUp, PawPrint, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { colors, themedObj } from '../theme';
import { formatDate, toDateKey } from '../utils/format';
import { buildRecordCard } from '../utils/ocrFormat';
import { T } from './ui';

// One adaptive template for every scanned document (layout inspired by a standard clinic
// vaccination card). Core sections render in a fixed order; any data that doesn't fit a core
// section is shown under "Additional information", so unusual formats never break the layout.
const DOC_META = themedObj(() => ({
  vaccination_card: { kicker: 'Vaccination Card', recordHeading: 'Vaccination Record', accent: colors.sageDark, band: colors.sagePale, leaf: colors.sage },
  health_record: { kicker: 'Health Record', recordHeading: 'Patient Record', accent: colors.sageDark, band: colors.sagePale, leaf: colors.sage },
  prescription: { kicker: 'Prescription', recordHeading: 'Patient Record', accent: colors.orangeDark, band: colors.peach, leaf: colors.orange },
  lab_result: { kicker: 'Laboratory Result', recordHeading: 'Patient Record', accent: colors.orangeDark, band: colors.powder, leaf: colors.blue },
  other: { kicker: 'Medical Document', recordHeading: 'Record Details', accent: colors.orangeDark, band: colors.peach, leaf: colors.orange },
}));

const CELL = { paddingHorizontal: 10, paddingVertical: 8 };

function SectionHeading({ children }) {
  return (
    <T w="black" size={15} color={colors.ink} style={{ marginTop: 6, marginBottom: 8 }}>
      {children}
    </T>
  );
}

/** Two-column bordered table: label | value (the "Animal Information" style block). */
function KeyValueTable({ caption, rows }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: 'hidden' }}>
      {caption ? (
        <View style={{ backgroundColor: colors.neutral, borderBottomWidth: 1, borderBottomColor: colors.border, ...CELL }}>
          <T w="extra" size={12} color={colors.mute}>
            {caption}
          </T>
        </View>
      ) : null}
      {rows.map((r, i) => (
        <View key={`${r.label}-${i}`} style={{ flexDirection: 'row', borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
          <View style={{ width: '42%', borderRightWidth: 1, borderRightColor: colors.border, ...CELL }}>
            <T w="extra" size={12} color={colors.ink}>
              {r.label}:
            </T>
          </View>
          <View style={{ flex: 1, ...CELL }}>
            <T selectable w="regular" size={12} color={colors.ink}>
              {r.value}
            </T>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Generic bordered grid: header row + body rows. `flex` controls column widths. */
function GridTable({ columns, rows, flex }) {
  const widths = flex ?? columns.map(() => 1);
  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', backgroundColor: colors.neutral, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        {columns.map((c, i) => (
          <View key={`h-${i}`} style={{ flex: widths[i], ...CELL, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.border }}>
            <T w="extra" size={11} color={colors.mute}>
              {c}
            </T>
          </View>
        ))}
      </View>
      {rows.map((row, ri) => (
        <View key={`r-${ri}`} style={{ flexDirection: 'row', borderTopWidth: ri === 0 ? 0 : 1, borderTopColor: colors.border }}>
          {columns.map((_, ci) => (
            <View key={`c-${ri}-${ci}`} style={{ flex: widths[ci], ...CELL, borderLeftWidth: ci ? 1 : 0, borderLeftColor: colors.border }}>
              {typeof row[ci] === 'string' || row[ci] == null ? (
                <T selectable w="regular" size={12} color={colors.ink}>
                  {row[ci] || '—'}
                </T>
              ) : (
                row[ci]
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function DueCell({ due, today }) {
  if (!due) {
    return (
      <T w="regular" size={12} color={colors.mute}>
        —
      </T>
    );
  }
  const expired = due < today;
  const tone = expired ? colors.red : colors.sageDark;
  const Icon = expired ? XCircle : CheckCircle2;
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon size={12} color={tone} />
        <T w="extra" size={12} color={tone}>
          {formatDate(due)}
        </T>
      </View>
      <T w="bold" size={10} color={tone}>
        {expired ? 'Overdue' : 'Valid'}
      </T>
    </View>
  );
}

function CustomSection({ section }) {
  const hasTable = section.rows.length > 0;
  const columns = hasTable
    ? section.columns.length
      ? section.columns
      : section.rows[0].map((_, i) => `Column ${i + 1}`)
    : [];
  return (
    <View style={{ gap: 6 }}>
      <T w="extra" size={13} color={colors.ink}>
        {section.title}
      </T>
      {section.text ? (
        <T selectable w="regular" size={12} color={colors.ink} style={{ lineHeight: 18 }}>
          {section.text}
        </T>
      ) : null}
      {section.items.map((item, i) => (
        <T key={`i-${i}`} selectable w="regular" size={12} color={colors.ink} style={{ lineHeight: 18 }}>
          • {item}
        </T>
      ))}
      {hasTable ? <GridTable columns={columns} rows={section.rows.map((r) => columns.map((_, i) => r[i] ?? ''))} /> : null}
    </View>
  );
}

export default function ScannedDocumentView({ rawText, fallback }) {
  const [showRaw, setShowRaw] = useState(false);
  const [showOther, setShowOther] = useState(false);

  if (!rawText) {
    return (
      <View style={{ backgroundColor: colors.cream, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.border }}>
        <T w="regular" size={13} color={colors.mute}>
          No scanned text was recorded for this entry.
        </T>
      </View>
    );
  }

  const card = buildRecordCard(rawText, fallback);
  const meta = DOC_META[card.docType] ?? DOC_META.other;
  const today = toDateKey(new Date());
  const hasCore = card.animal.length || card.vaccinations.length || card.history.length || card.schedule.length;
  const hasExtra = card.extraFields.length || card.customSections.length || card.summary.length;
  const otherLines = showOther ? card.otherText : card.otherText.slice(0, 4);

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T w="extra" size={13} color={colors.mute} style={{ letterSpacing: 0.4 }}>
          DIGITAL RECORD FROM SCAN
        </T>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowRaw((v) => !v)}
          style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.cream, borderWidth: 1, borderColor: colors.border, opacity: pressed ? 0.6 : 1 })}>
          <T w="bold" size={11} color={colors.orangeDark}>
            {showRaw ? 'Show template' : 'Original OCR text'}
          </T>
        </Pressable>
      </View>

      {showRaw ? (
        <View style={{ backgroundColor: colors.cream, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.border }}>
          <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }}>
            <T selectable w="regular" size={13} color={colors.ink} style={{ lineHeight: 19 }}>
              {card.rawOcrText}
            </T>
          </ScrollView>
        </View>
      ) : (
        <View style={{ backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
          {/* Letterhead band — clinic identity on the left, decorative leaves on the right */}
          <View style={{ backgroundColor: meta.band, paddingHorizontal: 16, paddingVertical: 14, minHeight: 74, overflow: 'hidden', justifyContent: 'center' }}>
            <View pointerEvents="none" style={{ position: 'absolute', right: -26, top: -30, width: 110, height: 110, borderRadius: 55, backgroundColor: meta.leaf, opacity: 0.35 }} />
            <View pointerEvents="none" style={{ position: 'absolute', right: 18, top: 26, width: 62, height: 62, borderRadius: 31, backgroundColor: meta.accent, opacity: 0.55 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 70 }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: meta.accent, alignItems: 'center', justifyContent: 'center' }}>
                <PawPrint size={18} color={colors.onAccent} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="extra" size={15} color={meta.accent} numberOfLines={2}>
                  {card.clinicName || 'Veterinary Clinic'}
                </T>
                {card.clinicContact ? (
                  <T w="regular" size={10} color={colors.mute} numberOfLines={2}>
                    {card.clinicContact}
                  </T>
                ) : null}
              </View>
            </View>
          </View>

          <View style={{ padding: 16, gap: 10 }}>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <T w="bold" size={10} color={meta.accent} style={{ letterSpacing: 1 }}>
                {meta.kicker.toUpperCase()}
              </T>
              <T w="black" size={18} color={colors.ink} style={{ textAlign: 'center' }}>
                {card.title || meta.kicker}
              </T>
            </View>

            {card.description ? (
              <T w="regular" size={12} color={colors.mute} style={{ lineHeight: 18, textAlign: 'justify' }}>
                {card.description}
              </T>
            ) : null}

            {card.animal.length ? (
              <View>
                <SectionHeading>{meta.recordHeading}</SectionHeading>
                <KeyValueTable caption="Animal Information" rows={card.animal} />
              </View>
            ) : null}

            {card.vaccinations.length ? (
              <View>
                <SectionHeading>Vaccination History</SectionHeading>
                <GridTable
                  columns={['Vaccine', 'Date given', 'Next due']}
                  flex={[1.4, 1, 1]}
                  rows={card.vaccinations.map((v) => [
                    <View key="n" style={{ gap: 2 }}>
                      <T w="extra" size={12} color={colors.ink}>
                        {v.name}
                      </T>
                      {v.lot_no || v.vet ? (
                        <T w="regular" size={10} color={colors.mute}>
                          {[v.lot_no ? `Lot ${v.lot_no}` : null, v.vet].filter(Boolean).join(' · ')}
                        </T>
                      ) : null}
                    </View>,
                    v.date ? formatDate(v.date) : null,
                    <DueCell key="d" due={v.next_due_date} today={today} />,
                  ])}
                />
              </View>
            ) : null}

            {card.history.length ? (
              <View>
                <SectionHeading>{card.docType === 'prescription' ? 'Medications & Treatment' : 'Medical History'}</SectionHeading>
                <GridTable
                  columns={['Date', 'Condition / Treatment', 'Vet']}
                  flex={[0.9, 1.6, 0.9]}
                  rows={card.history.map((h) => [h.date ? formatDate(h.date) : null, h.condition, h.vet])}
                />
              </View>
            ) : null}

            {card.schedule.length ? (
              <View>
                <SectionHeading>Immunization Schedule</SectionHeading>
                <GridTable
                  columns={['Age', 'Recommended', 'Optional']}
                  flex={[0.8, 1.4, 1]}
                  rows={card.schedule.map((s) => [s.age, s.recommended, s.optional && s.optional !== 'None' ? s.optional : null])}
                />
              </View>
            ) : null}

            {hasExtra ? (
              <View style={{ gap: 10 }}>
                <SectionHeading>Additional Information</SectionHeading>
                {card.extraFields.length ? <KeyValueTable rows={card.extraFields} /> : null}
                {card.customSections.map((s, i) => (
                  <CustomSection key={`${s.title}-${i}`} section={s} />
                ))}
                {card.summary.map((n, i) => (
                  <T key={`s-${i}`} selectable w="regular" size={12} color={colors.ink} style={{ lineHeight: 18 }}>
                    {n}
                  </T>
                ))}
              </View>
            ) : null}

            {card.otherText.length ? (
              <View style={{ gap: 6 }}>
                <SectionHeading>{hasCore ? 'Other Text on the Document' : 'Document Text'}</SectionHeading>
                <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 6, padding: 10, gap: 4 }}>
                  {otherLines.map((line, i) => (
                    <T key={`o-${i}`} selectable w="regular" size={12} color={colors.ink} style={{ lineHeight: 18 }}>
                      {line}
                    </T>
                  ))}
                </View>
                {card.otherText.length > 4 ? (
                  <Pressable accessibilityRole="button" onPress={() => setShowOther((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 }}>
                    {showOther ? <ChevronUp size={14} color={colors.orangeDark} /> : <ChevronDown size={14} color={colors.orangeDark} />}
                    <T w="bold" size={12} color={colors.orangeDark}>
                      {showOther ? 'Show less' : `Show all ${card.otherText.length} lines`}
                    </T>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <T w="regular" size={10} color={colors.mute} style={{ flex: 1 }}>
                {card.vetName ? `Attending veterinarian: ${card.vetName}` : 'Digitized with PetCare+'}
              </T>
              <T w="bold" size={10} color={colors.mute}>
                {card.source === 'ai' ? 'AI-structured' : 'Auto-structured'}
              </T>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
