import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, ChevronRight, FileText, Pill, Sparkles, Syringe, Utensils } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AddPetSheet from '../components/AddPetSheet';
import AddTaskSheet from '../components/AddTaskSheet';
import DigitalHealthCard from '../components/DigitalHealthCard';
import HealthInfoSheet from '../components/HealthInfoSheet';
import { PetPhoto, petBg } from '../components/PetCard';
import RecordDetailModal from '../components/RecordDetailModal';
import TaskItem, { taskIcons } from '../components/TaskItem';
import { Card, EmptyState, ErrorState, IconBox, PressableScale, PrimaryButton, SectionTitle, Skeleton, StatusPill, T } from '../components/ui';
import { useAssistant } from '../context/AssistantContext';
import { useAuth } from '../context/AuthContext';
import { refreshData, useCompleteTask, usePet, useRecentCare, useRecords, useTasks, useUpcomingCare } from '../hooks/useApi';
import { errorMessage, filePart, petApi } from '../services/api';
import { colors, speciesEmoji, taskTypes } from '../theme';
import { confirmDialog, notify } from '../utils/dialog';
import { dayRange, formatDate, formatShortDate, formatTime, lastFedText } from '../utils/format';
import { chooseImageSource, pickImage } from '../utils/pickImage';

const TABS = ['Overview', 'Health', 'Records', 'Routine', 'Gallery'];

const REC_STYLE = {
  medication: { icon: Pill, bg: '#F6E1EA' },
  vaccination: { icon: Syringe, bg: '#E4ECFB' },
  nutrition: { icon: Utensils, bg: '#FDE7C8' },
  wellness: { icon: Sparkles, bg: '#DDF1E8' },
  profile: { icon: FileText, bg: '#FEF3C7' },
};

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
    <Card style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBox bg={meta.bg} size={42}>
          <Icon size={20} color={colors.ink} />
        </IconBox>
        <View style={{ flex: 1, gap: 2 }}>
          <T w="extra" size={15}>
            {item.title}
          </T>
          <StatusPill label={pill.label} ok={pill.ok} />
        </View>
        {item.action ? (
          <PrimaryButton title={item.action.label} small onPress={() => onAction(item.action)} />
        ) : null}
      </View>
      <T w="regular" size={13} color={colors.mute} style={{ lineHeight: 19 }}>
        {item.message}
      </T>
    </Card>
  );
}

