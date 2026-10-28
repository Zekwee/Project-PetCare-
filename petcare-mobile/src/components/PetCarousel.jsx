import { ChevronRight, Plus } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';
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

import { colors, radius, themedStyles } from '../theme';
import { lastFedText } from '../utils/format';
import { PetPhoto } from './PetCard';
import { Card, hapticSelection, PressableScale, StatusPill, T, useReducedMotion } from './ui';

const PEEK = 46;
const GAP = 12;
const CARD_H = 168;

function SwipeCard({ pet, width, index, step, scrollX, reduced, onPress }) {
  const animStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    const input = [(index - 1) * step, index * step, (index + 1) * step];
    return {
      transform: [{ scale: interpolate(scrollX.get(), input, [0.94, 1, 0.94], Extrapolation.CLAMP) }],
    };
  });

  const subtitle = [pet.breed, pet.age_label].filter(Boolean).join(' · ');
  return (
    <Animated.View style={[{ width }, animStyle]}>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${pet.name}, ${pet.status?.label ?? 'pet'}`} onPress={onPress}>
        <Card style={styles.card}>
          <PetPhoto pet={pet} height={CARD_H - 24} radius={18} emojiSize={52} style={{ width: CARD_H - 24 }} />
          <View style={styles.cardBody}>
            <T w="extra" size={18} numberOfLines={1}>
              {pet.name}
            </T>
            <T w="regular" size={13} color={colors.mute} numberOfLines={1}>
              {subtitle || 'No details yet'}
            </T>
            {pet.status ? <StatusPill label={pet.status.label} ok={pet.status.ok} style={{ marginTop: 4 }} /> : null}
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

function AddCard({ width, index, step, scrollX, reduced, onPress }) {
  const animStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    const input = [(index - 1) * step, index * step, (index + 1) * step];
    return {
      transform: [{ scale: interpolate(scrollX.get(), input, [0.94, 1, 0.94], Extrapolation.CLAMP) }],
    };
  });
  return (
    <Animated.View style={[{ width }, animStyle]}>
      <PressableScale accessibilityRole="button" accessibilityLabel="Add pet" onPress={onPress}>
        <View style={styles.addCard}>
          <View style={styles.addCircle}>
            <Plus size={26} color={colors.orangeDark} strokeWidth={2.6} />
          </View>
          <T w="extra" size={16} color={colors.ink}>
            Add pet
          </T>
          <T w="regular" size={13} color={colors.mute}>
            A new paw joins the family
          </T>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function Dot({ index, count, step, scrollX, reduced }) {
  const animStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * step, index * step, (index + 1) * step];
    const bg = interpolateColor(scrollX.get(), input, [colors.track, colors.orangeDark, colors.track]);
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
export default function PetCarousel({ pets, onPressPet, onAddPet }) {
  const { width: screenW } = useWindowDimensions();
  const reduced = useReducedMotion();
  const scrollRef = useRef(null);
  const scrollX = useSharedValue(0);

  const viewport = Math.min(screenW, 560) - 40;
  const cardW = viewport - PEEK;
  const step = cardW + GAP;
  const pages = pets.length + (onAddPet ? 1 : 0);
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
        style={styles.scroller}
        contentContainerStyle={styles.scrollerContent}>
        {pets.map((pet, i) => (
          <SwipeCard key={pet.id} pet={pet} width={cardW} index={i} step={step} scrollX={scrollX} reduced={reduced} onPress={() => onPressPet(pet.id)} />
        ))}
        {onAddPet ? <AddCard width={cardW} index={pets.length} step={step} scrollX={scrollX} reduced={reduced} onPress={onAddPet} /> : null}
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

const styles = themedStyles(() => ({
  scroller: {
    marginHorizontal: -20,
    marginVertical: -12,
  },
  scrollerContent: {
    flexDirection: 'row',
    gap: GAP,
    paddingLeft: 20,
    paddingRight: 20 + PEEK + GAP,
    paddingVertical: 12,
  },
  card: {
    height: CARD_H,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
    borderRadius: radius.card,
  },
  cardBody: { flex: 1, paddingVertical: 2, minWidth: 0 },
  addCard: {
    height: CARD_H,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.track,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.track },
}));
