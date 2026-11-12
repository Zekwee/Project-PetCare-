const OTHER_TYPE_MATCHERS = [
  { key: 'guinea_pig', stems: ['guinea', 'guineapig', 'cavy'] },
  { key: 'chinchilla', stems: ['chinchilla'] },
  { key: 'hamster', stems: ['hamster'] },
  { key: 'rabbit', stems: ['rabbit', 'bunny', 'bunnies'], words: ['hare'] },
  { key: 'dove', stems: ['pigeon', 'kalapati', 'love dove'], words: ['dove'] },
  { key: 'duck', stems: ['duckling', 'itik', 'pato'], words: ['duck'] },
  { key: 'chicken', stems: ['chicken', 'rooster', 'bantam', 'silkie', 'manok'], words: ['hen', 'chick'] },
  { key: 'bird', stems: ['bird', 'parrot', 'lovebird', 'cockatiel', 'budgie', 'parakeet', 'macaw', 'canary', 'finch', 'cockatoo', 'conure', 'quail'], words: ['owl', 'maya'] },
  { key: 'fish', stems: ['fish', 'goldfish', 'betta', 'flowerhorn', 'guppy', 'tetra', 'cichlid', 'angelfish', 'arowana'], words: ['koi', 'oscar', 'molly', 'platy'] },
  { key: 'turtle', stems: ['turtle', 'tortoise', 'terrapin', 'pagong'] },
  { key: 'hedgehog', stems: ['hedgehog', 'porcupine'] },
  { key: 'sugar_glider', stems: ['sugar glider', 'squirrel', 'chipmunk', 'glider'] },
  { key: 'ferret', stems: ['ferret'] },
  { key: 'snake', stems: ['snake', 'python', 'corn snake'], words: ['boa', 'ahas'] },
  { key: 'lizard', stems: ['lizard', 'dragon', 'gecko', 'iguana', 'chameleon', 'reptile'], words: ['monitor', 'skink', 'tuko'] },
  { key: 'frog', stems: ['frog', 'pacman', 'toad', 'palaka'] },
  { key: 'axolotl', stems: ['axolotl'] },
  { key: 'mouse', stems: ['mouse', 'gerbil', 'rodent'], words: ['rat', 'mice', 'daga'] },
  { key: 'bug', stems: ['spider', 'tarantula', 'mantis', 'beetle', 'hermit'], words: ['bug', 'crab', 'snail'] },
];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resolves a normalized pet-type key used for selecting matching icons and illustrations.
 */
export function resolvePetTypeKey(pet) {
  const species = String(pet?.species ?? '').toLowerCase();
  if (species === 'dog' || species === 'cat') return species;

  const breed = String(pet?.breed ?? '').trim().toLowerCase();
  if (!breed) return 'other';

  for (const matcher of OTHER_TYPE_MATCHERS) {
    if (matcher.stems?.some((stem) => breed.includes(stem))) {
      return matcher.key;
    }
    if (matcher.words?.some((word) => new RegExp(`\\b${escapeRegex(word)}s?\\b`, 'i').test(breed))) {
      return matcher.key;
    }
  }

  return 'other';
}

/**
 * Capitalizes the first character while keeping user/breed internal casing intact.
 */
export function formatPetTypeLabel(raw) {
  const cleaned = String(raw ?? '').trim();
  if (!cleaned) return 'Others';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Returns the category metadata used by HomeScreen filter pills for a given pet.
 */
export function getPetCategoryMeta(pet) {
  const species = String(pet?.species ?? '').toLowerCase();
  if (species === 'dog') return { key: 'Dogs', label: 'Dogs', iconKey: 'dog' };
  if (species === 'cat') return { key: 'Cats', label: 'Cats', iconKey: 'cat' };

  const breed = String(pet?.breed ?? '').trim();
  if (!breed) {
    return { key: 'Others', label: 'Others', iconKey: 'other' };
  }

  return {
    key: `other:${breed.toLowerCase()}`,
    label: formatPetTypeLabel(breed),
    iconKey: resolvePetTypeKey({ species: 'other', breed }),
  };
}

/**
 * Builds dynamic HomeScreen "My Pets" category filter items from present household pets.
 */
export function buildHomeCategories(pets) {
  if (!Array.isArray(pets) || pets.length === 0) return [];

  const seen = new Map();
  let hasDogs = false;
  let hasCats = false;
  const otherCats = [];

  for (const pet of pets) {
    const meta = getPetCategoryMeta(pet);
    if (meta.key === 'Dogs') {
      hasDogs = true;
    } else if (meta.key === 'Cats') {
      hasCats = true;
    } else if (!seen.has(meta.key)) {
      seen.set(meta.key, meta);
      otherCats.push(meta);
    }
  }

  const list = [{ key: 'All Pets', label: 'All', iconKey: 'all' }];
  if (hasDogs) list.push({ key: 'Dogs', label: 'Dogs', iconKey: 'dog' });
  if (hasCats) list.push({ key: 'Cats', label: 'Cats', iconKey: 'cat' });
  list.push(...otherCats);

  return list;
}

/**
 * Checks whether a pet belongs to the currently selected HomeScreen category filter.
 */
export function matchesCategory(pet, filterKey) {
  if (!filterKey || filterKey === 'All Pets') return true;
  return getPetCategoryMeta(pet).key === filterKey;
}
