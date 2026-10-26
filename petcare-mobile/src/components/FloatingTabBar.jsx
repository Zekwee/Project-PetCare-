import { startTransition, useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '../theme';
import { EASE_OUT, hapticSelection, useReducedMotion } from './ui';

export const TAB_BAR_HEIGHT = 64;
const PILL_INSET = 7;
const ACTIVE_GROW = 2.35;
const EXTRA_UNITS = ACTIVE_GROW - 1;
const PILL_SPRING = { duration: 250, dampingRatio: 0.92 };

// Approximate visual half-widths so icon + label stay centered inside the active pill
// using pure translateX (zero layout/width animations on any frame).
const LABEL_SHIFT = {
  Home: 22,
  Schedule: 31,
  Scan: 20,
  'Paw AI': 25,
  Profile: 24,
};

/** Space a screen must leave at the bottom so content clears the floating bar. */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return barBottom(insets) + TAB_BAR_HEIGHT + 16;
}

function barBottom(insets) {
  return Math.max(insets.bottom, 12) + 6;
}

export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

function TabButton({ route, index, label, focused, Icon, focusSV, unit, pillW, reduced, onSelect, onLongPress }) {
  const pressScale = useSharedValue(1);
  const shift = LABEL_SHIFT[label] ?? 24;

  // Position the tab's center purely with translateX (GPU composite-only, zero Yoga layout pass).
  const slotStyle = useAnimatedStyle(() => {
    const vec = focusSV.get();
    let before = 0;
    for (let i = 0; i < index; i += 1) before += vec[i] ?? 0;
    const f = vec[index] ?? 0;
    const centerX = PILL_INSET + (index + (before + 0.5 * f) * EXTRA_UNITS) * unit;
    return {
      transform: [{ translateX: centerX }, { scale: pressScale.get() }],
    };
  });

  // Slide the icon slightly left as the label unfolds so the pair stays centered in the pill.
  const iconTranslateStyle = useAnimatedStyle(() => {
    const f = focusSV.get()[index] ?? 0;
    return {
      transform: [{ translateX: -f * shift }],
    };
  });

  // Crossfade active white icon over inactive muted icon (opacity + scale only).
  const activeIconStyle = useAnimatedStyle(() => {
    const f = focusSV.get()[index] ?? 0;
    return {
      opacity: interpolate(f, [0.1, 0.8], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: 0.92 + f * 0.08 }],
    };
  });

  const inactiveIconStyle = useAnimatedStyle(() => {
    const f = focusSV.get()[index] ?? 0;
    return {
      opacity: interpolate(f, [0.1, 0.8], [1, 0], Extrapolation.CLAMP),
    };
  });

  // Unfold the label using only opacity + translateX + scale (never maxWidth/marginLeft).
  const labelStyle = useAnimatedStyle(() => {
    const f = focusSV.get()[index] ?? 0;
    const p = interpolate(f, [0.15, 1], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: p,
      transform: [
        { translateX: (1 - p) * -8 - shift + 16 },
        { scale: 0.9 + p * 0.1 },
      ],
    };
  });

  return (
    <Animated.View style={[styles.tab, { width: unit }, slotStyle]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        testID={`tab-${route.name}`}
        unstable_pressDelay={0}
        onPressIn={() => {
          if (!reduced) pressScale.set(withTiming(0.92, { duration: 90, easing: EASE_OUT }));
          onSelect();
        }}
        onPressOut={() => {
          if (!reduced) pressScale.set(withTiming(1, { duration: 140, easing: EASE_OUT }));
        }}
        onLongPress={onLongPress}
        hitSlop={{ top: 8, bottom: 8, left: focused ? Math.round((pillW - unit) * 0.5) : 4, right: focused ? Math.round((pillW - unit) * 0.5) : 4 }}
        style={styles.press}>
        <View pointerEvents="none" style={[styles.tabInner, { width: pillW }]}>
          <Animated.View style={[styles.iconBox, iconTranslateStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.iconCenter, inactiveIconStyle]}>
              <Icon size={21} color="#8A8178" strokeWidth={2} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.iconCenter, activeIconStyle]}>
              <Icon size={21} color="#FFFFFF" strokeWidth={2.5} />
            </Animated.View>
          </Animated.View>
          <Animated.Text numberOfLines={1} style={[styles.label, labelStyle]}>
            {label}
          </Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function buildFocusVector(count, activeIdx) {
  return Array.from({ length: count }, (_, i) => (i === activeIdx ? 1 : 0));
}

