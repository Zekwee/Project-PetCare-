import * as SecureStore from 'expo-secure-store';
import { Flame, Trophy } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius, shadow, themedStyles, themedObj } from '../theme';
import { EASE_IN_OUT, EASE_OUT, hapticSuccess, T, useReducedMotion } from './ui';

const isWeb = Platform.OS === 'web';
const memoryCache = new Map();

const CONFETTI_COLORS = themedObj(() => [colors.orange, colors.sage, colors.gold, colors.pink, colors.blue, colors.orangeDark]);
const GLYPHS = { 3: '🐾', 11: '✨', 19: '🐾', 26: '⭐' };

// 30 deterministic particles in two waves: an outward burst, then a trailing
// wave that arcs and falls with gravity so it reads as real confetti.
const PARTICLES = Array.from({ length: 30 }, (_, i) => {
  const wave = i < 20 ? 0 : 1;
  const angle = ((i * 137 + 24) % 360) * (Math.PI / 180);
  const distance = wave === 0 ? 110 + (i % 5) * 28 : 72 + (i % 4) * 22;
  return {
    id: i,
    glyph: GLYPHS[i] ?? null,
    dx: Math.cos(angle) * distance,
    dy: Math.sin(angle) * distance - 36,
    fall: 150 + (i % 4) * 55,
    rotate: (i % 2 === 0 ? 1 : -1) * (180 + (i % 5) * 70),
    duration: 700 + (i % 5) * 110 + wave * 180,
    delay: wave === 0 ? i * 16 : 200 + i * 20,
    w: i % 3 === 2 ? 4 : 8 + (i % 3),
    h: i % 3 === 2 ? 14 : 8 + (i % 3),
    round: i % 3 === 0,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  };
});

// Rising ember sparks that loop around the hero icon (streak / level).
const EMBERS = Array.from({ length: 9 }, (_, i) => ({
  id: i,
  dx: (i % 2 === 0 ? -1 : 1) * (6 + (i % 4) * 9),
  rise: 70 + (i % 4) * 20,
  delay: i * 150,
  duration: 1100 + (i % 3) * 300,
  size: 4 + (i % 3),
}));

async function readMilestones(key) {
  if (memoryCache.has(key)) return memoryCache.get(key);
  try {
    const raw = isWeb ? globalThis.localStorage?.getItem(key) : await SecureStore.getItemAsync(key);
    const parsed = raw ? JSON.parse(raw) : { streakDays: null, unlockedKeys: null };
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return { streakDays: null, unlockedKeys: null };
  }
}

async function writeMilestones(key, value) {
  memoryCache.set(key, value);
  try {
    const raw = JSON.stringify(value);
    if (isWeb) globalThis.localStorage?.setItem(key, raw);
    else await SecureStore.setItemAsync(key, raw);
  } catch {
    // storage is best-effort
  }
}

export function useMilestoneCelebration({ userId, streakDays, badges, level, levelName }) {
  const [celebration, setCelebration] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    if (streakDays == null && !Array.isArray(badges) && level == null) return undefined;
    let active = true;
    const storeKey = `petcare_milestones_${userId}`;

    readMilestones(storeKey).then((prev) => {
      if (!active) return;
      const next = {
        streakDays: prev.streakDays ?? null,
        unlockedKeys: Array.isArray(prev.unlockedKeys) ? prev.unlockedKeys : null,
        level: prev.level ?? null,
      };
      let event = null;

      if (typeof level === 'number') {
        if (next.level === null) {
          next.level = level;
        } else if (level > next.level) {
          next.level = level;
          event = {
            kind: 'level',
            number: level,
            title: 'Level Reached!',
            subtitle: levelName ? `You're now a ${levelName} — keep the care streak going!` : 'Your pets feel the love!',
          };
        } else if (level < next.level) {
          next.level = level;
        }
      }

      if (typeof streakDays === 'number') {
        if (next.streakDays === null) {
          next.streakDays = streakDays;
        } else if (streakDays > next.streakDays && streakDays > 0) {
          next.streakDays = streakDays;
          if (!event) {
            event = {
              kind: 'streak',
              number: streakDays,
              title: `Day${streakDays > 1 ? 's' : ''} Care Streak!`,
              subtitle: 'Morning, afternoon, and evening care complete — keep the routine going!',
            };
          }
        } else if (streakDays < next.streakDays) {
          next.streakDays = streakDays;
        }
      }

      if (Array.isArray(badges)) {
        const unlocked = badges.filter((b) => b.unlocked);
        const unlockedKeys = unlocked.map((b) => b.key);
        if (next.unlockedKeys === null) {
          next.unlockedKeys = unlockedKeys;
        } else {
          const fresh = unlocked.find((b) => !next.unlockedKeys.includes(b.key));
          next.unlockedKeys = Array.from(new Set([...next.unlockedKeys, ...unlockedKeys]));
          if (fresh && !event) {
            event = {
              kind: 'badge',
              emoji: fresh.emoji,
              title: `${fresh.name} Unlocked!`,
              subtitle: fresh.description,
            };
          }
        }
      }

      writeMilestones(storeKey, next);
      if (event) setCelebration(event);
    });

    return () => {
      active = false;
    };
  }, [userId, streakDays, badges, level, levelName]);

  const dismiss = useCallback(() => setCelebration(null), []);
  return [celebration, dismiss];
}

