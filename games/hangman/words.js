/**
 * Curated Word Bank for Classic Hangman
 * 9 categories x 3 difficulties = 675 words and phrases
 * (easy = short, medium = 6-7 letters, hard = 8+ letters; "phrases" holds multi-word answers)
 */

export const CATEGORIES = [
  { id: 'all', label: 'All / Random' },
  { id: 'animals', label: 'Animals' },
  { id: 'countries', label: 'Countries' },
  { id: 'tech', label: 'Tech & Gaming' },
  { id: 'food', label: 'Food' },
  { id: 'science', label: 'Science' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'sports', label: 'Sports' },
  { id: 'jobs', label: 'Jobs & Careers' },
  { id: 'phrases', label: 'Phrases (multi-word)' },
];

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

export const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c.label])
);

export const WORD_BANK = {
  animals: {
    easy: [
      'TIGER', 'PANDA', 'ZEBRA', 'KOALA', 'EAGLE', 'SHARK', 'WHALE', 'OTTER', 'CAMEL', 'LLAMA',
      'MOOSE', 'GECKO', 'SLOTH', 'BISON', 'HORSE', 'SHEEP', 'GOOSE', 'RAVEN', 'SKUNK', 'HIPPO',
      'LEMUR', 'HYENA', 'CRANE', 'FINCH', 'ROBIN', 'STORK', 'TAPIR', 'SQUID', 'TROUT', 'BEAR',
    ],
    medium: [
      'DOLPHIN', 'PENGUIN', 'GIRAFFE', 'CHEETAH', 'PANTHER', 'OCTOPUS', 'PEACOCK', 'GAZELLE',
      'HAMSTER', 'PELICAN', 'WALRUS', 'MEERKAT', 'LEOPARD', 'TOUCAN', 'BEAVER', 'LOBSTER',
      'RACCOON', 'SPARROW', 'BUFFALO', 'GORILLA', 'JAGUAR', 'TURTLE', 'PARROT', 'FALCON',
      'RABBIT', 'DONKEY', 'OSTRICH', 'VULTURE', 'LIZARD', 'COYOTE',
    ],
    hard: [
      'CHAMELEON', 'PLATYPUS', 'FLAMINGO', 'PORCUPINE', 'ALBATROSS', 'ARMADILLO', 'WOLVERINE',
      'CHINCHILLA', 'BARRACUDA', 'SALAMANDER', 'ORANGUTAN', 'NARWHAL', 'AXOLOTL', 'PANGOLIN',
      'SQUIRREL', 'HEDGEHOG', 'MONGOOSE', 'ELEPHANT', 'CROCODILE', 'RHINOCEROS', 'HUMMINGBIRD',
      'JELLYFISH', 'TARANTULA', 'SCORPION', 'ANTELOPE', 'CATERPILLAR', 'WOODPECKER', 'STINGRAY',
      'HIPPOPOTAMUS', 'BUTTERFLY',
    ],
  },
  countries: {
    easy: [
      'JAPAN', 'BRAZIL', 'SPAIN', 'ITALY', 'EGYPT', 'INDIA', 'CHILE', 'PERU', 'KENYA', 'NEPAL',
      'CUBA', 'GHANA', 'CHINA', 'WALES', 'CHAD', 'FIJI', 'IRAN', 'IRAQ', 'LAOS', 'MALI', 'OMAN',
      'TOGO', 'NIGER', 'QATAR', 'YEMEN', 'SUDAN', 'GABON', 'BENIN', 'HAITI', 'NAURU',
    ],
    medium: [
      'CANADA', 'MEXICO', 'FRANCE', 'GREECE', 'SWEDEN', 'NORWAY', 'POLAND', 'TURKEY', 'ICELAND',
      'VIETNAM', 'MOROCCO', 'BELGIUM', 'AUSTRIA', 'FINLAND', 'BHUTAN', 'JORDAN', 'RUSSIA',
      'SERBIA', 'BRUNEI', 'GAMBIA', 'GUYANA', 'KUWAIT', 'RWANDA', 'ZAMBIA', 'BOLIVIA', 'DENMARK',
      'ECUADOR', 'GERMANY', 'HUNGARY', 'IRELAND',
    ],
    hard: [
      'PORTUGAL', 'THAILAND', 'COLOMBIA', 'ARGENTINA', 'AUSTRALIA', 'SINGAPORE', 'ETHIOPIA',
      'MALAYSIA', 'TANZANIA', 'CROATIA', 'CAMBODIA', 'PARAGUAY', 'MONGOLIA', 'SLOVENIA',
      'PHILIPPINES', 'INDONESIA', 'SWITZERLAND', 'BANGLADESH', 'MADAGASCAR', 'NICARAGUA',
      'VENEZUELA', 'LITHUANIA', 'MOZAMBIQUE', 'KAZAKHSTAN', 'AZERBAIJAN', 'LUXEMBOURG',
      'UZBEKISTAN', 'GUATEMALA', 'NETHERLANDS', 'ZIMBABWE',
    ],
  },
  tech: {
    easy: [
      'PIXEL', 'MOUSE', 'CLOUD', 'LASER', 'ROBOT', 'CACHE', 'QUEST', 'LEVEL', 'SCORE', 'AUDIO',
      'BYTES', 'LOGIN', 'MACRO', 'TOKEN', 'EMAIL', 'MODEM', 'DRONE', 'VIRUS', 'CABLE', 'DEBUG',
      'INBOX', 'ARRAY', 'CLICK', 'PATCH', 'SHELL', 'CODE', 'DATA', 'LINK', 'FONT', 'SAVE',
    ],
    medium: [
      'ARCADE', 'CONSOLE', 'BROWSER', 'NETWORK', 'SERVER', 'CIRCUIT', 'JOYSTICK', 'SHADER',
      'WIDGET', 'PYTHON', 'ROUTER', 'SPRITE', 'KERNEL', 'SOCKET', 'TABLET', 'LAPTOP', 'SCREEN',
      'PRINTER', 'MONITOR', 'GADGET', 'HACKER', 'CURSOR', 'BACKUP', 'UPLOAD', 'DESKTOP', 'MEMORY',
      'BINARY', 'STORAGE', 'PODCAST', 'WEBSITE',
    ],
    hard: [
      'ALGORITHM', 'COMPILER', 'DATABASE', 'FIREWALL', 'PROTOCOL', 'FIRMWARE', 'MAINFRAME',
      'QUANTUM', 'ENCRYPTION', 'BANDWIDTH', 'EMULATOR', 'CYBERNETIC', 'RECURSION', 'SYNTAX',
      'KEYBOARD', 'SOFTWARE', 'HARDWARE', 'INTERNET', 'PASSWORD', 'SMARTPHONE', 'MICROCHIP',
      'DOWNLOAD', 'SPREADSHEET', 'PROCESSOR', 'MULTIPLAYER', 'ANIMATION', 'SIMULATION',
      'TOUCHSCREEN', 'HEADPHONES', 'PROGRAMMER',
    ],
  },
  food: {
    easy: [
      'PIZZA', 'PASTA', 'MANGO', 'PEACH', 'BREAD', 'SALAD', 'CURRY', 'SUSHI', 'BAGEL', 'DONUT',
      'OLIVE', 'LEMON', 'MELON', 'HONEY', 'APPLE', 'GRAPE', 'BACON', 'STEAK', 'TOAST', 'CANDY',
      'FUDGE', 'GUAVA', 'SALSA', 'TACOS', 'WAFER', 'RICE', 'CORN', 'SOUP', 'CAKE', 'PEAR',
    ],
    medium: [
      'AVOCADO', 'BURRITO', 'PANCAKE', 'PRETZEL', 'NOODLES', 'LASAGNA', 'BROWNIE', 'CHEDDAR',
      'POPCORN', 'APRICOT', 'SPINACH', 'MUSTARD', 'WAFFLES', 'BISCUIT', 'BANANA', 'CARROT',
      'CHEESE', 'BUTTER', 'COOKIE', 'MUFFIN', 'NACHOS', 'OATMEAL', 'PICKLE', 'RADISH', 'SALMON',
      'TOMATO', 'WALNUT', 'YOGURT', 'CABBAGE', 'PAPAYA',
    ],
    hard: [
      'CROISSANT', 'GUACAMOLE', 'TIRAMISU', 'PISTACHIO', 'CINNAMON', 'ARTICHOKE', 'ESPRESSO',
      'JALAPENO', 'BLUEBERRY', 'ASPARAGUS', 'MOZZARELLA', 'PROSCIUTTO', 'CARDAMOM', 'QUESADILLA',
      'BROCCOLI', 'CHOCOLATE', 'PINEAPPLE', 'SPAGHETTI', 'HAMBURGER', 'MARSHMALLOW',
      'CAULIFLOWER', 'CANTALOUPE', 'RASPBERRY', 'STRAWBERRY', 'TANGERINE', 'DUMPLINGS',
      'LEMONADE', 'OMELETTE', 'PEPPERONI', 'CUPCAKES',
    ],
  },
  science: {
    easy: [
      'ATOMS', 'ORBIT', 'SOLAR', 'MAGMA', 'PRISM', 'COMET', 'FLORA', 'CELLS', 'FORCE', 'LIGHT',
      'PULSE', 'SPORE', 'VAPOR', 'QUARK', 'OZONE', 'SOLID', 'ACID', 'HEAT', 'WAVE', 'LENS',
      'MOON', 'STAR', 'CLONE', 'RADAR', 'TIDES', 'GENES', 'MASS', 'FERN', 'SOIL', 'NERVE',
    ],
    medium: [
      'GRAVITY', 'NEUTRON', 'ECLIPSE', 'GALAXY', 'FOSSIL', 'OXYGEN', 'CARBON', 'PROTON', 'NEBULA',
      'PLASMA', 'CRYSTAL', 'ENZYME', 'GLACIER', 'PHOTON', 'BIOLOGY', 'CHEMIST', 'ENERGY',
      'FORMULA', 'HABITAT', 'HYBRID', 'LIQUID', 'MAGNET', 'MINERAL', 'NUCLEUS', 'ORGANIC',
      'PLANET', 'POLLEN', 'PROTEIN', 'ROCKET', 'VOLCANO',
    ],
    hard: [
      'MOLECULE', 'SPECTRUM', 'ISOTOPE', 'CATALYST', 'ASTEROID', 'ELECTRON', 'SYNAPSE',
      'VELOCITY', 'CHROMOSOME', 'MAGNETISM', 'TECTONIC', 'SUPERCONDUCTOR', 'OSMOSIS', 'FRICTION',
      'ECOSYSTEM', 'EVOLUTION', 'HYPOTHESIS', 'MICROSCOPE', 'TELESCOPE', 'BACTERIA', 'SATELLITE',
      'THERMOMETER', 'EARTHQUAKE', 'ATMOSPHERE', 'LABORATORY', 'CONSTELLATION', 'PHOTOSYNTHESIS',
      'HYDROGEN', 'NITROGEN', 'EXPERIMENT',
    ],
  },
  holidays: {
    easy: [
      'PARTY', 'GIFTS', 'TOYS', 'BELLS', 'HEART', 'ROSES', 'MASKS', 'FEAST', 'CARDS', 'SANTA',
      'ELVES', 'HOLLY', 'EGGS', 'BUNNY', 'CAROL', 'DANCE', 'CHEER', 'FLAGS', 'CROWN', 'GHOST',
    ],
    medium: [
      'WREATH', 'PARADE', 'RIBBON', 'LIGHTS', 'CANDLES', 'BALLOON', 'LANTERN', 'PUMPKIN',
      'TOASTS', 'COSTUME', 'TINSEL', 'DIWALI', 'EASTER', 'WEDDING', 'PICNIC', 'SLEIGH', 'FIESTA',
      'GARLAND', 'INVITES', 'BONFIRE',
    ],
    hard: [
      'CONFETTI', 'REINDEER', 'SPARKLER', 'STOCKING', 'MISTLETOE', 'HANUKKAH', 'FIREWORKS',
      'SNOWFLAKE', 'THANKSGIVING', 'VALENTINE', 'CELEBRATION', 'ANNIVERSARY', 'GRADUATION',
      'GINGERBREAD', 'DECORATIONS', 'CHRISTMAS', 'HALLOWEEN', 'FESTIVITIES', 'BIRTHDAYS',
      'CORNUCOPIA',
    ],
  },
  sports: {
    easy: [
      'GOLF', 'RUGBY', 'CHESS', 'POLO', 'JUDO', 'SUMO', 'DARTS', 'RACE', 'GOAL', 'BALL', 'NETS',
      'COACH', 'PITCH', 'SERVE', 'SPIKE', 'SKATE', 'SWIM', 'TEAM', 'MEDAL', 'RELAY',
    ],
    medium: [
      'TENNIS', 'SOCCER', 'HOCKEY', 'KARATE', 'BOXING', 'SKIING', 'CYCLING', 'SURFING', 'ARCHERY',
      'FENCING', 'CRICKET', 'ROWING', 'SPRINT', 'TROPHY', 'STADIUM', 'REFEREE', 'JERSEY',
      'WINNER', 'PADDLE', 'HELMET',
    ],
    hard: [
      'BASEBALL', 'BASKETBALL', 'FOOTBALL', 'VOLLEYBALL', 'GYMNASTICS', 'SWIMMING', 'WRESTLING',
      'MARATHON', 'TRIATHLON', 'SNOWBOARD', 'BADMINTON', 'CHAMPION', 'TOURNAMENT', 'GOALKEEPER',
      'QUARTERBACK', 'SKATEBOARDING', 'HANDBALL', 'SOFTBALL', 'LACROSSE', 'OVERTIME',
    ],
  },
  jobs: {
    easy: [
      'CHEF', 'NURSE', 'PILOT', 'JUDGE', 'BAKER', 'CLERK', 'MAYOR', 'GUARD', 'TUTOR', 'MINER',
      'AGENT', 'ACTOR', 'POET', 'COOK', 'MEDIC', 'CADET', 'DIVER', 'USHER', 'BOSS', 'VALET',
    ],
    medium: [
      'DOCTOR', 'DENTIST', 'TEACHER', 'FARMER', 'LAWYER', 'SINGER', 'BARBER', 'TAILOR', 'PLUMBER',
      'BUTCHER', 'WAITER', 'DANCER', 'WRITER', 'PAINTER', 'SAILOR', 'SOLDIER', 'RANGER',
      'FLORIST', 'CASHIER', 'JANITOR',
    ],
    hard: [
      'ARCHITECT', 'ASTRONAUT', 'ENGINEER', 'SCIENTIST', 'LIBRARIAN', 'DETECTIVE', 'FIREFIGHTER',
      'MECHANIC', 'ELECTRICIAN', 'JOURNALIST', 'VETERINARIAN', 'PHOTOGRAPHER', 'CARPENTER',
      'LIFEGUARD', 'MUSICIAN', 'ACCOUNTANT', 'PHARMACIST', 'ZOOKEEPER', 'DEVELOPER', 'PARAMEDIC',
    ],
  },
  phrases: {
    easy: [
      'ICE CREAM', 'BIRTHDAY PARTY', 'GOOD MORNING', 'THANK YOU', 'SEE YOU SOON', 'BUS STOP',
      'RAIN BOOTS', 'TEDDY BEAR', 'FIRE TRUCK', 'SAND CASTLE', 'BEST FRIEND', 'SUMMER CAMP',
      'PIZZA NIGHT', 'MOVIE TIME', 'GAME OVER',
    ],
    medium: [
      'ROLLER COASTER', 'TREASURE HUNT', 'PEANUT BUTTER', 'TIME MACHINE', 'SECRET AGENT',
      'GOLDEN TICKET', 'HAUNTED HOUSE', 'MAGIC TRICK', 'PAPER AIRPLANE', 'SPACE STATION',
      'CAMPING TRIP', 'LEMONADE STAND', 'TALENT SHOW', 'SURPRISE PARTY', 'WISHING WELL',
    ],
    hard: [
      'NEEDLE IN A HAYSTACK', 'OUT OF THIN AIR', 'SLEEP LIKE A LOG', 'PIE IN THE SKY',
      'ONCE UPON A TIME', 'SILENCE IS GOLDEN', 'SECOND TO NONE', 'UP IN THE AIR',
      'WORTH THE WAIT', 'ON THIN ICE', 'SLOW AND STEADY', 'ALL EARS', 'TOUCH AND GO',
      'HOT OFF THE PRESS', 'BACK TO BASICS',
    ],
  },
};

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
