// Combat state is plain data. The intent and RNG travel with a saved encounter,
// so a reload never rerolls a capture or changes the opponent's next move.
export const MAX_LEVEL = 30;
export const evolutionLevels = [9, 16];

// The move power is roughly the percentage of a same-level foe's health.
// Slots 1 and 2 build spark. Slots 3 and 4 spend it.
const families = [
  {
    element: 'Flame', strong: ['Leaf', 'Shade'], vitality: -2, force: 1.08,
    forms: [
      ['Kindlit', 'An ember burns in the tip of its tail. It shelters lost hikers on cold nights.'],
      ['Wickrun', 'The streaks of light this fox leaves in its wake guide its pack through the fog.'],
      ['Pyrovex', 'Two blazing tails fan its mane into a ring of fire visible across the bay.'],
    ],
    moves: [
      ['Ember Trail', 'Flame', 26],
      ['Soot Trace', 'Shade', 15, 'mark'],
      ['Flash Arc', 'Volt', 35, 'pierce'],
      ['Twin Flare', 'Flame', 49, 'pierce'],
    ],
  },
  {
    element: 'Tide', strong: ['Flame', 'Stone'], vitality: 2, force: 1,
    forms: [
      ['Pebbub', 'This otter sleeps with a pearl under its chin. A soft whistle keeps the pearl afloat.'],
      ['Ripplekin', 'Its flat tail beats a rhythm that draws tiny fish to the surface.'],
      ['Tiderune', 'Each season a new line of sea glass forms along its crest. Sailors read it like a map.'],
    ],
    moves: [
      ['Jet Cast', 'Tide', 25],
      ['Pearl Brace', 'Stone', 14, 'guard'],
      ['Moonwash', 'Shade', 29, 'drain'],
      ['Floodcrest', 'Tide', 43, 'drain'],
    ],
  },
  {
    element: 'Leaf', strong: ['Tide', 'Volt'], vitality: 3, force: 1,
    forms: [
      ['Twiglet', 'A pair of fresh leaves sprouts above its ears with the first rain.'],
      ['Copselk', 'It slips between the tallest trees without disturbing a single hanging vine.'],
      ['Bloomcrown', 'The blossoms on its antlers open all at once when the forest is in danger.'],
    ],
    moves: [
      ['Vine Tap', 'Leaf', 25],
      ['Pollen Tag', 'Leaf', 15, 'mark'],
      ['Dewhorn', 'Tide', 29, 'drain'],
      ['Canopy Crush', 'Leaf', 45, 'guard'],
    ],
  },
  {
    element: 'Volt', strong: ['Tide', 'Shade'], vitality: -3, force: 1.1,
    forms: [
      ['Zapwing', 'Its down stands on end a few minutes before a storm breaks.'],
      ['Stormquill', 'Dropped feathers crackle with enough charge to light the path home.'],
      ['Arcplume', 'It rides the eye of a storm and parts dark clouds with a single dive.'],
    ],
    moves: [
      ['Arc Dive', 'Volt', 26],
      ['Feather Feint', 'Leaf', 14, 'guard'],
      ['Static Thief', 'Volt', 32, 'disrupt'],
      ['Skyfire', 'Flame', 50, 'pierce'],
    ],
  },
  {
    element: 'Stone', strong: ['Volt', 'Flame'], vitality: 6, force: .96,
    forms: [
      ['Tumblit', 'It rolls into a ball and races its own echo down the slopes.'],
      ['Gemroll', 'It polishes the bright amethysts on its shell against smooth walls of rock.'],
      ['Riftvault', 'Entire colonies shelter beneath its sparkling shell during a cave collapse.'],
    ],
    moves: [
      ['Flint Roll', 'Stone', 25],
      ['Quartz Brace', 'Stone', 15, 'guard'],
      ['Fault Line', 'Volt', 31, 'mark'],
      ['Crag Shower', 'Stone', 46, 'guard'],
    ],
  },
  {
    element: 'Shade', strong: ['Stone', 'Leaf'], vitality: 0, force: 1.02,
    forms: [
      ['Winklet', 'Its wings flash like a blinking eye whenever the moon peeks through the clouds.'],
      ['Dusklace', 'It scatters a trail of silver dust that only appears in moonlight.'],
      ['Lunaveil', 'The crescents on its wings mirror the moon even deep underground.'],
    ],
    moves: [
      ['Dusk Flick', 'Shade', 25],
      ['Moon Sigil', 'Shade', 15, 'mark'],
      ['Eclipse Disc', 'Stone', 33, 'disrupt'],
      ['Night Feast', 'Shade', 44, 'drain'],
    ],
  },
];

export const species = families.flatMap(({forms, element}, family) =>
  forms.map(([name, description], stage) => ({
    id: family*3 + stage, name, element, description, stage, evolvesAt: evolutionLevels[stage] ?? null,
  })));

