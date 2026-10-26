import { LinearGradient } from 'expo-linear-gradient';
import { PawPrint } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';
import { EASE_IN_OUT, EASE_OUT, T, useReducedMotion } from './ui';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Heartbeat in a 360x100 box: a beat on each side, flat in the middle where the paw badge lands.
const POINTS = [
  [0, 50], [70, 50], [78, 36], [88, 64], [98, 14], [110, 84], [120, 50],
  [240, 50], [250, 50], [258, 40], [266, 50], [276, 50], [284, 22], [294, 76], [302, 50], [360, 50],
];
const LINE = `M${POINTS.map(([x, y]) => `${x} ${y}`).join(' L')}`;
const LINE_LENGTH = POINTS.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - POINTS[i][0], y - POINTS[i][1]), 0);

const SPARKLES = [
  { top: '18%', left: '14%', size: 14, delay: 0 },
  { top: '26%', left: '78%', size: 10, delay: 260 },
  { top: '64%', left: '10%', size: 10, delay: 520 },
  { top: '70%', left: '84%', size: 16, delay: 140 },
  { top: '38%', left: '50%', size: 8, delay: 380 },
  { top: '82%', left: '46%', size: 12, delay: 640 },
];

const DRAW_MS = 800;
const BADGE_AT = DRAW_MS - 120;
const TEXT_AT = BADGE_AT + 260;
const HOLD_MS = TEXT_AT + 520;

function Sparkle({ top, left, size, delay, reduced }) {
  const o = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    o.set(withDelay(delay, withRepeat(withSequence(withTiming(0.9, { duration: 420 }), withTiming(0.15, { duration: 520 })), -1, true)));
  }, [delay, o, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ scale: 0.6 + o.get() * 0.4 }] }));
  return (
    <Animated.View style={[{ position: 'absolute', top, left, width: size, height: size }, style]}>
      <View style={[styles.sparkBar, { width: size, height: 2, top: size / 2 - 1 }]} />
      <View style={[styles.sparkBar, { width: 2, height: size, left: size / 2 - 1 }]} />
    </Animated.View>
  );
}

function Ripple({ start, reduced }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    p.set(withDelay(start, withTiming(1, { duration: 900, easing: EASE_OUT })));
  }, [p, reduced, start]);
  const style = useAnimatedStyle(() => ({
    opacity: p.get() === 0 ? 0 : 0.55 * (1 - p.get()),
    transform: [{ scale: 1 + p.get() * 1.6 }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.ripple, style]} />;
}

/** One-time cold-start intro: heartbeat draws in, the paw badge pops with ripples, then the app is revealed. */
export default function SplashIntro() {
  const { status } = useAuth();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const [done, setDone] = useState(false);
  const [played, setPlayed] = useState(false);

  const draw = useSharedValue(0);
  const badge = useSharedValue(0);
  const text = useSharedValue(0);
  const exit = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      badge.set(1);
      text.set(1);
      draw.set(1);
      const t = setTimeout(() => setPlayed(true), 450);
      return () => clearTimeout(t);
    }
    draw.set(withTiming(1, { duration: DRAW_MS, easing: EASE_IN_OUT }));
    badge.set(withDelay(BADGE_AT, withSpring(1, { duration: 500, dampingRatio: 0.6 })));
    text.set(withDelay(TEXT_AT, withTiming(1, { duration: 320, easing: EASE_OUT })));
    const t = setTimeout(() => setPlayed(true), HOLD_MS);
    return () => clearTimeout(t);
  }, [badge, draw, reduced, text]);

  const ready = status !== 'loading';
  const leaving = played && ready;

  useEffect(() => {
    if (!leaving) return;
    exit.set(withTiming(1, { duration: reduced ? 200 : 380, easing: EASE_OUT }, (finished) => {
      if (finished) scheduleOnRN(setDone, true);
    }));
  }, [exit, leaving, reduced]);

  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: LINE_LENGTH * (1 - draw.get()) }));
  const lineStyle = useAnimatedStyle(() => ({ opacity: 1 - badge.get() * 0.55 }));
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, badge.get() * 1.6),
    transform: [{ scale: 0.6 + badge.get() * 0.4 }],
  }));
  const textStyle = useAnimatedStyle(() => ({ opacity: text.get(), transform: [{ translateY: (1 - text.get()) * 10 }] }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.get() }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + exit.get() * 0.08 }] }));

  if (done) return null;

  const lineWidth = Math.min(width, 520);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 100 }, rootStyle]} pointerEvents={leaving ? 'none' : 'auto'}>
      <Pressable accessibilityLabel="PetCare+ is loading" style={StyleSheet.absoluteFill} onPress={() => setPlayed(true)}>
        <LinearGradient colors={['#FB923C', colors.orange, colors.orangeDark]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
        {SPARKLES.map((s) => (
          <Sparkle key={`${s.top}-${s.left}`} {...s} reduced={reduced} />
        ))}
        <Animated.View style={[styles.center, contentStyle]}>
          <Animated.View style={lineStyle}>
            <Svg width={lineWidth} height={(lineWidth * 100) / 360} viewBox="0 0 360 100">
              <AnimatedPath
                d={LINE}
                fill="none"
                stroke="#fff"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={`${LINE_LENGTH} ${LINE_LENGTH}`}
                animatedProps={lineProps}
              />
            </Svg>
          </Animated.View>
          <View style={styles.badgeSlot} pointerEvents="none">
            <Ripple start={BADGE_AT + 80} reduced={reduced} />
            <Ripple start={BADGE_AT + 340} reduced={reduced} />
            <Animated.View style={[styles.badge, badgeStyle]}>
              <PawPrint size={40} color={colors.orangeDark} fill={colors.orangeDark} />
            </Animated.View>
          </View>
          <Animated.View style={[styles.wordmark, textStyle]}>
            <T w="black" size={34} color="#fff">
              PetCare+
            </T>
            <T w="bold" size={15} color="#FFEDD5">
              Care for every paw
            </T>
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  badgeSlot: { position: 'absolute', alignItems: 'center', justifyContent: 'center', width: 88, height: 88 },
  badge: {
    width: 84,
    height: 84,
    borderRadius: 26,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#7C2D12',
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  ripple: { position: 'absolute', width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: '#fff' },
  wordmark: { position: 'absolute', top: '62%', alignItems: 'center', gap: 2 },
  sparkBar: { position: 'absolute', backgroundColor: '#fff', borderRadius: 1 },
});
