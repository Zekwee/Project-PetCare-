import { View } from 'react-native';

import { PressableScale, T } from './ui';
import { colors } from '../theme';

export default function SummaryCard({ label, value, emoji, bg, ink, onPress }) {
  const Body = (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 20, padding: 12 }}>
      <T size={18}>{emoji}</T>
      <T w="black" size={26} color={ink ?? colors.ink} style={{ marginTop: 4 }}>
        {value}
      </T>
      <T w="extra" size={13} color={ink ?? colors.mute} style={{ marginTop: 2 }}>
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