const effects = {
  mark: 'Mark for +50% next hit and better catches.',
  guard: 'Halve the next hit taken.',
  pierce: 'Bypass Guard.',
  drain: 'Heal half the damage dealt.',
  disrupt: 'Erase 1 spark before the foe acts.',
  plain: 'A steady hit. Gain 1 spark.',
};
const skills = families.map(f => f.moves.map(([name, element, power, effect = 'plain'], i) => ({
  name, element, power, effect, cost: Math.max(0, i-1), gentle: i === 1,
  description: (i === 1 ? 'Spare wild foes. ' : '') + effects[effect],
})));

const familyOf = mon => Math.floor(mon.id/3);
const label = mon => species[mon.id].name;
const elementOf = mon => species[mon.id].element;
const base = mon => 30 + mon.level*5 + (mon.id%3)*7;
const maxHealth = mon => base(mon) + families[familyOf(mon)].vitality;
const strengths = Object.fromEntries(families.map(f => [f.element, f.strong]));

export function multiplier(element, target) {
  if (strengths[element]?.includes(target)) return 1.5;
  if (strengths[target]?.includes(element)) return .7;
  return 1;
}

export function make(id, level = 5) {
  if (!Number.isInteger(id) || !species[id]) throw new RangeError('Unknown creature');
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) throw new RangeError('Invalid level');
  const hp = maxHealth({id,level});
  return {id, level, hp, maxHp:hp, xp:0, spark:0, effect:''};
}

export function movesFor(mon) {
  return skills[familyOf(mon)].slice(0, mon.level >= evolutionLevels[0] ? 4 : 3);
}

export function nextXP(mon) {
  return mon.level === MAX_LEVEL ? 0 : 20 + 3*mon.level;
}

export function catchChance(mon) {
  if (!mon || !mon.hp) return 0;
  const stage = mon.id%3;
  const bonus = mon.effect === 'Marked' ? .15 : 0;
  return Math.min(.98, [.36, .23, .12][stage] + .57*(1-mon.hp/mon.maxHp) + bonus);
}

// No variance or hidden criticals. A player planning a capture can calculate
// exactly how much health the target will have left.
export function preview(mon, foe, move) {
  const matchup = multiplier(move.element, elementOf(foe));
  const scale = foe.effect === 'Marked' ? 1.5 : foe.effect === 'Guard' && move.effect !== 'pierce' ? .5 : 1;
  return Math.max(1, Math.round(base(mon)*families[familyOf(mon)].force*move.power/100*matchup*scale));
}

function random(b) {
  b.seed = (Math.imul(b.seed,1664525)+1013904223) >>> 0;
  return b.seed/4294967296;
}

function ready(mon) {
  return {...(mon.maxHp ? mon : make(mon.id,mon.level)), spark:0, effect:''};
}

export function createBattle(party, enemies, {wild = false, seed = 1} = {}) {
  const b = {
    party:party.map(ready), enemies:enemies.map(ready), active:0, foe:0, wild,
    seed:seed>>>0, turn:0, status:'playing', intent:0,
  };
  b.active = b.party.findIndex(m => m.hp > 0);
  b.foe = b.enemies.findIndex(m => m.hp > 0);
  if (b.active < 0 || b.foe < 0) throw new RangeError('Both sides need a healthy creature');
  b.intent = chooseIntent(b);
  return b;
}

// Decide before the player's turn. The player can read an incoming attack
// and switch to a resistant creature, shield, heal or spend spark to disrupt.
function chooseIntent(b) {
  const attacker = b.enemies[b.foe], target = b.party[b.active];
  const moves = movesFor(attacker);
  const options = moves.map((m,i)=>i).filter(i=>moves[i].cost<=attacker.spark);
  if (b.wild) return options[Math.floor(random(b)*options.length)];
  // Early opponents teach how effects work before exploiting weaknesses.
  if (attacker.level <= 5) return attacker.spark ? 0 : 1;
  let best = 0, high = -1;
  for (const i of options) {
    const move = moves[i];
    const damage = preview(attacker, target, move);
    let score = damage;
    if (damage >= target.hp) score += 100;
    if (move.effect === 'guard' && attacker.effect !== 'Guard') score += .11*attacker.maxHp;
    if (move.effect === 'drain') score += Math.min(attacker.maxHp-attacker.hp, damage/2);
    if (move.effect === 'mark') score += .10*target.maxHp;
    if (move.effect === 'disrupt' && target.spark) score += .08*target.maxHp;
    if (attacker.spark < 2 && !move.cost) score += .04*attacker.maxHp;
    score += random(b)*.08*attacker.maxHp;
    if (score > high) { high=score; best=i; }
  }
  return best;
}

