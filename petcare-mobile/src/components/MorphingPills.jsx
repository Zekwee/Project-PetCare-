import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { colors, fonts, radius, themedStyles } from '../theme';
import { EASE_OUT, hapticSelection, useReducedMotion } from './ui';

const PILL_SPRING = { duration: 240, dampingRatio: 0.94 };

function normalize(options) {
  return options.map((opt) => {
    if (Array.isArray(opt)) return { value: opt[0], label: opt[1], icon: opt[2] ?? null };
    if (typeof opt === 'object' && opt !== null) return { value: opt.value, label: opt.label, icon: opt.icon ?? null };
    return { value: opt, label: String(opt), icon: null };
  });
}

/**
 * Horizontal pill bar with a gliding active indicator on the UI thread.
 * The indicator is an absolute, childless view so sliding it never triggers sibling layout passes.
 */
export default function MorphingPills({
  options,
  value,
  onChange,
  color = colors.orangeDark,
  fullBleed = true,
  style,
}) {
  const items = normalize(options);
  const reduced = useReducedMotion();
  const layoutsRef = useRef({});
  const [readyKey, setReadyKey] = useState(0);

  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const targetRef = useRef(value);

  const moveTo = (targetValue, immediate = false) => {
    const slot = layoutsRef.current[String(targetValue)];
    if (!slot) return;
    if (immediate || reduced || pillOpacity.get() === 0) {
      pillX.set(slot.x);
      pillW.set(slot.width);
      pillOpacity.set(withTiming(1, { duration: 150, easing: EASE_OUT }));
    } else {
      pillX.set(withSpring(slot.x, PILL_SPRING));
      pillW.set(withSpring(slot.width, PILL_SPRING));
    }
  };

  useEffect(() => {
    targetRef.current = value;
    moveTo(value, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, readyKey, reduced]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.get(),
    width: pillW.get(),
    transform: [{ translateX: pillX.get() }],
  }));

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[fullBleed && styles.fullBleed, style]}
      contentContainerStyle={[styles.row, fullBleed && styles.rowBleed]}>
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[styles.indicator, { backgroundColor: color }, indicatorStyle]}
      />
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
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              const prev = layoutsRef.current[key];
              if (!prev || Math.abs(prev.x - x) > 0.5 || Math.abs(prev.width - width) > 0.5) {
                layoutsRef.current[key] = { x, width };
                if (item.value === targetRef.current) {
                  setReadyKey((n) => n + 1);
                }
              }
            }}
            onPressIn={() => {
              if (item.value === value) return;
              targetRef.current = item.value;
              moveTo(item.value, false);
              hapticSelection();
              onChange?.(item.value);
            }}
            style={[styles.chip, !on && styles.chipIdle]}>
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
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  rowBleed: {
    paddingHorizontal: 20,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    top: 4,
    bottom: 4,
    borderRadius: radius.pill,
    zIndex: 1,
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
    zIndex: 2,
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