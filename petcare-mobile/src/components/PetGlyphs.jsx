import { Bird, Bug, Cat, Dog, Fish, PawPrint, Rabbit, Rat, Squirrel, Turtle } from 'lucide-react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { resolvePetTypeKey } from '../utils/petType';

const INK = '#2B2623';

// Designer-grade monochrome outline vectors matched visually to Lucide 24x24 (strokeWidth=2).
// ViewBox scales strokeWidth proportionally when icons originate from 48x48 (icon-park-outline) or 32x32 (fluent).
const ICON_SPECS = {
  guinea_pig: {
    viewBox: 24,
    paths: [
      'M16 19H7a4 4 0 0 1-4-4c0-4.4 3.8-8 9-8c3.2 0 5.8 1.3 7.4 3.5c1.1 1.5 1.6 3.5 1 5.2C19.8 17.5 18 19 16 19z',
      'M11 9.5c-.8 1.6-.2 3.2 1 3.5c1 .2 1.8-.8 1.6-2.2',
      'M16.8 12.2h.01',
      'M9.2 19a3 3 0 0 0-2.2-4.2',
      'M20.3 15.2l-1 .3',
    ],
  },
  chinchilla: {
    viewBox: 24,
    paths: [
      'M9 6.2A4 4 0 1 0 3.6 11a7 7 0 0 0-.1 2.2c0 4 3.7 6.8 8.5 6.8s8.5-2.8 8.5-6.8a7 7 0 0 0-.1-2.2A4 4 0 1 0 15 6.2a8.5 8.5 0 0 0-6 0z',
      'M8.8 12.8h.01M15.2 12.8h.01',
      'M12 15h.01',
      'M10.5 16.8a1.8 1.8 0 0 0 1.5-.8a1.8 1.8 0 0 0 1.5.8',
      'M4.5 14.5l-2.5-.5M4.5 16.5l-2.5.5M19.5 14.5l2.5-.5M19.5 16.5l2.5.5',
    ],
  },
  ferret: {
    viewBox: 24,
    paths: [
      'M5 18.5C3 18.5 2 16.8 2 14.5c0-2 1-3.2 2.2-3.5',
      'M5 18.5h3v-4a3 3 0 0 1 6 0v4h3v-3.2c0-1 .5-1.8 1.4-2.1l2.4-.7a1 1 0 0 0 .5-1.7l-1.5-1.2a2 2 0 1 0-3-1.7c-1 0-2-1.4-4.5-1.4C7.8 6.5 5.4 11.5 5 18.5z',
      'M18.2 9.5h.01',
    ],
  },
  axolotl: {
    viewBox: 24,
    paths: [
      'M7.5 8C7.5 5.5 9.5 4 12 4s4.5 1.5 4.5 4c0 1.8-.8 3-2 3.7c1.2 1.8 2.2 3.8 3.3 4.6c1 .7 2.2.7 3.2-.2c-.3 2.3-2 3.7-4.5 3.4c-2.2-.3-3.8-1.7-4.8-3.5c-1.2-.2-2-.6-2.7-1.2c-.8-1-1.5-2.6-1.5-6.8z',
      'M7.6 6.3C5.8 5.5 4 5.7 3 6.5M7.5 8.1C5.5 8 3.8 8.5 2.8 9.5M7.8 10c-1.8.4-3.2 1.1-4 2',
      'M16.4 6.3c1.8-.8 3.6-.6 4.6.2M16.5 8.1c2-.1 3.7.4 4.7 1.4M16.2 10c1.8.4 3.2 1.1 4 2',
      'M9.8 7.6h.01M14.2 7.6h.01',
      'M9 14.8l-2 1.8M15 14l2.1 1.1',
    ],
  },
  hedgehog: {
    // lucide-lab:hedgehog
    viewBox: 24,
    paths: [
      'M4 11L3 7.7L5.7 7l.1-2.8l2.7.6l1.3-2.6L12 4l2.2-1.8l1.3 2.6l2.7-.6l.1 2.8l2.7.7l-1.2 2.5L22 12l-2.2 1.8l1.2 2.5l-3 .7m-8 0h.01',
      'M3 16c2.8 0 5-2.2 5-5c3.3 0 6 2.7 6 6a4 4 0 0 0 4 4h-8c-1.1 0-2.6-.6-3.4-1.4zv-1',
    ],
  },
  lizard: {
    // lucide-lab:chameleon
    viewBox: 24,
    paths: [
      'M11 22c-5 0-9-4.5-9-10S6 2 11 2c2.2 0 4.2.9 5.7 2.3L19.3 2c3.1 3.1 3.5 7.9 1.3 11.4c-.6.9-1.9.9-2.7.1l-1.2-1.2C15.2 10.9 13.2 10 11 10a6 6 0 0 0 0 12a4 4 0 0 0 0-8a2 2 0 0 0 0 4m3-11h.01',
      'M8 10.8L6 10l1-2m15 14a2 2 0 0 1-2-2v-6.1',
    ],
    circles: [{ cx: 14.5, cy: 7, r: 3.5 }],
  },
  frog: {
    // lucide-lab:frog-face
    viewBox: 24,
    paths: [
      'M6 7h.01',
      'M14.4 5.3a10 10 0 0 0-4.8 0',
      'M18 7h.01M22 13.5C22 16 17.5 18 12 18S2 16 2 13.5m8 .5h.01M14 14h.01',
      'M3.1 9.75A7 7 0 0 0 2 13.5C2 18.2 6.5 22 12 22s10-3.8 10-8.5a7 7 0 0 0-1.1-3.75',
    ],
    circles: [
      { cx: 6, cy: 7, r: 4 },
      { cx: 18, cy: 7, r: 4 },
    ],
  },
  duck: {
    // icon-park-outline:duck
    viewBox: 48,
    paths: [
      'M12 8c-3.052 4.517-5.987 5.81-8 5c.543 1.833 4.443 4.375 6.927 5.838c1.07.63 1.383 2.065.638 3.059C10.202 23.717 8.315 26.289 8 27C.954 39.79 16.482 44.648 24 44c22.144-1.908 21.355-19.197 18-26c-8.052 13.994-20.481 5.915-20 3s3.792-2.335 5-7C29.013 4.768 16.374.399 12 8',
      'M19 31c2.5 3.5 10 7 16 2',
    ],
    filledCircles: [{ cx: 17, cy: 12, r: 2 }],
  },
  dove: {
    // icon-park-outline:pigeon
    viewBox: 48,
    paths: [
      'M14 26c-1.04-1.793-2.15-5.551 2.008-10.244c1.213-1.141 2.806-2.64 5.716-3.423C24.842 10.867 26.401 8.52 24.323 5C25.882 5.978 29 9.693 29 16.733',
      'M16.253 27.93C8 23.57 4.51 30.195 4 33.755c4 0 8.679 2.911 10.721 5.823c3.676 4.66 9.36 3.56 11.742 2.427c7.352-3.883 9.87-3.56 10.21-2.912c.41 3.106 1.532 3.883 2.043 3.883c3.676.388 4.935-4.045 5.105-6.31c.817-9.319-1.361-9.707-2.552-8.736c-4.902 5.824-7.829 6.957-8.68 6.795c-3.675-.777-3.233-2.265-2.552-2.913C36.572 26.377 36.504 14.34 35.653 9c-2.45 5.825-6.467 8.251-8.169 8.737c-10.21 2.718-11.742 7.928-11.231 10.193',
    ],
    filledCircles: [{ cx: 12, cy: 31.412, r: 2 }],
  },
  chicken: {
    // fluent-emoji-high-contrast:chicken
    viewBox: 32,
    filledPaths: [
      'M15.42 16.25a1.5 1.5 0 1 1-3 0a1.5 1.5 0 0 1 3 0',
      'M21.19 2c3.336.077 4.97 4.034 2.87 6.502a10.35 10.35 0 0 1 3.65 6.085l2.646 11.865c.057.258.081.52.093.748l.001.025v.025a3.748 3.748 0 0 1-6.41 2.643A3.76 3.76 0 0 1 21.38 31a3.74 3.74 0 0 1-2.66-1.107A3.76 3.76 0 0 1 16.06 31a3.74 3.74 0 0 1-2.66-1.108A3.73 3.73 0 0 1 10.71 31c-1.894-.013-3.408-1.44-3.678-3.228a1.84 1.84 0 0 1-.891.228c-1.317 0-2.206-1.34-1.71-2.564l.89-2.126c.113-.268.286-.499.5-.677c-1.13-.302-2.228-.846-3.191-1.818c-.506-.507-.678-1.094-.603-1.691c.05-.395.221-.805.334-1.075l.05-.122l.016-.04l.02-.037c.627-1.244 1.384-2.247 2.327-2.983a6.56 6.56 0 0 1 2.716-1.25q.03-.095.063-.19A3.84 3.84 0 0 1 7 11.61a3.88 3.88 0 0 1 2.76-3.89c.33-.1.55-.4.55-.74v-.01c0-2.14 1.73-3.87 3.87-3.87c.56 0 1.09.12 1.57.33c.76.34 1.66.21 2.3-.33a4.72 4.72 0 0 1 3-1.1zM6.99 19.5H4.146c.806.772 1.757 1.156 2.844 1.343zm0-1v-1.64q0-.515.048-1.019a4.4 4.4 0 0 0-1.033.602c-.599.468-1.144 1.133-1.642 2.057zm18.758-3.523a8.34 8.34 0 0 0-8.574-6.768h-.001c-4.58.197-8.183 4.042-8.183 8.651V27.2c0 .995.79 1.794 1.737 1.8h.004a1.76 1.76 0 0 0 1.453-.758l.002-.003c.587-.82 1.836-.86 2.435.01c.324.458.846.751 1.439.751a1.77 1.77 0 0 0 1.442-.756l.004-.005c.586-.82 1.836-.86 2.435.01c.324.458.846.751 1.439.751a1.77 1.77 0 0 0 1.442-.756l.004-.005c.586-.82 1.836-.86 2.435.01c.324.458.846.751 1.439.751c.96 0 1.737-.77 1.75-1.727a2.5 2.5 0 0 0-.046-.385l-2.653-11.895z',
    ],
  },
  hamster: {
    // fluent-emoji-high-contrast:hamster
    viewBox: 32,
    filledPaths: [
      'M11.922 17.063c-.69 0-1.25.56-1.25 1.25v1.5a1.25 1.25 0 1 0 2.5 0v-1.5c0-.69-.56-1.25-1.25-1.25m8.156 0c-.69 0-1.25.56-1.25 1.25v1.5a1.25 1.25 0 0 0 2.5 0v-1.5c0-.69-.56-1.25-1.25-1.25m-2.492 5.577c0 .488-.93 1.704-1.578 1.704c-.694 0-1.594-1.11-1.594-1.703c0-.594.703-.649 1.594-.649c.89 0 1.578.04 1.578.649m-3.121 4.541c.585.041 1.14-.232 1.535-.787c.397.553.952.824 1.539.78c.83-.064 1.526-.78 1.458-1.741a.5.5 0 1 0-.997.07c.028.399-.242.65-.538.673c-.245.019-.72-.134-.953-1.064a.5.5 0 0 0-.509-.378a.5.5 0 0 0-.509.378c-.233.93-.71 1.089-.957 1.072c-.293-.02-.562-.268-.534-.665a.5.5 0 1 0-.997-.07c-.068.961.63 1.675 1.462 1.732M11.156 9.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 0 1 7 0M24.313 13a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7',
      'M15.275 8.135a8 8 0 0 1 1.454-.018a7.719 7.719 0 1 1 11.25 8.379c.364.622.685 1.249.957 1.866c.603 1.37 1.017 2.823 1.017 4.154c0 3.373-1.628 5.79-3.66 7.301c-1.96 1.46-4.339 2.12-6.168 2.12c-1.992 0-3.066-.47-3.81-.811l-.218-.098l-.018-.008l-.047.017l-.23.089c-.874.342-2.139.811-4.708.811c-2.093 0-4.327-.99-6.02-2.565c-1.729-1.61-3.043-3.973-3.043-6.856c0-1.37.453-2.842 1.091-4.208c.276-.59.599-1.187.961-1.779a7.719 7.719 0 1 1 11.192-8.394m-1.957.416A5.72 5.72 0 0 0 2 9.719a5.72 5.72 0 0 0 5.315 5.705a20 20 0 0 0-1.32 1.82C4.78 19.14 4.03 21.061 4.03 22.516c0 4.484 4.063 7.422 7.063 7.422c2.257 0 3.27-.397 3.978-.675c.38-.149.672-.263 1.022-.263c.383 0 .683.138 1.054.307c.597.274 1.377.63 2.977.63c2.828 0 7.828-2.125 7.828-7.421c0-1.438-.7-3.375-1.868-5.29a19 19 0 0 0-1.255-1.814A5.72 5.72 0 0 0 30 9.719a5.719 5.719 0 1 0-11.377.834a7.8 7.8 0 0 0-2.05-.442a6.3 6.3 0 0 0-1.146.02a8 8 0 0 0-2.067.53a5.8 5.8 0 0 0-.042-2.11',
    ],
  },
  snake: {
    // fluent-emoji-high-contrast:snake
    viewBox: 32,
    filledPaths: [
      'M22.958 5.488a.542.542 0 1 0 1.086 0V4.54a.547.547 0 0 0-.543-.543a.547.547 0 0 0-.543.543z',
      'M17.032 1.05a1 1 0 0 0-1 1v1.02c0 .558.086 1.095.244 1.601a5 5 0 0 1-.336-.371q-.022-.03-.045-.055t-.045-.055a.5.5 0 0 0-.71-.08c-.21.17-.24.49-.07.71c.35.45.76.85 1.21 1.18h-.81a.515.515 0 0 0-.519.455a10.4 10.4 0 0 0-3.48-.595c-5.762 0-10.432 4.67-10.432 10.432v.356c0 7.964 6.886 14.347 14.77 14.347h14.9a1 1 0 0 0 1-1v-.144c0-1.01-.485-1.884-1.112-2.58c-.63-.698-1.467-1.291-2.349-1.77a14 14 0 0 0-2.338-.995c2.974-1.164 5.1-4.05 5.1-7.435V5.05a4 4 0 0 0-4-4zM16.216 7h1.457c1.23 1.28 3 2.07 4.773 2.07h1.593v7.909a1 1 0 0 1-1 1h-.273a.864.864 0 0 1-.865-.865v-.823A10.43 10.43 0 0 0 16.216 7m-1.178 10.148c0 2.892 1.567 5.416 3.889 6.796h-2.605c-4.802 0-8.258-3.345-8.258-7.26v-.231a3.487 3.487 0 0 1 6.974 0zM18.032 3.07v-.02h8.978a2 2 0 0 1 2 2V8h-.06c-.55 0-1 .45-1 1s.45 1 1 1h.06v2h-.06c-.55 0-1 .45-1 1s.45 1 1 1h.06v2.24h-.06c-.55 0-1 .45-1 1c0 .531.42.97.945.999c-.55 2.742-2.997 4.818-5.91 4.818c-3.27 0-5.947-2.653-5.947-5.91v-.694a5.487 5.487 0 1 0-10.974 0v.232c0 5.208 4.551 9.259 10.258 9.259h6.48c1.149 0 2.962.486 4.493 1.316c.756.41 1.387.874 1.817 1.35q.18.2.3.385H15.808c-6.597 0-12.316-5.15-12.743-11.575a.997.997 0 0 0 .995-1c0-.542-.437-.987-.976-1a8.4 8.4 0 0 1 .595-2.356l.011.006c.48.28 1.09.11 1.37-.37a.99.99 0 0 0-.37-1.36l-.031-.018a8.5 8.5 0 0 1 1.718-1.75l.033.058c.28.48.89.64 1.37.36s.64-.89.37-1.37l-.038-.064a8.4 8.4 0 0 1 2.378-.64V8c0 .55.45 1 1 1s1-.45 1-1v-.08a8.433 8.433 0 0 1 7.411 8.37v.823a2.864 2.864 0 0 0 2.865 2.864h.273a3 3 0 0 0 3-3V8.07a1 1 0 0 0-1-1h-2.594c-2.313 0-4.413-1.89-4.413-4',
    ],
  },
};