const Row = ({ icon: Icon, bg, title, sub, right, onPress }) => (
  <PressableScale accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
    <IconBox bg={bg} size={42}>
      <Icon size={20} color={colors.ink} />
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
  const [healthOpen, setHealthOpen] = useState(false);
  const [taskPreset, setTaskPreset] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [feeding, setFeeding] = useState(false);
  const assistant = useAssistant();

  const refetchAll = () => Promise.all([pet.refetch(), records.refetch(), upcomingCare.refetch(), recentCare.refetch(), tab === 'Routine' ? tasks.refetch() : null]);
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
      assistant?.reset?.();
      if (action.prompt) assistant?.send?.(action.prompt);
      navigation.navigate('Tabs', { screen: 'Vet' });
    }
  };

  const feed = async (force = false) => {
    setFeeding(true);
    try {
      await petApi.feed(petId, force);
      await refreshData(qc);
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
        notify('Could not log feeding', errorMessage(e));
      }
    } finally {
      setFeeding(false);
    }
  };

  const changePhoto = () =>
    chooseImageSource(async (source) => {
      const asset = await pickImage(source, { allowsEditing: true, aspect: [1, 1] });
      if (!asset) return;
      try {
        const body = new FormData();
        body.append('photo', await filePart(asset, 'pet.jpg'));
        await petApi.update(petId, body);
        await refreshData(qc);
      } catch (e) {
        notify('Could not update photo', errorMessage(e));
      }
    }, 'Pet photo');

  if (pet.isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream, padding: 20, gap: 16 }}>
        <Skeleton height={44} width={44} radius={22} />
        <Skeleton height={170} radius={28} />
        <Skeleton height={120} />
      </SafeAreaView>
    );
  }
  if (pet.isError) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
        <ErrorState message={errorMessage(pet.error)} onRetry={pet.refetch} />
        <PrimaryButton title="Go back" small color="#9A9189" onPress={() => navigation.goBack()} style={{ alignSelf: 'center' }} />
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 16 }} refreshControl={<RefreshControl refreshing={pet.isRefetching} onRefresh={refetchAll} tintColor={colors.orange} colors={[colors.orange]} />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <ArrowLeft size={20} color={colors.ink} />
          </PressableScale>
          <T w="black" size={20}>
            {p.name}
          </T>
          <PrimaryButton title="Edit" small color="#fff" textColor={colors.ink} style={{ minWidth: 64 }} onPress={() => setEditOpen(true)} />
        </View>

        <View style={{ borderRadius: 28, overflow: 'hidden', flexDirection: 'row', alignItems: 'flex-end', minHeight: 170, backgroundColor: petBg(p) }}>
          <View style={{ padding: 14, paddingRight: 0 }}>
            <PetPhoto pet={p} height={110} radius={20} emojiSize={64} style={{ width: 110 }} />
          </View>
          <View style={{ flex: 1, padding: 16, gap: 4 }}>
            <T w="black" size={26}>
              {p.name}
            </T>
            <T w="bold" size={14} color="#504942">
              {p.breed ?? speciesEmoji[p.species]}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {[p.age_label, p.weight != null ? `${p.weight} kg` : null].filter(Boolean).map((c) => (
                <View key={c} style={{ backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <T w="extra" size={13}>
                    {c}
                  </T>
                </View>
              ))}
              <StatusPill label={p.status.label} ok={p.status.ok} />
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border }}>
          {TABS.map((t) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: tab === t ? colors.orangeDark : 'transparent' }}>
              <T w="extra" size={15} color={tab === t ? colors.orangeDark : colors.mute}>
                {t}
              </T>
            </Pressable>
          ))}
        </View>

        {tab === 'Overview' ? (
          <View style={{ gap: 16 }}>
            <Card style={{ padding: 16, gap: 10 }}>
              <T w="bold" size={14} color={colors.mute}>
                {lastFedText(p)}
              </T>
              <PrimaryButton title={`Log ${p.name}'s feeding`} icon={<Utensils size={18} color="#fff" />} loading={feeding} onPress={() => feed(false)} />
            </Card>
            {recommendations.length > 0 ? (
              <View style={{ gap: 10 }}>
                <SectionTitle
                  right={
                    recommendations.length > 2 ? (
                      <PrimaryButton title={`All (${recommendations.length})`} small color="#fff" textColor={colors.ink} onPress={() => setTab('Health')} />
                    ) : null
                  }>
                  Smart care recommendations
                </SectionTitle>
                {recommendations.slice(0, 2).map((rec) => (
                  <RecommendationCard key={rec.key} item={rec} onAction={handleRecommendationAction} />
                ))}
              </View>
            ) : null}
            <View>
              <SectionTitle right={<PrimaryButton title="See all" small color="#fff" textColor={colors.ink} onPress={() => openCare({ tab: 'upcoming' })} />}>Upcoming care</SectionTitle>
              {upcomingCare.isLoading ? <Skeleton height={64} /> : null}
              {upcomingCare.isError && !pending.length ? <ErrorState message={errorMessage(upcomingCare.error)} onRetry={upcomingCare.refetch} /> : null}
              {upcomingCare.isSuccess && pending.length + upcomingRecords.length === 0 ? (
                <EmptyState emoji="🌿" title="Nothing coming up" message="Add a task in Schedule or a record with a next due date." />
              ) : null}
              {pending.length + upcomingRecords.length > 0 ? (
                <Card>
                  {pending.map((t) => (
                    <Row
                      key={`t${t.id}`}
                      icon={taskIcons[t.type] ?? Utensils}
                      bg={taskTypes[t.type]?.bg ?? '#FDE7C8'}
                      title={t.title}
                      sub={t.assignee ? `Assigned to ${t.assignee.name}` : t.group === 'overdue' ? 'Overdue' : 'Care task'}
                      onPress={() => navigation.navigate('Tabs', { screen: 'Schedule', params: { date: t.due_at } })}
                      right={<T w="extra" size={14} color={t.group === 'overdue' ? colors.pill.warnFg : colors.ink}>{formatShortDate(t.due_at)}, {formatTime(t.due_at)}</T>}
                    />
                  ))}
                  {upcomingRecords.slice(0, 3).map((r) => (
                    <Row key={`r${r.id}`} icon={Syringe} bg="#E4ECFB" title={r.title} sub="Recorded care" right={<T w="extra" size={14}>{formatShortDate(r.next_due_date)}</T>} />
                  ))}
                </Card>
              ) : null}
            </View>
            <View>
              <SectionTitle right={<PrimaryButton title="eHealth card" small color="#fff" textColor={colors.ink} onPress={() => setTab('Records')} />}>Medical record summary</SectionTitle>
              <Card style={{ padding: 16, gap: 8 }}>
                {(records.data ?? []).slice(0, 4).map((r) => (
                  <Pressable key={r.id} accessibilityRole="button" onPress={() => setSelectedRecord(r)} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                    <T w="regular" size={14} color={colors.mute}>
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
                  {recent.length ? recent.map((a) => <Row key={a.key} icon={a.icon} bg="#FBE9D6" title={a.text} onPress={() => openCare({ tab: 'recent' })} />) : <Row icon={Utensils} bg="#FBE9D6" title="No activity yet" />}
                </Card>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <PrimaryButton title="Feeding log" small color="#fff" textColor={colors.ink} onPress={() => openCare({ tab: 'recent', filter: 'feedings' })} />
                <PrimaryButton title="All activity" small color="#fff" textColor={colors.ink} onPress={() => openCare({ tab: 'recent' })} />
              </View>
            </View>
          </View>
        ) : null}

        {tab === 'Health' ? (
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
            <SectionTitle right={<PrimaryButton title="Scan" small onPress={() => navigation.navigate('Tabs', { screen: 'Scan', params: { petId } })} />}>Health records</SectionTitle>
            {records.isError ? <ErrorState message={errorMessage(records.error)} onRetry={records.refetch} /> : null}
            {records.data?.length === 0 ? <EmptyState emoji="📋" title="No records yet" message="Scan a vaccination card or add a note." /> : null}
            {records.data?.length ? (
              <Card>
                {records.data.map((r) => (
                  <Row
                    key={r.id}
                    icon={r.type === 'medication' ? Pill : r.type === 'vaccination' ? Syringe : FileText}
                    bg="#E4ECFB"
                    title={r.title}
                    sub={`${formatDate(r.date)}${r.next_due_date ? ` · next ${formatDate(r.next_due_date)}` : ''}`}
                    onPress={() => setSelectedRecord(r)}
                    right={<ChevronRight size={18} color={colors.mute} />}
                  />
                ))}
              </Card>
            ) : null}
          </View>
        ) : null}

        {tab === 'Records' ? (
          <View style={{ gap: 16 }}>
            <SectionTitle right={<PrimaryButton title="Scan" small onPress={() => navigation.navigate('Tabs', { screen: 'Scan', params: { petId } })} />}>
              Digital eHealth Card
            </SectionTitle>
            {records.isError ? <ErrorState message={errorMessage(records.error)} onRetry={records.refetch} /> : null}
            <DigitalHealthCard
              pet={p}
              ownerName={user?.name}
              records={records.data ?? []}
              onScan={() => navigation.navigate('Tabs', { screen: 'Scan', params: { petId } })}
              onOpenRecord={(r) => setSelectedRecord(r)}
            />
            {records.data?.length ? (
              <View>
                <SectionTitle>Scanned records ({records.data.length})</SectionTitle>
                <Card>
                  {records.data.map((r) => (
                    <Row
                      key={r.id}
                      icon={r.type === 'medication' ? Pill : r.type === 'vaccination' ? Syringe : FileText}
                      bg="#E4ECFB"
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
        ) : null}

        {tab === 'Routine' ? (
          <View>
            <SectionTitle>Today&apos;s routine</SectionTitle>
            {tasks.isLoading ? <Skeleton height={64} /> : null}
            {tasks.data?.length === 0 ? <EmptyState emoji="🗓️" title="No tasks today" message="Add feeding, water or care tasks from the Schedule tab." /> : null}
            {tasks.data?.map((t, i) => (
              <TaskItem key={t.id} task={t} next={!t.completed_at && tasks.data.findIndex((x) => !x.completed_at) === i} busy={complete.isPending} onComplete={(task) => complete.mutate(task.id)} />
            ))}
          </View>
        ) : null}

        {tab === 'Gallery' ? (
          <View style={{ gap: 12 }}>
            <SectionTitle right={<PrimaryButton title="Change photo" small onPress={changePhoto} />}>Gallery</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <PetPhoto pet={p} height={110} radius={16} emojiSize={36} style={{ width: '31.5%' }} />
              {photos.map((r) => (
                <Image key={r.id} source={{ uri: r.file_url }} accessibilityLabel={r.title} style={{ width: '31.5%', height: 110, borderRadius: 16, backgroundColor: '#EEE9E1' }} />
              ))}
            </View>
            {!p.photo_url && !photos.length ? <T w="regular" size={14} color={colors.mute}>Add a photo, or scan documents to see them here.</T> : null}
          </View>
        ) : null}
      </ScrollView>
      <HealthInfoSheet visible={healthOpen} onClose={() => setHealthOpen(false)} pet={p} />
      <AddPetSheet visible={editOpen} onClose={() => setEditOpen(false)} pet={p} onDeleted={() => navigation.goBack()} />
      <RecordDetailModal record={selectedRecord} petName={p.name} onClose={() => setSelectedRecord(null)} />
      <AddTaskSheet
        visible={!!taskPreset}
        onClose={() => setTaskPreset(null)}
        date={new Date()}
        defaultPetId={petId}
        defaultType={taskPreset?.type}
        defaultTitle={taskPreset?.title}
      />
    </SafeAreaView>
  );
}
