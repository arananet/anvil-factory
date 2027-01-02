// Every number the rules use. Lengths in metres, times in seconds, angles in radians.
export const DT = 1 / 60;

export const HERO = {
  radius: 0.35, height: 1.8, walk: 4.6, accel: 34,
  hearts: 3, potions: 1, potionHeals: 2, potionAt: 0.4, maxPotions: 5,
  rollTime: 0.38, rollSpeed: 8.4, rollCooldown: 0.28,
  flinch: 0.24, mercy: 0.5,
  sword: 10, swordStep: 0.32,
  torchRadius: 6, torchStep: 0.75,
};

// The three strokes: when they land, how long they last, how far and wide they reach.
export const STROKES = [
  { time: 0.34, land: 0.11, chain: 0.25, reach: 1.45, arc: 1.25, power: 1, push: 2.7, lunge: 1.6 },
  { time: 0.34, land: 0.11, chain: 0.25, reach: 1.55, arc: 1.25, power: 0.7, push: 2.4, lunge: 1.2 },
  { time: 0.46, land: 0.16, chain: 0.4, reach: 1.7, arc: 1.5, power: 1.7, push: 6.4, lunge: 2.6 },
];
export const COMBO_GRACE = 0.3;     // how long after a stroke the next one still continues the combo
export const TORCH_REACH = 2.0;     // the second stroke scares rats and slimes this far
export const HIT_PAUSE = 4;         // steps the world holds its breath on a landed hit
export const SHAKE_TIME = 0.26;

export const MODE = { handBack: 5, hold: 0.15, card: 4 };
export const WATCHDOG = 6;
export const DESCEND_TIME = 1.3;
export const LINE_TIME = 2.8;

export const MONSTERS = {
  skeleton: { radius: 0.36, hp: 26, speed: 2.5, damage: 1, gold: 4, turn: 6, mass: 1 },
  rat: { radius: 0.3, hp: 12, speed: 6, damage: 0.5, gold: 1, turn: 14, mass: 0.6 },
  slime: { radius: [0, 0.3, 0.42, 0.56], hp: [0, 6, 12, 18], speed: 4.2, damage: 0.5, gold: 2, turn: 5, mass: 0.9 },
  boss: { radius: 0.85, hp: 230, speed: 2.3, damage: 1, gold: 12, turn: 3.2, mass: 12 },
};
export const SKELETON = { windup: 0.62, strike: 0.2, recover: 0.75, reach: 1.15, arc: 0.95, block: 0.55, blockChance: 0.34, front: 1.25 };
export const BOSS_ATTACKS = {
  cleave: { windup: 0.85, strike: 0.25, recover: 0.95, reach: 2.5, arc: 1.25 },
  charge: { windup: 0.9, strike: 0.75, recover: 1.1, speed: 9.5 },
  quake: { windup: 1.05, strike: 0.3, recover: 1.2, radius: 3.3 },
};

export const TRAPS = {
  spikes: { r: 0.85, warn: 0.6, up: 0.7, rest: 1.4, damage: 0.5, monster: 14 },
  blade: { r: 1.5, period: 2.6, bite: 0.42, damage: 1, monster: 16 },
};

export const PRICES = { hearts: 30, sword: 34, torch: 24 };
export const priceOf = (upgrade, bought) => Math.round(PRICES[upgrade] * (1 + 0.55 * bought));

export const THEMES = ["halls", "flooded", "crypt", "forge"];
export const themeOf = (depth) => THEMES[(depth - 1) % 4];
// Each depth a little darker and colder, never below the floor that keeps shapes visible.
export function ambientOf(depth) {
  const k = 0.66 + 0.34 * 0.84 ** (depth - 1), cold = 1 - 0.84 ** (depth - 1);
  return { r: k * (0.040 - 0.010 * cold), g: k * 0.062, b: k * (0.118 + 0.006 * cold) };
}
