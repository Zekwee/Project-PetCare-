import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

// Our own flat pet glyphs — warm-ink outlines + flat fills in the app palette.
const INK = '#2B2623';
const CREAM = '#FFF7ED';
const DOG = '#F5B16E';
const DOG_EAR = '#8A4B1F';
const CAT = '#E8D8C3';
const BUN = '#EDE9E4';
const PINK = '#F4A988';
const ORANGE = '#F97316';

export function DogGlyph({ size = 64 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Ellipse cx="13" cy="27" rx="6.5" ry="13" rotation="16" origin="13,27" fill={DOG_EAR} stroke={INK} strokeWidth={3} />
      <Ellipse cx="51" cy="27" rx="6.5" ry="13" rotation="-16" origin="51,27" fill={DOG_EAR} stroke={INK} strokeWidth={3} />
      <Circle cx="32" cy="33" r="19" fill={DOG} stroke={INK} strokeWidth={3} />
      <Ellipse cx="32" cy="42" rx="9" ry="6.5" fill={CREAM} stroke={INK} strokeWidth={3} />
      <Circle cx="32" cy="39" r="2.8" fill={INK} />
      <Circle cx="25" cy="29" r="2.6" fill={INK} />
      <Circle cx="39" cy="29" r="2.6" fill={INK} />
    </Svg>
  );
}

export function CatGlyph({ size = 64 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M17 19 L21 5 L30 17 Z" fill={CAT} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M34 17 L43 5 L47 19 Z" fill={CAT} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M19 14 L22 8 L27 14 Z" fill={PINK} />
      <Path d="M37 14 L42 8 L45 14 Z" fill={PINK} />
      <Circle cx="32" cy="35" r="18" fill={CAT} stroke={INK} strokeWidth={3} />
      <Circle cx="25" cy="31" r="2.6" fill={INK} />
      <Circle cx="39" cy="31" r="2.6" fill={INK} />
      <Path d="M30 38 L34 38 L32 41 Z" fill={PINK} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <Path d="M8 35 L18 37 M8 41 L18 40 M46 37 L56 35 M46 40 L56 41" stroke={INK} strokeWidth={1.6} strokeLinecap="round" opacity={0.7} />
    </Svg>
  );
}

export function RabbitGlyph({ size = 64 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Ellipse cx="24" cy="13" rx="5" ry="11" rotation="-8" origin="24,13" fill={BUN} stroke={INK} strokeWidth={3} />
      <Ellipse cx="40" cy="13" rx="5" ry="11" rotation="8" origin="40,13" fill={BUN} stroke={INK} strokeWidth={3} />
      <Ellipse cx="24" cy="14" rx="2.4" ry="7" rotation="-8" origin="24,14" fill={PINK} />
      <Ellipse cx="40" cy="14" rx="2.4" ry="7" rotation="8" origin="40,14" fill={PINK} />
      <Circle cx="32" cy="41" r="15" fill={BUN} stroke={INK} strokeWidth={3} />
      <Circle cx="26" cy="38" r="2.4" fill={INK} />
      <Circle cx="38" cy="38" r="2.4" fill={INK} />
      <Path d="M30.5 43 L33.5 43 L32 45.5 Z" fill={PINK} stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}

export function PawGlyph({ size = 64, color = ORANGE }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Circle cx="19" cy="22" r="5" fill={color} />
      <Circle cx="30" cy="15" r="5" fill={color} />
      <Circle cx="41" cy="15" r="5" fill={color} />
      <Circle cx="49" cy="24" r="5" fill={color} />
      <Ellipse cx="33" cy="42" rx="13" ry="10.5" fill={color} />
    </Svg>
  );
}

export const speciesGlyph = { dog: DogGlyph, cat: CatGlyph, other: RabbitGlyph };
