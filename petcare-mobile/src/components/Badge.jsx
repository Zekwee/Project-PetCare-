import { View } from 'react-native';

import { colors } from '../theme';
import { Card, T } from './ui';

export default function Badge({ badge }) {
  return (
    <Card
      accessible
      accessibilityLabel={`${badge.name}, ${badge.unlocked ? 'unlocked' : 'locked'}. ${badge.description}`}
      style={{ width: '48%', padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: badge.unlocked ? 1 : 0.65 }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: badge.unlocked ? colors.yellow : colors.track,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: badge.unlocked ? 3 : 0,
          borderColor: colors.orange,
        }}>
        <T size={22}>{badge.emoji}</T>
      </View>
      <View style={{ flex: 1 }}>
        <T w="extra" size={14} style={{ lineHeight: 18 }}>
          {badge.name}
        </T>
        <T w="regular" size={13} color={colors.mute} style={{ lineHeight: 16 }}>
          {badge.description}
        </T>
      </View>
    </Card>
  );
}
