import { ArrowLeft, FileText, Sprout, Syringe } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { ActivityIndicator, FlatList, RefreshControl, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecentRow, UpcomingRow } from '../components/CareRow';
import MorphingPills from '../components/MorphingPills';
import { Card, Chip, EmptyState, ErrorState, FadeIn, IconBox, PressableScale, PrimaryButton, Skeleton, T } from '../components/ui';
import { useCompleteTask, usePets, useRecentCare, useUpcomingCare } from '../hooks/useApi';
import { errorMessage } from '../services/api';
import { colors, taskTypes } from '../theme';
import { groupUpcoming, RECENT_FILTERS, upcomingSummary } from '../utils/care';
import { formatDate } from '../utils/format';

const TABS = [
  ['upcoming', 'Upcoming'],
  ['recent', 'Recent'],
];

const RANGES = [
  [30, 'Last 30 days'],
  [90, '90 days'],
  [365, '1 year'],
];

const Gap = () => <View style={{ height: 8 }} />;

const ListSkeleton = () => (
  <View style={{ gap: 8 }}>
    {[0, 1, 2, 3].map((i) => (
      <Skeleton key={i} height={68} radius={24} />
    ))}
  </View>
);

function Footer({ query }) {
  if (query.isFetchingNextPage) return <ActivityIndicator color={colors.orange} style={{ marginVertical: 16 }} />;
  if (query.isFetchNextPageError) {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 12, gap: 6 }}>
        <T w="regular" size={13} color={colors.mute}>
          Could not load more.
        </T>
        <PrimaryButton title="Try again" small onPress={() => query.fetchNextPage()} />
      </View>
    );
  }
  if (query.hasNextPage) return <PrimaryButton title="Load more" small color={colors.mute} onPress={() => query.fetchNextPage()} style={{ alignSelf: 'center', marginVertical: 12 }} />;
  return null;
}

function Empty({ query, icon, title, message }) {
  if (query.isLoading) return <ListSkeleton />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={query.refetch} />;
  return <EmptyState icon={icon} title={title} message={message} />;
}