function ConfettiPiece({ spec }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withDelay(spec.delay, withTiming(1, { duration: spec.duration, easing: EASE_OUT })));
  }, [progress, spec.delay, spec.duration]);

  const style = useAnimatedStyle(() => {
    const p = progress.get();
    const fade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
    return {
      opacity: Math.max(0, Math.min(1, fade)),
      transform: [
        { translateX: p * spec.dx },
        { translateY: p * spec.dy + p * p * spec.fall },
        { rotate: `${p * spec.rotate}deg` },
        { scale: 1 - p * 0.25 },
      ],
    };
  });

  if (spec.glyph) {
    return (
      <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, style]}>
        <T size={18}>{spec.glyph}</T>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: spec.w,
          height: spec.h,
          borderRadius: spec.round ? spec.w / 2 : 3,
          backgroundColor: spec.color,
        },
        style,
      ]}
    />
  );
}

function EmberPiece({ spec, color }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withDelay(spec.delay, withRepeat(withTiming(1, { duration: spec.duration, easing: EASE_IN_OUT }), -1, false)),
    );
  }, [progress, spec.delay, spec.duration]);

  const style = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: Math.sin(p * Math.PI) * 0.9,
      transform: [{ translateX: spec.dx * p }, { translateY: -spec.rise * p }, { scale: 0.5 + p * 0.55 }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', width: spec.size, height: spec.size, borderRadius: spec.size / 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

function PulseRing({ color, delay }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withDelay(delay, withTiming(1, { duration: 800, easing: EASE_OUT })));
  }, [progress, delay]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - progress.get()),
    transform: [{ scale: 0.7 + progress.get() * 1.9 }],
  }));

  return <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: color }, style]} />;
}

