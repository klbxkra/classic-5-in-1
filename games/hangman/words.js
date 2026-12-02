/**
 * Curated Word Bank for Classic Hangman
 * 5 categories x 3 difficulties x 14 words = 210 clean words
 */

export const CATEGORIES = [
  { id: 'all', label: 'All / Random' },
  { id: 'animals', label: 'Animals' },
  { id: 'countries', label: 'Countries' },
  { id: 'tech', label: 'Tech & Gaming' },
  { id: 'food', label: 'Food' },
  { id: 'science', label: 'Science' },
];

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

export const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c.label])
);

export const WORD_BANK = {
  animals: {
    easy: [
      'TIGER',
      'PANDA',
      'ZEBRA',
      'KOALA',
      'EAGLE',
      'SHARK',
      'WHALE',
      'OTTER',
      'CAMEL',
      'LLAMA',
      'MOOSE',
      'GECKO',
      'SLOTH',
      'BISON',
    ],
    medium: [
      'DOLPHIN',
      'PENGUIN',
      'GIRAFFE',
      'CHEETAH',
      'PANTHER',
      'OCTOPUS',
      'PEACOCK',
      'GAZELLE',
      'HAMSTER',
      'PELICAN',
      'WALRUS',
      'MEERKAT',
      'LEOPARD',
      'TOUCAN',
    ],
    hard: [
      'CHAMELEON',
      'PLATYPUS',
      'FLAMINGO',
      'PORCUPINE',
      'ALBATROSS',
      'ARMADILLO',
      'WOLVERINE',
      'CHINCHILLA',
      'BARRACUDA',
      'SALAMANDER',
      'ORANGUTAN',
      'NARWHAL',
      'AXOLOTL',
      'PANGOLIN',
    ],
  },
  countries: {
    easy: [
      'JAPAN',
      'BRAZIL',
      'SPAIN',
      'ITALY',
      'EGYPT',
      'INDIA',
      'CHILE',
      'PERU',
      'KENYA',
      'NEPAL',
      'CUBA',
      'GHANA',
      'CHINA',
      'WALES',
    ],
    medium: [
      'CANADA',
      'MEXICO',
      'FRANCE',
      'GREECE',
      'SWEDEN',
      'NORWAY',
      'POLAND',
      'TURKEY',
      'ICELAND',
      'VIETNAM',
      'MOROCCO',
      'BELGIUM',
      'AUSTRIA',
      'FINLAND',
    ],
    hard: [
      'PORTUGAL',
      'THAILAND',
      'COLOMBIA',
      'ARGENTINA',
      'AUSTRALIA',
      'SINGAPORE',
      'ETHIOPIA',
      'MALAYSIA',
      'TANZANIA',
      'CROATIA',
      'CAMBODIA',
      'PARAGUAY',
      'MONGOLIA',
      'SLOVENIA',
    ],
  },
  tech: {
    easy: [
      'PIXEL',
      'MOUSE',
      'CLOUD',
      'LASER',
      'ROBOT',
      'CACHE',
      'QUEST',
      'LEVEL',
      'SCORE',
      'AUDIO',
      'BYTES',
      'LOGIN',
      'MACRO',
      'TOKEN',
    ],
    medium: [
      'ARCADE',
      'CONSOLE',
      'BROWSER',
      'NETWORK',
      'SERVER',
      'CIRCUIT',
      'JOYSTICK',
      'SHADER',
      'WIDGET',
      'PYTHON',
      'ROUTER',
      'SPRITE',
      'KERNEL',
      'SOCKET',
    ],
    hard: [
      'ALGORITHM',
      'COMPILER',
      'DATABASE',
      'FIREWALL',
      'PROTOCOL',
      'FIRMWARE',
      'MAINFRAME',
      'QUANTUM',
      'ENCRYPTION',
      'BANDWIDTH',
      'EMULATOR',
      'CYBERNETIC',
      'RECURSION',
      'SYNTAX',
    ],
  },
  food: {
    easy: [
      'PIZZA',
      'PASTA',
      'MANGO',
      'PEACH',
      'BREAD',
      'SALAD',
      'CURRY',
      'SUSHI',
      'BAGEL',
      'DONUT',
      'OLIVE',
      'LEMON',
      'MELON',
      'HONEY',
    ],
    medium: [
      'AVOCADO',
      'BURRITO',
      'PANCAKE',
      'PRETZEL',
      'NOODLES',
      'LASAGNA',
      'BROWNIE',
      'CHEDDAR',
      'POPCORN',
      'APRICOT',
      'SPINACH',
      'MUSTARD',
      'WAFFLES',
      'BISCUIT',
    ],
    hard: [
      'CROISSANT',
      'GUACAMOLE',
      'TIRAMISU',
      'PISTACHIO',
      'CINNAMON',
      'ARTICHOKE',
      'ESPRESSO',
      'JALAPENO',
      'BLUEBERRY',
      'ASPARAGUS',
      'MOZZARELLA',
      'PROSCIUTTO',
      'CARDAMOM',
      'QUESADILLA',
    ],
  },
  science: {
    easy: [
      'ATOMS',
      'ORBIT',
      'SOLAR',
      'MAGMA',
      'PRISM',
      'COMET',
      'FLORA',
      'CELLS',
      'FORCE',
      'LIGHT',
      'PULSE',
      'SPORE',
      'VAPOR',
      'QUARK',
    ],
    medium: [
      'GRAVITY',
      'NEUTRON',
      'ECLIPSE',
      'GALAXY',
      'FOSSIL',
      'OXYGEN',
      'CARBON',
      'PROTON',
      'NEBULA',
      'PLASMA',
      'CRYSTAL',
      'ENZYME',
      'GLACIER',
      'PHOTON',
    ],
    hard: [
      'MOLECULE',
      'SPECTRUM',
      'ISOTOPE',
      'CATALYST',
      'ASTEROID',
      'ELECTRON',
      'SYNAPSE',
      'VELOCITY',
      'CHROMOSOME',
      'MAGNETISM',
      'TECTONIC',
      'SUPERCONDUCTOR',
      'OSMOSIS',
      'FRICTION',
    ],
  },
};

/**
 * Returns an array of { word, category, difficulty } entries matching filters.
 */
export function getWordPool(category = 'all', difficulty = 'medium') {
  const diff = DIFFICULTIES.includes(difficulty) ? difficulty : 'medium';
  const targetCategories =
    category === 'all' || !WORD_BANK[category]
      ? Object.keys(WORD_BANK)
      : [category];

  const pool = [];
  for (const cat of targetCategories) {
    const list = WORD_BANK[cat][diff] || [];
    for (const word of list) {
      pool.push({
        word,
        category: cat,
        categoryLabel: CATEGORY_LABELS[cat] || cat,
        difficulty: diff,
      });
    }
  }
  return pool;
}

/**
 * Picks a random word entry from the pool, avoiding recently used words when possible.
 */
export function pickRandomWord(
  category = 'all',
  difficulty = 'medium',
  excludeWords = new Set(),
  rng = Math.random
) {
  const pool = getWordPool(category, difficulty);
  if (pool.length === 0) {
    return {
      word: 'HANGMAN',
      category: 'tech',
      categoryLabel: 'Tech & Gaming',
      difficulty,
    };
  }

  const fresh = pool.filter((entry) => !excludeWords.has(entry.word));
  const candidates = fresh.length > 0 ? fresh : pool;
  const index = Math.floor(rng() * candidates.length);
  return candidates[Math.min(index, candidates.length - 1)];
}
