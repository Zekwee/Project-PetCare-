import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { colors, fonts, radius, terracotta, themedStyles } from '../theme';
import { hapticSelection, useReducedMotion } from './ui';

function normalize(options) {
  return options.map((opt) => {
    if (Array.isArray(opt)) return { value: opt[0], label: opt[1], icon: opt[2] ?? null };
    if (typeof opt === 'object' && opt !== null) return { value: opt.value, label: opt.label, icon: opt.icon ?? null };
    return { value: opt, label: String(opt), icon: null };
  });
}

/**
 * Horizontal pill bar — the active chip's terracotta background pops in place
 * (like the My Pets capsules) instead of a single indicator traveling between chips.
 */
export default function MorphingPills({
  options,
  value,
  onChange,
  fullBleed = true,
  style,
}) {
  const items = normalize(options);
  const reduced = useReducedMotion();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[fullBleed && styles.fullBleed, style]}
      contentContainerStyle={[styles.row, fullBleed && styles.rowBleed]}>
      {items.map((item) => {
        const key = String(item.value);
        const on = item.value === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={item.label}
            unstable_pressDelay={0}
            onPressIn={() => {
              if (item.value === value) return;
              hapticSelection();
              onChange?.(item.value);
            }}
            style={[styles.chip, !on && styles.chipIdle]}>
            {on ? (
              <Animated.View
                pointerEvents="none"
                entering={reduced ? undefined : FadeIn.duration(140)}
                style={[StyleSheet.absoluteFill, styles.activeBg]}>
                <LinearGradient
                  colors={terracotta}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
                />
              </Animated.View>
            ) : null}
            {item.icon}
            <Animated.Text numberOfLines={1} style={[styles.label, { color: on ? colors.onAccent : colors.ink }]}>
              {item.label}
            </Animated.Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  fullBleed: {
    marginHorizontal: -20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  rowBleed: {
    paddingHorizontal: 20,
  },
  chip: {
    minHeight: 42,
    paddingHorizontal: 17,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  activeBg: {
    zIndex: -1,
  },
  chipIdle: {
    backgroundColor: colors.glass,
    borderColor: colors.border,
  },
  label: {
    fontFamily: fonts.extra,
    fontSize: 14,
  },
}));
