import { memo, startTransition, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, themedStyles } from '../theme';
import { EASE_OUT, hapticSelection, useReducedMotion } from './ui';

export const TAB_BAR_HEIGHT = 64;
const PILL_INSET = 7;
const ACTIVE_GROW = 2.35;
const EXTRA_UNITS = ACTIVE_GROW - 1;
const PILL_SPRING = { duration: 240, dampingRatio: 0.96 };

// Visual half-widths so icon + label stay centered inside the active pill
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

const TabButton = memo(function TabButton({ routeName, index, label, focused, Icon, f0, f1, f2, f3, f4, unit, pillW, iconColor, activeColor, onSelect, onLongPress }) {
  const shift = LABEL_SHIFT[label] ?? 24;
  const focusList = [f0, f1, f2, f3, f4];
  const ownFocus = focusList[index];

  // Position the tab's center purely with translateX on the UI thread (zero Yoga layout pass).
  const slotStyle = useAnimatedStyle(() => {
    let before = 0;
    if (index > 0) before += f0.get();
    if (index > 1) before += f1.get();
    if (index > 2) before += f2.get();
    if (index > 3) before += f3.get();
    const f = ownFocus.get();
    const centerX = PILL_INSET + (index + (before + 0.5 * f) * EXTRA_UNITS) * unit;
    return {
      transform: [{ translateX: centerX }],
    };
  });

  // Slide the icon left smoothly as this tab becomes active.
  const iconTranslateStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -ownFocus.get() * shift }],
  }));

  // Crossfade active white icon over inactive muted icon.
  const activeIconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ownFocus.get(), [0.1, 0.8], [0, 1], Extrapolation.CLAMP),
  }));

  const inactiveIconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ownFocus.get(), [0.1, 0.8], [1, 0], Extrapolation.CLAMP),
  }));

  // Reveal the label with pure opacity + translateX (no scale jump at the end of the switch).
  const labelStyle = useAnimatedStyle(() => {
    const p = interpolate(ownFocus.get(), [0.15, 1], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: p,
      transform: [{ translateX: (1 - p) * -6 - shift + 16 }],
    };
  });

  return (
    <Animated.View style={[styles.tab, { width: unit }, slotStyle]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        testID={`tab-${routeName}`}
        unstable_pressDelay={0}
        onPressIn={() => onSelect(index, routeName)}
        onLongPress={() => onLongPress(routeName)}
        hitSlop={{ top: 8, bottom: 8, left: focused ? Math.round((pillW - unit) * 0.5) : 4, right: focused ? Math.round((pillW - unit) * 0.5) : 4 }}
        style={styles.press}>
        <View pointerEvents="none" style={[styles.tabInner, { width: pillW }]}>
          <Animated.View style={[styles.iconBox, iconTranslateStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.iconCenter, inactiveIconStyle]}>
              <Icon size={21} color={iconColor} strokeWidth={2} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.iconCenter, activeIconStyle]}>
              <Icon size={21} color={activeColor} strokeWidth={2.5} />
            </Animated.View>
          </Animated.View>
          <Animated.Text numberOfLines={1} style={[styles.label, labelStyle]}>
            {label}
          </Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
});

/**
 * iOS-style detached tab bar: 100% driven by scalar shared values on the UI thread.
 * Switching tabs updates only the outgoing and incoming tab's scalar focus values
 * on the UI thread before deferring screen navigation to a background transition.
 */
export default function FloatingTabBar({ state, descriptors, navigation, icons }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const keyboardOpen = useKeyboardOpen();
  const { width: screenW } = useWindowDimensions();

  const count = state.routes.length;
  const page = useSharedValue(state.index);
  const f0 = useSharedValue(state.index === 0 ? 1 : 0);
  const f1 = useSharedValue(state.index === 1 ? 1 : 0);
  const f2 = useSharedValue(state.index === 2 ? 1 : 0);
  const f3 = useSharedValue(state.index === 3 ? 1 : 0);
  const f4 = useSharedValue(state.index === 4 ? 1 : 0);
  const hidden = useSharedValue(0);
  const targetRef = useRef(state.index);

  const barW = Math.min(screenW - 32, 520);
  const unit = (barW - PILL_INSET * 2) / (count - 1 + ACTIVE_GROW);
  const pillW = unit * ACTIVE_GROW;

  const animateTo = (index, isReduced) => {
    const list = [f0, f1, f2, f3, f4];
    page.set(isReduced ? index : withSpring(index, PILL_SPRING));
    for (let i = 0; i < list.length; i += 1) {
      const target = i === index ? 1 : 0;
      list[i].set(isReduced ? target : withSpring(target, PILL_SPRING));
    }
  };

  useEffect(() => {
    // Only animate here if navigation came from outside the tab bar (e.g. a button on HomeScreen).
    if (targetRef.current !== state.index) {
      targetRef.current = state.index;
      animateTo(state.index, reduced);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index, reduced]);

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
              routeName={route.name}
              index={index}
              label={label}
              focused={focused}
              Icon={icons[route.name]}
              f0={f0}
              f1={f1}
              f2={f2}
              f3={f3}
              f4={f4}
              unit={unit}
              pillW={pillW}
              iconColor={colors.mute}
              activeColor={colors.onAccent}
              onSelect={(idx) => {
                if (targetRef.current === idx && focused) return;
                targetRef.current = idx;
                animateTo(idx, reduced);
                if (!focused) hapticSelection();
                setTimeout(() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) {
                    startTransition(() => {
                      navigation.navigate(route.name, route.params);
                    });
                  }
                }, 16);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: {
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.neutral,
    flexDirection: 'row',
    alignItems: 'center',
    ...Platform.select({
      ios: { shadowColor: colors.ink, shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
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
  label: { position: 'absolute', left: '50%', fontFamily: fonts.extra, fontSize: 13, color: colors.onAccent },
}));
