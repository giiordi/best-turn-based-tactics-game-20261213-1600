// data.js — terrain, unit classes and the two campaign maps for Emberfall Tactics.
// Everything here is plain data: the engine reads it, the renderer draws it.

export const COLS = 14;
export const ROWS = 10;

// Terrain: movement cost to enter, defense bonus, avoid (hit reduction), blurb for the panel.
export const TERRAIN = {
  '.': { name: 'Plain',    cost: 1,  def: 0, avoid: 0,  blurb: 'Open ground. No bonus.' },
  'R': { name: 'Road',     cost: 1,  def: 0, avoid: 0,  blurb: 'Fast going, no cover.' },
  'B': { name: 'Bridge',   cost: 1,  def: 0, avoid: 0,  blurb: 'The only way over the river.' },
  'F': { name: 'Forest',   cost: 2,  def: 2, avoid: 15, blurb: '+2 DEF, enemies -15% to hit you.' },
  'M': { name: 'Mountain', cost: 3,  def: 3, avoid: 10, blurb: '+3 DEF, -10% to be hit. Cavalry cannot climb.' },
  'W': { name: 'River',    cost: 99, def: 0, avoid: 0,  blurb: 'Impassable. Cross at a bridge.' },
  'T': { name: 'Fort',     cost: 1,  def: 3, avoid: 10, blurb: '+3 DEF and heals 4 HP each turn. Seize it!' },
};

// Five player classes, mirrored (darker) by the enemy force. range is Manhattan distance.
export const CLASSES = {
  knight:  { label: 'Knight',  hp: 30, atk: 11, def: 7, move: 4, minR: 1, maxR: 1, hit: 90, crit: 5,
             ability: 'Shield Wall: adjacent allies take -2 damage.' },
  archer:  { label: 'Archer',  hp: 22, atk: 10, def: 4, move: 5, minR: 2, maxR: 3, hit: 88, crit: 12,
             ability: 'Longbow: strikes at range 2-3, cannot counter up close.' },
  mage:    { label: 'Mage',    hp: 20, atk: 13, def: 3, move: 4, minR: 1, maxR: 2, hit: 85, crit: 10,
             ability: 'Ember Nova: splash damage to enemies beside the target.' },
  healer:  { label: 'Healer',  hp: 21, atk: 6,  def: 4, move: 5, minR: 1, maxR: 2, hit: 90, crit: 0,
             ability: 'Mend: restore 12 HP to an ally at range 1-2.' },
  cavalry: { label: 'Cavalry', hp: 27, atk: 12, def: 5, move: 7, minR: 1, maxR: 1, hit: 88, crit: 8,
             ability: 'Charge: +3 ATK after moving 4+ tiles. No mountains.' },
};

let nextId = 1;
export function makeUnit(side, cls, name, x, y, opts = {}) {
  const base = CLASSES[cls];
  const bonus = opts.bonus || 0; // campaign scaling for tougher foes
  return {
    id: nextId++, side, cls, name, x, y,
    hp: base.hp + bonus * 2, maxHp: base.hp + bonus * 2,
    atk: base.atk + bonus, def: base.def + (bonus > 1 ? 1 : 0),
    move: base.move, minR: base.minR, maxR: base.maxR,
    hit: base.hit, crit: base.crit,
    done: false, boss: !!opts.boss, aggro: opts.aggro ?? 99, // guards hold until you come close
    drawX: x, drawY: y, flash: 0, lungeX: 0, lungeY: 0,
  };
}

// Map 1: cross the river, break the ash garrison, seize the fort (or rout them all).
const MAP_ONE = {
  name: 'Chapter 1 · Ember Ford',
  objective: 'Defeat all enemies — or seize the FORT',
  rows: [
    '..FF..W..MM...',
    '.F....W.F..F..',
    '....F.BR..F...',
    '.MM...W...FF..',
    '.M..F.W...F.T.',
    '....F.BR.F....',
    '..FF..W..MM...',
    '.....FW..F....',
    '.F....W..F....',
    '..FF..W...FF..',
  ],
  player: [
    ['knight', 'Bram', 1, 4], ['cavalry', 'Sella', 1, 6], ['archer', 'Tovin', 2, 3],
    ['mage', 'Iska', 2, 5], ['healer', 'Miren', 1, 5], ['knight', 'Odo', 2, 7],
  ],
  enemy: [
    ['knight', 'Ash Guard', 11, 4, { aggro: 5 }], ['archer', 'Ash Archer', 12, 3, { aggro: 6 }],
    ['cavalry', 'Ash Rider', 10, 6, {}], ['mage', 'Cinder Mage', 11, 6, { aggro: 6 }],
    ['knight', 'Ash Guard', 9, 2, {}], ['archer', 'Ash Archer', 9, 8, {}],
    ['healer', 'Ash Acolyte', 12, 5, { aggro: 5 }],
  ],
};

// Map 2: a mountain ridge with two passes; the Ember Warlord holds the far fort.
const MAP_TWO = {
  name: 'Chapter 2 · Ashen Ridge',
  objective: 'Defeat the Ember Warlord and his host',
  rows: [
    '..F...MM...F..',
    '....F.MM.F....',
    '.FF...MM...TT.',
    '......FF...F..',
    '..F...MM..F...',
    '....R.MM......',
    '.F..RRRR..FF..',
    '......MM..F...',
    '..FF..MM...F..',
    '....F.MM..FF..',
  ],
  player: [
    ['knight', 'Bram', 1, 4], ['cavalry', 'Sella', 1, 6], ['archer', 'Tovin', 2, 3],
    ['mage', 'Iska', 2, 5], ['healer', 'Miren', 1, 5], ['knight', 'Odo', 2, 7],
  ],
  enemy: [
    ['knight', 'Ember Warlord', 12, 2, { boss: true, bonus: 2, aggro: 6 }],
    ['mage', 'Cinder Mage', 11, 4, { bonus: 1, aggro: 6 }],
    ['archer', 'Ash Archer', 10, 2, { aggro: 7 }],
    ['cavalry', 'Ash Rider', 9, 6, { aggro: 7 }],
    ['knight', 'Ash Guard', 8, 4, { bonus: 1, aggro: 6 }],
    ['archer', 'Ash Archer', 8, 8, { aggro: 7 }],
    ['healer', 'Ash Acolyte', 11, 3, { bonus: 1, aggro: 6 }],
    ['cavalry', 'Ash Rider', 7, 1, {}],
  ],
};

export const MAPS = [MAP_ONE, MAP_TWO];
