import { ChevronRight } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, radius } from '../theme';
import { lastFedText } from '../utils/format';
import { PetPhoto } from './PetCard';
import { Card, hapticSelection, PressableScale, StatusPill, T, useReducedMotion } from './ui';

const PEEK = 46;
const GAP = 12;
const CARD_H = 168;

function SwipeCard({ pet, width, index, step, scrollX, reduced, onPress }) {
  const animStyle = useAnimatedStyle(() => {
    if (reduced) return { opacity: interpolate(scrollX.get(), [(index - 1) * step, index * step, (index + 1) * step], [0.6, 1, 0.6], Extrapolation.CLAMP) };
    const input = [(index - 1) * step, index * step, (index + 1) * step];
    return {
      opacity: interpolate(scrollX.get(), input, [0.85, 1, 0.85], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(scrollX.get(), input, [0.93, 1, 0.93], Extrapolation.CLAMP) }],
    };
  });

  const subtitle = [pet.breed, pet.age_label].filter(Boolean).join(' · ');
  return (
    <Animated.View style={[{ width }, animStyle]}>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${pet.name}, ${pet.status.label}`} onPress={onPress}>
        <Card style={styles.card}>
          <PetPhoto pet={pet} height={CARD_H - 24} radius={18} emojiSize={52} style={{ width: CARD_H - 24 }} />
          <View style={styles.cardBody}>
            <T w="extra" size={18} numberOfLines={1}>
              {pet.name}
            </T>
            <T w="regular" size={13} color={colors.mute} numberOfLines={1}>
              {subtitle || 'No details yet'}
            </T>
            <StatusPill label={pet.status.label} ok={pet.status.ok} style={{ marginTop: 4 }} />
            <T w="regular" size={13} color={colors.mute} numberOfLines={1} style={{ marginTop: 'auto' }}>
              {lastFedText(pet)}
            </T>
          </View>
          <ChevronRight size={20} color={colors.mute} style={{ alignSelf: 'center' }} />
        </Card>
      </PressableScale>
    </Animated.View>
  );
}

function Dot({ index, count, step, scrollX, reduced }) {
  const animStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * step, index * step, (index + 1) * step];
    const bg = interpolateColor(scrollX.get(), input, ['#D9CFC2', colors.orangeDark, '#D9CFC2']);
    return reduced
      ? { opacity: interpolate(scrollX.get(), input, [0.45, 1, 0.45], Extrapolation.CLAMP), backgroundColor: bg }
      : {
          backgroundColor: bg,
          transform: [{ scaleX: interpolate(scrollX.get(), input, [1, 2.6, 1], Extrapolation.CLAMP) }],
        };
  });
  return <Animated.View style={[styles.dot, animStyle]} />;
}

/**
 * Swipeable pet cards: one big card in view, a peek of the next, snap per card.
 * Card scale/dots derive from the scroll offset on the UI thread; a haptic ticks
 * each time a card passes — like a picker detent.
 */
export default function PetCarousel({ pets, onPressPet }) {
  const { width: screenW } = useWindowDimensions();
  const reduced = useReducedMotion();
  const scrollRef = useRef(null);
  const scrollX = useSharedValue(0);

  const viewport = Math.min(screenW, 560) - 40;
  const cardW = viewport - PEEK;
  const step = cardW + GAP;
  const pages = pets.length;
  const resetKey = pets.map((p) => p.id).join('-');

  useEffect(() => {
    scrollRef.current?.scrollTo({ x: 0, animated: false });
    scrollX.set(0);
  }, [resetKey, scrollX]);

  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => scrollX.set(e.contentOffset.x) });

  useAnimatedReaction(
    () => Math.round(scrollX.get() / step),
    (page, prev) => {
      'worklet';
      if (prev !== null && page !== prev) scheduleOnRN(hapticSelection);
    },
    [step],
  );

  return (
    <View>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ flexDirection: 'row', gap: GAP, paddingRight: PEEK + GAP }}>
        {pets.map((pet, i) => (
          <SwipeCard key={pet.id} pet={pet} width={cardW} index={i} step={step} scrollX={scrollX} reduced={reduced} onPress={() => onPressPet(pet.id)} />
        ))}
      </Animated.ScrollView>
      {pages > 1 ? (
        <View style={styles.dots}>
          {Array.from({ length: pages }, (_, i) => (
            <Dot key={i} index={i} step={step} scrollX={scrollX} reduced={reduced} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: CARD_H,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
    borderRadius: radius.card,
  },
  cardBody: { flex: 1, paddingVertical: 2, minWidth: 0 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#D9CFC2' },
});
