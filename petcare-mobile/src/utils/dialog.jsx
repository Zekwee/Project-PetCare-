import { AlertTriangle, CircleCheckBig, Info, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Keyboard, Modal, Pressable, View } from 'react-native';

import { IconBox, PrimaryButton, T } from '../components/ui';
import { colors, elevation, radius } from '../theme';

let listener = null;
const queue = [];

const pump = () => {
  if (listener) listener(queue[0] ?? null);
};

const enqueue = (item) => {
  Keyboard.dismiss?.();
  queue.push(item);
  pump();
};

export const notify = (title, message, tone = 'info') => {
  if (!listener) {
    Alert.alert(title, message);
    return;
  }
  enqueue({ kind: 'notify', title, message, tone });
};

export const confirmDialog = ({ title, message, confirmText = 'OK', cancelText = 'Cancel', destructive = false }) =>
  new Promise((resolve) => {
    if (!listener) {
      Alert.alert(
        title,
        message,
        [
          { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
          { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
      return;
    }
    enqueue({ kind: 'confirm', title, message, confirmText, cancelText, destructive, resolve });
  });

export function DialogHost() {
  const [current, setCurrent] = useState(() => queue[0] ?? null);

  useEffect(() => {
    listener = setCurrent;
    pump();
    return () => {
      if (listener === setCurrent) listener = null;
    };
  }, []);

  if (!current) return null;

  const close = (result) => {
    const done = queue.shift();
    pump();
    done?.resolve?.(result);
  };

  const isConfirm = current.kind === 'confirm';
  const isDestructive = !!current.destructive;
  // Built per render: `colors` is swapped on theme flips.
  const tones = {
    destructive: [Trash2, colors.redSoft, colors.red],
    confirm: [AlertTriangle, colors.pill.warnBg, colors.orangeDark],
    success: [CircleCheckBig, colors.sageSoft, colors.sageDark],
    error: [AlertTriangle, colors.redSoft, colors.red],
    info: [Info, colors.powder, colors.ink],
  };
  const key = isDestructive ? 'destructive' : isConfirm ? 'confirm' : current.tone;
  const [Icon, iconBg, iconColor] = tones[key] ?? tones.info;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(43,38,35,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss dialog" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} onPress={() => close(false)} />
        <View
          accessibilityViewIsModal
          style={[
            {
              width: '100%',
              maxWidth: 380,
              backgroundColor: colors.cream,
              borderRadius: radius.card,
              padding: 22,
              borderWidth: 1,
              borderColor: colors.border,
              gap: 12,
            },
            elevation(),
          ]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBox bg={iconBg} size={44}>
              <Icon size={22} color={iconColor} />
            </IconBox>
            <T w="black" size={20} style={{ flex: 1 }}>
              {current.title}
            </T>
          </View>
          {current.message ? (
            <T w="regular" size={15} color={colors.mute} style={{ lineHeight: 22 }}>
              {current.message}
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            {isConfirm ? (
              <PrimaryButton
                title={current.cancelText ?? 'Cancel'}
                small
                color={colors.white}
                textColor={colors.ink}
                onPress={() => close(false)}
                style={{ borderWidth: 1, borderColor: colors.track, flex: 1 }}
              />
            ) : null}
            <PrimaryButton
              title={isConfirm ? (current.confirmText ?? 'OK') : 'Got it'}
              small
              color={isDestructive ? colors.red : colors.orangeDark}
              onPress={() => close(true)}
              style={{ flex: isConfirm ? 1 : undefined }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