/**
 * iOS-style detached tab bar: 100% transform + opacity driven on the UI thread.
 * Zero layout properties (`width`, `maxWidth`, `flexGrow`, `margin`) are animated on any frame,
 * so even the very first tab switch runs at locked 60/120fps on Android and iOS.
 */
export default function FloatingTabBar({ state, descriptors, navigation, icons }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const keyboardOpen = useKeyboardOpen();
  const { width: screenW } = useWindowDimensions();

  const count = state.routes.length;
  const page = useSharedValue(state.index);
  const focusSV = useSharedValue(buildFocusVector(count, state.index));
  const hidden = useSharedValue(0);

  const barW = Math.min(screenW - 32, 520);
  const unit = (barW - PILL_INSET * 2) / (count - 1 + ACTIVE_GROW);
  const pillW = unit * ACTIVE_GROW;

  useEffect(() => {
    const nextVec = buildFocusVector(count, state.index);
    page.set(reduced ? state.index : withSpring(state.index, PILL_SPRING));
    focusSV.set(reduced ? nextVec : withSpring(nextVec, PILL_SPRING));
  }, [state.index, count, reduced, page, focusSV]);

  useEffect(() => {
    hidden.set(withTiming(keyboardOpen ? 1 : 0, { duration: 180, easing: EASE_OUT }));
  }, [hidden, keyboardOpen]);

  const pillStyle = useAnimatedStyle(() => ({
    width: pillW,
    transform: [{ translateX: PILL_INSET + page.get() * unit }],
  }));
  const barStyle = useAnimatedStyle(() => ({
    opacity: 1 - hidden.get(),
    transform: [{ translateY: hidden.get() * (TAB_BAR_HEIGHT + 40) }],
  }));

  return (
    <Animated.View pointerEvents={keyboardOpen ? 'none' : 'box-none'} style={[styles.wrap, { bottom: barBottom(insets) }, barStyle]}>
      <View renderToHardwareTextureAndroid style={[styles.bar, { width: barW }]}>
        <Animated.View pointerEvents="none" renderToHardwareTextureAndroid style={[styles.pill, pillStyle]} />
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel ?? options.title ?? route.name;
          const focused = state.index === index;
          return (
            <TabButton
              key={route.key}
              route={route}
              index={index}
              label={label}
              focused={focused}
              Icon={icons[route.name]}
              focusSV={focusSV}
              unit={unit}
              pillW={pillW}
              reduced={reduced}
              onSelect={() => {
                const nextVec = buildFocusVector(count, index);
                page.set(reduced ? index : withSpring(index, PILL_SPRING));
                focusSV.set(reduced ? nextVec : withSpring(nextVec, PILL_SPRING));
                if (!focused) hapticSelection();
                requestAnimationFrame(() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) {
                    startTransition(() => {
                      navigation.navigate(route.name, route.params);
                    });
                  }
                });
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: {
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F0E8DC',
    flexDirection: 'row',
    alignItems: 'center',
    ...Platform.select({
      ios: { shadowColor: '#5C3D1E', shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
      android: { elevation: 12 },
      default: { boxShadow: '0 10px 30px rgba(92,61,30,0.16)' },
    }),
  },
  pill: {
    position: 'absolute',
    left: 0,
    top: PILL_INSET,
    bottom: PILL_INSET,
    borderRadius: (TAB_BAR_HEIGHT - PILL_INSET * 2) / 2,
    backgroundColor: colors.orangeDark,
  },
  tab: {
    position: 'absolute',
    left: 0,
    top: PILL_INSET,
    bottom: PILL_INSET,
  },
  press: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabInner: { height: '100%', alignItems: 'center', justifyContent: 'center' },
  iconBox: { width: 22, height: 22 },
  iconCenter: { alignItems: 'center', justifyContent: 'center' },
  label: { position: 'absolute', left: '50%', fontFamily: fonts.extra, fontSize: 13, color: '#FFFFFF' },
});
