import { useNetInfo } from '@react-native-community/netinfo';
import { Eye, EyeOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Pressable, Switch, Text, TextInput, View } from 'react-native';

import { colors, fonts, radius, shadow } from '../theme';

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

export const T = ({ w = 'bold', size = 15, color = colors.ink, style, ...props }) => (
  <Text {...props} style={[{ fontFamily: fonts[w], fontSize: size, color }, style]} />
);

export const Card = ({ style, ...props }) => (
  <View {...props} style={[{ backgroundColor: colors.white, borderRadius: radius.card }, shadow, style]} />
);

export function PrimaryButton({ title, onPress, loading, disabled, icon, color = colors.orangeDark, textColor = '#fff', style, small }) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: small ? 44 : 52,
          paddingHorizontal: small ? 16 : 24,
          borderRadius: radius.pill,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          opacity: off ? 0.6 : pressed ? 0.85 : 1,
        },
        style,
      ]}>
      {loading ? <ActivityIndicator color={textColor} /> : icon}
      <T w="extra" size={small ? 14 : 16} color={textColor}>
        {title}
      </T>
    </Pressable>
  );
}

export const Chip = ({ label, on, onPress, color = colors.orangeDark }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected: !!on }}
    onPress={onPress}
    style={{
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: radius.pill,
      justifyContent: 'center',
      backgroundColor: on ? color : colors.white,
      borderWidth: on ? 0 : 1,
      borderColor: on ? 'transparent' : '#D5C9B8',
    }}>
    <T w="extra" size={14} color={on ? '#fff' : '#5B534C'}>
      {label}
    </T>
  </Pressable>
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

export const IconBox = ({ bg, size = 44, round, children }) => (
  <View
    style={{ width: size, height: size, borderRadius: round ? size / 2 : 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </View>
);

export const ProgressBar = ({ value, color = colors.sage, track = colors.track, height = 10 }) => (
  <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
    <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', borderRadius: height, backgroundColor: color }} />
  </View>
);

export function Skeleton({ height = 20, width = '100%', radius: r = 12, style }) {
  const [opacity] = useState(() => new Animated.Value(0.4));
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduced]);
  return <Animated.View style={[{ height, width, borderRadius: r, backgroundColor: '#EDE6DA', opacity: reduced ? 0.7 : opacity }, style]} />;
}

export const EmptyState = ({ emoji = '🐾', title, message, action }) => (
  <View style={{ alignItems: 'center', padding: 24, gap: 6 }}>
    <T size={44}>{emoji}</T>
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
    <T size={40}>😿</T>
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
    <View accessibilityRole="alert" style={{ backgroundColor: '#FDE68A', paddingVertical: 8, paddingHorizontal: 16 }}>
      <T w="extra" size={13} color="#78350F" style={{ textAlign: 'center' }}>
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

export function Field({ label, error, style, secureTextEntry, children, ...props }) {
  const [hidden, setHidden] = useState(true);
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
          placeholderTextColor="#9A9189"
          secureTextEntry={secureTextEntry && hidden}
          {...props}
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
              borderColor: error ? colors.red : colors.border,
            },
            style,
          ]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}
            style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' }}>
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
    trackColor={{ false: '#D6CEC2', true: colors.sage }}
    thumbColor="#fff"
  />
);
