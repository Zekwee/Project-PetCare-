import { useQueryClient } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Cake,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Clock,
  FileDown,
  FileText,
  Pencil,
  Pill,
  Scale,
  Sparkles,
  Sprout,
  Syringe,
  Trash2,
  Utensils,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import AddPetSheet from '../components/AddPetSheet';
import AddTaskSheet from '../components/AddTaskSheet';
import DigitalHealthCard from '../components/DigitalHealthCard';
import PetPassportSheet from '../components/PetPassportSheet';
import HealthInfoSheet from '../components/HealthInfoSheet';
import MorphingPills from '../components/MorphingPills';
import { PetPhoto } from '../components/PetCard';
import RecordDetailModal from '../components/RecordDetailModal';
import TaskItem, { taskIcons } from '../components/TaskItem';
import {
  Card,
  EmptyState,
  ErrorState,
  FadeIn,
  IconBox,
  PressableScale,
  PrimaryButton,
  SectionTitle,
  Skeleton,
  StatusPill,
  T,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { refreshData, useCompleteTask, usePet, useRecentCare, useRecords, useTasks, useUpcomingCare } from '../hooks/useApi';
import { errorMessage, filePart, petApi, downloadPetRecordsPdf } from '../services/api';
import { colors, radius, speciesLabel, taskTypes, themedStyles, themedObj } from '../theme';
import { confirmDialog, notify } from '../utils/dialog';
import { dayRange, formatDate, formatShortDate, formatTime, lastFedText } from '../utils/format';
import { chooseImageSource, optimizePhoto, pickImage } from '../utils/pickImage';

const TABS = ['Overview', 'Health', 'Records', 'Routine', 'Gallery'];

const REC_STYLE = themedObj(() => ({
  medication: { icon: Pill, bg: colors.blush },
  vaccination: { icon: Syringe, bg: colors.powder },
  nutrition: { icon: Utensils, bg: colors.peach },
  wellness: { icon: Sparkles, bg: colors.mint },
  profile: { icon: FileText, bg: colors.yellow },
}));

const REC_LEVEL = {
  warning: { label: 'Needs attention', ok: false },
  info: { label: 'Health check', ok: false },
  tip: { label: 'Smart tip', ok: true },
};

function RecommendationCard({ item, onAction }) {
  const meta = REC_STYLE[item.category] ?? REC_STYLE.wellness;
  const Icon = meta.icon;
  const pill = REC_LEVEL[item.level] ?? REC_LEVEL.tip;
  return (
    <Card style={{ padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <IconBox bg={meta.bg} size={42}>
          <Icon size={20} color={colors.ink} />
        </IconBox>
        <View style={{ flex: 1, gap: 4 }}>
          <T w="extra" size={15}>
            {item.title}
          </T>
          <StatusPill label={pill.label} ok={pill.ok} />
        </View>
      </View>
      <T w="regular" size={13} color={colors.mute} style={{ lineHeight: 19 }}>
        {item.message}
      </T>
      {item.action ? (
        <View style={{ alignItems: 'flex-start', marginTop: 2 }}>
          <PrimaryButton title={item.action.label} small onPress={() => onAction(item.action)} />
        </View>
      ) : null}
    </Card>
  );
}

function StatBox({ icon: Icon, iconColor = colors.orangeDark, value, label, onPress }) {
  const content = (
    <View style={styles.statBox}>
      <View style={styles.statIconWrap}>
        <Icon size={17} color={iconColor} strokeWidth={2.4} />
      </View>
      <T w="black" size={16} numberOfLines={1} style={{ marginTop: 4 }}>
        {value}
      </T>
      <T w="regular" size={12} color={colors.mute} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
  if (!onPress) return <View style={{ flex: 1 }}>{content}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={{ flex: 1 }}>
      {content}
    </PressableScale>
  );
}

const Row = ({ icon: Icon, bg, ink, title, sub, right, onPress }) => (
  <PressableScale
    accessibilityRole={onPress ? 'button' : undefined}
    disabled={!onPress}
    onPress={onPress}
    style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
    <IconBox bg={bg} size={42}>
      <Icon size={20} color={ink ?? colors.ink} />
    </IconBox>
    <View style={{ flex: 1 }}>
      <T w="extra" size={15}>
        {title}
      </T>
      {sub ? (
        <T w="regular" size={13} color={colors.mute}>
          {sub}
        </T>
      ) : null}
    </View>
    {right}
  </PressableScale>
);

export default function PetDetailScreen({ route, navigation }) {
  const { petId } = route.params;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const qc = useQueryClient();
  const pet = usePet(petId);
  const records = useRecords(petId);
  const upcomingCare = useUpcomingCare({ pet_id: petId, per_page: 3 });
  const recentCare = useRecentCare({ pet_id: petId, per_page: 5 });
  const complete = useCompleteTask();
  const [tab, setTab] = useState('Overview');
  const tasks = useTasks({ pet_id: petId, ...dayRange(new Date()) }, { enabled: tab === 'Routine' });
  const [editOpen, setEditOpen] = useState(false);
  const [passportOpen, setPassportOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [taskPreset, setTaskPreset] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [feeding, setFeeding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [gallery, setGallery] = useState([]);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [deletingPhotoId, setDeletingPhotoId] = useState(null);
  const [viewer, setViewer] = useState(null);
  const chime = useAudioPlayer(require('../../assets/sounds/mark-done.wav'));

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);

  useEffect(() => {
    petApi.photos(petId).then(setGallery).catch((e) => notify('Could not load gallery', errorMessage(e), 'error'));
  }, [petId]);

  const refetchAll = () =>
    Promise.all([
      pet.refetch(),
      records.refetch(),
      upcomingCare.refetch(),
      recentCare.refetch(),
      tab === 'Routine' ? tasks.refetch() : null,
    ]);
  const openCare = (params) => navigation.navigate('Care', { petId, ...params });
  const p = pet.data;
  const recommendations = p?.recommendations ?? [];

  const handleRecommendationAction = (action) => {
    if (!action) return;
    if (action.type === 'schedule_task') {
      setTaskPreset({ type: action.task_type ?? 'feeding', title: action.task_title ?? '' });
    } else if (action.type === 'scan_record') {
      navigation.navigate('Tabs', { screen: 'Scan', params: { petId } });
    } else if (action.type === 'edit_pet') {
      setEditOpen(true);
    } else if (action.type === 'ask_paw') {
      // Prefill the composer only — the user reviews and sends explicitly.
      navigation.navigate('Tabs', { screen: 'Paw AI', params: { prefill: action.prompt } });
    }
  };

  const exportPdf = async () => {
    if (exporting || !p) return;
    setExporting(true);
    try {
      const url = await downloadPetRecordsPdf(petId);
      await Linking.openURL(url);
    } catch (e) {
      notify('Export failed', errorMessage(e, "Couldn't export the PDF right now."), 'error');
    } finally {
      setExporting(false);
    }
  };

  const addGalleryPhoto = () =>
    chooseImageSource(async (source) => {
      const picked = await pickImage(source, source === 'library' ? { allowsMultipleSelection: true, selectionLimit: 9 } : {});
      const assets = Array.isArray(picked) ? picked : picked ? [picked] : [];
      if (!assets.length) return;
      setGalleryBusy(true);
      try {
        const added = await Promise.all(
          assets.map(async (asset) => {
            const body = new FormData();
            body.append('photo', await filePart(await optimizePhoto(asset), 'pet.jpg'));
            return petApi.uploadPhoto(petId, body);
          }),
        );
        setGallery((g) => [...added.reverse(), ...g]);
      } catch (e) {
        notify('Could not add photo', errorMessage(e), 'error');
      } finally {
        setGalleryBusy(false);
      }
    }, 'Gallery photo');

  const removeGalleryPhoto = async (photo) => {
    if (deletingPhotoId) return false;
    const ok = await confirmDialog({ title: 'Delete this photo?', message: 'This cannot be undone.', confirmText: 'Delete', cancelText: 'Keep', destructive: true });
    if (!ok) return false;
    setDeletingPhotoId(photo.id);
    try {
      await petApi.deletePhoto(photo.id);
      setGallery((g) => g.filter((x) => x.id !== photo.id));
      return true;
    } catch (e) {
      notify('Could not delete photo', errorMessage(e), 'error');
      return false;
    } finally {
      setDeletingPhotoId(null);
    }
  };

  const feed = async (force = false) => {
    setFeeding(true);
    try {
      await petApi.feed(petId, force);
      try {
        chime.pause();
        chime.seekTo(0)?.catch(() => {});
        chime.play();
      } catch {
        // sound is best-effort
      }
      await refreshData(qc);
      notify(`${p.name} fed!`, 'Feeding logged successfully.', 'success');
    } catch (e) {
      if (e.response?.status === 409 && e.response.data?.code === 'already_fed') {
        const last = e.response.data.last_feeding;
        const again = await confirmDialog({
          title: `${p.name} was already fed`,
          message: `${last.fed_by?.name ?? 'Someone'} fed ${p.name} at ${formatTime(last.fed_at)}. Feed again anyway?`,
          confirmText: 'Feed anyway',
          cancelText: 'No, thanks',
        });
        if (again) await feed(true);
      } else {
        notify('Could not log feeding', errorMessage(e), 'error');
      }
    } finally {
      setFeeding(false);
    }
  };

  const changePhoto = () => {
    if (photoBusy) return;
    chooseImageSource(async (source) => {
      const asset = await pickImage(source, { allowsEditing: true, aspect: [1, 1] });
      if (!asset) return;
      setPhotoBusy(true);
      try {
        const body = new FormData();
        body.append('photo', await filePart(await optimizePhoto(asset), 'pet.jpg'));
        await petApi.update(petId, body);
        await refreshData(qc);
      } catch (e) {
        notify('Could not update photo', errorMessage(e), 'error');
      } finally {
        setPhotoBusy(false);
      }
    }, 'Pet photo');
  };

  if (pet.isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream, padding: 20, gap: 16 }}>
        <Skeleton height={44} width={44} radius={22} />
        <Skeleton height={220} radius={28} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Skeleton height={86} width="31%" radius={20} />
          <Skeleton height={86} width="31%" radius={20} />
          <Skeleton height={86} width="31%" radius={20} />
        </View>
        <Skeleton height={120} radius={24} />
      </SafeAreaView>
    );
  }
  if (pet.isError) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
        <ErrorState message={errorMessage(pet.error)} onRetry={pet.refetch} />
        <PrimaryButton title="Go back" small color={colors.mute} onPress={() => navigation.goBack()} style={{ alignSelf: 'center' }} />
      </SafeAreaView>
    );
  }

  const pending = upcomingCare.items;
  const upcomingRecords = upcomingCare.records;
  const recent = recentCare.items.map((i) => ({
    key: i.key,
    icon: i.kind === 'feeding' ? Utensils : Check,
    text: `${i.kind === 'feeding' ? 'Fed' : i.title} · ${formatShortDate(i.at)}, ${formatTime(i.at)}${i.by?.name ? ` by ${i.by.name}` : ''}`,
  }));
  const photos = (records.data ?? []).filter((r) => r.file_url && !/\.pdf/i.test(r.file_url));
  const recordCount = records.data?.length ?? 0;
  const speciesGroup = speciesLabel[p.species] ? speciesLabel[p.species].replace(/s$/, '') : 'Pet';
  const subtitle = [p.breed || speciesGroup].filter(Boolean).join(' · ');
  const fedLabel = p.last_fed?.at ? formatTime(p.last_fed.at) : 'Not yet';

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={pet.isRefetching} onRefresh={refetchAll} tintColor={colors.onAccent} colors={[colors.orange]} />}>
        {/* Full-bleed cover photo hero — same treatment as the Profile cover */}
        <View style={[styles.coverHero, { height: insets.top + 250 }]}>
          <PetPhoto pet={p} height="100%" radius={0} emojiSize={110} style={{ width: '100%', height: '100%' }} />
          {/* Scrims keep the controls & badge readable over any photo */}
          <LinearGradient
            colors={['rgba(20,12,6,0.42)', 'rgba(20,12,6,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[StyleSheet.absoluteFill, { height: 116 }]}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['rgba(20,12,6,0)', 'rgba(20,12,6,0.4)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.coverScrimBottom}
            pointerEvents="none"
          />

          <View style={[styles.topBar, { top: insets.top + 12 }]}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => navigation.goBack()}
              style={styles.circleBtn}>
              <ArrowLeft size={20} color={colors.onAccent} />
            </PressableScale>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Change pet photo"
                disabled={photoBusy}
                onPress={changePhoto}
                style={styles.circleBtn}>
                <Camera size={19} color={colors.onAccent} />
              </PressableScale>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`Edit ${p.name}`}
                onPress={() => setEditOpen(true)}
                style={styles.circleBtn}>
                <Pencil size={18} color={colors.onAccent} />
              </PressableScale>
            </View>
          </View>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Change ${p.name}'s photo`}
            disabled={photoBusy}
            onPress={changePhoto}
            style={{ position: 'absolute', left: 20, bottom: 16 }}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: p.status.ok ? colors.sageDark : colors.orangeDark },
              ]}>
              <Sparkles size={12} color={colors.onAccent} />
              <T w="extra" size={11} color={colors.onAccent} style={{ letterSpacing: 0.6, textTransform: 'uppercase' }}>
                {p.status.label}
              </T>
            </View>
          </PressableScale>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 20 }}>
          {/* Title + Subtitle + Right stat */}
          <View style={styles.titleRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <T w="black" size={28} numberOfLines={1}>
                {p.name}
              </T>
              <T w="regular" size={14} color={colors.mute} numberOfLines={1}>
                {subtitle}
              </T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T w="bold" size={12} color={colors.mute}>
                Last fed
              </T>
              <T w="black" size={20} color={colors.orangeDark}>
                {fedLabel}
              </T>
            </View>
          </View>

          {/* 3 Clean Stat Boxes */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <StatBox icon={Cake} iconColor={colors.gold} value={p.age_label || '—'} label="Age" onPress={() => setEditOpen(true)} />
            <StatBox
              icon={Scale}
              iconColor={colors.orangeDark}
              value={p.weight != null ? `${p.weight} kg` : '—'}
              label="Weight"
              onPress={() => setEditOpen(true)}
            />
            <StatBox
              icon={FileText}
              iconColor={colors.sageDark}
              value={`${recordCount}`}
              label={recordCount === 1 ? 'Record' : 'Records'}
              onPress={() => setTab('Records')}
            />
          </View>

          {/* Pill Category Selector */}
          <View style={{ gap: 8 }}>
            <T w="extra" size={11} color={colors.mute} style={{ letterSpacing: 0.9 }}>
              SECTION
            </T>
            <MorphingPills options={TABS} value={tab} onChange={setTab} />
          </View>

          {tab === 'Overview' ? (
            <FadeIn>
            <View style={{ gap: 18 }}>
              {/* Primary Feeding Action Bar */}
              <View style={styles.feedBar}>
                <View style={styles.feedMeta}>
                  <Clock size={16} color={colors.orangeDark} />
                  <T w="bold" size={13} color={colors.ink} numberOfLines={1} style={{ flex: 1 }}>
                    {lastFedText(p)}
                  </T>
                </View>
                <PrimaryButton
                  title={`Feed ${p.name}`}
                  icon={<Utensils size={17} color={colors.onAccent} />}
                  loading={feeding}
                  onPress={() => feed(false)}
                  style={{ flex: 1 }}
                />
              </View>

              {recommendations.length > 0 ? (
                <View style={{ gap: 10 }}>
                  <SectionTitle
                    right={
                      recommendations.length > 2 ? (
                        <PrimaryButton
                          title={`All (${recommendations.length})`}
                          small
                          color={colors.white}
                          textColor={colors.ink}
                          onPress={() => setTab('Health')}
                        />
                      ) : null
                    }>
                    Smart care tips
                  </SectionTitle>
                  {recommendations.slice(0, 2).map((rec) => (
                    <RecommendationCard key={rec.key} item={rec} onAction={handleRecommendationAction} />
                  ))}
                </View>
              ) : null}

              <View>
                <SectionTitle
                  right={<PrimaryButton title="See all" small color={colors.white} textColor={colors.ink} onPress={() => openCare({ tab: 'upcoming' })} />}>
                  Upcoming care
                </SectionTitle>
                {upcomingCare.isLoading ? <Skeleton height={64} /> : null}
                {upcomingCare.isError && !pending.length ? <ErrorState message={errorMessage(upcomingCare.error)} onRetry={upcomingCare.refetch} /> : null}
                {upcomingCare.isSuccess && pending.length + upcomingRecords.length === 0 ? (
                  <EmptyState icon={<Sprout size={34} color={colors.orangeDark} strokeWidth={1.8} />} title="Nothing coming up" message="Add a task in Schedule or a record with a next due date." />
                ) : null}
                {pending.length + upcomingRecords.length > 0 ? (
                  <Card>
                    {pending.map((t) => (
                      <Row
                        key={`t${t.id}`}
                        icon={taskIcons[t.type] ?? Utensils}
                        bg={taskTypes[t.type]?.bg ?? colors.peach}
                        ink={taskTypes[t.type]?.ink}
                        title={t.title}
                        sub={t.assignee ? `Assigned to ${t.assignee.name}` : t.group === 'overdue' ? 'Overdue' : 'Care task'}
                        onPress={() => navigation.navigate('Tabs', { screen: 'Schedule', params: { date: t.due_at } })}
                        right={
                          <T w="extra" size={14} color={t.group === 'overdue' ? colors.pill.warnFg : colors.ink}>
                            {formatShortDate(t.due_at)}, {formatTime(t.due_at)}
                          </T>
                        }
                      />
                    ))}
                    {upcomingRecords.slice(0, 3).map((r) => (
                      <Row
                        key={`r${r.id}`}
                        icon={Syringe}
                        bg={colors.powder}
                        title={r.title}
                        sub="Recorded care"
                        right={<T w="extra" size={14}>{formatShortDate(r.next_due_date)}</T>}
                      />
                    ))}
                  </Card>
                ) : null}
              </View>

              <View>
                <SectionTitle
                  right={<PrimaryButton title="Health card" small color={colors.white} textColor={colors.ink} onPress={() => setTab('Records')} />}>
                  Medical records
                </SectionTitle>
                <Card style={{ padding: 16, gap: 8 }}>
                  {(records.data ?? []).slice(0, 4).map((r) => (
                    <Pressable
                      key={r.id}
                      accessibilityRole="button"
                      onPress={() => setSelectedRecord(r)}
                      style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}>
                      <T w="regular" size={14} color={colors.mute} numberOfLines={1} style={{ flex: 1, marginRight: 8 }}>
                        {r.title}
                      </T>
                      <T w="extra" size={14}>
                        {formatDate(r.date)}
                      </T>
                    </Pressable>
                  ))}
                  {!records.data?.length ? (
                    <T w="regular" size={14} color={colors.mute}>
                      No records yet. Scan a document to start.
                    </T>
                  ) : null}
                </Card>
              </View>

              <View>
                <SectionTitle>Recent activity</SectionTitle>
                {recentCare.isLoading ? <Skeleton height={64} /> : null}
                {recentCare.isError && !recent.length ? <ErrorState message={errorMessage(recentCare.error)} onRetry={recentCare.refetch} /> : null}
                {recentCare.isSuccess ? (
                  <Card>
                    {recent.length ? (
                      recent.map((a) => <Row key={a.key} icon={a.icon} bg={colors.track} title={a.text} onPress={() => openCare({ tab: 'recent' })} />)
                    ) : (
                      <Row icon={Utensils} bg={colors.track} title="No activity yet" />
                    )}
                  </Card>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <PrimaryButton title="Feeding log" small color={colors.white} textColor={colors.ink} onPress={() => openCare({ tab: 'recent', filter: 'feedings' })} />
                  <PrimaryButton title="All activity" small color={colors.white} textColor={colors.ink} onPress={() => openCare({ tab: 'recent' })} />
                </View>
              </View>
            </View>
            </FadeIn>
          ) : null}

          {tab === 'Health' ? (
            <FadeIn>
            <View>
              {recommendations.length > 0 ? (
                <View style={{ gap: 10, marginBottom: 20 }}>
                  <SectionTitle>Smart healthcare recommendations</SectionTitle>
                  {recommendations.map((rec) => (
                    <RecommendationCard key={rec.key} item={rec} onAction={handleRecommendationAction} />
                  ))}
                </View>
              ) : null}
              <SectionTitle right={<PrimaryButton title="Edit" small onPress={() => setHealthOpen(true)} />}>Health info</SectionTitle>
              <Card style={{ padding: 16, gap: 10, marginBottom: 20 }}>
                {[
                  ['Allergies', p.allergies],
                  ['Current medications', p.medications],
                  ['Medical conditions', p.conditions],
                ].map(([label, value]) => (
                  <View key={label}>
                    <T w="extra" size={13} color={colors.mute}>
                      {label}
                    </T>
                    <T w="bold" size={15} style={{ marginTop: 2 }}>
                      {value || 'None recorded'}
                    </T>
                  </View>
                ))}
              </Card>
              <SectionTitle right={<PrimaryButton title="Scan" small onPress={() => navigation.navigate('Tabs', { screen: 'Scan', params: { petId } })} />}>
                Health records
              </SectionTitle>
              {records.isError ? <ErrorState message={errorMessage(records.error)} onRetry={records.refetch} /> : null}
              {records.data?.length === 0 ? <EmptyState icon={<FileText size={34} color={colors.orangeDark} strokeWidth={1.8} />} title="No records yet" message="Scan a vaccination card or add a note." /> : null}
              {records.data?.length ? (
                <Card>
                  {records.data.map((r) => (
                    <Row
                      key={r.id}
                      icon={r.type === 'medication' ? Pill : r.type === 'vaccination' ? Syringe : FileText}
                      bg={colors.powder}
                      title={r.title}
                      sub={`${formatDate(r.date)}${r.next_due_date ? ` · next ${formatDate(r.next_due_date)}` : ''}`}
                      onPress={() => setSelectedRecord(r)}
                      right={<ChevronRight size={18} color={colors.mute} />}
                    />
                  ))}
                </Card>
              ) : null}
            </View>
            </FadeIn>
          ) : null}

          {tab === 'Records' ? (
            <FadeIn>
            <View style={{ gap: 16 }}>
              <SectionTitle
                right={
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <PrimaryButton
                      title="Export"
                      small
                      color={colors.white}
                      textColor={colors.ink}
                      icon={<FileDown size={14} color={colors.ink} />}
                      loading={exporting}
                      onPress={exportPdf}
                    />
                    <PrimaryButton title="Scan" small onPress={() => navigation.navigate('Tabs', { screen: 'Scan', params: { petId } })} />
                  </View>
                }>
                Health Card
              </SectionTitle>
              {records.isError ? <ErrorState message={errorMessage(records.error)} onRetry={records.refetch} /> : null}
              <DigitalHealthCard
                pet={p}
                ownerName={user?.name}
                records={records.data ?? []}
                onScan={() => navigation.navigate('Tabs', { screen: 'Scan', params: { petId } })}
                onOpenRecord={(r) => setSelectedRecord(r)}
              />
              <PrimaryButton title="Open pet passport" onPress={() => setPassportOpen(true)} />
              {records.data?.length ? (
                <View>
                  <SectionTitle>Scanned records ({records.data.length})</SectionTitle>
                  <Card>
                    {records.data.map((r) => (
                      <Row
                        key={r.id}
                        icon={r.type === 'medication' ? Pill : r.type === 'vaccination' ? Syringe : FileText}
                        bg={colors.powder}
                        title={r.title}
                        sub={`${formatDate(r.date)}${r.next_due_date ? ` · next ${formatDate(r.next_due_date)}` : ''}${r.clinic_name ? ` · ${r.clinic_name}` : ''}`}
                        onPress={() => setSelectedRecord(r)}
                        right={<ChevronRight size={18} color={colors.mute} />}
                      />
                    ))}
                  </Card>
                </View>
              ) : null}
            </View>
            </FadeIn>
          ) : null}

          {tab === 'Routine' ? (
            <FadeIn>
            <View>
              <SectionTitle>Today&apos;s routine</SectionTitle>
              {tasks.isLoading ? <Skeleton height={64} /> : null}
              {tasks.data?.length === 0 ? (
                <EmptyState icon={<CalendarDays size={34} color={colors.orangeDark} strokeWidth={1.8} />} title="No tasks today" message="Add feeding, water or care tasks from the Schedule tab." />
              ) : null}
              {tasks.data?.map((t, i) => (
                <TaskItem
                  key={t.id}
                  task={t}
                  next={!t.completed_at && tasks.data.findIndex((x) => !x.completed_at) === i}
                  busy={complete.isPending && complete.variables === t.id}
                  onComplete={(task) => complete.mutate(task.id)}
                />
              ))}
            </View>
            </FadeIn>
          ) : null}

          {tab === 'Gallery' ? (
            <FadeIn>
            <View style={{ gap: 12 }}>
              <SectionTitle
                right={
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <PrimaryButton title="Add photo" small color={colors.white} textColor={colors.ink} loading={galleryBusy} onPress={addGalleryPhoto} />
                    <PrimaryButton title="Change photo" small loading={photoBusy} onPress={changePhoto} />
                  </View>
                }>
                Gallery
              </SectionTitle>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <PetPhoto pet={p} height={110} radius={16} emojiSize={36} style={{ width: '31.5%' }} />
                {gallery.map((g) => (
                  <View key={g.id} style={{ width: '31.5%' }}>
                    <Pressable onPress={() => setViewer(g)} accessibilityLabel="View gallery photo" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                      <Image source={{ uri: g.thumb_url ?? g.url }} resizeMethod="resize" style={{ width: '100%', height: 110, borderRadius: 16, backgroundColor: colors.track }} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete photo"
                      disabled={deletingPhotoId === g.id}
                      onPress={() => removeGalleryPhoto(g)}
                      hitSlop={8}
                      style={({ pressed }) => ({ position: 'absolute', top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', opacity: deletingPhotoId === g.id ? 0.45 : pressed ? 0.7 : 1 })}>
                      <Trash2 size={14} color={colors.white} />
                    </Pressable>
                  </View>
                ))}
                {photos.map((r) => (
                  <Pressable key={r.id} onPress={() => setSelectedRecord(r)} accessibilityLabel={`View record: ${r.title}`} style={({ pressed }) => ({ width: '31.5%', opacity: pressed ? 0.7 : 1 })}>
                    <Image
                      source={{ uri: r.file_url }}
                      style={{ width: '100%', height: 110, borderRadius: 16, backgroundColor: colors.track }}
                    />
                  </Pressable>
                ))}
              </View>
              {!p.photo_url && !gallery.length && !photos.length ? (
                <T w="regular" size={14} color={colors.mute}>
                  Add a photo, or scan documents to see them here.
                </T>
              ) : null}
            </View>
            </FadeIn>
          ) : null}
        </View>
      </ScrollView>
      <HealthInfoSheet visible={healthOpen} onClose={() => setHealthOpen(false)} pet={p} />
      <AddPetSheet visible={editOpen} onClose={() => setEditOpen(false)} pet={p} onDeleted={() => navigation.goBack()} />
      <PetPassportSheet visible={passportOpen} onClose={() => setPassportOpen(false)} petId={p.id} />
      <RecordDetailModal record={selectedRecord} petName={p.name} onClose={() => setSelectedRecord(null)} />
      <AddTaskSheet
        visible={!!taskPreset}
        onClose={() => setTaskPreset(null)}
        date={new Date()}
        defaultPetId={petId}
        defaultType={taskPreset?.type}
        defaultTitle={taskPreset?.title}
      />
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }} onPress={() => setViewer(null)} accessibilityLabel="Close photo viewer">
          {viewer ? <Image source={{ uri: viewer.url }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
        </Pressable>
        {viewer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete photo"
            disabled={deletingPhotoId === viewer.id}
            onPress={async () => {
              if (await removeGalleryPhoto(viewer)) setViewer(null);
            }}
            style={({ pressed }) => ({
              position: 'absolute', bottom: 48, alignSelf: 'center',
              flexDirection: 'row', alignItems: 'center', gap: 8,
              backgroundColor: 'rgba(28, 22, 18, 0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)',
              paddingHorizontal: 18, paddingVertical: 11, borderRadius: 22,
              opacity: deletingPhotoId === viewer.id ? 0.45 : pressed ? 0.75 : 1,
            })}>
            <Trash2 size={15} color={colors.red} />
            <T w="bold" size={14} color={colors.white}>
              Delete photo
            </T>
          </Pressable>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = themedStyles(() => ({
  coverHero: {
    overflow: 'hidden',
    backgroundColor: colors.track,
  },
  coverScrimBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 84,
  },
  topBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(28, 22, 18, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  statBox: {
    backgroundColor: colors.white,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.neutral,
  },
  statIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.neutral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionPill: {
    minHeight: 42,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionPillOn: {
    backgroundColor: colors.orangeDark,
  },
  sectionPillOff: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  feedBar: {
    backgroundColor: colors.white,
    borderRadius: radius.card,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.neutral,
  },
  feedMeta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.neutral,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: radius.pill,
  },
}));
