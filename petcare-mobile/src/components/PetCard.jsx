import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { colors, pastel } from '../theme';
import { lastFedText } from '../utils/format';
import { PetGlyph } from './PetGlyphs';
import { Card, PressableScale, StatusPill, T } from './ui';

export const petBg = (pet) => pastel[pet.id % pastel.length];

export function PetPhoto({ pet, height = 112, radius = 16, emojiSize = 56, style }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const showPhoto = pet.photo_url && failedUrl !== pet.photo_url;
  return (
    <View style={[{ height, borderRadius: radius, backgroundColor: petBg(pet), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {showPhoto ? (
        <Image
          source={{ uri: pet.photo_url }}
          accessibilityLabel={`Photo of ${pet.name}`}
          onError={() => setFailedUrl(pet.photo_url)}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      ) : (
        <PetGlyph pet={pet} size={emojiSize} />
      )}
    </View>
  );
}

export default function PetCard({ pet, onPress }) {
  const subtitle = [pet.breed, pet.age_label].filter(Boolean).join(' · ');
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${pet.name}, ${pet.status.label}`} onPress={onPress} style={{ width: '48%' }}>
      <Card style={{ padding: 10, minHeight: 230 }}>
        <View>
          <PetPhoto pet={pet} />
          <View style={{ position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 12 }}>
            <ChevronRight size={20} color={colors.ink} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 6, paddingTop: 10, gap: 4 }}>
          <T w="extra" size={17} numberOfLines={1}>
            {pet.name}
          </T>
          <T w="regular" size={13} color={colors.mute} numberOfLines={1}>
            {subtitle || 'No details yet'}
          </T>
          <View style={{ marginTop: 4 }}>
            <StatusPill label={pet.status.label} ok={pet.status.ok} />
          </View>
          <T w="regular" size={13} color={colors.mute}>
            {lastFedText(pet)}
          </T>
        </View>
      </Card>
    </PressableScale>
  );
}
