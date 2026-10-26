import { Platform } from 'react-native';

export const colors = {
  cream: '#FDFBF7',
  neutral: '#F8F6F0',
  orange: '#F97316',
  orangeDark: '#C2410C',
  sage: '#10B981',
  sageDark: '#047857',
  yellow: '#FEF3C7',
  ink: '#2B2623',
  mute: '#6F6760',
  border: '#EAE3D8',
  track: '#F3EEE6',
  white: '#FFFFFF',
  red: '#EF4444',
  pill: { okBg: '#D1FAE5', okFg: '#047857', warnBg: '#FFEDD5', warnFg: '#912C00' },
};

export const pastel = ['#FDE7C8', '#E4ECFB', '#F6E1EA', '#DDF1E8', '#EDE4FA', '#FEF3C7'];

export const fonts = {
  regular: 'Nunito_500Medium',
  bold: 'Nunito_700Bold',
  extra: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
};

export const radius = { card: 24, pill: 999, input: 16 };

export const shadow = Platform.select({
  ios: { shadowColor: '#785A32', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  android: { borderWidth: 1, borderColor: '#EDE5D8' },
  default: { boxShadow: '0 6px 22px rgba(120,90,50,0.10)' },
});

export const speciesEmoji = { dog: '🐶', cat: '🐱', other: '🐰' };
export const speciesLabel = { dog: 'Dogs', cat: 'Cats', other: 'Others' };

export const taskTypes = {
  feeding: { label: 'Feeding', bg: '#FDE7C8', xp: 10 },
  water: { label: 'Water', bg: '#E4ECFB', xp: 10 },
  medication: { label: 'Medication', bg: '#F6E1EA', xp: 20 },
  grooming: { label: 'Grooming', bg: '#DDF1E8', xp: 15 },
  cleaning: { label: 'Cleaning', bg: '#EDE4FA', xp: 10 },
  records: { label: 'Records', bg: '#FEF3C7', xp: 15 },
};
