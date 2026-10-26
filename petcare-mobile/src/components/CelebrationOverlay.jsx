import * as SecureStore from 'expo-secure-store';
import { Flame, Trophy } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { colors, radius, shadow } from '../theme';
import { EASE_OUT, hapticSuccess, T, useReducedMotion } from './ui';

const isWeb = Platform.OS === 'web';
const memoryCache = new Map();

const CONFETTI_COLORS = [colors.orange, colors.sage, '#FBBF24', '#F472B6', '#60A5FA', colors.orangeDark];

// 12 deterministic radial particles: 600–900ms duration, staggered 25ms each.
const PARTICLES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 30 + (i % 2 === 0 ? 8 : -8)) * (Math.PI / 180);
  const distance = 92 + (i % 3) * 22;
  return {
    id: i,
    dx: Math.cos(angle) * distance,
    dy: Math.sin(angle) * distance - 14,
    rotate: (i % 2 === 0 ? 1 : -1) * (140 + (i % 4) * 35),
    duration: 640 + (i % 4) * 75,
    delay: i * 25,
    size: i % 3 === 0 ? 10 : 8,
    round: i % 2 === 0,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  };
});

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
            title: `Level ${level} Reached!`,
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
              title: `${streakDays}-Day Care Streak!`,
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
        { translateY: p * spec.dy },
        { rotate: `${p * spec.rotate}deg` },
        { scale: 1 - p * 0.25 },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: spec.size,
          height: spec.size,
          borderRadius: spec.round ? spec.size / 2 : 3,
          backgroundColor: spec.color,
        },
        style,
      ]}
    />
  );
}

export default function CelebrationOverlay({ celebration, onDismiss }) {
  const reduced = useReducedMotion();
  const backdropOpacity = useSharedValue(0);
  const cardOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.6);
  const badgeScale = useSharedValue(0.6);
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
    } else {
      cardScale.set(0.6);
      badgeScale.set(0.6);
      cardScale.set(withSpring(1, { duration: 400, dampingRatio: 0.8 }));
      badgeScale.set(withSpring(1, { duration: 400, dampingRatio: 0.8 }));
    }

    timerRef.current = setTimeout(close, 2500);
    return () => clearTimeout(timerRef.current);
  }, [badgeScale, backdropOpacity, cardOpacity, cardScale, celebration, close, reduced]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
    transform: [{ scale: cardScale.get() }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.get() }],
  }));

  if (!celebration) return null;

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
            style={[styles.card, shadow, cardStyle]}>
            <Animated.View
              style={[
                styles.iconWrap,
                {
                  backgroundColor:
                    celebration.kind === 'streak' ? colors.orange : celebration.kind === 'level' ? '#F59E0B' : colors.yellow,
                },
                iconStyle,
              ]}>
              {celebration.kind === 'streak' ? (
                <Flame size={40} color="#fff" fill="#fff" />
              ) : celebration.kind === 'level' ? (
                <Trophy size={38} color="#fff" />
              ) : (
                <T size={40}>{celebration.emoji ?? '🏆'}</T>
              )}
            </Animated.View>
            <T w="extra" size={12} color={colors.orangeDark} style={{ letterSpacing: 0.8 }}>
              {celebration.kind === 'streak' ? 'STREAK MILESTONE' : celebration.kind === 'level' ? 'LEVEL UP!' : 'NEW ACHIEVEMENT'}
            </T>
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

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  backdrop: {
    backgroundColor: 'rgba(43,38,35,0.45)',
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
    borderColor: colors.orange,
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
});
