import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, FileText, Pill, ScanLine, Syringe } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import BottomSheet from '../components/BottomSheet';
import RecordDetailModal from '../components/RecordDetailModal';
import ScannedDocumentView from '../components/ScannedDocumentView';
import { Card, Chip, EmptyState, ErrorState, Field, IconBox, PressableScale, PrimaryButton, ScreenHeader, SectionTitle, T, useReducedMotion } from '../components/ui';
import { refreshData, usePets, useRecords } from '../hooks/useApi';
import { errorMessage, fieldErrors, filePart, isOffline, petApi } from '../services/api';
import { colors } from '../theme';
import { formatDate, toDateKey } from '../utils/format';
import { chooseImageSource, pickImage } from '../utils/pickImage';

const CORNERS = [
  { top: 4, left: 4, borderTopWidth: 4, borderLeftWidth: 4 },
  { top: 4, right: 4, borderTopWidth: 4, borderRightWidth: 4 },
  { bottom: 4, left: 4, borderBottomWidth: 4, borderLeftWidth: 4 },
  { bottom: 4, right: 4, borderBottomWidth: 4, borderRightWidth: 4 },
];

function ScanLine_({ active }) {
  const [y] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!active || reduced) return undefined;
    const loop = Animated.loop(
      Animated.sequence([Animated.timing(y, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(y, { toValue: 0, duration: 900, useNativeDriver: true })]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, y, reduced]);
  if (!active) return null;
  return <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4, backgroundColor: colors.sage, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, 200] }) }] }} />;
}

