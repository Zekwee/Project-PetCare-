import { Cat, Dog, Rabbit } from 'lucide-react-native';
import { Platform, StyleSheet } from 'react-native';

const lightColors = {
  cream: '#FDFBF7',
  neutral: '#F8F6F0',
  white: '#FFFFFF',
  warm: '#FFF8EE',
  orange: '#F97316',
  orangeDeep: '#EA580C',
  orangeDark: '#C2410C',
  ember: '#9A3412',
  emberDeep: '#78350F',
  sage: '#10B981',
  sageDark: '#047857',
  sageSoft: '#D1FAE5',
  sagePale: '#E3EFE9',
  yellow: '#FEF3C7',
  gold: '#F59E0B',
  goldDeep: '#B45309',
  goldSoft: '#FDE68A',
  amber: '#FDBA74',
  amberSoft: '#FED7AA',
  ink: '#2B2623',
  mute: '#6F6760',
  border: '#EAE3D8',
  track: '#F3EEE6',
  red: '#EF4444',
  redDark: '#991B1B',
  redSoft: '#FEE2E2',
  redPale: '#FECACA',
  rose: '#FB7185',
  pink: '#F472B6',
  blue: '#60A5FA',
  peach: '#FDE7C8',
  powder: '#E4ECFB',
  blush: '#F6E1EA',
  mint: '#DDF1E8',
  lilac: '#EDE4FA',
  pill: { okBg: '#D1FAE5', okFg: '#047857', warnBg: '#FFEDD5', warnFg: '#912C00' },
  onAccent: '#FFFFFF',
  onTint: '#FFFFFF',
  glass: 'rgba(255,255,255,0.78)',
  // Mockup warm surfaces — the original palette's signature gradient tones
  warmTop: '#FBF1E7',
  tan: '#EBD6BC',
  tanDeep: '#E8CDB0',
};

const darkColors = {
  cream: '#1C1613',
  neutral: '#241D18',
  white: '#2A221C',
  warm: '#2E2118',
  orange: '#FB923C',
  orangeDeep: '#9A3412',
  orangeDark: '#EA580C',
  ember: '#431407',
  emberDeep: '#2E1A08',
  sage: '#34D399',
  sageDark: '#6EE7B7',
  sageSoft: '#14362B',
  sagePale: '#1E2B24',
  yellow: '#453A1C',
  gold: '#FBBF24',
  goldDeep: '#F59E0B',
  goldSoft: '#574417',
  amber: '#FB923C',
  amberSoft: '#4A3A26',
  ink: '#F5EDE3',
  mute: '#A89B8D',
  border: '#3D332A',
  track: '#3A3129',
  red: '#F87171',
  redDark: '#FCA5A5',
  redSoft: '#3B1D1D',
  redPale: '#4A2323',
  rose: '#FB7185',
  pink: '#F9A8D4',
  blue: '#93C5FD',
  peach: '#4A3A26',
  powder: '#2C3A52',
  blush: '#472836',
  mint: '#234439',
  lilac: '#3A2D50',
  pill: { okBg: '#14362B', okFg: '#6EE7B7', warnBg: '#452A12', warnFg: '#FDBA74' },
  onAccent: '#FFFFFF',
  onTint: '#14362B',
  glass: 'rgba(42,34,28,0.85)',
  warmTop: '#241D18',
  tan: '#3A3129',
  tanDeep: '#2E2620',
};

const lightPastel = ['#FDE7C8', '#E4ECFB', '#F6E1EA', '#DDF1E8', '#EDE4FA', '#FEF3C7'];
const darkPastel = ['#4A3A26', '#2C3A52', '#472836', '#234439', '#3A2D50', '#453A1C'];

const lightTaskTypes = {
  feeding: { label: 'Feeding', bg: '#FDE7C8', ink: '#7C4A03', xp: 10 },
  water: { label: 'Water', bg: '#E4ECFB', ink: '#1E3A8A', xp: 10 },
  medication: { label: 'Medication', bg: '#F6E1EA', ink: '#8E3B5C', xp: 20 },
  grooming: { label: 'Grooming', bg: '#DDF1E8', ink: '#045943', xp: 15 },
  cleaning: { label: 'Cleaning', bg: '#EDE4FA', ink: '#5B21B6', xp: 10 },
  records: { label: 'Records', bg: '#FEF3C7', ink: '#8A5A00', xp: 15 },
};
const darkTaskTypes = {
  feeding: { label: 'Feeding', bg: '#4A3A26', ink: '#FCD9A8', xp: 10 },
  water: { label: 'Water', bg: '#2C3A52', ink: '#B8CCF0', xp: 10 },
  medication: { label: 'Medication', bg: '#472836', ink: '#F0BDD0', xp: 20 },
  grooming: { label: 'Grooming', bg: '#234439', ink: '#A8E0C8', xp: 15 },
  cleaning: { label: 'Cleaning', bg: '#3A2D50', ink: '#D8C4F5', xp: 10 },
  records: { label: 'Records', bg: '#453A1C', ink: '#F5D88A', xp: 15 },
};