export default function CelebrationOverlay({ celebration, onDismiss }) {
  const reduced = useReducedMotion();
  const backdropOpacity = useSharedValue(0);
  const cardOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.6);
  const badgeScale = useSharedValue(0.6);
  const iconPulse = useSharedValue(0);
  const numberScale = useSharedValue(0.5);
  const timerRef = useRef(null);
  const closingRef = useRef(false);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    clearTimeout(timerRef.current);
    backdropOpacity.set(withTiming(0, { duration: 180, easing: EASE_OUT }));
    cardOpacity.set(withTiming(0, { duration: 180, easing: EASE_OUT }));
    setTimeout(() => {
      closingRef.current = false;
      onDismiss?.();
    }, 185);
  }, [backdropOpacity, cardOpacity, onDismiss]);

  useEffect(() => {
    if (!celebration) return undefined;
    closingRef.current = false;
    hapticSuccess();

    backdropOpacity.set(0);
    cardOpacity.set(0);
    backdropOpacity.set(withTiming(1, { duration: 200, easing: EASE_OUT }));
    cardOpacity.set(withTiming(1, { duration: 200, easing: EASE_OUT }));

    if (reduced) {
      cardScale.set(1);
      badgeScale.set(1);
      numberScale.set(1);
      iconPulse.set(0);
    } else {
      cardScale.set(0.6);
      badgeScale.set(0.6);
      numberScale.set(0.5);
      cardScale.set(withSpring(1, { duration: 420, dampingRatio: 0.72 }));
      badgeScale.set(withDelay(80, withSpring(1, { duration: 480, dampingRatio: 0.55 })));
      numberScale.set(withDelay(220, withSpring(1, { duration: 420, dampingRatio: 0.62 })));
      iconPulse.set(0);
      iconPulse.set(withDelay(560, withRepeat(withTiming(1, { duration: 620, easing: EASE_IN_OUT }), -1, true)));
    }

    timerRef.current = setTimeout(close, 3400);
    return () => clearTimeout(timerRef.current);
  }, [badgeScale, backdropOpacity, cardOpacity, cardScale, celebration, close, reduced, iconPulse, numberScale]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
    transform: [{ scale: cardScale.get() }],
  }));

  const iconStyle = useAnimatedStyle(() => {
    const pulse = iconPulse.get();
    return {
      transform: [{ scale: badgeScale.get() * (1 + pulse * 0.06) }, { rotate: `${(pulse - 0.5) * 5}deg` }],
    };
  });

  const numberStyle = useAnimatedStyle(() => ({
    transform: [{ scale: numberScale.get() }],
  }));

  if (!celebration) return null;

  const kindColor =
    celebration.kind === 'streak' ? colors.orange : celebration.kind === 'level' ? colors.gold : colors.yellow;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${celebration.title}. ${celebration.subtitle}. Tap to dismiss`}
        onPress={close}
        style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
        <View style={styles.center} pointerEvents="box-none">
          {!reduced ? (
            <View style={styles.confettiAnchor} pointerEvents="none">
              {PARTICLES.map((p) => (
                <ConfettiPiece key={p.id} spec={p} />
              ))}
            </View>
          ) : null}

          <Animated.View
            accessibilityViewIsModal
            style={[styles.card, shadow, { borderColor: kindColor }, cardStyle]}>
            <View style={styles.iconStage}>
              {!reduced ? (
                <>
                  <View style={[styles.glow, { backgroundColor: kindColor }]} />
                  <PulseRing color={kindColor} delay={100} />
                  <PulseRing color={kindColor} delay={330} />
                  {celebration.kind !== 'badge' ? (
                    <View style={styles.emberAnchor} pointerEvents="none">
                      {EMBERS.map((e) => (
                        <EmberPiece key={e.id} spec={e} color={kindColor} />
                      ))}
                    </View>
                  ) : null}
                </>
              ) : null}
              <Animated.View style={[styles.iconWrap, { backgroundColor: kindColor }, iconStyle]}>
                {celebration.kind === 'streak' ? (
                  <Flame size={40} color={colors.onAccent} fill={colors.onAccent} />
                ) : celebration.kind === 'level' ? (
                  <Trophy size={38} color={colors.onAccent} />
                ) : (
                  <T size={40}>{celebration.emoji ?? '🏆'}</T>
                )}
              </Animated.View>
            </View>
            <T w="extra" size={12} color={kindColor === colors.yellow ? colors.orangeDark : kindColor} style={{ letterSpacing: 0.8 }}>
              {celebration.kind === 'streak' ? 'STREAK MILESTONE' : celebration.kind === 'level' ? 'LEVEL UP!' : 'NEW ACHIEVEMENT'}
            </T>
            {typeof celebration.number === 'number' ? (
              <Animated.View style={numberStyle}>
                <T w="black" size={52} color={kindColor} style={{ lineHeight: 56, marginTop: -4 }}>
                  {celebration.number}
                </T>
              </Animated.View>
            ) : null}
            <T w="black" size={22} style={{ textAlign: 'center' }}>
              {celebration.title}
            </T>
            {celebration.subtitle ? (
              <T w="regular" size={14} color={colors.mute} style={{ textAlign: 'center', lineHeight: 20 }}>
                {celebration.subtitle}
              </T>
            ) : null}
          </Animated.View>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  backdrop: {
    backgroundColor: 'rgba(30,24,20,0.62)',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  confettiAnchor: {
    position: 'absolute',
    width: 1,
    height: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: colors.cream,
    borderRadius: radius.card,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
  },
  iconStage: {
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  glow: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    opacity: 0.22,
  },
  ring: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2.5,
  },
  emberAnchor: {
    position: 'absolute',
    top: 26,
    left: '50%',
    width: 1,
    height: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    borderWidth: 3,
    borderColor: colors.white,
  },
}));
