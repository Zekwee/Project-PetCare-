import { ChevronRight, Syringe } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AddPetSheet from '../components/AddPetSheet';
import AvatarXP from '../components/AvatarXP';
import { RecentRow, UpcomingRow } from '../components/CareRow';
import CelebrationOverlay, { useMilestoneCelebration } from '../components/CelebrationOverlay';
import HouseholdSheet from '../components/HouseholdSheet';
import NotificationBell from '../components/NotificationBell';
import PetCarousel from '../components/PetCarousel';
import { PetTypeIcon } from '../components/PetGlyphs';
import PetLoveScene from '../components/PetLoveScene';
import { onSplashComplete } from '../components/SplashIntro';
import StreakCard from '../components/StreakCard';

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
import { useDashboard, usePets } from '../hooks/useApi';
import { errorMessage } from '../services/api';
import { colors, shadow, terracotta, themedStyles } from '../theme';
import { formatDate } from '../utils/format';
import { buildHomeCategories, matchesCategory } from '../utils/petType';

const SeeAll = ({ label, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
    <T w="extra" size={14} color={colors.orangeDark}>
      See All
    </T>
  </Pressable>
);

/**
 * TikTok Foodie-style vertical category capsule with a floating icon that pops out of the top
 * and gently bobs while selected. Staggered entrance is driven by the parent `catsIn` shared value
 * so all 4 capsules pop in right when the Home reveal choreography runs.
 */
function CategoryCapsule({ item, index, active, onPress, catsIn, bob, reduced, compact }) {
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

  // One shared bob loop drives the whole row; a continuous sine phase-offset keeps the icons
  // drifting out of sync so they float instead of bobbing in unison (no modulo wrap — that
  // caused a visible pop when the value wrapped). The active capsule still lifts and scales.
  const iconStyle = useAnimatedStyle(() => {
    const a = activeSV.get();
    const b = 0.5 + 0.5 * Math.sin(bob.get() * Math.PI * 2 + index * 1.4);
    return {
      transform: [
        { translateY: -a * 6 - b * (active ? 3 : 4) },
        { scale: 1 + a * 0.18 },
      ],
    };
  });

  return (
    <Animated.View style={[compact ? styles.catWrapScroll : styles.catWrap, cardStyle]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${item.label} filter`}
        unstable_pressDelay={0}
        onPress={() => {
          if (!active) hapticSelection();
          onPress();
        }}
        style={({ pressed }) => [styles.catPress, pressed && { opacity: 0.7 }]}>
        {active ? (
          <LinearGradient
            colors={terracotta}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.catPill}
          />
        ) : (
          <View style={[styles.catPill, styles.catPillIdle]} />
        )}
        <Animated.View style={[styles.catEmojiWrap, iconStyle]}>
          <PetTypeIcon typeKey={item.iconKey} size={30} color={active ? colors.onAccent : colors.ink} strokeWidth={2} />
        </Animated.View>
        <T w="extra" size={13} color={active ? colors.onAccent : colors.ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.catLabel}>
          {item.label}
        </T>
      </Pressable>
    </Animated.View>
  );
}

function LivingHeroBanner() {

  return (
    <LinearGradient
      colors={[colors.tan, colors.tanDeep]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        {
          borderRadius: 20,
          padding: 20,
          minHeight: 140,
          overflow: 'hidden',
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

      <T w="black" size={26} style={{ width: '58%', lineHeight: 29 }}>
        Care together, every day
      </T>

      {/* Our own layered scene — owner petting the dog, pets licking, hearts bursting */}
      <View pointerEvents="none" style={{ position: 'absolute', right: -4, bottom: -10 }}>
        <PetLoveScene size={136} />
      </View>
    </LinearGradient>
  );
}

export default function HomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { user, household, syncHousehold } = useAuth();
  const dash = useDashboard();
  const petQuery = usePets();
  const [filter, setFilter] = useState('All Pets');
  const [addOpen, setAddOpen] = useState(false);
  const [houseOpen, setHouseOpen] = useState(false);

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
  useAmbientLoop(capsuleBob, 2800, 0, ambient);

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
  // Pets use their lightweight endpoint so My Pets does not wait for care/streak dashboard work.
  const rawPets = petQuery.data ?? data?.pets;
  const availableCategories = buildHomeCategories(rawPets);

  const activeFilter = availableCategories.some((c) => c.key === filter) ? filter : 'All Pets';
  const pets = (rawPets ?? []).filter((p) => matchesCategory(p, activeFilter));
  const goTab = (name, params) => navigation.navigate(name, params);
  const openCare = (tab) => navigation.navigate('Care', { tab });

  return (
    <AmbientContext.Provider value={ambient}>
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 190 }}
        refreshControl={
          <RefreshControl
            refreshing={dash.isRefetching || petQuery.isRefetching}
            onRefresh={() => Promise.all([dash.refetch(), petQuery.refetch()])}
            tintColor={colors.orange}
            colors={[colors.orange]}
          />
        }>
        {/* Single continuous curved terracotta-amber header backdrop:
            At 0–220ms it shows the "PetCare+." brand watermark (like "Foodie." at 13s in the reference),
            then cross-fades & pops into the Profile Row (Avatar + Household + Name + XP + Bell)! */}
        <LinearGradient
          colors={terracotta}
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
          <View style={{ padding: 20, paddingTop: 0, gap: 20 }}>
            {/* Hero banner is always mounted so it never causes a post-splash mount hitch */}
            <Animated.View style={bannerPopStyle}>
              <LivingHeroBanner />
            </Animated.View>

            {data && data.pets?.length > 0 && (data.care.upcoming.length > 0 || data.upcoming_care.length > 0 || data.care.recent.length > 0) ? (
              <Animated.View style={[{ gap: 20 }, bodyRiseStyle]}>
                {data.care.upcoming.length > 0 || data.upcoming_care.length > 0 ? (
                  <View>
                    <SectionTitle right={<SeeAll label="See all upcoming care" onPress={() => openCare('upcoming')} />}>Upcoming Care</SectionTitle>
                    <T w="regular" size={13} color={colors.mute} style={{ marginTop: -6, marginBottom: 10 }}>
                      {data.counts.tasks_today} due today · {data.counts.upcoming_care} coming up
                    </T>
                    <View style={{ gap: 8 }}>
                      {data.care.upcoming.map((t, i) => (
                        <Animated.View key={t.id} entering={reduced ? undefined : FadeInDown.delay(i * 75).springify()}>
                          <UpcomingRow item={t} onPress={() => openCare('upcoming')} />
                        </Animated.View>
                      ))}
                      {data.care.upcoming.length < 3
                        ? data.upcoming_care.slice(0, 3 - data.care.upcoming.length).map((r, i) => (
                            <Animated.View key={`r${r.id}`} entering={reduced ? undefined : FadeInDown.delay((data.care.upcoming.length + i) * 75).springify()}>
                            <PressableScale accessibilityRole="button" onPress={() => navigation.navigate('PetDetail', { petId: r.pet_id })}>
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
                            </Animated.View>
                          ))
                        : null}
                    </View>
                  </View>
                ) : null}

                {data.care.recent.length > 0 ? (
                  <View>
                    <SectionTitle right={<SeeAll label="See all recent care" onPress={() => openCare('recent')} />}>Recent Care</SectionTitle>
                    <View style={{ gap: 8 }}>
                      {data.care.recent.map((item, i) => (
                        <Animated.View key={item.key} entering={reduced ? undefined : FadeInDown.delay(i * 75).springify()}>
                          <RecentRow item={item} onPress={() => navigation.navigate('PetDetail', { petId: item.pet_id })} />
                        </Animated.View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </Animated.View>
            ) : null}

            <View>
              {availableCategories.length > 0 ? (
                <Animated.View style={catsStageStyle}>
                  <SectionTitle>My Pets</SectionTitle>
                  {availableCategories.length > 4 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScrollRow}>
                      {availableCategories.map((c, idx) => (
                        <CategoryCapsule
                          key={c.key}
                          item={c}
                          index={idx}
                          active={activeFilter === c.key}
                          onPress={() => setFilter(c.key)}
                          catsIn={catsIn}
                          bob={capsuleBob}
                          reduced={reduced}
                          compact
                        />
                      ))}
                    </ScrollView>
                  ) : (
                    <View style={styles.catRow}>
                      {availableCategories.map((c, idx) => (
                        <CategoryCapsule
                          key={c.key}
                          item={c}
                          index={idx}
                          active={activeFilter === c.key}
                          onPress={() => setFilter(c.key)}
                          catsIn={catsIn}
                          bob={capsuleBob}
                          reduced={reduced}
                        />
                      ))}
                    </View>
                  )}
                </Animated.View>
              ) : null}

              {petQuery.isError && !rawPets ? <ErrorState message={errorMessage(petQuery.error)} onRetry={petQuery.refetch} /> : null}
              {!rawPets && petQuery.isLoading ? (
                <View style={{ gap: 16 }}>
                  <Skeleton height={168} radius={24} />
                  <Skeleton height={160} radius={28} />
                </View>
              ) : null}

              {rawPets ? (
                <Animated.View style={bodyRiseStyle}>
                  {rawPets.length === 0 ? (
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

            {data && data.pets.length > 0 ? (
              <Animated.View style={bodyRiseStyle}>
                <StreakCard streak={data.streak} onPress={() => navigation.navigate('Rewards')} />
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

  catRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 14,
    marginBottom: 16,
  },
  catScrollRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 14,
    marginBottom: 16,
  },
  catWrap: {
    flex: 1,
  },
  catWrapScroll: {
    width: 92,
  },
  catPress: {
    height: 82,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
    paddingHorizontal: 6,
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
