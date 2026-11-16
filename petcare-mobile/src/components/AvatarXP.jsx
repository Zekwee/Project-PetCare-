import { ChevronDown, Home as HomeIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Image, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, shadow } from '../theme';
import { EASE_OUT, PressableScale, T, useReducedMotion } from './ui';

const AVATAR = 52;

/** Header profile: the user's avatar next to their name/household and XP progress bar. */
export default function AvatarXP({ user, household, xp, onPressAvatar, onPressHousehold, onPressXp, light = false }) {
  // Within-level progress: XP earned since this level's floor ÷ span to the next level.
  // At max level there is no next threshold — show a full bar with the total XP.
  const maxed = !xp?.next_level_xp;
  const floor = xp?.current_level_xp ?? 0;
  const span = Math.max(1, (xp?.next_level_xp ?? 0) - floor);
  const inLevel = Math.max(0, (xp?.xp ?? 0) - floor);
  const progress = maxed ? 1 : Math.max(0, Math.min(1, inLevel / span));
  const targetPct = progress * 100;
  const xpText = maxed ? `${xp?.xp ?? 0} XP · MAX` : `${inLevel} / ${span} XP`;
  const reduced = useReducedMotion();
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const pct = useSharedValue(reduced ? targetPct : 0);
  const { width } = useWindowDimensions();
  const barMax = Math.max(150, Math.min(width, 640) - 40 - AVATAR - 44 - 28);
  // Snap to the first real value — starting from 0 makes the bar sweep to full then
  // visibly shrink back whenever the first payload differs from the settled one.
  const seen = useRef(false);

  useEffect(() => {
    if (!xp) return;
    if (reduced || !seen.current) {
      pct.set(targetPct);
      seen.current = true;
      return;
    }
    pct.set(withTiming(targetPct, { duration: 400, easing: EASE_OUT }));
  }, [pct, reduced, targetPct, xp]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${pct.get()}%`,
  }));

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${user?.name ?? 'Your'} profile`} onPress={onPressAvatar}>
        <View
          style={[
            {
              width: AVATAR,
              height: AVATAR,
              borderRadius: AVATAR / 2,
              backgroundColor: colors.white,
              borderWidth: 2.5,
              borderColor: light ? colors.onAccent : colors.orange,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            },
            !light && shadow(),
          ]}>
          {user?.avatar_photo_url && failedAvatarUrl !== user.avatar_photo_url ? (
            <Image source={{ uri: user.avatar_photo_url }} onError={() => setFailedAvatarUrl(user.avatar_photo_url)} style={{ width: AVATAR, height: AVATAR }} />
          ) : (
            <T size={28}>{user?.avatar ?? '🙂'}</T>
          )}
        </View>
      </PressableScale>

      <View style={{ flex: 1, gap: 5, maxWidth: barMax }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={household?.name ? `Household ${household.name}. Tap to switch` : `${user?.name ?? 'Your'} profile`}
          onPress={onPressHousehold ?? onPressAvatar}>
          <View style={{ gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <HomeIcon size={12} color={light ? colors.goldSoft : colors.orange} strokeWidth={2.6} />
              <T w="bold" size={12} color={light ? 'rgba(255,255,255,0.85)' : colors.mute} numberOfLines={1}>
                {household?.name ?? 'My Household'}
              </T>
              {onPressHousehold ? <ChevronDown size={13} color={light ? 'rgba(255,255,255,0.85)' : colors.mute} /> : null}
            </View>
            <T w="black" size={16} color={light ? colors.onAccent : colors.ink} numberOfLines={1}>
              {user?.name ?? 'Pet Parent'}
            </T>
          </View>
        </PressableScale>

        {xp ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Level ${xp.level}${xp.name ? `, ${xp.name}` : ''}. ${maxed ? `Top level, ${xp.xp} XP.` : `${span - inLevel} XP to Level ${xp.level + 1}.`} Open rewards`}
            onPress={onPressXp}>
            <View
              style={{
                height: 20,
                borderRadius: 10,
                backgroundColor: light ? 'rgba(43,38,35,0.32)' : colors.track,
                overflow: 'hidden',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 8,
                borderWidth: 1,
                borderColor: light ? 'rgba(255,255,255,0.22)' : colors.border,
              }}>
              <Animated.View
                style={[
                  {
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    backgroundColor: light ? colors.gold : colors.orange,
                    borderRadius: 10,
                  },
                  fillStyle,
                ]}
              />
              <T w="black" size={11} color={light ? colors.onAccent : progress > 0.12 ? colors.onAccent : colors.ink}>
                LVL {xp.level}
              </T>
              <T w="extra" size={11} color={light ? colors.onAccent : colors.ink}>
                {xpText}
              </T>
            </View>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}
