import { Check, Flame, Info } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { colors } from '../theme';
import { streakProgress } from '../utils/care';
import { Card, FadeIn, PressableScale, T, useAmbientLoop } from './ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PERIOD_LABELS = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

export default function StreakCard({ streak, onPress, compact }) {
  const [showRule, setShowRule] = useState(false);
  const flicker = useSharedValue(0);
  useAmbientLoop(flicker, 680);

  const flameStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -flicker.get() * 2.5 },
      { scale: 0.94 + flicker.get() * 0.14 },
      { rotate: `${(flicker.get() - 0.5) * 9}deg` },
    ],
  }));

  const days = streak?.days ?? 0;
  const week = streak?.week ?? [];
  const today = streak?.today;
  const message =
    days >= 7
      ? 'Amazing! Your household is building a healthy care routine.'
      : days > 0
        ? 'Nice start! Every day of care counts.'
        : 'Do 3 care tasks today, morning, afternoon and evening, to start your streak.';

  const Body = (
    <Card style={{ padding: 16, backgroundColor: colors.yellow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 16,
            backgroundColor: colors.orange,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Animated.View style={flameStyle}>
            <Flame size={26} color={colors.onAccent} fill={colors.onAccent} />
          </Animated.View>
        </View>
        <View style={{ flex: 1 }}>
          <T w="bold" size={13} color={colors.mute}>
            Daily Care Streak
          </T>
          <T w="extra" size={18}>
            {days}-Day Care Streak
          </T>
        </View>
        <T w="black" size={30} color={colors.orange}>
          {days}
          <T w="bold" size={13} color={colors.orange}>
            {' '}
            days
          </T>
        </T>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}>
        {DAYS.map((d, i) => (
          <View key={d} style={{ alignItems: 'center', gap: 6 }}>
            <View
              accessibilityLabel={`${d}: ${week[i] ? 'goal met' : 'goal not met'}`}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: week[i] ? colors.sageDark : colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              {week[i] ? <Check size={18} color={colors.onTint} strokeWidth={3} /> : null}
            </View>
            <T w="bold" size={13} color={colors.mute}>
              {compact ? d[0] : d}
            </T>
          </View>
        ))}
      </View>
      {today && !compact ? (
        <View style={{ marginTop: 14, gap: 8 }} accessible accessibilityLabel={streakProgress(today)}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {Object.entries(today.periods ?? {}).map(([name, done]) => (
              <View
                key={name}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 6,
                  borderRadius: 12,
                  backgroundColor: done ? colors.sageDark : colors.border,
                }}>
                <T w="extra" size={12} color={done ? colors.onTint : colors.mute}>
                  {done ? '✓ ' : ''}
                  {PERIOD_LABELS[name] ?? name}
                </T>
              </View>
            ))}
          </View>
          <T w="bold" size={13} color={colors.mute}>
            {streakProgress(today)}
          </T>
        </View>
      ) : null}
      {compact ? null : (
        <T w="bold" size={14} color={colors.mute} style={{ marginTop: 12 }}>
          {message}
        </T>
      )}
      {streak?.rule && !compact ? (
        <View style={{ marginTop: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showRule }}
            onPress={() => setShowRule((v) => !v)}
            hitSlop={8}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, opacity: pressed ? 0.6 : 1 })}>
            <Info size={16} color={colors.orangeDark} />
            <T w="extra" size={13} color={colors.orangeDark}>
              {showRule ? 'Hide how it works' : 'How is this calculated?'}
            </T>
          </Pressable>
          {showRule ? (
            <FadeIn>
              <T w="regular" size={13} color={colors.mute} style={{ marginTop: 4 }}>
                {streak.rule}
              </T>
            </FadeIn>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
  return onPress ? (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${days} day care streak. Open rewards`} onPress={onPress}>
      {Body}
    </PressableScale>
  ) : (
    Body
  );
}
