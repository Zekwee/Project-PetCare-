import { useNavigationState } from '@react-navigation/native';
import { PawPrint } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { colors } from '../theme';
import AssistantChat from './AssistantChat';
import BottomSheet from './BottomSheet';
import { useKeyboardOpen, useTabBarSpace } from './FloatingTabBar';
import { EASE_OUT, hapticLight, PressableScale, T, useReducedMotion } from './ui';

const FAB_SPRING = { duration: 260, dampingRatio: 0.78 };

export default function PawFab() {
  const tabBarSpace = useTabBarSpace();
  const keyboardOpen = useKeyboardOpen();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const tab = useNavigationState((s) => {
    let route = s?.routes?.[s?.index ?? 0];
    while (route?.state) route = route.state.routes[route.state.index ?? 0];
    return route?.name;
  });

  const hidden = tab === 'Paw AI' || open || keyboardOpen;
  const morph = useSharedValue(hidden ? 0 : 1);

  useEffect(() => {
    const target = hidden ? 0 : 1;
    morph.set(reduced ? withTiming(target, { duration: 150, easing: EASE_OUT }) : withSpring(target, FAB_SPRING));
  }, [hidden, morph, reduced]);

  const fabStyle = useAnimatedStyle(() => {
    const m = morph.get();
    return {
      opacity: m,
      transform: [
        { translateY: (1 - m) * 20 },
        { scale: 0.72 + m * 0.28 },
      ],
    };
  });

  return (
    <>
      <Animated.View
        pointerEvents={hidden ? 'none' : 'box-none'}
        style={[
          {
            position: 'absolute',
            right: 14,
            bottom: tabBarSpace + 4,
          },
          fabStyle,
        ]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Open Paw assistant"
          onPress={() => {
            hapticLight();
            setOpen(true);
          }}
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: colors.orangeDark,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: colors.white,
            shadowColor: colors.orange,
            shadowOpacity: 0.4,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          }}>
          <PawPrint size={24} color={colors.onAccent} fill={colors.onAccent} />
        </PressableScale>
      </Animated.View>
      {open ? (
        <BottomSheet visible={open} onClose={() => setOpen(false)} title="Paw" scroll={false} height="80%">
          <AssistantChat
            header={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' }}>
                  <PawPrint color={colors.onAccent} fill={colors.onAccent} size={22} />
                </View>
                <View>
                  <T w="black" size={18}>
                    Hi, I&apos;m Paw!
                  </T>
                  <T w="regular" size={14} color={colors.mute}>
                    How can I help today?
                  </T>
                </View>
              </View>
            }
          />
        </BottomSheet>
      ) : null}
    </>
  );
}
