import { Image, Pressable, useWindowDimensions, View } from 'react-native';

import { colors, shadow } from '../theme';
import { T } from './ui';

const AVATAR = 56;

/** Header profile: the user's avatar next to their level and XP progress bar. */
export default function AvatarXP({ user, xp, onPressAvatar, onPressXp }) {
  const target = xp?.next_level_xp ?? xp?.xp ?? 0;
  const progress = Math.max(0, Math.min(1, xp?.progress ?? 0));
  const { width } = useWindowDimensions();
  // Keep the bar from reaching the middle of the screen (20 = screen padding, 10 = gap, 8 = breathing room).
  const barMax = Math.max(110, Math.min(width, 640) / 2 - 20 - AVATAR - 10 - 8);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${user?.name ?? 'Your'} profile`} onPress={onPressAvatar}>
        <View style={[{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: '#fff', borderWidth: 3, borderColor: colors.orange, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, shadow]}>
          {user?.avatar_photo_url ? <Image source={{ uri: user.avatar_photo_url }} style={{ width: AVATAR, height: AVATAR }} /> : <T size={30}>{user?.avatar ?? '🙂'}</T>}
        </View>
      </Pressable>

      {xp ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Level ${xp.level}, ${xp.xp} of ${target} XP. ${xp.next_level_xp ? `${xp.xp_to_next} XP to Level ${xp.level + 1}.` : 'Top level.'} Open rewards`}
          onPress={onPressXp}
          style={{ flex: 1, maxWidth: barMax }}>
          <View style={{ height: 20, borderRadius: 10, backgroundColor: colors.track, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${progress * 100}%`, backgroundColor: colors.orange, borderRadius: 10 }} />
            <T w="black" size={11} color={progress > 0.12 ? '#fff' : colors.ink}>
              LVL {xp.level}
            </T>
            <T w="extra" size={11} color={colors.ink}>
              {xp.xp} / {target} XP
            </T>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
