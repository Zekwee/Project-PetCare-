import { LinearGradient } from 'expo-linear-gradient';
import { Heart, PawPrint, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { useAuth } from '../context/AuthContext';
import { lightPalette as colors, themedStyles } from '../theme';
import { EASE_OUT, LITE_MOTION, T, useReducedMotion } from './ui';

const ENTER_MS = 380;
const WORD_AT = 180;
const SUB_AT = 280;
const HOLD_MS = 920;

let splashFinished = false;
const splashListeners = new Set();

export function onSplashComplete(listener) {
  if (splashFinished) {
    listener();
    return () => {};
  }
  splashListeners.add(listener);
  return () => splashListeners.delete(listener);
}

function notifySplashComplete() {
  if (splashFinished) return;
  splashFinished = true;
  splashListeners.forEach((fn) => fn());
  splashListeners.clear();
}

const LOVE_PARTICLES = [
  { id: 'h1', kind: 'heart', left: 132, top: 38, delay: 120, dx: -14 },
  { id: 'h2', kind: 'heart', left: 162, top: 26, delay: 520, dx: 16 },
  { id: 'p1', kind: 'sparkle', left: 106, top: 54, delay: 320, dx: -20 },
  { id: 'p2', kind: 'paw', left: 184, top: 48, delay: 740, dx: 18 },
];

function RisingParticle({ kind, left, top, delay, dx, reduced }) {
  const p = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    p.set(
      withDelay(
        delay,
        withRepeat(
          withTiming(1, { duration: 1150, easing: Easing.out(Easing.cubic) }),
          -1,
          false,
        ),
      ),
    );
  }, [delay, p, reduced]);

  const style = useAnimatedStyle(() => {
    const v = p.get();
    const opacity = v < 0.22 ? v / 0.22 : 1 - (v - 0.22) / 0.78;
    return {
      opacity: Math.max(0, Math.min(1, opacity)),
      transform: [
        { translateY: -v * 44 },
        { translateX: v * dx },
        { scale: 0.65 + v * 0.45 },
      ],
    };
  });

  return (
    <Animated.View style={[styles.particle, { left, top }, style]} pointerEvents="none">
      {kind === 'heart' ? (
        <View style={[styles.particleBubble, { backgroundColor: colors.warm }]}>
          <Heart size={13} color={colors.redDark} fill={colors.redDark} />
        </View>
      ) : kind === 'sparkle' ? (
        <View style={[styles.particleBubble, { backgroundColor: colors.yellow }]}>
          <Sparkles size={13} color={colors.goldDeep} />
        </View>
      ) : (
        <View style={[styles.particleBubble, { backgroundColor: colors.amberSoft }]}>
          <PawPrint size={12} color={colors.orangeDark} fill={colors.orangeDark} />
        </View>
      )}
    </Animated.View>
  );
}

/**
 * Custom animated illustration:
 * A warm pet parent gently petting a happy golden dog (with wagging tail & head lean)
 * while a cozy cat nuzzles beside them and floating hearts rise up.
 */
