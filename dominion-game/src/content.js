import { rand, clamp, pick, pickN } from './utils.js';

// ---------- Minion combat archetypes ----------
// Each archetype gets a genuinely different job in a fight, not just a
// different number. This is the hook the raid AI (combat.js) reads from.
export const ARCHETYPES = {
  BRUTE: {
    id: 'BRUTE',
    label: 'Brute',
    desc: 'Wades into the thickest cluster of outsiders and holds their attention off the core.',
    color: 0xc8283f,
    atkMul: 1.35,     // hits hard
    cdMul: 1.35,      // but slowly
    tauntRadius: 4.2, // draws nearby raid bots toward itself instead of the core
  },
  BLADE: {
    id: 'BLADE',
    label: 'Blade',
    desc: 'Fast, precise, finishes the weakest target first to thin the wave quickly.',
    color: 0x5b4a9c,
    atkMul: 0.75,
    cdMul: 0.55,      // attacks much faster
    tauntRadius: 0,
  },
  WARDEN: {
    id: 'WARDEN',
    label: 'Warden',
    desc: 'Fights cautiously, but periodically wards the core, briefly shrugging off damage.',
    color: 0xc9a227,
    atkMul: 0.9,
    cdMul: 1.0,
    wardCd: 9,        // seconds between core-warding pulses
    wardDuration: 3,
    wardMitigation: 0.5, // core takes 50% damage while warded
  },
};

// Traits forged in the boss fight bias which archetype the bound minion
// becomes — the personality it fought with is the job it takes afterward.
const TRAIT_ARCHETYPE_BIAS = {
  Aggressive: 'BLADE', Sadistic: 'BLADE', Reckless: 'BLADE',
  Protective: 'BRUTE', Stoic: 'BRUTE', Loyal: 'BRUTE',
  Calculating: 'WARDEN', Cunning: 'WARDEN', Patient: 'WARDEN', Vindictive: 'BRUTE',
};

const NAME_A = ['Vor', 'Kesh', 'Zhal', 'Mor', 'Ghast', 'Skarn', 'Tel', 'Bel', 'Dra', 'Nyx'];
const NAME_B = ['thok', 'ira', 'morn', 'ash', 'vex', 'drin', 'ol', 'kaz', 'ith', 'ura'];
const TITLES = ['the Unbroken', 'of the Ash Veil', 'the Hollow Fang', 'the Silent Debt', 'of the Second Grave', 'the Cinder-Bound', 'the Last Oath'];
const TRAIT_POOL = Object.keys(TRAIT_ARCHETYPE_BIAS);

export function generateMinion(score) {
  const name = pick(NAME_A) + pick(NAME_B).charAt(0).toUpperCase() + pick(NAME_B).slice(1);
  const title = pick(TITLES);
  const traits = pickN(TRAIT_POOL, 2);
  const power = Math.round(22 + score * 38 + rand(-4, 4));
  const defense = Math.round(16 + score * 32 + rand(-4, 4));
  const loyalty = Math.round(48 + score * 32 + rand(-8, 8));

  // archetype = whichever job gets more votes across the two rolled traits;
  // ties broken by the first trait so the choice is still deterministic
  const votes = {};
  traits.forEach((tr) => { const a = TRAIT_ARCHETYPE_BIAS[tr]; if (a) votes[a] = (votes[a] || 0) + 1; });
  const archetypeId = traits
    .map((tr) => TRAIT_ARCHETYPE_BIAS[tr])
    .reduce((best, cur) => (votes[cur] > votes[best] ? cur : best), TRAIT_ARCHETYPE_BIAS[traits[0]] || 'BRUTE');
  const archetype = ARCHETYPES[archetypeId];

  return {
    name, title, traits,
    power: clamp(power, 10, 70),
    defense: clamp(defense, 10, 60),
    loyalty: clamp(loyalty, 20, 100),
    archetype,
  };
}
