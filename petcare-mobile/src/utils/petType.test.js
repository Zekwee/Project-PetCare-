import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildHomeCategories, getPetCategoryMeta, matchesCategory, resolvePetTypeKey } from './petType.js';

test('resolvePetTypeKey distinguishes Top 20 PH domestic pet types from breed', () => {
  assert.equal(resolvePetTypeKey({ species: 'dog', breed: 'Aspin (Asong Pinoy)' }), 'dog');
  assert.equal(resolvePetTypeKey({ species: 'cat', breed: 'Puspin (Pusang Pinoy)' }), 'cat');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Guinea pig' }), 'guinea_pig');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'guinea big' }), 'guinea_pig');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Syrian Hamster' }), 'hamster');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Chinchilla' }), 'chinchilla');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Fancy Mouse' }), 'mouse');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Holland Lop Rabbit' }), 'rabbit');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Lovebird' }), 'bird');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Pigeon' }), 'dove');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Call Duck' }), 'duck');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Silkie Chicken' }), 'chicken');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Betta Fish' }), 'fish');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Red-Eared Slider Turtle' }), 'turtle');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'African Pygmy Hedgehog' }), 'hedgehog');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Sugar Glider' }), 'sugar_glider');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Ferret' }), 'ferret');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Leopard gecko' }), 'lizard');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Corn snake' }), 'snake');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Pacman Frog' }), 'frog');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: 'Axolotl' }), 'axolotl');
  assert.equal(resolvePetTypeKey({ species: 'other', breed: '' }), 'other');
});

test('buildHomeCategories replaces generic Others label with the pet specific type and icon', () => {
  const cats = buildHomeCategories([{ id: 1, species: 'other', breed: 'Guinea pig' }]);
  assert.deepEqual(cats, [
    { key: 'All Pets', label: 'All', iconKey: 'all' },
    { key: 'other:guinea pig', label: 'Guinea pig', iconKey: 'guinea_pig' },
  ]);
});

test('buildHomeCategories keeps Dogs, Cats, deduplicated other types, and falls back to Others if breed empty', () => {
  const pets = [
    { id: 1, species: 'other', breed: 'guinea pig' },
    { id: 2, species: 'dog', breed: 'Aspin' },
    { id: 3, species: 'other', breed: 'Guinea pig' },
    { id: 4, species: 'other', breed: 'Parrot' },
    { id: 5, species: 'cat', breed: 'Puspin' },
    { id: 6, species: 'other', breed: '' },
  ];

  const cats = buildHomeCategories(pets);
  assert.deepEqual(
    cats.map((c) => ({ label: c.label, iconKey: c.iconKey })),
    [
      { label: 'All', iconKey: 'all' },
      { label: 'Dogs', iconKey: 'dog' },
      { label: 'Cats', iconKey: 'cat' },
      { label: 'Guinea pig', iconKey: 'guinea_pig' },
      { label: 'Parrot', iconKey: 'bird' },
      { label: 'Others', iconKey: 'other' },
    ],
  );

  assert.equal(matchesCategory(pets[0], 'other:guinea pig'), true);
  assert.equal(matchesCategory(pets[2], 'other:guinea pig'), true);
  assert.equal(matchesCategory(pets[3], 'other:guinea pig'), false);
  assert.equal(getPetCategoryMeta({ species: 'other', breed: 'Axolotl' }).label, 'Axolotl');
});