// Member hue pairs — one stable hue per household member, ≥60° apart.
const lightMemberHues = [
  { tint: '#FDE7C8', ink: '#7C4A03' },
  { tint: '#DCF1FF', ink: '#0A3A80' },
  { tint: '#DDF1E8', ink: '#045943' },
  { tint: '#F6E1EA', ink: '#8E3B5C' },
  { tint: '#EDE4FA', ink: '#5B21B6' },
];
const darkMemberHues = [
  { tint: '#4A3A26', ink: '#FCD9A8' },
  { tint: '#243B55', ink: '#BFE0FF' },
  { tint: '#234439', ink: '#A8E0C8' },
  { tint: '#472836', ink: '#F0BDD0' },
  { tint: '#3A2D50', ink: '#D8C4F5' },
];

const shadowLight = { borderWidth: 1, borderColor: '#E8E2D6' };
const shadowDark = { borderWidth: 1, borderColor: '#3D332A' };

// Real elevation — only for chrome that genuinely floats above content
// (tab bar, FAB, bottom sheets, toasts). Cards and panels stay flat.
const elevationLight = Platform.select({
  ios: { shadowColor: '#785A32', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  android: { elevation: 6 },
  default: { boxShadow: '0 6px 22px rgba(120,90,50,0.12)' },
});
const elevationDark = Platform.select({
  ios: { shadowColor: '#000000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  android: { elevation: 6 },
  default: { boxShadow: '0 6px 22px rgba(0,0,0,0.4)' },
});

let _dark = false;

export const isThemeDark = () => _dark;

const active = (light, dark) => (_dark ? dark : light);

// Live bindings via plain getter objects — no Proxy (Hermes + RN dev-mode
// deepFreeze trips Proxy invariants). Getters keep working even when frozen,
// and reads always resolve against the active palette.
const getterObj = (light, dark) => {
  const obj = {};
  for (const key of Object.keys(light)) {
    Object.defineProperty(obj, key, { get: () => active(light, dark)[key], enumerable: true });
  }
  return obj;
};

export const colors = getterObj(lightColors, darkColors);
// Brand surfaces that must look identical in both themes (splash, auth hero)
// read from this frozen light palette instead of the live `colors` binding.
export const lightPalette = Object.freeze({ ...lightColors });
// Signature terracotta ramp — header, active pills, brand accents.
export const terracotta = ['#9A3412', '#C2410C', '#EA580C'];
export const taskTypes = getterObj(lightTaskTypes, darkTaskTypes);

// Function, not an object: shadow sits inside style arrays that RN dev-mode
// deepFreezes, so it must return a fresh plain object per call. Flat by
// design — "shadow()" is now the 1px border separation between surfaces.
export const shadow = () => ({ ...active(shadowLight, shadowDark) });
export const elevation = () => ({ ...active(elevationLight, elevationDark) });

// Stable member hue: hash the member id (string or number) into the palette.
export const memberTint = (memberId) => {
  const hues = active(lightMemberHues, darkMemberHues);
  const s = String(memberId ?? '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return hues[h % hues.length];
};

// Real array — mutated in place so the reference stays stable for `petBg()`.
export const pastel = [...lightPastel];

export const setThemeDark = (v) => {
  _dark = !!v;
  pastel.splice(0, pastel.length, ...active(lightPastel, darkPastel));
};

// Wraps a module-level constant object so its colors re-resolve on every
// access — member lookups like `META.owner` work unchanged. For arrays,
// convert the const to a plain `() => [...]` function at the call site.
export const themedObj = (build) => {
  const obj = {};
  for (const key of Object.keys(build())) {
    Object.defineProperty(obj, key, { get: () => build()[key], enumerable: true });
  }
  return obj;
};

// Lazily rebuilds a StyleSheet when the theme flips, so `styles.x` call sites
// stay untouched while color values re-resolve against the active palette.
export const themedStyles = (build) => {
  let cache = null;
  let cacheDark = null;
  const get = () => {
    if (!cache || cacheDark !== _dark) {
      cache = StyleSheet.create(build());
      cacheDark = _dark;
    }
    return cache;
  };
  const styles = {};
  for (const key of Object.keys(build())) {
    Object.defineProperty(styles, key, { get: () => get()[key], enumerable: true });
  }
  return styles;
};

export const fonts = {
  regular: 'Manrope_400Regular',
  bold: 'Manrope_600SemiBold',
  extra: 'Manrope_700Bold',
  black: 'Manrope_800ExtraBold',
};

export const radius = { card: 20, pill: 999, input: 10 };

export const speciesIcon = { dog: Dog, cat: Cat, other: Rabbit };
export const speciesLabel = { dog: 'Dogs', cat: 'Cats', other: 'Others' };
