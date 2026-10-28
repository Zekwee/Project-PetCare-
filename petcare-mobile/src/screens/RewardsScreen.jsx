import { ArrowLeft, Trophy } from 'lucide-react-native';
import { Image, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Badge from '../components/Badge';
import CelebrationOverlay, { useMilestoneCelebration } from '../components/CelebrationOverlay';
import StreakCard from '../components/StreakCard';
import { Card, ErrorState, FadeIn, PressableScale, ProgressBar, SectionTitle, Skeleton, T } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useRewards } from '../hooks/useApi';
import { errorMessage } from '../services/api';
import { colors, memberTint } from '../theme';

export default function RewardsScreen({ navigation }) {
  const { user } = useAuth();
  const q = useRewards();
  const d = q.data;
  const [celebration, dismissCelebration] = useMilestoneCelebration({
    userId: user?.id,
    streakDays: d?.streak?.days,
    badges: d?.badges,
    level: d?.xp?.level,
    levelName: d?.xp?.name,
  });
  const progress = d?.household_progress;
  const ratio = progress && progress.total ? progress.done / progress.total : 0;
  const levelFloor = d?.xp?.current_level_xp ?? 0;
  const levelSpan = Math.max(1, (d?.xp?.next_level_xp ?? 0) - levelFloor);
  const inLevelXp = Math.max(0, (d?.xp?.xp ?? 0) - levelFloor);
  const levelRatio = d?.xp?.next_level_xp ? inLevelXp / levelSpan : 1;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} tintColor={colors.orange} colors={[colors.orange]} />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
            <ArrowLeft size={20} color={colors.ink} />
          </PressableScale>
          <T w="black" size={24}>
            Rewards
          </T>
        </View>

        {q.isLoading ? (
          <View style={{ gap: 16 }}>
            <Skeleton height={130} radius={24} />
            <Skeleton height={140} radius={24} />
            <Skeleton height={200} radius={24} />
          </View>
        ) : null}
        {q.isError && !d ? <ErrorState message={errorMessage(q.error)} onRetry={q.refetch} /> : null}

        {d ? (
          <>
            <FadeIn delay={0} style={{ borderRadius: 24, padding: 20, backgroundColor: colors.orange }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View>
                  <T w="bold" size={14} color={colors.onAccent}>
                    Level {d.xp.level}
                  </T>
                  <T w="black" size={24} color={colors.onAccent}>
                    {d.xp.name}
                  </T>
                </View>
                <Trophy size={36} color={colors.onAccent} />
              </View>
              <View style={{ marginTop: 16 }}>
                <ProgressBar value={levelRatio} color={colors.onAccent} track="rgba(255,255,255,0.3)" height={14} />
              </View>
              <T w="bold" size={14} color={colors.onAccent} style={{ marginTop: 8 }}>
                {d.xp.next_level_xp
                  ? `${inLevelXp} / ${levelSpan} XP · ${d.xp.xp_to_next} XP to Level ${d.xp.level + 1}`
                  : `${d.xp.xp} XP · Max level reached`}
              </T>
            </FadeIn>

            <FadeIn delay={40}>
              <StreakCard streak={d.streak} />
            </FadeIn>

            <FadeIn delay={80}>
              <SectionTitle>Achievements</SectionTitle>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
                {d.badges.map((b) => (
                  <Badge key={b.key} badge={b} />
                ))}
              </View>
            </FadeIn>

            <FadeIn delay={120}>
              <SectionTitle>Weekly goals</SectionTitle>
              <Card style={{ padding: 16, gap: 16 }}>
                {d.weekly_goals.map((g) => (
                  <View key={g.key}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <T w="bold" size={15} style={{ flex: 1 }}>
                        {g.title}
                      </T>
                      <T w="bold" size={15} color={colors.mute}>
                        {g.current}/{g.target}
                      </T>
                    </View>
                    <View style={{ marginTop: 6 }}>
                      <ProgressBar value={g.current / g.target} />
                    </View>
                  </View>
                ))}
              </Card>
            </FadeIn>

            <FadeIn delay={160}>
              <SectionTitle>Household teamwork</SectionTitle>
              <Card style={{ padding: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row' }}>
                    {progress.members.map((m, i) => (
                      <View key={m.id} style={{ marginLeft: i ? -8 : 0, width: 40, height: 40, borderRadius: 20, backgroundColor: memberTint(m.id).tint, borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                        {m.avatar_photo_url ? <Image source={{ uri: m.avatar_photo_url }} style={{ width: 36, height: 36 }} /> : <T size={20}>{m.avatar}</T>}
                      </View>
                    ))}
                  </View>
                  <T w="extra" size={14} color={colors.sageDark}>
                    {progress.done} of {progress.total} tasks done
                  </T>
                </View>
                <View style={{ marginTop: 12 }}>
                  <ProgressBar value={ratio} height={12} />
                </View>
                <T w="regular" size={14} color={colors.mute} style={{ marginTop: 8 }}>
                  {progress.total === 0 ? 'Add tasks to see how your household is doing this week.' : 'Great teamwork! Everyone at home is helping out.'}
                </T>
              </Card>
            </FadeIn>
          </>
        ) : null}
      </ScrollView>
      <CelebrationOverlay celebration={celebration} onDismiss={dismissCelebration} />
    </SafeAreaView>
  );
}
