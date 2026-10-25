import { X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../theme';
import { EASE_OUT, PressableScale, T, useReducedMotion } from './ui';

const SLIDE_OFFSET = 420;

export default function BottomSheet({ visible, onClose, title, children, scroll = true, height }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(!!visible);
  const backdrop = useSharedValue(0);
  const translateY = useSharedValue(reduced ? 0 : SLIDE_OFFSET);
  const sheetOpacity = useSharedValue(reduced ? 0 : 1);
  const closingRef = useRef(false);
  const closeTimer = useRef(null);

  if (visible && !open) {
    setOpen(true);
  }

  const animateOut = useCallback(
    (onDone) => {
      clearTimeout(closeTimer.current);
      backdrop.set(withTiming(0, { duration: 180, easing: EASE_OUT }));
      if (reduced) {
        sheetOpacity.set(withTiming(0, { duration: 180, easing: EASE_OUT }));
      } else {
        translateY.set(withSpring(SLIDE_OFFSET, { duration: 240, dampingRatio: 1, overshootClamping: true }));
      }
      closeTimer.current = setTimeout(() => {
        closingRef.current = false;
        onDone?.();
      }, 200);
    },
    [backdrop, reduced, sheetOpacity, translateY],
  );

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (visible) {
      clearTimeout(closeTimer.current);
      closingRef.current = false;
      backdrop.set(0);
      backdrop.set(withTiming(1, { duration: 200, easing: EASE_OUT }));
      if (reduced) {
        translateY.set(0);
        sheetOpacity.set(0);
        sheetOpacity.set(withTiming(1, { duration: 200, easing: EASE_OUT }));
      } else {
        sheetOpacity.set(1);
        translateY.set(SLIDE_OFFSET);
        translateY.set(withSpring(0, { duration: 300, dampingRatio: 0.8 }));
      }
    } else if (open && !closingRef.current) {
      closingRef.current = true;
      animateOut(() => setOpen(false));
    }
  }, [animateOut, backdrop, open, reduced, sheetOpacity, translateY, visible]);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    animateOut(() => {
      setOpen(false);
      onClose?.();
    });
  }, [animateOut, onClose]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdrop.get(),
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));

  const Body = scroll ? ScrollView : View;
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={requestClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }, backdropStyle]} />
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={requestClose} />
        <Animated.View
          accessibilityViewIsModal
          style={[
            {
              backgroundColor: colors.cream,
              borderTopLeftRadius: 32,
              borderTopRightRadius: 32,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 16),
              width: '100%',
              maxWidth: 640,
              alignSelf: 'center',
              maxHeight: '88%',
              ...(height ? { height } : null),
            },
            sheetStyle,
          ]}>
          <View style={{ width: 40, height: 6, borderRadius: 3, backgroundColor: '#DDD5C8', alignSelf: 'center', marginBottom: 8 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, minHeight: 44 }}>
            <T w="black" size={22} style={{ flex: 1 }}>
              {title}
            </T>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={requestClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <X size={22} color={colors.mute} />
            </PressableScale>
          </View>
          <Body style={scroll ? undefined : { flex: 1 }} contentContainerStyle={scroll ? { padding: 20, paddingTop: 8 } : undefined} keyboardShouldPersistTaps="handled">
            {scroll ? children : <View style={{ flex: 1 }}>{children}</View>}
          </Body>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
