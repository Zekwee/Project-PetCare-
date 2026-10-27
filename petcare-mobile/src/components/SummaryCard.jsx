import { View } from 'react-native';

import { PressableScale, T } from './ui';
import { colors } from '../theme';

export default function SummaryCard({ label, value, emoji, bg, onPress }) {
  const Body = (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 24, padding: 12 }}>
      <T size={18}>{emoji}</T>
      <T w="black" size={26} style={{ marginTop: 4 }}>
        {value}
      </T>
      <T w="extra" size={13} color={colors.mute} style={{ marginTop: 2 }}>
        {label}
      </T>
    </View>
  );
  return onPress ? (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Open`} onPress={onPress} style={{ flex: 1 }}>
      {Body}
    </PressableScale>
  ) : (
    Body
  );
}
