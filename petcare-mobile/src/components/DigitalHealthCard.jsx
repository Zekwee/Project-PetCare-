import { CheckCircle2, FileText, PawPrint, ScanLine, XCircle } from 'lucide-react-native';
import { View } from 'react-native';

import { colors, shadow, speciesLabel } from '../theme';
import { formatDate, toDateKey } from '../utils/format';
import { expandRecordsForHealthCard } from '../utils/ocrFormat';
import { PetPhoto } from './PetCard';
import { PressableScale, PrimaryButton, T } from './ui';

export default function DigitalHealthCard({ pet, ownerName, records = [], onScan, onOpenRecord }) {
  const today = toDateKey(new Date());
  const cardRows = expandRecordsForHealthCard(records);
  const latestWithVet = records.find((r) => r.vet_name);
  const latestWithClinic = records.find((r) => r.clinic_name);
  const cardNumber = `${new Date().getFullYear()}${String(pet.id).padStart(8, '0')}`;
  const petMeta = [pet.breed ?? speciesLabel[pet.species] ?? pet.species, pet.age_label, pet.weight != null ? `${pet.weight} kg` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[{ backgroundColor: colors.white, borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }, shadow()]}>
      <View
        style={{
          backgroundColor: colors.orange,
          paddingHorizontal: 18,
          paddingVertical: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <PawPrint size={18} color={colors.onAccent} fill={colors.onAccent} />
          <T w="black" size={16} color={colors.onAccent}>
            PetCare+
          </T>
        </View>
        <T w="extra" size={12} color={colors.onAccent} style={{ letterSpacing: 0.6 }}>
          eHEALTH &amp; VACCINATION CARD
        </T>
      </View>

      <View style={{ padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <View>
            <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.5 }}>
              PET&apos;S NAME
            </T>
            <T w="black" size={20} color={colors.ink}>
              {pet.name.toUpperCase()}
            </T>
            {petMeta ? (
              <T w="bold" size={12} color={colors.mute}>
                {petMeta}
              </T>
            ) : null}
          </View>
          <View>
            <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.5 }}>
              OWNER&apos;S NAME
            </T>
            <T w="extra" size={14} color={colors.ink}>
              {ownerName || 'Household Caretaker'}
            </T>
          </View>
          <View>
            <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.5 }}>
              DIGITAL RECORD NO.
            </T>
            <T w="bold" size={13} color={colors.ink} style={{ letterSpacing: 0.8 }}>
              {cardNumber}
            </T>
          </View>
        </View>
        <PetPhoto pet={pet} height={96} radius={18} emojiSize={46} style={{ width: 96, borderWidth: 2, borderColor: colors.track }} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 2 }}>
        <View style={{ width: 14, height: 28, borderTopRightRadius: 14, borderBottomRightRadius: 14, backgroundColor: colors.cream, marginLeft: -1 }} />
        <View style={{ flex: 1, borderBottomWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, marginHorizontal: 8 }} />
        <View style={{ width: 14, height: 28, borderTopLeftRadius: 14, borderBottomLeftRadius: 14, backgroundColor: colors.cream, marginRight: -1 }} />
      </View>

      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ backgroundColor: colors.neutral, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 6 }}>
          {cardRows.length === 0 ? (
            <View style={{ paddingVertical: 18, alignItems: 'center', gap: 8 }}>
              <T w="extra" size={14} color={colors.ink}>
                No scanned records yet
              </T>
              <T w="regular" size={13} color={colors.mute} style={{ textAlign: 'center' }}>
                Scan a vaccination card or medical paper and it will automatically populate {pet.name}&apos;s digital health card.
              </T>
              {onScan ? (
                <PrimaryButton
                  title="Scan document"
                  small
                  icon={<ScanLine size={16} color={colors.onAccent} />}
                  onPress={onScan}
                  style={{ marginTop: 4 }}
                />
              ) : null}
            </View>
          ) : (
            cardRows.map((r, i) => {
              const hasDue = !!r.next_due_date;
              const expired = hasDue && r.next_due_date < today;
              const statusLabel = hasDue ? (expired ? 'EXPIRED:' : 'VALID UNTIL:') : 'RECORDED:';
              const statusDate = formatDate(hasDue ? r.next_due_date : r.date);
              const statusColor = expired ? colors.red : colors.sageDark;
              const StatusIcon = expired ? XCircle : CheckCircle2;

              return (
                <PressableScale
                  key={r.cardKey ?? r.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.title}, given ${formatDate(r.date)}, ${statusLabel.replace(':', '').toLowerCase()} ${statusDate}`}
                  onPress={() => onOpenRecord?.(r)}
                  style={{
                    paddingVertical: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: '#E6DECFE8',
                  }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T w="extra" size={15} color={colors.ink}>
                      {r.title}
                    </T>
                    <T w="regular" size={12} color={colors.mute}>
                      Given: {formatDate(r.date)}
                      {r.vet_name ? ` · ${r.vet_name}` : ''}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.4 }}>
                      {statusLabel}
                    </T>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <T w="extra" size={13} color={statusColor}>
                        {statusDate}
                      </T>
                      <StatusIcon size={15} color={statusColor} />
                      {r.file_url ? <FileText size={13} color={colors.orange} style={{ marginLeft: 2 }} /> : null}
                    </View>
                  </View>
                </PressableScale>
              );
            })
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 4, paddingTop: 2 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.4 }}>
              ADMINISTERED BY
            </T>
            <T w="extra" size={13} color={colors.ink} numberOfLines={2}>
              {latestWithVet?.vet_name || 'Licensed Veterinarian'}
            </T>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.4 }}>
              VETERINARY CLINIC
            </T>
            <T w="extra" size={13} color={colors.ink} numberOfLines={2}>
              {latestWithClinic?.clinic_name || 'Verified via Medical Scanner'}
            </T>
          </View>
        </View>
      </View>
    </View>
  );
}