function strike(from, to, move, spare, log) {
  const damage = Math.min(to.hp - Number(spare && move.gentle), preview(from,to,move));
  const hit = multiplier(move.element, elementOf(to));
  const bonus = hit > 1 ? ' Strong!' : hit < 1 ? ' Resisted.' : '';
  log.push(`${label(from)} · ${move.name} −${damage}.${bonus}`);
  from.spark = move.cost ? from.spark-move.cost : Math.min(2, from.spark+1);
  to.hp -= damage;
  to.effect = '';
  if (move.effect === 'guard') from.effect = 'Guard';
  if (move.effect === 'mark' && to.hp) to.effect = 'Marked';
  if (move.effect === 'disrupt' && to.spark) {
    to.spark--;
    log.push(`${label(to)} lost 1 spark.`);
  }
  if (move.effect === 'drain' && from.hp < from.maxHp) {
    const recovered = Math.min(Math.ceil(damage/2),from.maxHp-from.hp);
    from.hp += recovered;
    log.push(`${label(from)} +${recovered} HP.`);
  }
}

function reward(b, foe, log) {
  // Healthy reserves share XP. No grinding a defeated foe twice on reload.
  for (const [index,mon] of b.party.entries()) {
    if (!mon.hp || mon.level === MAX_LEVEL) continue;
    const originalName = label(mon), level = mon.level;
    const share = index === b.active ? 1 : 2/3;
    const handicap = Math.max(.2, 1 - Math.max(0,level-foe.level)*.08);
    const gain = Math.ceil((20+3*foe.level)*(b.wild ? .6 : .85)*share*handicap);
    mon.xp += gain;
    while (mon.level < MAX_LEVEL && mon.xp >= nextXP(mon)) {
      mon.xp -= nextXP(mon);
      mon.level++;
      while (mon.id%3 < 2 && mon.level >= evolutionLevels[mon.id%3]) mon.id++;
      const hp = maxHealth(mon);
      mon.hp += hp - mon.maxHp;
      mon.maxHp = hp;
    }
    if (mon.level === MAX_LEVEL) mon.xp = 0;
    if (label(mon) !== originalName) log.push(`${originalName} evolved into ${label(mon)}!`);
    else if (mon.level !== level) log.push(`${label(mon)} reached Lv ${mon.level}!`);
    else if (index === b.active) log.push(`+${gain} XP.`);
  }
}

function finish(b, status) {
  b.status = status;
  for (const mon of [...b.party,...b.enemies]) {
    mon.spark = 0;
    mon.effect = '';
  }
}

export function act(b, action) {
  if (b.status !== 'playing') return [];
  const hero = b.party[b.active], foe = b.enemies[b.foe];
  const {type,index} = action;
  const log = [];
  if (type === 'move') {
    const skill = Number.isInteger(index) && movesFor(hero)[index];
    if (!skill) return ['Choose an available move.'];
    if (skill.cost > hero.spark) return ['Build spark with a free move first.'];
    strike(hero,foe,skill,b.wild,log);
  } else if (type === 'switch') {
    if (!Number.isInteger(index) || !b.party[index]?.hp || b.active === index) return ['Pick another healthy ally.'];
    b.active = index;
    log.push(`In comes ${label(b.party[index])}.`);
  } else if (type === 'heal') {
    if (hero.hp >= hero.maxHp) return ['Already at full health.'];
    const healed = Math.min(hero.maxHp-hero.hp, Math.ceil(hero.maxHp/2));
    hero.hp += healed;
    log.push(`Tonic +${healed} HP.`);
  } else if (type === 'capture') {
    if (!b.wild) return ['Only wild creatures can be caught.'];
    if (random(b) < catchChance(foe)) {
      log.push(`Caught ${label(foe)}!`);
      reward(b,foe,log);
      finish(b,'caught');
    } else log.push(`${label(foe)} broke free!`);
  } else if (type === 'flee') {
    if (!b.wild) return ['Finish this duel first.'];
    log.push('Escaped safely.');
    finish(b,'fled');
  } else return ['Choose an action.'];

  b.turn++;
  if (b.status !== 'playing') return log;
  if (!foe.hp) {
    reward(b,foe,log);
    const next = b.enemies.findIndex(m=>m.hp>0);
    if (next < 0) finish(b,'won');
    else {
      b.foe = next;
      log.push(`Next up, ${label(b.enemies[next])}.`);
    }
  } else {
    const target = b.party[b.active];
    const moves = movesFor(foe);
    const intended = moves[b.intent];
    strike(foe,target,intended.cost <= foe.spark ? intended : moves[0],false,log);
    if (!target.hp) {
      const next = b.party.findIndex(m=>m.hp>0);
      if (next < 0) finish(b,'lost');
      else {
        b.active = next;
        log.push(`In comes ${label(b.party[next])}.`);
      }
    }
  }
  if (b.status === 'playing') b.intent = chooseIntent(b);
  return log;
}