function VectorPetIcon({ spec, size = 24, color = INK, strokeWidth = 2 }) {
  const vb = spec.viewBox;
  const scaledStroke = strokeWidth * (vb / 24);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${vb} ${vb}`} fill="none">
      {spec.paths?.map((d, i) => (
        <Path
          key={`p-${i}`}
          d={d}
          stroke={color}
          strokeWidth={scaledStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {spec.circles?.map((c, i) => (
        <Circle
          key={`c-${i}`}
          cx={c.cx}
          cy={c.cy}
          r={c.r}
          stroke={color}
          strokeWidth={scaledStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {spec.filledCircles?.map((c, i) => (
        <Circle key={`fc-${i}`} cx={c.cx} cy={c.cy} r={c.r} fill={color} />
      ))}
      {spec.filledPaths?.map((d, i) => (
        <Path key={`fp-${i}`} d={d} fill={color} fillRule="evenodd" clipRule="evenodd" />
      ))}
    </Svg>
  );
}

export function GuineaPigIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.guinea_pig} {...props} />;
}

export function HamsterIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.hamster} {...props} />;
}

export function ChinchillaIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.chinchilla} {...props} />;
}

export function DuckIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.duck} {...props} />;
}

export function ChickenIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.chicken} {...props} />;
}

export function DoveIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.dove} {...props} />;
}

export function HedgehogIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.hedgehog} {...props} />;
}

export function FerretIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.ferret} {...props} />;
}

export function GeckoIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.lizard} {...props} />;
}

export function SnakeIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.snake} {...props} />;
}

export function FrogIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.frog} {...props} />;
}

export function AxolotlIcon(props) {
  return <VectorPetIcon spec={ICON_SPECS.axolotl} {...props} />;
}

export function DogGlyph({ size = 64, color = INK, strokeWidth = 1.75 }) {
  return <Dog size={size} color={color} strokeWidth={strokeWidth} />;
}

export function CatGlyph({ size = 64, color = INK, strokeWidth = 1.75 }) {
  return <Cat size={size} color={color} strokeWidth={strokeWidth} />;
}

export function RabbitGlyph({ size = 64 }) {
  return <Rabbit size={size} color={INK} strokeWidth={1.75} />;
}

export function PawGlyph({ size = 64, color = INK }) {
  return <PawPrint size={size} color={color} strokeWidth={1.75} />;
}

export const speciesGlyph = { dog: DogGlyph, cat: CatGlyph, other: RabbitGlyph };

/**
 * Renders a crisp monochrome outline icon for any pet type key across both cards and filters.
 */
export function PetTypeIcon({ typeKey, size = 24, color = INK, strokeWidth = 2 }) {
  switch (typeKey) {
    case 'dog':
      return <Dog size={size} color={color} strokeWidth={strokeWidth} />;
    case 'cat':
      return <Cat size={size} color={color} strokeWidth={strokeWidth} />;
    case 'fish':
      return <Fish size={size} color={color} strokeWidth={strokeWidth} />;
    case 'bird':
      return <Bird size={size} color={color} strokeWidth={strokeWidth} />;
    case 'rabbit':
      return <Rabbit size={size} color={color} strokeWidth={strokeWidth} />;
    case 'mouse':
      return <Rat size={size} color={color} strokeWidth={strokeWidth} />;
    case 'sugar_glider':
      return <Squirrel size={size} color={color} strokeWidth={strokeWidth} />;
    case 'turtle':
      return <Turtle size={size} color={color} strokeWidth={strokeWidth} />;
    case 'bug':
      return <Bug size={size} color={color} strokeWidth={strokeWidth} />;
    default: {
      const spec = ICON_SPECS[typeKey];
      if (spec) {
        return <VectorPetIcon spec={spec} size={size} color={color} strokeWidth={strokeWidth} />;
      }
      return <PawPrint size={size} color={color} strokeWidth={strokeWidth} />;
    }
  }
}

/**
 * Renders the clean ink outline pet illustration inside PetPhoto frames and AddPetSheet previews.
 */
export function PetGlyph({ pet, size = 64, color = INK }) {
  return <PetTypeIcon typeKey={resolvePetTypeKey(pet)} size={size} color={color} strokeWidth={1.75} />;
}