function PettingScene({ reduced }) {
  const petCycle = useSharedValue(0);
  const tailWag = useSharedValue(0);
  const catNuzzle = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    // Hand petting stroke synced with dog head reaction
    petCycle.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 420, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        true,
      ),
    );
    // Excited fast tail wag
    tailWag.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 160, easing: Easing.inOut(Easing.quad) }),
          withTiming(-1, { duration: 160, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        true,
      ),
    );
    // Cozy cat nuzzle sway
    catNuzzle.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 640, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 640, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        true,
      ),
    );
  }, [catNuzzle, petCycle, reduced, tailWag]);

  // Owner's arm & hand stroking forward/back over the dog's head
  const handStyle = useAnimatedStyle(() => {
    const v = petCycle.get();
    return {
      transform: [
        { translateX: interpolate(v, [0, 1], [-6, 12]) },
        { translateY: interpolate(v, [0, 0.5, 1], [0, -5, 3]) },
        { rotate: `${interpolate(v, [0, 1], [-8, 10])}deg` },
      ],
    };
  });

  // Dog's head leans happily into the hand on every stroke
  const dogHeadStyle = useAnimatedStyle(() => {
    const v = petCycle.get();
    return {
      transform: [
        { translateY: interpolate(v, [0, 1], [0, 3]) },
        { rotate: `${interpolate(v, [0, 1], [-3, 6])}deg` },
        { scaleY: interpolate(v, [0, 1], [1, 0.96]) },
      ],
    };
  });

  // Dog's wagging tail
  const dogTailStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${tailWag.get() * 22}deg` }],
  }));

  // Cat nuzzling against the owner
  const catStyle = useAnimatedStyle(() => {
    const v = catNuzzle.get();
    return {
      transform: [
        { translateX: interpolate(v, [0, 1], [0, -4]) },
        { translateY: interpolate(v, [0, 1], [0, -2]) },
        { rotate: `${interpolate(v, [0, 1], [2, -5])}deg` },
      ],
    };
  });

  // Owner gentle nod
  const ownerHeadStyle = useAnimatedStyle(() => {
    const v = petCycle.get();
    return {
      transform: [
        { translateY: interpolate(v, [0, 1], [0, 2]) },
        { rotate: `${interpolate(v, [0, 1], [2, 6])}deg` },
      ],
    };
  });

  return (
    <View style={styles.sceneStage}>
      {/* Glowing cream meadow circle */}
      <View style={styles.stageCircle}>
        <View style={styles.stageInnerGlow} />
        {/* Soft ground cushion */}
        <View style={styles.groundEllipse} />

        {/* Rising love/care particles */}
        {(LITE_MOTION ? [] : LOVE_PARTICLES).map((p) => (
          <RisingParticle key={p.id} {...p} reduced={reduced} />
        ))}

        {/* === PET PARENT (LEFT SIDE) === */}
        <View style={styles.ownerBodyWrap}>
          <Svg width={110} height={120} viewBox="0 0 110 120">
            {/* Warm sweater torso */}
            <Path
              d="M18 115 C18 76, 36 62, 56 62 C76 62, 90 78, 92 115 Z"
              fill={colors.orangeDark}
            />
            {/* Collar detail */}
            <Path d="M42 63 Q56 74 70 63" stroke={colors.amberSoft} strokeWidth={4} strokeLinecap="round" fill="none" />
            {/* Neck */}
            <Path d="M49 52 L49 66 L63 66 L63 52 Z" fill={colors.amber} />
          </Svg>

          {/* Owner head (tilts lovingly toward pets) */}
          <Animated.View style={[styles.ownerHeadWrap, ownerHeadStyle]}>
            <Svg width={74} height={74} viewBox="0 0 74 74">
              {/* Back hair */}
              <Circle cx={34} cy={34} r={24} fill={colors.ink} />
              {/* Face */}
              <Circle cx={38} cy={38} r={20} fill={colors.amberSoft} />
              {/* Rosy cheek */}
              <Ellipse cx={46} cy={43} rx={4.5} ry={2.8} fill={colors.rose} opacity={0.45} />
              {/* Happy closed eye (smiling arc) */}
              <Path
                d="M42 35 Q46 31 50 35"
                stroke={colors.ink}
                strokeWidth={2.6}
                strokeLinecap="round"
                fill="none"
              />
              {/* Warm smile */}
              <Path
                d="M40 46 Q46 51 51 45"
                stroke={colors.ember}
                strokeWidth={2.5}
                strokeLinecap="round"
                fill="none"
              />
              {/* Front hair bangs */}
              <Path
                d="M18 32 C20 15, 44 12, 56 24 C50 22, 36 22, 26 30 Z"
                fill={colors.ink}
              />
            </Svg>
          </Animated.View>
        </View>

        {/* === HAPPY DOG (CENTER-RIGHT, BEING PETTED) === */}
        <View style={styles.dogWrap}>
          {/* Wagging tail */}
          <Animated.View style={[styles.dogTailWrap, dogTailStyle]}>
            <Svg width={36} height={36} viewBox="0 0 36 36">
              <Path
                d="M6 28 Q22 10 30 6"
                stroke={colors.goldDeep}
                strokeWidth={9}
                strokeLinecap="round"
                fill="none"
              />
            </Svg>
          </Animated.View>

          {/* Dog body sitting */}
          <Svg width={92} height={86} viewBox="0 0 92 86">
            <Ellipse cx={46} cy={56} rx={28} ry={24} fill={colors.gold} />
            {/* Cream chest patch */}
            <Ellipse cx={36} cy={58} rx={15} ry={16} fill={colors.yellow} />
            {/* Red collar + gold tag */}
            <Path d="M24 38 Q44 45 62 37" stroke={colors.redDark} strokeWidth={5.5} strokeLinecap="round" fill="none" />
            <Circle cx={42} cy={43} r={4.5} fill={colors.gold} />
            {/* Front paws */}
            <Ellipse cx={30} cy={76} rx={8} ry={5} fill={colors.yellow} />
            <Ellipse cx={52} cy={76} rx={8} ry={5} fill={colors.yellow} />
          </Svg>

          {/* Dog head (reacts to petting hand!) */}
          <Animated.View style={[styles.dogHeadWrap, dogHeadStyle]}>
            <Svg width={78} height={68} viewBox="0 0 78 68">
              {/* Floppy left ear */}
              <Ellipse cx={16} cy={36} rx={9} ry={17} transform="rotate(14 16 36)" fill={colors.goldDeep} />
              {/* Floppy right ear */}
              <Ellipse cx={62} cy={36} rx={9} ry={17} transform="rotate(-14 62 36)" fill={colors.goldDeep} />
              {/* Head base */}
              <Circle cx={39} cy={34} r={23} fill={colors.gold} />
              {/* Eye spot */}
              <Circle cx={29} cy={31} r={7.5} fill={colors.goldDeep} opacity={0.35} />
              {/* Snout */}
              <Ellipse cx={37} cy={42} rx={12} ry={9} fill={colors.yellow} />
              {/* Happy closed eyes (^ ^) because it's being petted! */}
              <Path d="M24 31 Q28 26 32 31" stroke={colors.ink} strokeWidth={2.6} strokeLinecap="round" fill="none" />
              <Path d="M44 31 Q48 26 52 31" stroke={colors.ink} strokeWidth={2.6} strokeLinecap="round" fill="none" />
              {/* Blush cheeks */}
              <Ellipse cx={21} cy={38} rx={4} ry={2.4} fill={colors.rose} opacity={0.55} />
              <Ellipse cx={55} cy={38} rx={4} ry={2.4} fill={colors.rose} opacity={0.55} />
              {/* Nose */}
              <Ellipse cx={37} cy={38} rx={4.5} ry={3.3} fill={colors.ink} />
              {/* Happy tongue */}
              <Path d="M34 46 Q37 54 40 46" fill={colors.rose} />
              <Path d="M31 44 Q37 49 43 44" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round" fill="none" />
            </Svg>
          </Animated.View>
        </View>

        {/* === COZY CAT (NUZZLING IN FRONT) === */}
        <Animated.View style={[styles.catWrap, catStyle]}>
          <Svg width={64} height={60} viewBox="0 0 64 60">
            {/* Cat tail */}
            <Path d="M48 48 Q60 36 56 24" stroke={colors.orange} strokeWidth={6} strokeLinecap="round" fill="none" />
            {/* Body */}
            <Ellipse cx={32} cy={44} rx={16} ry={12} fill={colors.orange} />
            {/* Ears */}
            <Path d="M16 26 L18 11 L28 20 Z" fill={colors.orangeDeep} />
            <Path d="M44 26 L42 11 L32 20 Z" fill={colors.orangeDeep} />
            {/* Head */}
            <Circle cx={30} cy={27} r={14} fill={colors.orange} />
            {/* Purring closed eyes */}
            <Path d="M21 26 Q24 23 27 26" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round" fill="none" />
            <Path d="M33 26 Q36 23 39 26" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round" fill="none" />
            {/* Pink nose & smile */}
            <Circle cx={30} cy={30} r={2.2} fill={colors.rose} />
            <Path d="M26 33 Q30 36 34 33" stroke={colors.ink} strokeWidth={1.8} strokeLinecap="round" fill="none" />
          </Svg>
        </Animated.View>

        {/* === ANIMATED PETTING ARM & HAND (STROKING THE DOG'S HEAD) === */}
        <Animated.View style={[styles.pettingHandWrap, handStyle]} pointerEvents="none">
          <Svg width={96} height={54} viewBox="0 0 96 54">
            <G>
              {/* Sweater sleeve reaching over */}
              <Path
                d="M6 34 Q36 14 64 18"
                stroke={colors.orangeDeep}
                strokeWidth={16}
                strokeLinecap="round"
                fill="none"
              />
              {/* Cuff */}
              <Path
                d="M62 11 L62 25"
                stroke={colors.amberSoft}
                strokeWidth={5}
                strokeLinecap="round"
              />
              {/* Loving hand gently curved on top of pet's head */}
              <Path
                d="M62 18 Q76 14 84 23 Q78 29 64 24 Z"
                fill={colors.amberSoft}
              />
            </G>
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}

export default function SplashIntro() {
  const { status } = useAuth();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const [done, setDone] = useState(false);

  const playedRef = useRef(false);
  const exitingRef = useRef(false);
  const statusRef = useRef(status);

  const stagePop = useSharedValue(0);
  const word = useSharedValue(0);
  const sub = useSharedValue(0);
  const exit = useSharedValue(0);

  const tryExit = useCallback(() => {
    if (exitingRef.current || !playedRef.current || statusRef.current === 'loading') return;
    exitingRef.current = true;
    const finish = () => setDone(true);
    // Trigger Home UI-thread choreography immediately with zero React state re-render in between
    notifySplashComplete();
    exit.set(
      withTiming(1, { duration: reduced ? 120 : 250, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (finished) scheduleOnRN(finish);
      }),
    );
  }, [exit, reduced]);

  useEffect(() => {
    statusRef.current = status;
    tryExit();
  }, [status, tryExit]);

  useEffect(() => {
    splashFinished = false;
    playedRef.current = false;
    exitingRef.current = false;
    if (reduced) {
      stagePop.set(1);
      word.set(1);
      sub.set(1);
      const t = setTimeout(() => {
        playedRef.current = true;
        tryExit();
      }, 360);
      return () => clearTimeout(t);
    }
    stagePop.set(withSpring(1, { duration: ENTER_MS, dampingRatio: 0.78 }));
    word.set(withDelay(WORD_AT, withSpring(1, { duration: 340, dampingRatio: 0.8 })));
    sub.set(withDelay(SUB_AT, withTiming(1, { duration: 220, easing: EASE_OUT })));

    const t = setTimeout(() => {
      playedRef.current = true;
      tryExit();
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [reduced, stagePop, sub, tryExit, word]);

  const skip = () => {
    playedRef.current = true;
    tryExit();
  };

  // Pure GPU transform + opacity (constant bottom radius avoids per-frame Android clip-path rasterization)
  const curtainStyle = useAnimatedStyle(() => {
    const e = exit.get();
    return {
      opacity: interpolate(e, [0, 0.78, 1], [1, 1, 0], Extrapolation.CLAMP),
      transform: [
        {
          translateY: interpolate(e, [0, 1], [0, -(height - 160)], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const stageStyle = useAnimatedStyle(() => {
    const p = stagePop.get();
    const e = exit.get();
    return {
      opacity: p * interpolate(e, [0, 0.55], [1, 0], Extrapolation.CLAMP),
      transform: [
        { scale: interpolate(p, [0, 1], [0.78, 1]) * interpolate(e, [0, 0.6], [1, 0.84], Extrapolation.CLAMP) },
        { translateY: interpolate(p, [0, 1], [24, 0]) + interpolate(e, [0, 0.6], [0, -36], Extrapolation.CLAMP) },
      ],
    };
  });

  const wordStyle = useAnimatedStyle(() => {
    const w = word.get();
    const e = exit.get();
    return {
      opacity: w * interpolate(e, [0, 0.45], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: (1 - w) * 20 - e * 24 }],
    };
  });

  const subStyle = useAnimatedStyle(() => {
    const s = sub.get();
    const e = exit.get();
    return {
      opacity: s * interpolate(e, [0, 0.4], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: (1 - s) * 12 - e * 20 }],
    };
  });

  if (done) return null;

  return (
    <Pressable onPress={skip} style={StyleSheet.absoluteFill} accessibilityLabel="PetCare+ loading">
      <Animated.View style={[styles.curtain, curtainStyle]}>
        <LinearGradient
          colors={[colors.ember, colors.orangeDark, colors.orangeDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fill}>
          <View style={styles.bgOrbTop} />
          <View style={styles.bgOrbBottom} />

          <Animated.View style={stageStyle}>
            <PettingScene reduced={reduced} />
          </Animated.View>

          <Animated.View style={[styles.wordRow, wordStyle]}>
            <T w="black" size={40} color={colors.onAccent} style={styles.wordmark}>
              PetCare+
            </T>
            <View style={styles.wordDot} />
          </Animated.View>

          <Animated.View style={[styles.subWrap, subStyle]}>
            <T w="bold" size={13} color="rgba(255,255,255,0.9)" style={styles.subText}>
              CARE TOGETHER, EVERY DAY
            </T>
          </Animated.View>
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  curtain: {
    flex: 1,
    marginBottom: -40,
    paddingBottom: 40,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bgOrbTop: {
    position: 'absolute',
    top: -90,
    right: -70,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(253, 230, 138, 0.12)',
  },
  bgOrbBottom: {
    position: 'absolute',
    bottom: -110,
    left: -80,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  sceneStage: {
    width: 240,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  stageCircle: {
    width: 216,
    height: 216,
    borderRadius: 108,
    backgroundColor: colors.warm,
    borderWidth: 5,
    borderColor: 'rgba(255,255,255,0.35)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageInnerGlow: {
    position: 'absolute',
    top: 18,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: colors.amberSoft,
    opacity: 0.7,
  },
  groundEllipse: {
    position: 'absolute',
    bottom: -14,
    width: 210,
    height: 58,
    borderRadius: 105,
    backgroundColor: colors.goldSoft,
    opacity: 0.65,
  },
  ownerBodyWrap: {
    position: 'absolute',
    left: 6,
    bottom: -4,
  },
  ownerHeadWrap: {
    position: 'absolute',
    left: 16,
    top: 4,
  },
  dogWrap: {
    position: 'absolute',
    right: 12,
    bottom: 8,
    width: 96,
    height: 118,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  dogHeadWrap: {
    position: 'absolute',
    top: 6,
    left: 4,
  },
  dogTailWrap: {
    position: 'absolute',
    right: -6,
    bottom: 26,
  },
  catWrap: {
    position: 'absolute',
    left: 66,
    bottom: 4,
  },
  pettingHandWrap: {
    position: 'absolute',
    left: 52,
    top: 66,
  },
  particle: {
    position: 'absolute',
    zIndex: 10,
  },
  particleBubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 6,
  },
  wordmark: {
    letterSpacing: -0.8,
  },
  wordDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.goldSoft,
    marginLeft: 3,
  },
  subWrap: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  subText: {
    letterSpacing: 1.8,
  },
}));
