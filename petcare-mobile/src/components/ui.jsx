import { useNetInfo } from '@react-native-community/netinfo';
import * as Device from 'expo-device';
import * as Haptics from 'expo-haptics';
import { CloudOff, Eye, EyeOff } from 'lucide-react-native';
import { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated as RNAnimated, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Animated, {
  cancelAnimation,
  cubicBezier,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors, fonts, radius, shadow } from '../theme';
import { PawGlyph } from './PetGlyphs';

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const CSS_EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
export const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);

export function hapticLight() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function hapticSelection() {
  if (Platform.OS === 'web') return;
  Haptics.selectionAsync().catch(() => {});
}

export function hapticSuccess() {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => active && setReduced(value));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

/** Android phones with < 3 GB RAM skip decorative idle loops; entrances and feedback still animate. */
export const LITE_MOTION = Platform.OS === 'android' && (Device.totalMemory ?? Infinity) < 3 * 1024 ** 3;

/**
 * Holds a 0/1 shared value. Idle loops inside the provider only run while it is 1, so a screen can
 * pause every decorative loop on blur without a React re-render. Outside a provider, loops always run.
 */
export const AmbientContext = createContext(null);

const EASE_BOB = Easing.inOut(Easing.quad);

export function useAmbientLoop(sv, duration, delay = 0, control = null) {
  const ctx = useContext(AmbientContext);
  const on = control ?? ctx;
  const reduced = useReducedMotion();
  const fallback = reduced || LITE_MOTION ? 0 : 1;
  useAnimatedReaction(
    () => (on ? on.get() : fallback),
    (cur, prev) => {
      if (cur === prev) return;
      if (cur === 1) {
        sv.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: EASE_BOB }), -1, true)));
      } else {
        cancelAnimation(sv);
        sv.set(withTiming(0, { duration: 160 }));
      }
    },
    [duration, delay, fallback],
  );
}

/**
 * Defers heavy body content ~2 frames past mount. The screen shell (header, background) commits on
 * the tab-press frame, then the expensive tree mounts right after — the switch never waits on it.
 */
export function useDeferredRender() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (alive) setReady(true);
      });
    });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);
  return ready;
}

const OUTER_STYLE_KEYS = new Set([
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'alignSelf',
  'width',
  'minWidth',
  'maxWidth',
  'margin',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'marginHorizontal',
  'marginVertical',
  'position',
  'top',
  'right',
  'bottom',
  'left',
  'zIndex',
]);

function splitOuterStyle(style) {
  const flat = StyleSheet.flatten(style);
  if (!flat) return [ null, null ];
  const outer = {};
  const inner = {};
  let hasOuter = false;
  let hasInner = false;
  for (const [k, v] of Object.entries(flat)) {
    if (OUTER_STYLE_KEYS.has(k)) {
      outer[k] = v;
      hasOuter = true;
    } else {
      inner[k] = v;
      hasInner = true;
    }
  }
  return [hasOuter ? outer : null, hasInner ? inner : null];
}

export function PressableScale({
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  hitSlop = 8,
  pressRetentionOffset = 16,
  scaleTo = 0.97,
  style,
  containerStyle,
  children,
  ...props
}) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const [outerStyle, innerStyle] = splitOuterStyle(style);
  const active = pressed && !disabled;

  return (
    <Pressable
      {...props}
      disabled={disabled}
      hitSlop={hitSlop}
      pressRetentionOffset={pressRetentionOffset}
      onPress={onPress}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      style={[outerStyle, containerStyle]}>
      <Animated.View
        style={[
          innerStyle,
          reduced
            ? {
                opacity: disabled ? (innerStyle?.opacity ?? 1) : active ? 0.85 : (innerStyle?.opacity ?? 1),
                transitionProperty: 'opacity',
                transitionDuration: '120ms',
              }
            : {
                transform: [{ scale: active ? scaleTo : 1 }],
                transitionProperty: 'transform',
                transitionDuration: '120ms',
                transitionTimingFunction: CSS_EASE_OUT,
              },
        ]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

export function FadeIn({ delay = 0, style, children, ...props }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    const anim = withTiming(1, { duration: reduced ? 180 : 250, easing: EASE_OUT });
    progress.set(delay > 0 && !reduced ? withDelay(delay, anim) : anim);
  }, [delay, progress, reduced]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: [{ translateY: reduced ? 0 : (1 - p) * 8 }],
    };
  });

  return (
    <Animated.View {...props} style={[style, animStyle]}>
      {children}
    </Animated.View>
  );
}

export const T = ({ w = 'bold', size = 15, color = colors.ink, style, ...props }) => (
  <Text {...props} style={[{ fontFamily: fonts[w], fontSize: size, color }, style]} />
);

export const Card = ({ style, ...props }) => (
  <View {...props} style={[{ backgroundColor: colors.white, borderRadius: radius.card }, shadow(), style]} />
);

export function PrimaryButton({ title, onPress, loading, disabled, icon, color = colors.orangeDark, textColor = colors.onAccent, style, small }) {
  const off = disabled || loading;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={[
        {
          minHeight: small ? 44 : 52,
          paddingHorizontal: small ? 16 : 24,
          borderRadius: radius.pill,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          opacity: off ? 0.6 : 1,
        },
        style,
      ]}>
      {loading ? <ActivityIndicator color={textColor} /> : icon}
      <T w="extra" size={small ? 14 : 16} color={textColor} numberOfLines={1} style={{ flexShrink: 1 }}>
        {title}
      </T>
    </PressableScale>
  );
}

