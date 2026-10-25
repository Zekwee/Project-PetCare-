import { useNavigationState } from '@react-navigation/native';
import { PawPrint } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../theme';
import AssistantChat from './AssistantChat';
import BottomSheet from './BottomSheet';
import { PressableScale, T } from './ui';

export default function PawFab() {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const tab = useNavigationState((s) => {
    let route = s?.routes?.[s?.index ?? 0];
    while (route?.state) route = route.state.routes[route.state.index ?? 0];
    return route?.name;
  });
  if (tab === 'Paw AI') return null;
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Open Paw assistant"
        onPress={() => setOpen(true)}
        style={{
          position: 'absolute',
          right: 14,
          bottom: 72 + insets.bottom,
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: colors.orangeDark,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: colors.orange,
          shadowOpacity: 0.45,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}>
        <PawPrint size={24} color="#fff" fill="#fff" />
      </PressableScale>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Paw" scroll={false} height="80%">
        <AssistantChat
          header={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' }}>
                <PawPrint color="#fff" fill="#fff" size={22} />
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
    </>
  );
}
