import { ArrowRight, ChevronRight, PawPrint, Plus, Syringe } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AddPetSheet from '../components/AddPetSheet';
import AvatarXP from '../components/AvatarXP';
import { RecentRow, UpcomingRow } from '../components/CareRow';
import CelebrationOverlay, { useMilestoneCelebration } from '../components/CelebrationOverlay';
import NotificationBell from '../components/NotificationBell';
import PetCard from '../components/PetCard';
import StreakCard from '../components/StreakCard';
import SummaryCard from '../components/SummaryCard';
import { Card, Chip, EmptyState, ErrorState, FadeIn, IconBox, PressableScale, PrimaryButton, SectionTitle, Skeleton, T } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDashboard } from '../hooks/useApi';
import { errorMessage } from '../services/api';
import { colors, speciesLabel } from '../theme';
import { upcomingSummary } from '../utils/care';
import { formatDate } from '../utils/format';

const FILTERS = ['All Pets', 'Dogs', 'Cats', 'Others'];

function HomeSkeleton() {
  return (
    <View style={{ padding: 20, gap: 16 }}>
      <Skeleton height={190} radius={28} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Skeleton height={230} width="48%" radius={24} />
        <Skeleton height={230} width="48%" radius={24} />
      </View>
      <Skeleton height={160} radius={28} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Skeleton height={96} width="31%" radius={24} />
        <Skeleton height={96} width="31%" radius={24} />
        <Skeleton height={96} width="31%" radius={24} />
      </View>
    </View>
  );
}

