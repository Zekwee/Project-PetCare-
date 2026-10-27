import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, ChevronRight, Heart, PawPrint, Syringe, Utensils } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AddPetSheet from '../components/AddPetSheet';
import AvatarXP from '../components/AvatarXP';
import { RecentRow, UpcomingRow } from '../components/CareRow';
import CelebrationOverlay, { useMilestoneCelebration } from '../components/CelebrationOverlay';
import HouseholdSheet from '../components/HouseholdSheet';
import NotificationBell from '../components/NotificationBell';
import PetCarousel from '../components/PetCarousel';
import { onSplashComplete } from '../components/SplashIntro';
import StreakCard from '../components/StreakCard';
import SummaryCard from '../components/SummaryCard';
import {
  AmbientContext,
  Card,
  EASE_OUT,
  LITE_MOTION,
  useAmbientLoop,
  EmptyState,
  ErrorState,
  hapticSelection,
  IconBox,
  PressableScale,
  PrimaryButton,
  SectionTitle,
  Skeleton,
  T,
  useReducedMotion,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDashboard } from '../hooks/useApi';
import { errorMessage } from '../services/api';
import { colors, shadow, speciesLabel, themedStyles } from '../theme';
import { upcomingSummary } from '../utils/care';
import { formatDate } from '../utils/format';

const CATEGORIES = [
  { key: 'All Pets', label: 'All', emoji: '🐾' },
  { key: 'Dogs', label: 'Dogs', emoji: '🐶' },
  { key: 'Cats', label: 'Cats', emoji: '🐱' },
  { key: 'Others', label: 'Others', emoji: '🐰' },
];

const SeeAll = ({ label, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
    <T w="extra" size={14} color={colors.orangeDark}>
      See All
    </T>
  </Pressable>
);

function FloatingBadge({ children, style, delay }) {
  const float = useSharedValue(0);
  useAmbientLoop(float, 920, delay);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -float.get() * 7 },
      { rotate: `${(float.get() - 0.5) * 12}deg` },
      { scale: 0.94 + float.get() * 0.1 },
    ],
  }));

  return <Animated.View style={[styles.floatingBadge, style, animStyle]}>{children}</Animated.View>;
}

/**
 * TikTok Foodie-style vertical category capsule with a floating icon that pops out of the top
 * and gently bobs while selected. Staggered entrance is driven by the parent `catsIn` shared value
 * so all 4 capsules pop in right when the Home reveal choreography runs.
 */
