export const BREEDS = {
  dog: ['Aspin (Asong Pinoy)', 'Shih Tzu', 'Labrador Retriever', 'Golden Retriever', 'Poodle', 'Pomeranian', 'Pug', 'Chihuahua', 'Siberian Husky', 'German Shepherd', 'Beagle', 'Bulldog', 'French Bulldog', 'Dachshund', 'Maltese', 'Yorkshire Terrier', 'Rottweiler', 'Doberman', 'Corgi', 'Border Collie', 'Samoyed', 'Jack Russell Terrier', 'Cocker Spaniel', 'Great Dane', 'Mixed breed'],
  cat: ['Puspin (Pusang Pinoy)', 'Persian', 'Siamese', 'Maine Coon', 'British Shorthair', 'Ragdoll', 'Bengal', 'Scottish Fold', 'American Shorthair', 'Sphynx', 'Russian Blue', 'Birman', 'Burmese', 'Norwegian Forest', 'Exotic Shorthair', 'Mixed breed'],
  other: [
    'Rabbit',
    'Hamster',
    'Guinea pig',
    'Lovebird',
    'Parrot',
    'Cockatiel',
    'Budgie',
    'Pigeon',
    'Duck',
    'Chicken',
    'Fish',
    'Turtle',
    'Hedgehog',
    'Chinchilla',
    'Ferret',
    'Mouse',
    'Pet rat',
    'Sugar glider',
    'Leopard gecko',
    'Bearded dragon',
    'Corn snake',
    'Frog',
    'Axolotl',
  ],
};

export const suggestBreeds = (species, text, limit = 6) => {
  const q = (text ?? '').trim().toLowerCase();
  const list = BREEDS[species] ?? [];
  const matches = q ? list.filter((b) => b.toLowerCase().includes(q)) : list;
  return matches.length === 1 && matches[0].toLowerCase() === q ? [] : matches.slice(0, limit);
};