const SeeAll = ({ label, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
    <T w="extra" size={14} color={colors.orangeDark}>
      See all
    </T>
  </Pressable>
);

export default function HomeScreen({ navigation }) {
  const { user, household, syncHousehold } = useAuth();
  const dash = useDashboard();
  const [filter, setFilter] = useState('All Pets');
  const [addOpen, setAddOpen] = useState(false);
  const scroll = useRef(null);
  const offsets = useRef({ body: 0, pets: 0 });

  const data = dash.data;
  const [celebration, dismissCelebration] = useMilestoneCelebration({
    userId: user?.id,
    streakDays: data?.streak?.days,
  });
  useEffect(() => {
    if (data?.household?.id && data.household.id !== household?.id) {
      syncHousehold(data.household);
    }
  }, [data?.household, household?.id, syncHousehold]);
  const pets = (data?.pets ?? []).filter((p) => filter === 'All Pets' || speciesLabel[p.species] === filter);
  const goTab = (name, params) => navigation.navigate(name, params);
  const openCare = (tab) => navigation.navigate('Care', { tab });
  const showAllPets = () => {
    setFilter('All Pets');
    scroll.current?.scrollTo({ y: offsets.current.body + offsets.current.pets, animated: true });
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingBottom: 140 }}
        refreshControl={<RefreshControl refreshing={dash.isRefetching} onRefresh={dash.refetch} tintColor={colors.orange} colors={[colors.orange]} />}>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <AvatarXP user={user} xp={data?.xp} onPressAvatar={() => goTab('Profile')} onPressXp={() => navigation.navigate('Rewards')} />
          <NotificationBell onOpenSchedule={(date) => goTab('Schedule', date ? { date } : undefined)} onOpenPet={(petId) => navigation.navigate('PetDetail', { petId })} />
        </View>

        {dash.isLoading ? <HomeSkeleton /> : null}
        {dash.isError && !data ? <ErrorState message={errorMessage(dash.error)} onRetry={dash.refetch} /> : null}

        {data ? (
          <View style={{ padding: 20, gap: 20 }} onLayout={(e) => (offsets.current.body = e.nativeEvent.layout.y)}>
            <FadeIn delay={0} style={{ borderRadius: 28, padding: 20, minHeight: 190, backgroundColor: '#EBD6BC', overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <PawPrint size={16} color={colors.orange} fill={colors.orange} />
                <T w="extra" size={14} color={colors.orange}>
                  PetCare+
                </T>
              </View>
              <T w="black" size={26} style={{ width: '58%', marginTop: 8, lineHeight: 29 }}>
                Care together, every day
              </T>
              <PrimaryButton title="All Pets" small icon={<ArrowRight size={16} color="#fff" />} onPress={showAllPets} style={{ marginTop: 16, alignSelf: 'flex-start', flexDirection: 'row-reverse' }} />
              <T size={52} style={{ position: 'absolute', right: 88, bottom: 4 }}>
                🐱
              </T>
              <T size={96} style={{ position: 'absolute', right: 2, bottom: -6 }}>
                🐶
              </T>
            </FadeIn>

            <FadeIn delay={40} onLayout={(e) => (offsets.current.pets = e.nativeEvent.layout.y)}>
              <SectionTitle right={<PrimaryButton title="Add pet" small icon={<Plus size={16} color="#fff" strokeWidth={3} />} onPress={() => setAddOpen(true)} />}>My Pets</SectionTitle>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
                {FILTERS.map((f) => (
                  <Chip key={f} label={f} on={filter === f} onPress={() => setFilter(f)} />
                ))}
              </ScrollView>
              {data.pets.length === 0 ? (
                <EmptyState title="No pets yet" message="Add your first pet to start tracking feedings, care and records." action={<PrimaryButton title="Add Pet" small onPress={() => setAddOpen(true)} />} />
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
                  {pets.map((p) => (
                    <PetCard key={p.id} pet={p} onPress={() => navigation.navigate('PetDetail', { petId: p.id })} />
                  ))}
                  {!pets.length ? (
                    <T w="regular" size={15} color={colors.mute} style={{ textAlign: 'center', width: '100%', paddingVertical: 24 }}>
                      No pets in this group yet. Add a rabbit, bird or hamster with Add pet 🐰
                    </T>
                  ) : null}
                </View>
              )}
            </FadeIn>

            <FadeIn delay={80}>
              <StreakCard streak={data.streak} onPress={() => navigation.navigate('Rewards')} />
            </FadeIn>

            <FadeIn delay={120} style={{ flexDirection: 'row', gap: 12 }}>
              <SummaryCard label="Total Pets" value={data.counts.pets} emoji="🐾" bg="#FBE9D6" onPress={showAllPets} />
              <SummaryCard label="Care Tasks Today" value={data.counts.tasks_today} emoji="✅" bg="#DDF1E8" onPress={() => goTab('Schedule')} />
              <SummaryCard label="Upcoming Care" value={data.counts.upcoming_care} emoji="🔔" bg={colors.yellow} onPress={() => openCare('upcoming')} />
            </FadeIn>

            <FadeIn delay={160}>
              <SectionTitle right={<SeeAll label="See all upcoming care" onPress={() => openCare('upcoming')} />}>Upcoming Care</SectionTitle>
              {data.care.upcoming.length || data.upcoming_care.length ? (
                <View style={{ gap: 8 }}>
                  {data.care.upcoming.map((t) => (
                    <UpcomingRow key={t.id} item={t} onPress={() => openCare('upcoming')} />
                  ))}
                  {data.care.upcoming.length < 3
                    ? data.upcoming_care.slice(0, 3 - data.care.upcoming.length).map((r) => (
                        <PressableScale key={`r${r.id}`} accessibilityRole="button" onPress={() => navigation.navigate('PetDetail', { petId: r.pet_id })}>
                          <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                            <IconBox bg="#F3E3D0" size={44}>
                              <Syringe size={20} color={colors.orange} />
                            </IconBox>
                            <View style={{ flex: 1 }}>
                              <T w="extra" size={15}>
                                {r.title} · {r.pet_name}
                              </T>
                              <T w="regular" size={13} color={colors.mute}>
                                Recorded care · due {formatDate(r.next_due_date)}
                              </T>
                            </View>
                            <ChevronRight size={20} color={colors.mute} />
                          </Card>
                        </PressableScale>
                      ))
                    : null}
                </View>
              ) : (
                <Card style={{ padding: 14 }}>
                  <T w="regular" size={14} color={colors.mute}>
                    {upcomingSummary(data.care.counts)}. New tasks you add in Schedule show up here.
                  </T>
                </Card>
              )}
            </FadeIn>

            <FadeIn delay={200}>
              <SectionTitle right={<SeeAll label="See all recent care" onPress={() => openCare('recent')} />}>Recent Care</SectionTitle>
              {data.care.recent.length ? (
                <View style={{ gap: 8 }}>
                  {data.care.recent.map((item) => (
                    <RecentRow key={item.key} item={item} onPress={() => navigation.navigate('PetDetail', { petId: item.pet_id })} />
                  ))}
                </View>
              ) : (
                <Card style={{ padding: 14 }}>
                  <T w="regular" size={14} color={colors.mute}>
                    Completed tasks and feedings will show up here.
                  </T>
                </Card>
              )}
            </FadeIn>
          </View>
        ) : null}
      </ScrollView>
      <AddPetSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      <CelebrationOverlay celebration={celebration} onDismiss={dismissCelebration} />
    </SafeAreaView>
  );
}
