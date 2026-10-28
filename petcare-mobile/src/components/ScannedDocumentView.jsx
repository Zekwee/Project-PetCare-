import { CheckCircle2, FileText, Stethoscope, Syringe, User, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { colors } from '../theme';
import { formatDate, toDateKey } from '../utils/format';
import { parseScannedText } from '../utils/ocrFormat';
import { T } from './ui';

export default function ScannedDocumentView({ rawText }) {
  const [showRaw, setShowRaw] = useState(false);

  if (!rawText) {
    return (
      <View style={{ backgroundColor: colors.cream, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.border }}>
        <T w="regular" size={13} color={colors.mute}>
          No scanned text was recorded for this entry.
        </T>
      </View>
    );
  }

  const parsed = parseScannedText(rawText);
  const hasStructured =
    parsed.fields.length > 0 ||
    parsed.vaccinations.length > 0 ||
    parsed.history.length > 0 ||
    parsed.schedule.length > 0;
  const today = toDateKey(new Date());

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T w="extra" size={13} color={colors.mute} style={{ letterSpacing: 0.4 }}>
          DIGITAL RECORD FROM SCAN
        </T>
        {hasStructured ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowRaw((v) => !v)}
            style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.cream, borderWidth: 1, borderColor: colors.border, opacity: pressed ? 0.6 : 1 })}>
            <T w="bold" size={11} color={colors.orangeDark}>
              {showRaw ? 'Structured view' : 'Raw OCR text'}
            </T>
          </Pressable>
        ) : null}
      </View>

      {showRaw || !hasStructured ? (
        <View style={{ backgroundColor: colors.cream, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.border }}>
          <ScrollView nestedScrollEnabled style={{ maxHeight: 180 }}>
            <T selectable w="regular" size={13} color={colors.ink} style={{ lineHeight: 19 }}>
              {rawText}
            </T>
          </ScrollView>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {parsed.fields.length > 0 ? (
            <View style={{ backgroundColor: colors.cream, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <User size={15} color={colors.orangeDark} />
                <T w="extra" size={12} color={colors.orangeDark} style={{ letterSpacing: 0.4 }}>
                  PATIENT &amp; OWNER DETAILS
                </T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 12 }}>
                {parsed.fields.map((f, idx) => {
                  const wide = f.value.length > 22;
                  return (
                    <View key={`${f.label}-${idx}`} style={{ width: wide ? '100%' : '46%', gap: 2 }}>
                      <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.4 }}>
                        {f.label.toUpperCase()}
                      </T>
                      <T w="extra" size={14} color={colors.ink}>
                        {f.value}
                      </T>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {parsed.vaccinations.length > 0 ? (
            <View style={{ backgroundColor: colors.cream, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <Syringe size={15} color={colors.orangeDark} />
                <T w="extra" size={12} color={colors.orangeDark} style={{ letterSpacing: 0.4 }}>
                  VACCINATIONS ({parsed.vaccinations.length})
                </T>
              </View>
              {parsed.vaccinations.map((v, idx) => {
                const hasDue = !!v.next_due_date;
                const expired = hasDue && v.next_due_date < today;
                const statusColor = expired ? colors.red : colors.sageDark;
                const StatusIcon = expired ? XCircle : CheckCircle2;
                return (
                  <View
                    key={`${v.name}-${idx}`}
                    style={{
                      paddingVertical: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: '#E6DECFE8',
                    }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T w="extra" size={14} color={colors.ink}>
                        {v.name}
                      </T>
                      <T w="regular" size={12} color={colors.mute}>
                        Given: {formatDate(v.date)}
                      </T>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.4 }}>
                        {hasDue ? (expired ? 'EXPIRED:' : 'VALID UNTIL:') : 'RECORDED:'}
                      </T>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <T w="extra" size={12} color={statusColor}>
                          {formatDate(hasDue ? v.next_due_date : v.date)}
                        </T>
                        <StatusIcon size={14} color={statusColor} />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {parsed.history.length > 0 ? (
            <View style={{ backgroundColor: colors.cream, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <Stethoscope size={15} color={colors.orangeDark} />
                <T w="extra" size={12} color={colors.orangeDark} style={{ letterSpacing: 0.4 }}>
                  MEDICAL HISTORY ({parsed.history.length})
                </T>
              </View>
              {parsed.history.map((h, idx) => (
                <View
                  key={`${h.date}-${idx}`}
                  style={{
                    paddingVertical: 10,
                    gap: 4,
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: '#E6DECFE8',
                  }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ backgroundColor: colors.neutral, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                      <T w="extra" size={11} color={colors.ink}>
                        {formatDate(h.date)}
                      </T>
                    </View>
                    {h.vet ? (
                      <T w="bold" size={12} color={colors.orangeDark}>
                        {h.vet}
                      </T>
                    ) : null}
                  </View>
                  <T w="extra" size={14} color={colors.ink} style={{ marginTop: 2 }}>
                    {h.condition}
                  </T>
                </View>
              ))}
            </View>
          ) : null}

          {parsed.schedule.length > 0 ? (
            <View style={{ backgroundColor: colors.cream, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <FileText size={15} color={colors.orangeDark} />
                <T w="extra" size={12} color={colors.orangeDark} style={{ letterSpacing: 0.4 }}>
                  IMMUNIZATION SCHEDULE ({parsed.schedule.length})
                </T>
              </View>
              {parsed.schedule.map((s, idx) => (
                <View
                  key={`${s.age}-${idx}`}
                  style={{
                    paddingVertical: 10,
                    gap: 4,
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: '#E6DECFE8',
                  }}>
                  <View style={{ alignSelf: 'flex-start', backgroundColor: colors.peach, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                    <T w="extra" size={11} color={colors.orangeDark}>
                      {s.age}
                    </T>
                  </View>
                  <T w="extra" size={13} color={colors.ink}>
                    Recommended: <T w="regular" size={13} color={colors.ink}>{s.recommended}</T>
                  </T>
                  {s.optional && s.optional !== 'None' ? (
                    <T w="bold" size={12} color={colors.mute}>
                      Optional: <T w="regular" size={12} color={colors.mute}>{s.optional}</T>
                    </T>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}
