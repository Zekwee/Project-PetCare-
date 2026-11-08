import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { useAmbientLoop } from './ui';
import { colors } from '../theme';

const INK = colors.ink;
const CREAM = colors.warm;
const DOG = colors.amber;
const DOG_EAR = colors.orangeDark;
const CAT = colors.goldSoft;
const PINK = colors.rose;
const ORANGE = colors.orange;
const SKIN = '#F0BE8F';

function HeartBurst({ x, y, delay, k }) {
  const sv = useSharedValue(0);
  useAmbientLoop(sv, 1500, delay);
  const style = useAnimatedStyle(() => {
    const v = sv.get();
    return {
      opacity: v < 0.18 ? v / 0.18 : v > 0.72 ? Math.max(0, (1 - v) / 0.28) : 1,
      transform: [
        { translateY: 14 - v * 32 },
        { scale: 0.35 + v * 0.8 },
        { rotate: `${(v - 0.5) * 20}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: x * k, top: y * k }, style]}>
      <Svg width={14 * k} height={14 * k} viewBox="0 0 16 16">
        <Path d="M8 4.5 C6.5 1 1.5 1.5 1.5 5.5 C1.5 9 5 11.5 8 13.5 C11 11.5 14.5 9 14.5 5.5 C14.5 1.5 9.5 1 8 4.5 Z" fill={PINK} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Layered hero scene: an owner with a happy squinted smile petting a dog while the dog
 * and cat smile up at them, hearts bursting behind. The owner's head is its own overlay
 * so it can sway side to side. All motion is UI-thread via useAmbientLoop (pauses
 * off-screen, respects reduced motion and low-RAM devices).
 */
export default function PetLoveScene({ size = 136 }) {
  const k = size / 120;
  const hand = useSharedValue(0);
  const sway = useSharedValue(0);
  const dogLick = useSharedValue(0);
  const nuzzle = useSharedValue(0);
  useAmbientLoop(hand, 640);
  useAmbientLoop(sway, 1150, 300);
  useAmbientLoop(dogLick, 460, 160);
  useAmbientLoop(nuzzle, 1000, 600);

  const handStyle = useAnimatedStyle(() => {
    const v = hand.get();
    return {
      transform: [
        { translateX: (v - 0.5) * 5 },
        { translateY: -v * 2.5 },
        { rotate: `${(v - 0.5) * 16}deg` },
      ],
    };
  });
  const headStyle = useAnimatedStyle(() => {
    const v = sway.get();
    return {
      transform: [
        { translateX: (v - 0.5) * 3.5 },
        { rotate: `${(v - 0.5) * 13}deg` },
      ],
    };
  });
  const dogTongueStyle = useAnimatedStyle(() => {
    const v = dogLick.get();
    return { transform: [{ translateY: -0.5 + v * 1.5 }, { scaleY: 0.7 + v * 0.3 }] };
  });
  // Cat nuzzle — the head leans up-left into the owner's arm, like a cheek rub.
  const nuzzleStyle = useAnimatedStyle(() => {
    const v = nuzzle.get();
    return {
      transform: [
        { translateX: -v * 2.5 },
        { translateY: -v * 2 },
        { rotate: `${v * -12}deg` },
      ],
    };
  });

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {/* Hearts bursting behind the scene */}
      <HeartBurst x={4} y={10} delay={0} k={k} />
      <HeartBurst x={48} y={-6} delay={520} k={k} />
      <HeartBurst x={80} y={10} delay={1050} k={k} />
      <HeartBurst x={102} y={0} delay={780} k={k} />

      {/* Static base scene — torso, arms, pets */}
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Path d="M60 50 C41 50 33 65 33 86 L87 86 C87 65 79 50 60 50 Z" fill={ORANGE} stroke={INK} strokeWidth={3.5} />
        <Path d="M41 62 Q34 72 27 77" stroke={ORANGE} strokeWidth={8} strokeLinecap="round" fill="none" />
        <Path d="M79 62 Q86 74 92 80" stroke={ORANGE} strokeWidth={8} strokeLinecap="round" fill="none" />

        {/* Dog — smiling up at the owner */}
        <Ellipse cx="14" cy="86" rx="4.5" ry="9" rotation="18" origin="14,86" fill={DOG_EAR} stroke={INK} strokeWidth={2.5} />
        <Ellipse cx="42" cy="86" rx="4.5" ry="9" rotation="-18" origin="42,86" fill={DOG_EAR} stroke={INK} strokeWidth={2.5} />
        <Circle cx="28" cy="90" r="13" fill={DOG} stroke={INK} strokeWidth={3} />
        <Ellipse cx="28" cy="96.5" rx="6" ry="4.5" fill={CREAM} stroke={INK} strokeWidth={2.5} />
        <Circle cx="28" cy="94.5" r="1.9" fill={INK} />
        <Circle cx="25" cy="87" r="1.8" fill={INK} />
        <Circle cx="34" cy="87" r="1.8" fill={INK} />
        <Path d="M25 98.5 q3 3 6 0" stroke={INK} strokeWidth={1.6} strokeLinecap="round" fill="none" />

      </Svg>

      {/* Owner head — sways left and right on its own layer */}
      <Animated.View style={[{ position: 'absolute', left: 44 * k, top: 17 * k }, headStyle]}>
        <Svg width={34 * k} height={34 * k} viewBox="0 0 34 34">
          <Circle cx="17" cy="17" r="15" fill={SKIN} stroke={INK} strokeWidth={3} />
          <Path d="M2.5 15 a14.5 14.5 0 0 1 29 0 l-6 1.5 a10 10 0 0 0 -17 -1 Z" fill={INK} />
          {/* Happy squinted eyes */}
          <Path d="M9.5 18.5 Q11.5 15.5 13.5 18.5" stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
          <Path d="M20.5 18.5 Q22.5 15.5 24.5 18.5" stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
          {/* Grin */}
          <Path d="M13.5 24 q3.5 3.5 7 0" stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
        </Svg>
      </Animated.View>

      {/* Dog tongue — short, wide pant under the snout */}
      <Animated.View style={[{ position: 'absolute', left: 22.5 * k, top: 98.5 * k }, dogTongueStyle]}>
        <Svg width={11 * k} height={8 * k} viewBox="0 0 11 8">
          <Path d="M5.5 0.8 C2.8 0.8 1.4 2.6 1.4 4.6 Q1.4 7.2 5.5 7.2 Q9.6 7.2 9.6 4.6 C9.6 2.6 8.2 0.8 5.5 0.8 Z" fill={PINK} stroke={INK} strokeWidth={1.3} />
        </Svg>
      </Animated.View>

      {/* Cat head — nuzzles into the owner's arm (lambing) */}
      <Animated.View style={[{ position: 'absolute', left: 74 * k, top: 70 * k }, nuzzleStyle]}>
        <Svg width={36 * k} height={34 * k} viewBox="0 0 36 34">
          <Path d="M8 12 L11 2 L17 10 Z" fill={CAT} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
          <Path d="M19 10 L25 2 L28 12 Z" fill={CAT} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
          <Circle cx="18" cy="21" r="12" fill={CAT} stroke={INK} strokeWidth={3} />
          <Circle cx="12.5" cy="18.3" r="1.8" fill={INK} />
          <Circle cx="21.5" cy="18.3" r="1.8" fill={INK} />
          <Path d="M16.5 22.5 L19.5 22.5 L18 24.5 Z" fill={PINK} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
          <Path d="M15 26 q3 3 6 0" stroke={INK} strokeWidth={1.4} strokeLinecap="round" fill="none" />
          <Path d="M2 20 L8 21 M2 24 L8 23 M28 21 L34 20 M28 23 L34 24" stroke={INK} strokeWidth={1.3} strokeLinecap="round" opacity={0.7} />
        </Svg>
      </Animated.View>

      {/* Petting hand over the dog's head */}
      <Animated.View style={[{ position: 'absolute', left: 19 * k, top: 68 * k }, handStyle]}>
        <Svg width={17 * k} height={13 * k} viewBox="0 0 17 13">
          <Path d="M8.5 1 C4 1 1.5 4 1.5 7 C1.5 10.5 4.5 12 8.5 12 C12.5 12 15.5 10.5 15.5 7 C15.5 4 13 1 8.5 1 Z" fill={SKIN} stroke={INK} strokeWidth={2.2} />
          <Path d="M5 8 Q8.5 9.5 12 8" stroke={INK} strokeWidth={1.4} strokeLinecap="round" fill="none" />
        </Svg>
      </Animated.View>
    </View>
  );
}