function CategoryCapsule({ item, index, active, onPress, catsIn, bob, reduced }) {
  const activeSV = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    activeSV.set(reduced ? (active ? 1 : 0) : withSpring(active ? 1 : 0, { duration: 260, dampingRatio: 0.75 }));
  }, [active, activeSV, reduced]);

  const cardStyle = useAnimatedStyle(() => {
    const c = catsIn.get();
    const start = index * 0.12;
    const end = Math.min(1, 0.64 + index * 0.12);
    const e = Math.max(0, Math.min(1, (c - start) / (end - start)));
    return {
      opacity: e,
      transform: [
        { translateY: (1 - e) * 22 },
        { scale: 0.84 + e * 0.16 },
      ],
    };
  });

  // One shared bob loop drives the whole row; a continuous sine phase-offset makes the icons
  // ripple like a wave (no modulo wrap — that caused a visible pop when the value wrapped).
  // The active capsule still bobs bigger and lifts.
  const iconStyle = useAnimatedStyle(() => {
    const a = activeSV.get();
    const b = 0.5 + 0.5 * Math.sin(bob.get() * Math.PI * 2 + index * 1.9);
    return {
      transform: [
        { translateY: -a * 6 - b * (active ? 5 : 3) },
        { scale: 1 + a * 0.18 },
        { rotate: `${(b - 0.5) * (active ? 8 : 6)}deg` },
      ],
    };
  });

  return (
    <Animated.View style={[styles.catWrap, cardStyle]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${item.key} filter`}
        unstable_pressDelay={0}
        onPressIn={() => {
          if (!active) hapticSelection();
          onPress();
        }}
        style={styles.catPress}>
        {active ? (
          <LinearGradient
            colors={[colors.ember, colors.orangeDark, colors.orangeDeep]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.catPill}
          />
        ) : (
          <View style={[styles.catPill, styles.catPillIdle]} />
        )}
        <Animated.View style={[styles.catEmojiWrap, iconStyle]}>
          <T size={34}>{item.emoji}</T>
        </Animated.View>
        <T w="extra" size={13} color={active ? colors.onAccent : colors.ink} style={styles.catLabel}>
          {item.label}
        </T>
      </Pressable>
    </Animated.View>
  );
}

function LivingHeroBanner({ onShowAllPets }) {
  const dogBob = useSharedValue(0);
  const catBob = useSharedValue(0);
  useAmbientLoop(dogBob, 980);
  useAmbientLoop(catBob, 880, 220);

  const dogStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -dogBob.get() * 8 },
      { rotate: `${(dogBob.get() - 0.5) * 4}deg` },
    ],
  }));

  const catStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -catBob.get() * 6 },
      { rotate: `${(0.5 - catBob.get()) * 5}deg` },
    ],
  }));

  return (
    <View
      style={[
        {
          borderRadius: 28,
          padding: 20,
          minHeight: 186,
          backgroundColor: colors.track,
          overflow: 'hidden',
          borderWidth: 2,
          borderColor: colors.cream,
        },
        shadow(),
      ]}>
      {/* Warm background sun aura */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          right: -18,
          bottom: -24,
          width: 168,
          height: 168,
          borderRadius: 84,
          backgroundColor: 'rgba(255,255,255,0.38)',
        }}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <PawPrint size={16} color={colors.orangeDark} fill={colors.orangeDark} />
        <T w="extra" size={14} color={colors.orangeDark}>
          PetCare+
        </T>
      </View>
      <T w="black" size={26} style={{ width: '58%', marginTop: 8, lineHeight: 29 }}>
        Care together, every day
      </T>
      <View style={{ marginTop: 16, alignSelf: 'flex-start' }}>
        <PrimaryButton
          title="All Pets"
          small
          icon={<ArrowRight size={16} color={colors.onAccent} />}
          onPress={onShowAllPets}
          style={{ flexDirection: 'row-reverse' }}
        />
      </View>

      {/* Orbiting floating care badges around the pets */}
      <FloatingBadge style={{ right: 118, top: 18 }} delay={0}>
        <Utensils size={13} color={colors.orangeDark} />
      </FloatingBadge>
      <FloatingBadge style={{ right: 18, top: 14 }} delay={280}>
        <Heart size={13} color={colors.red} fill={colors.red} />
      </FloatingBadge>
      <FloatingBadge style={{ right: 132, bottom: 58 }} delay={540}>
        <Syringe size={13} color={colors.sageDark} />
      </FloatingBadge>

      <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: 86, bottom: 4 }, catStyle]}>
        <T size={52}>🐱</T>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: 2, bottom: -6 }, dogStyle]}>
        <T size={96}>🐶</T>
      </Animated.View>
    </View>
  );
}

export default function HomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { user, household, syncHousehold } = useAuth();
  const dash = useDashboard();
  const [filter, setFilter] = useState('All Pets');
  const [addOpen, setAddOpen] = useState(false);
  const [houseOpen, setHouseOpen] = useState(false);
  const scroll = useRef(null);
  const offsets = useRef({ body: 0, pets: 0 });
  const playedRevealRef = useRef(false);

  const data = dash.data;

  // 13-14s TikTok choreography shared values:
  // 1) Brand header ("PetCare+.") holds at the top of the curved backdrop while Categories pop in first
  // 2) Brand header fades out as Profile Row (Avatar + Household + XP + Bell) & Hero Banner pop in
  // 3) Pets carousel, Streak card & Care sections slide up from below
  const brandOut = useSharedValue(0);
  const catsIn = useSharedValue(0);
  const profileIn = useSharedValue(0);
  const bannerIn = useSharedValue(0);
  const bodyIn = useSharedValue(0);
  // 1 = idle loops (bobbing pets, badges, flame) run. Paused on blur so a hidden Home never
  // competes with the tab pill / other screens for UI-thread frames.
  const ambient = useSharedValue(0);
  const ambientAllowed = !reduced && !LITE_MOTION;
  const capsuleBob = useSharedValue(0);
  useAmbientLoop(capsuleBob, 1050, 0, ambient);

  useEffect(() => {
    if (reduced) {
      [brandOut, catsIn, profileIn, bannerIn, bodyIn].forEach((sv) => sv.set(1));
      return undefined;
    }
    return onSplashComplete(() => {
      if (playedRevealRef.current) return;
      playedRevealRef.current = true;
      // Direct UI-thread SharedValue hand-off — zero React setState re-render during the transition.
      catsIn.set(withSpring(1, { duration: 380, dampingRatio: 0.8 }));
      brandOut.set(withDelay(70, withTiming(1, { duration: 180, easing: EASE_OUT })));
      profileIn.set(withDelay(90, withSpring(1, { duration: 360, dampingRatio: 0.82 })));
      bannerIn.set(withDelay(100, withSpring(1, { duration: 400, dampingRatio: 0.8 })));
      bodyIn.set(withDelay(140, withSpring(1, { duration: 420, dampingRatio: 0.86 })));
      // Idle loops only start once the entrance has settled.
      if (ambientAllowed) ambient.set(withDelay(600, withTiming(1, { duration: 0 })));
    });
  }, [ambient, ambientAllowed, bannerIn, bodyIn, brandOut, catsIn, profileIn, reduced]);

  // Pause/resume idle loops on tab focus without re-rendering Home.
  useEffect(() => {
    const offFocus = navigation.addListener('focus', () => {
      if (ambientAllowed && playedRevealRef.current) ambient.set(1);
    });
    const offBlur = navigation.addListener('blur', () => ambient.set(0));
    return () => {
      offFocus();
      offBlur();
    };
  }, [ambient, ambientAllowed, navigation]);

  // NOTE: no navigation.preload here — preloaded screens are never frozen by BottomTabView,
  // which kept every tab rendering on each poll. First visits stay cheap via useDeferredRender.
  const brandWatermarkStyle = useAnimatedStyle(() => {
    const out = brandOut.get();
    return {
      opacity: 1 - out,
      transform: [{ translateY: -out * 12 }, { scale: 1 - out * 0.05 }],
    };
  });

  const profilePopStyle = useAnimatedStyle(() => {
    const p = profileIn.get();
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 14 }, { scale: 0.94 + p * 0.06 }],
    };
  });

  const bannerPopStyle = useAnimatedStyle(() => {
    const b = bannerIn.get();
    return {
      opacity: b,
      transform: [{ translateY: (1 - b) * -16 }, { scale: 0.9 + b * 0.1 }],
    };
  });

  const catsStageStyle = useAnimatedStyle(() => {
    const c = catsIn.get();
    return {
      opacity: c,
      transform: [{ translateY: (1 - c) * 18 }, { scale: 0.92 + c * 0.08 }],
    };
  });

  const bodyRiseStyle = useAnimatedStyle(() => {
    const r = bodyIn.get();
    return {
      opacity: r,
      transform: [{ translateY: (1 - r) * 32 }],
    };
  });

  const [celebration, dismissCelebration] = useMilestoneCelebration({
    userId: user?.id,
    streakDays: data?.streak?.days,
    level: data?.xp?.level,
    levelName: data?.xp?.name,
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
    <AmbientContext.Provider value={ambient}>
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingBottom: 190 }}
        refreshControl={<RefreshControl refreshing={dash.isRefetching} onRefresh={dash.refetch} tintColor={colors.orange} colors={[colors.orange]} />}>
        {/* Single continuous curved terracotta-amber header backdrop:
            At 0–220ms it shows the "PetCare+." brand watermark (like "Foodie." at 13s in the reference),
            then cross-fades & pops into the Profile Row (Avatar + Household + Name + XP + Bell)! */}
        <LinearGradient
          colors={[colors.ember, colors.orangeDark, colors.orangeDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroHeaderBackdrop, { paddingTop: insets.top + 12 }]}>
          <View style={styles.headerGlow} pointerEvents="none" />

          {/* Pre-profile brand watermark ("PetCare+.") that holds first then fades upward */}
          <Animated.View pointerEvents="none" style={[styles.brandWatermark, { top: insets.top + 18 }, brandWatermarkStyle]}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <T w="black" size={28} color={colors.onAccent} style={{ letterSpacing: -0.6 }}>
                PetCare+
              </T>
              <View style={styles.brandDot} />
            </View>
          </Animated.View>

          {/* Profile row pops into the header right as the brand watermark fades out */}
          <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, profilePopStyle]}>
            <AvatarXP
              light
              user={user}
              household={data?.household ?? household}
              xp={data?.xp}
              onPressAvatar={() => goTab('Profile')}
              onPressHousehold={() => setHouseOpen(true)}
              onPressXp={() => navigation.navigate('Rewards')}
            />
            <NotificationBell
              light
              onOpenSchedule={(date) => goTab('Schedule', date ? { date } : undefined)}
              onOpenPet={(petId) => navigation.navigate('PetDetail', { petId })}
            />
          </Animated.View>
        </LinearGradient>

        <View style={{ marginTop: -76 }}>
          <View style={{ padding: 20, paddingTop: 0, gap: 20 }} onLayout={(e) => (offsets.current.body = e.nativeEvent.layout.y)}>
            {/* Hero banner is always mounted so it never causes a post-splash mount hitch */}
            <Animated.View style={bannerPopStyle}>
              <LivingHeroBanner onShowAllPets={showAllPets} />
            </Animated.View>

            <View onLayout={(e) => (offsets.current.pets = e.nativeEvent.layout.y)}>
              {/* Categories pop in FIRST (while "PetCare+." is still in the curved header, matching 13-14s of the video) */}
              <Animated.View style={catsStageStyle}>
                <SectionTitle right={<SeeAll label="See all pets" onPress={showAllPets} />}>My Pets</SectionTitle>
                <View style={styles.catRow}>
                  {CATEGORIES.map((c, idx) => (
                    <CategoryCapsule
                      key={c.key}
                      item={c}
                      index={idx}
                      active={filter === c.key}
                      onPress={() => setFilter(c.key)}
                      catsIn={catsIn}
                      bob={capsuleBob}
                      reduced={reduced}
                    />
                  ))}
                </View>
              </Animated.View>

              {dash.isError && !data ? <ErrorState message={errorMessage(dash.error)} onRetry={dash.refetch} /> : null}
              {!data && dash.isLoading ? (
                <View style={{ gap: 16 }}>
                  <Skeleton height={168} radius={24} />
                  <Skeleton height={160} radius={28} />
                </View>
              ) : null}

              {data ? (
                <Animated.View style={bodyRiseStyle}>
                  {data.pets.length === 0 ? (
                    <EmptyState
                      title="No pets yet"
                      message="Add your first pet to start tracking feedings, care and records."
                      action={<PrimaryButton title="Add Pet" small onPress={() => setAddOpen(true)} />}
                    />
                  ) : (
                    <PetCarousel pets={pets} onPressPet={(petId) => navigation.navigate('PetDetail', { petId })} onAddPet={() => setAddOpen(true)} />
                  )}
                </Animated.View>
              ) : null}
            </View>

            {data ? (
              <Animated.View style={[{ gap: 20 }, bodyRiseStyle]}>
                <StreakCard streak={data.streak} onPress={() => navigation.navigate('Rewards')} />

                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <SummaryCard label="Total Pets" value={data.counts.pets} emoji="🐾" bg={colors.track} onPress={showAllPets} />
                  <SummaryCard label="Care Tasks Today" value={data.counts.tasks_today} emoji="✅" bg={colors.mint} onPress={() => goTab('Schedule')} />
                  <SummaryCard label="Upcoming Care" value={data.counts.upcoming_care} emoji="🔔" bg={colors.yellow} onPress={() => openCare('upcoming')} />
                </View>

                <View>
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
                                <IconBox bg={colors.track} size={44}>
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
                </View>

                <View>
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
                </View>
              </Animated.View>
            ) : null}
          </View>
        </View>
      </ScrollView>
      <AddPetSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      <HouseholdSheet visible={houseOpen} onClose={() => setHouseOpen(false)} />
      <CelebrationOverlay celebration={celebration} onDismiss={dismissCelebration} />
    </View>
    </AmbientContext.Provider>
  );
}

const styles = themedStyles(() => ({
  heroHeaderBackdrop: {
    paddingHorizontal: 20,
    paddingBottom: 92,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  brandWatermark: {
    position: 'absolute',
    left: 22,
    zIndex: 2,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.goldSoft,
    marginLeft: 2,
  },
  headerGlow: {
    position: 'absolute',
    right: -40,
    top: -30,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(253,230,138,0.14)',
  },
  floatingBadge: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.track,
  },
  catRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 14,
    marginBottom: 16,
  },
  catWrap: {
    flex: 1,
  },
  catPress: {
    height: 82,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
  },
  catPill: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
    borderRadius: 24,
  },
  catPillIdle: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catEmojiWrap: {
    marginBottom: 2,
  },
  catLabel: {
    letterSpacing: 0.2,
  },
}));