export default function CareScreen({ route, navigation }) {
  const params = route.params ?? {};
  const [tab, setTab] = useState(params.tab ?? 'upcoming');
  const [petId, setPetId] = useState(params.petId ?? null);
  const [type, setType] = useState(null);
  const [recentFilter, setRecentFilter] = useState(params.filter ?? 'all');
  const [days, setDays] = useState(30);
  const pets = usePets();
  const complete = useCompleteTask();
  const chime = useAudioPlayer(require('../../assets/sounds/mark-done.wav'));
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);
  const onComplete = (task) => {
    if (complete.isPending) return;
    complete.mutate(task.id, {
      onSuccess: async () => {
        try {
          chime.pause();
          await chime.seekTo(0);
          chime.play();
        } catch {
          // A sound failure must not undo a saved completion.
        }
      },
    });
  };

  const filters = { pet_id: petId ?? undefined, type: type ?? undefined, per_page: 20 };
  const upcoming = useUpcomingCare(filters, { enabled: tab === 'upcoming' });
  const recent = useRecentCare({ ...filters, filter: recentFilter, days }, { enabled: tab === 'recent' });
  const query = tab === 'upcoming' ? upcoming : recent;
  const more = () => query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError && query.fetchNextPage();
  const refresh = (
    <RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={query.refetch} tintColor={colors.orange} colors={[colors.orange]} />
  );

  const openDay = (item) => navigation.navigate('Tabs', { screen: 'Schedule', params: { date: item.due_at } });
  const openPet = (item) => navigation.navigate('PetDetail', { petId: item.pet_id });

  const upcomingHeader = (
    <View style={{ gap: 12, marginBottom: 8 }}>
      <T w="bold" size={14} color={colors.mute}>
        {upcomingSummary(upcoming.counts)}
      </T>
      {upcoming.records.length ? (
        <View style={{ gap: 8 }}>
          <T w="extra" size={16}>
            Vaccines &amp; records due
          </T>
          {upcoming.records.map((r) => (
            <PressableScale key={`r${r.id}`} accessibilityRole="button" onPress={() => navigation.navigate('PetDetail', { petId: r.pet_id })}>
              <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <IconBox bg={colors.powder} size={44}>
                  <Syringe size={20} color={colors.ink} />
                </IconBox>
                <View style={{ flex: 1 }}>
                  <T w="extra" size={15}>
                    {r.title}
                  </T>
                  <T w="regular" size={13} color={colors.mute}>
                    {r.pet_name} · due {formatDate(r.next_due_date)}
                  </T>
                </View>
              </Card>
            </PressableScale>
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.cream }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={20} color={colors.ink} />
        </PressableScale>
        <T w="black" size={26}>
          Care
        </T>
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <MorphingPills options={TABS} value={tab} onChange={setTab} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingTop: 12 }}>
        <Chip label="All pets" on={petId === null} onPress={() => setPetId(null)} />
        {pets.data?.map((p) => (
          <Chip key={p.id} label={p.name} on={petId === p.id} onPress={() => setPetId(p.id)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 }}>
        {tab === 'recent'
          ? RECENT_FILTERS.map((f) => <Chip key={f.key} label={f.label} on={recentFilter === f.key} onPress={() => setRecentFilter(f.key)} color={colors.sageDark} />)
          : null}
        {tab === 'recent' ? RANGES.map(([d, label]) => <Chip key={d} label={label} on={days === d} onPress={() => setDays(d)} color={colors.mute} />) : null}
        <Chip label="Any type" on={type === null} onPress={() => setType(null)} color={colors.sageDark} />
        {Object.entries(taskTypes).map(([key, t]) => (
          <Chip key={key} label={t.label} on={type === key} onPress={() => setType(key)} color={t.bg} ink={t.ink} />
        ))}
      </View>

      {tab === 'upcoming' ? (
        <FadeIn key="upcoming" style={{ flex: 1 }}>
        <SectionList
          sections={groupUpcoming(upcoming.items)}
          keyExtractor={(item) => String(item.id)}
          refreshControl={refresh}
          contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
          stickySectionHeadersEnabled={false}
          onEndReached={more}
          onEndReachedThreshold={0.4}
          ItemSeparatorComponent={Gap}
          ListHeaderComponent={upcoming.items.length || upcoming.records.length ? upcomingHeader : null}
          renderSectionHeader={({ section }) => (
            <T w="extra" size={16} color={section.key === 'overdue' ? colors.pill.warnFg : colors.ink} style={{ marginTop: 12, marginBottom: 8 }}>
              {section.title}
            </T>
          )}
          renderItem={({ item }) => (
            <UpcomingRow item={item} onPress={() => openDay(item)} onComplete={onComplete} busy={complete.isPending && complete.variables === item.id} />
          )}
          ListEmptyComponent={upcoming.records.length ? null : <Empty query={upcoming} icon={<Sprout size={34} color={colors.orangeDark} strokeWidth={1.8} />} title="Nothing coming up" message="Care tasks you add in Schedule will show up here. Older missed tasks are kept in Recent, under Missed." />}
          ListFooterComponent={<Footer query={upcoming} />}
        />
        </FadeIn>
      ) : (
        <FadeIn key={`recent-${recentFilter}-${days}`} style={{ flex: 1 }}>
        <FlatList
          data={recent.items}
          keyExtractor={(item) => item.key}
          refreshControl={refresh}
          contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
          onEndReached={more}
          onEndReachedThreshold={0.4}
          ItemSeparatorComponent={Gap}
          renderItem={({ item }) => <RecentRow item={item} onPress={() => openPet(item)} />}
          ListEmptyComponent={
            <Empty
              query={recent}
              icon={<FileText size={34} color={colors.orangeDark} strokeWidth={1.8} />}
              title={recentFilter === 'missed' ? 'Nothing was missed' : 'No care logged yet'}
              message={recentFilter === 'missed' ? 'Tasks that stayed open for more than two days show up here.' : 'Completed tasks and feedings appear here. Try a longer range to see older history.'}
            />
          }
          ListFooterComponent={<Footer query={recent} />}
        />
        </FadeIn>
      )}
    </SafeAreaView>
  );
}