export default function ScanScreen({ route }) {
  const qc = useQueryClient();
  const pets = usePets();
  const [chosen, setChosen] = useState(null);
  const savedTimer = useRef(null);

  useEffect(() => () => clearTimeout(savedTimer.current), []);
  const [state, setState] = useState('ready');
  const [asset, setAsset] = useState(null);
  const [form, setForm] = useState({ title: '', vaccine_name: '', date: toDateKey(new Date()), next_due_date: '', type: 'document', vet_name: '', clinic_name: '' });
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [rawText, setRawText] = useState(null);
  const [ocrNotice, setOcrNotice] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const routePetId = route.params?.petId;
  const petId = chosen && chosen.param === routePetId ? chosen.id : (routePetId ?? pets.data?.[0]?.id);
  const pet = pets.data?.find((p) => p.id === petId);
  const records = useRecords(pet?.id);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const scan = () =>
    chooseImageSource(async (source) => {
      const picked = await pickImage(source, { allowsEditing: false, quality: 0.5 });
      if (!picked) return;
      setAsset(picked);
      setError(null);
      setErrors({});
      setOcrNotice(null);
      setRawText(null);
      setState('extracting');
      try {
        const body = new FormData();
        body.append('file', await filePart(picked, 'scan.jpg'));
        const { raw_text, suggestions } = await petApi.ocrRecord(pet.id, body);
        setRawText(raw_text ?? null);
        setForm({
          title: suggestions?.title ?? '',
          vaccine_name: suggestions?.vaccine_name ?? '',
          date: suggestions?.date ?? toDateKey(new Date()),
          next_due_date: suggestions?.next_due_date ?? '',
          type: suggestions?.type ?? 'document',
          vet_name: suggestions?.vet_name ?? '',
          clinic_name: suggestions?.clinic_name ?? '',
        });
      } catch (e) {
        setForm({ title: '', vaccine_name: '', date: toDateKey(new Date()), next_due_date: '', type: 'document', vet_name: '', clinic_name: '' });
        setOcrNotice(isOffline(e) ? errorMessage(e) : "Couldn't read the document — fill it in manually.");
      } finally {
        setState('ready');
      }
    }, 'Scan a document');

  const save = async () => {
    setState('scanning');
    setError(null);
    setErrors({});
    try {
      const body = new FormData();
      body.append('title', form.title.trim());
      body.append('type', form.type);
      if (form.type === 'vaccination' && form.vaccine_name.trim()) body.append('vaccine_name', form.vaccine_name.trim());
      body.append('date', form.date.trim());
      if (form.next_due_date.trim()) body.append('next_due_date', form.next_due_date.trim());
      if (form.vet_name.trim()) body.append('vet_name', form.vet_name.trim());
      if (form.clinic_name.trim()) body.append('clinic_name', form.clinic_name.trim());
      if (rawText?.trim()) body.append('raw_text', rawText.trim());
      body.append('file', await filePart(asset, 'scan.jpg'));
      await petApi.createRecord(pet.id, body);
      await refreshData(qc);
      setAsset(null);
      setState('saved');
      clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => setState('ready'), 3000);
    } catch (e) {
      setState('ready');
      setErrors(fieldErrors(e));
      setError(errorMessage(e));
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 190 }}>
        <ScreenHeader title="Record Scanner" subtitle="Keep every record in one place" />
        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          {pets.isError ? <ErrorState message={errorMessage(pets.error)} onRetry={pets.refetch} /> : null}
          {pets.data?.length === 0 ? <EmptyState title="Add a pet first" message="Records are filed under each pet." /> : null}
          {pet ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {pets.data.map((p) => (
                  <Chip key={p.id} label={p.name} on={p.id === pet.id} onPress={() => setChosen({ id: p.id, param: routePetId })} />
                ))}
              </ScrollView>
              <View style={{ borderRadius: 24, padding: 20, alignItems: 'center', backgroundColor: colors.neutral, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.orange }}>
                <View style={{ width: 176, height: 208, backgroundColor: colors.white, borderRadius: 12, padding: 12, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}>
                  {asset ? (
                    <Image source={{ uri: asset.uri }} style={{ width: '100%', height: '100%', borderRadius: 8 }} resizeMode="cover" accessibilityLabel="Scanned document preview" />
                  ) : (
                    <View style={{ alignItems: 'center', gap: 6 }}>
                      <T size={40}>{state === 'saved' ? '✅' : '📄'}</T>
                      <T w="extra" size={14}>
                        {`${pet.name}'s record`}
                      </T>
                    </View>
                  )}
                  <ScanLine_ active={state === 'scanning' || state === 'extracting'} />
                  {CORNERS.map((c, i) => (
                    <View key={i} style={[{ position: 'absolute', width: 22, height: 22, borderColor: colors.orange, borderRadius: 4 }, c]} />
                  ))}
                </View>
                <T w="regular" size={14} color={colors.mute} style={{ marginTop: 12, textAlign: 'center' }}>
                  {state === 'extracting'
                    ? 'Reading the document — hang on...'
                    : `Capture vaccination cards and health papers. PetCare+ files them under ${pet.name}.`}
                </T>
                <PrimaryButton
                  title={state === 'saved' ? `Saved to ${pet.name}` : state === 'extracting' ? 'Reading document...' : state === 'scanning' ? 'Saving...' : 'Scan Document'}
                  icon={state === 'saved' ? <Check size={18} color={colors.onAccent} /> : <ScanLine size={18} color={colors.onAccent} />}
                  color={state === 'saved' ? colors.sageDark : colors.orangeDark}
                  loading={state === 'scanning' || state === 'extracting'}
                  onPress={scan}
                  style={{ marginTop: 12 }}
                />
              </View>

              <SectionTitle>{`${pet.name}'s records`}</SectionTitle>
              {records.isError ? <ErrorState message={errorMessage(records.error)} onRetry={records.refetch} /> : null}
              {records.data?.length === 0 ? <EmptyState icon={<FileText size={34} color={colors.orangeDark} strokeWidth={1.8} />} title="No records yet" message="Your first scan will show up here." /> : null}
              {records.data?.length ? (
                <Card>
                  {records.data.map((r, i) => (
                    <PressableScale
                      key={r.id}
                      accessibilityRole="button"
                      onPress={() => setSelectedRecord(r)}
                      style={{ padding: 12, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.track }}>
                      <IconBox bg={colors.powder} size={40}>
                        {r.type === 'medication' ? <Pill size={19} color={colors.ink} /> : r.type === 'vaccination' ? <Syringe size={19} color={colors.ink} /> : <FileText size={19} color={colors.ink} />}
                      </IconBox>
                      <View style={{ flex: 1 }}>
                        <T w="extra" size={15}>
                          {r.title}
                        </T>
                        <T w="regular" size={13} color={colors.mute}>
                          {formatDate(r.date)}
                          {r.vet_name ? ` · ${r.vet_name}` : ''}
                        </T>
                      </View>
                      <ChevronRight size={18} color={colors.mute} />
                    </PressableScale>
                  ))}
                </Card>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      <BottomSheet visible={!!asset && state !== 'saved' && state !== 'extracting'} onClose={() => state !== 'scanning' && setAsset(null)} title="Save this scan">
        {asset ? <Image source={{ uri: asset.uri }} style={{ height: 140, borderRadius: 16, marginBottom: 16 }} resizeMode="cover" /> : null}
        {ocrNotice ? (
          <T w="bold" size={13} color={colors.mute} style={{ marginBottom: 12 }}>
            {ocrNotice}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          {['document', 'vaccination', 'medication'].map((t) => (
            <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} on={form.type === t} onPress={() => set('type')(t)} />
          ))}
        </View>
        <Field label="Title" value={form.title} onChangeText={set('title')} placeholder="e.g. Rabies vaccination card" maxLength={150} error={errors.title?.[0]} />
        {form.type === 'vaccination' ? (
          <>
            <Field label="Vaccine name / combination" value={form.vaccine_name} onChangeText={set('vaccine_name')} placeholder="Copy the vaccine label from the clinic record" maxLength={150} error={errors.vaccine_name?.[0]}>
              <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 8 }}>
                {['3-in-1', '4-in-1', 'Rabies'].map((name) => <Chip key={name} label={name} on={form.vaccine_name === name} onPress={() => set('vaccine_name')(name)} />)}
              </ScrollView>
            </Field>
            <T size={12} color={colors.mute} style={{ marginBottom: 12 }}>Use the exact name on the vaccine card. Your veterinarian determines the next dose date.</T>
          </>
        ) : null}
        <Field label="Date (YYYY-MM-DD)" value={form.date} onChangeText={set('date')} keyboardType="numbers-and-punctuation" error={errors.date?.[0]} />
        <Field label="Next due date (optional)" value={form.next_due_date} onChangeText={set('next_due_date')} placeholder="2027-03-12" keyboardType="numbers-and-punctuation" error={errors.next_due_date?.[0]} />
        {form.type === 'vaccination' ? <T size={12} color={colors.mute} style={{ marginBottom: 12 }}>With vaccination reminders enabled, a reminder starts one week before this date.</T> : null}
        <Field label="Administered by / Vet (optional)" value={form.vet_name} onChangeText={set('vet_name')} placeholder="e.g. Dr. Maria Santos" maxLength={150} error={errors.vet_name?.[0]} />
        <Field label="Veterinary clinic (optional)" value={form.clinic_name} onChangeText={set('clinic_name')} placeholder="e.g. Greenfield Animal Hospital" maxLength={150} error={errors.clinic_name?.[0]} />
        {rawText ? (
          <View style={{ marginBottom: 14 }}>
            <ScannedDocumentView rawText={rawText} />
          </View>
        ) : null}
        {error && !Object.keys(errors).length ? (
          <T w="bold" size={13} color={colors.red} style={{ marginBottom: 8 }}>
            {error}
          </T>
        ) : null}
        {errors.file?.[0] ? (
          <T w="bold" size={13} color={colors.red} style={{ marginBottom: 8 }}>
            {errors.file[0]}
          </T>
        ) : null}
        <PrimaryButton title={`Save to ${pet?.name ?? 'pet'}`} loading={state === 'scanning'} disabled={!form.title.trim() || !form.date.trim()} onPress={save} />
      </BottomSheet>

      <RecordDetailModal record={selectedRecord} petName={pet?.name} onClose={() => setSelectedRecord(null)} />
    </SafeAreaView>
  );
}