export const Chip = ({ label, icon, on, onPress, color = colors.orangeDark, ink }) => (
  <PressableScale
    accessibilityRole="button"
    accessibilityState={{ selected: !!on }}
    onPress={onPress}
    style={{
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: radius.pill,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: on ? color : colors.white,
      borderWidth: on ? 0 : 1,
      borderColor: on ? 'transparent' : colors.track,
    }}>
    {icon}
    <T w="extra" size={14} color={on ? (ink ?? colors.onAccent) : colors.ink} numberOfLines={1} style={{ maxWidth: 220 }}>
      {label}
    </T>
  </PressableScale>
);

export const StatusPill = ({ label, ok, style }) => (
  <View
    style={[
      {
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: radius.pill,
        backgroundColor: ok ? colors.pill.okBg : colors.pill.warnBg,
      },
      style,
    ]}>
    <T w="extra" size={13} color={ok ? colors.pill.okFg : colors.pill.warnFg}>
      {label}
    </T>
  </View>
);

export const IconBox = ({ bg, size = 44, round, radius: r, children }) => (
  <View
    style={{ width: size, height: size, borderRadius: round ? size / 2 : (r ?? 10), backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </View>
);

export function ProgressBar({ value, color = colors.sage, track = colors.track, height = 10 }) {
  const reduced = useReducedMotion();
  const target = Math.max(0, Math.min(1, value ?? 0)) * 100;
  const pct = useSharedValue(reduced ? target : 0);

  useEffect(() => {
    pct.set(reduced ? target : withTiming(target, { duration: 400, easing: EASE_OUT }));
  }, [pct, reduced, target]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${pct.get()}%`,
  }));

  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: height, backgroundColor: color }, fillStyle]} />
    </View>
  );
}

export function Skeleton({ height = 20, width = '100%', radius: r = 12, style }) {
  const [opacity] = useState(() => new RNAnimated.Value(0.4));
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return undefined;
    const loop = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        RNAnimated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduced]);
  return <RNAnimated.View style={[{ height, width, borderRadius: r, backgroundColor: colors.track, opacity: reduced ? 0.7 : opacity }, style]} />;
}

export const EmptyState = ({ emoji, icon, title, message, action }) => (
  <View style={{ alignItems: 'center', padding: 24, gap: 6 }}>
    <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.peach, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}>
      {icon ?? (emoji ? <T size={34}>{emoji}</T> : <PawGlyph size={44} />)}
    </View>
    <T w="extra" size={17}>
      {title}
    </T>
    {message ? (
      <T w="regular" size={14} color={colors.mute} style={{ textAlign: 'center' }}>
        {message}
      </T>
    ) : null}
    {action ? <View style={{ marginTop: 10 }}>{action}</View> : null}
  </View>
);

export const ErrorState = ({ message, onRetry }) => (
  <View style={{ alignItems: 'center', padding: 24, gap: 8 }}>
    <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' }}>
      <CloudOff size={30} color={colors.mute} strokeWidth={1.8} />
    </View>
    <T w="extra" size={17}>
      Something went wrong
    </T>
    <T w="regular" size={14} color={colors.mute} style={{ textAlign: 'center' }}>
      {message ?? 'We could not load this right now.'}
    </T>
    {onRetry ? <PrimaryButton title="Try again" small onPress={onRetry} style={{ marginTop: 8 }} /> : null}
  </View>
);

export function OfflineBanner() {
  const { isConnected } = useNetInfo();
  if (isConnected !== false) return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.goldSoft, paddingVertical: 8, paddingHorizontal: 16 }}>
      <T w="extra" size={13} color={colors.emberDeep} style={{ textAlign: 'center' }}>
        You&apos;re offline. Showing the last saved info.
      </T>
    </View>
  );
}

export const ScreenHeader = ({ title, subtitle, right }) => (
  <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
    <View style={{ flex: 1 }}>
      <T w="black" size={28}>
        {title}
      </T>
      {subtitle ? (
        <T w="regular" size={15} color={colors.mute}>
          {subtitle}
        </T>
      ) : null}
    </View>
    {right}
  </View>
);

export const SectionTitle = ({ children, right }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
    <T w="extra" size={18}>
      {children}
    </T>
    {right}
  </View>
);

export function Field({ label, error, style, secureTextEntry, children, onFocus, onBlur, ...props }) {
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);
  const Icon = hidden ? Eye : EyeOff;
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? (
        <T w="extra" size={13} color={colors.mute} style={{ marginBottom: 6 }}>
          {label}
        </T>
      ) : null}
      <View>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.mute}
          secureTextEntry={secureTextEntry && hidden}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            {
              minHeight: 48,
              borderRadius: radius.input,
              backgroundColor: colors.white,
              paddingHorizontal: 14,
              paddingRight: secureTextEntry ? 48 : 14,
              fontFamily: fonts.regular,
              fontSize: 15,
              color: colors.ink,
              borderWidth: 1,
              borderColor: error ? colors.red : focused ? colors.sageDark : colors.border,
            },
            style,
          ]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}
            style={({ pressed }) => ({ position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
            <Icon size={20} color={colors.mute} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <T w="bold" size={13} color={colors.red} style={{ marginTop: 4 }}>
          {error}
        </T>
      ) : null}
      {children}
    </View>
  );
}

export const Toggle = ({ value, onValueChange, label }) => (
  <Switch
    accessibilityLabel={label}
    value={value}
    onValueChange={onValueChange}
    trackColor={{ false: colors.track, true: colors.sage }}
    thumbColor={colors.onAccent}
  />
);
