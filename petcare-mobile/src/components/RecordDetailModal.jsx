import { useQueryClient } from '@tanstack/react-query';
import { Calendar, CheckCircle2, ExternalLink, FileText, Hospital, Pill, Stethoscope, Syringe, Trash2, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Linking, ScrollView, View } from 'react-native';

import { refreshData } from '../hooks/useApi';
import { errorMessage, petApi } from '../services/api';
import { colors, themedObj } from '../theme';
import { confirmDialog, notify } from '../utils/dialog';
import { formatDate, toDateKey } from '../utils/format';
import BottomSheet from './BottomSheet';
import ScannedDocumentView from './ScannedDocumentView';
import { Card, IconBox, PrimaryButton, StatusPill, T } from './ui';

const TYPE_META = themedObj(() => ({
  vaccination: { label: 'Vaccination', icon: Syringe, bg: colors.powder },
  medication: { label: 'Medication', icon: Pill, bg: colors.blush },
  summary: { label: 'Health Summary', icon: FileText, bg: colors.mint },
  document: { label: 'Medical Document', icon: FileText, bg: colors.peach },
}))

function DetailRow({ icon: Icon, label, value, valueColor = colors.ink }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8 }}>
      <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        <Icon size={16} color={colors.orangeDark} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T w="bold" size={11} color={colors.mute} style={{ letterSpacing: 0.4 }}>
          {label}
        </T>
        <T w="extra" size={14} color={valueColor}>
          {value}
        </T>
      </View>
    </View>
  );
}

export default function RecordDetailModal({ record, petName, onClose }) {
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState(false);

  if (!record) return null;

  const meta = TYPE_META[record.type] ?? TYPE_META.document;
  const TypeIcon = meta.icon;
  const today = toDateKey(new Date());
  const hasDue = !!record.next_due_date;
  const expired = hasDue && record.next_due_date < today;
  const statusLabel = hasDue ? (expired ? `Due date passed: ${formatDate(record.next_due_date)}` : `Next due ${formatDate(record.next_due_date)}`) : 'Recorded';
  const isPdf = record.file_url && /\.pdf(\?|$)/i.test(record.file_url);

  const handleDelete = async () => {
    const ok = await confirmDialog({
      title: 'Delete this record?',
      message: `Remove "${record.title}" from ${petName || 'this pet'}'s medical records?`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await petApi.removeRecord(record.id);
      await refreshData(qc);
      onClose?.();
    } catch (e) {
      notify('Could not delete record', errorMessage(e), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <BottomSheet visible={!!record} onClose={onClose} title="Medical record details">
      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.cream, padding: 14, borderRadius: 18 }}>
          <IconBox bg={meta.bg} size={48} radius={16}>
            <TypeIcon size={22} color={colors.ink} />
          </IconBox>
          <View style={{ flex: 1, gap: 4 }}>
            <T w="black" size={17} color={colors.ink}>
              {record.title}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <T w="bold" size={12} color={colors.mute}>
                {meta.label}
                {petName ? ` · ${petName}` : ''}
              </T>
              <StatusPill label={statusLabel} ok={!expired} />
            </View>
          </View>
        </View>

        <Card style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
          {record.type === 'vaccination' ? <DetailRow icon={Syringe} label="VACCINE NAME / COMBINATION" value={record.vaccine_name || record.title} /> : null}
          <DetailRow icon={Calendar} label="DATE GIVEN / RECORDED" value={formatDate(record.date)} />
          <View style={{ height: 1, backgroundColor: colors.track }} />
          <DetailRow
            icon={expired ? XCircle : CheckCircle2}
            label="NEXT DUE DATE"
            value={hasDue ? formatDate(record.next_due_date) : 'No follow-up due date'}
            valueColor={hasDue ? (expired ? colors.red : colors.sageDark) : colors.mute}
          />
          <View style={{ height: 1, backgroundColor: colors.track }} />
          <DetailRow
            icon={Stethoscope}
            label="ADMINISTERED BY / VETERINARIAN"
            value={record.vet_name || 'Not specified'}
            valueColor={record.vet_name ? colors.ink : colors.mute}
          />
          <View style={{ height: 1, backgroundColor: colors.track }} />
          <DetailRow
            icon={Hospital}
            label="VETERINARY CLINIC / HOSPITAL"
            value={record.clinic_name || 'Not specified'}
            valueColor={record.clinic_name ? colors.ink : colors.mute}
          />
        </Card>

        <ScannedDocumentView
          rawText={record.raw_text}
          fallback={{
            title: record.title,
            type: record.type,
            clinicName: record.clinic_name,
            vetName: record.vet_name,
            petName,
            date: record.date,
            nextDueDate: record.next_due_date,
          }}
        />

        {record.file_url ? (
          <View style={{ gap: 8 }}>
            <T w="extra" size={13} color={colors.mute} style={{ letterSpacing: 0.4 }}>
              SCANNED ATTACHMENT
            </T>
            {!isPdf ? (
              <View style={{ backgroundColor: colors.cream, borderRadius: 18, padding: 8, borderWidth: 1, borderColor: colors.border }}>
                <Image
                  source={{ uri: record.file_url }}
                  style={{ width: '100%', height: 200, borderRadius: 12 }}
                  resizeMode="contain"
                  accessibilityLabel="Scanned medical record attachment"
                />
              </View>
            ) : null}
            <PrimaryButton
              title={isPdf ? 'Open PDF document' : 'View full-size photo'}
              icon={<ExternalLink size={16} color={colors.ink} />}
              color={colors.cream}
              textColor={colors.ink}
              onPress={() => Linking.openURL(record.file_url).catch(() => {})}
            />
          </View>
        ) : null}

        <PrimaryButton
          title="Delete record"
          icon={<Trash2 size={16} color={colors.red} />}
          color={colors.redSoft}
          textColor={colors.red}
          loading={deleting}
          onPress={handleDelete}
        />
      </ScrollView>
    </BottomSheet>
  );
}
