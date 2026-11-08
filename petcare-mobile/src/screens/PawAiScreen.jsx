import { PawPrint } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AssistantChat from '../components/AssistantChat';
import { useKeyboardOpen, useTabBarSpace } from '../components/FloatingTabBar';
import { Skeleton, T, useDeferredRender } from '../components/ui';
import { colors } from '../theme';

export default function VetScreen({ route, navigation }) {
  const tabBarSpace = useTabBarSpace();
  const keyboardOpen = useKeyboardOpen();
  const chatReady = useDeferredRender();
  // Capture the 'prefill' route param (e.g. an Ask Paw AI recommendation) into
  // state the moment it appears, then the effect clears the param — so the seed
  // survives the deferred chat mount, re-renders can't clobber edits, and
  // remounts don't replay a stale prompt.
  const [prefill, setPrefill] = useState(route.params?.prefill ?? null);
  const param = route.params?.prefill;
  if (param && param !== prefill) setPrefill(param);
  if (!param && prefill !== null) setPrefill(null);

  useEffect(() => {
    if (param) navigation.setParams({ prefill: undefined });
  }, [param, navigation]);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.cream, paddingBottom: keyboardOpen ? 0 : tabBarSpace - 12 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' }}>
          <PawPrint color={colors.onAccent} fill={colors.onAccent} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="black" size={22}>
            Paw AI
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.sage }} />
            <T w="bold" size={13} color={colors.sageDark}>
              Ready to help
            </T>
          </View>
        </View>
      </View>
      {chatReady ? <AssistantChat prefill={route.params?.prefill} style={{ marginTop: 4 }} /> : <Skeleton height={280} radius={24} style={{ marginHorizontal: 20, marginTop: 8 }} />}
    </SafeAreaView>
  );
}
