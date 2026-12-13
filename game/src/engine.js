// engine.js — pure tactics rules for Emberfall Tactics: movement, combat, enemy AI.
// No drawing and no input here, so the rules can be reasoned about (and tested) alone.
import { COLS, ROWS, TERRAIN, MAPS, makeUnit } from './data.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

export function createGame(mapIndex) {
  const map = MAPS[mapIndex];
  const units = [];
  // Bram's band are named heroes, not garrison troops: +2 HP and +1 ATK over the
  // class baseline, and veterans of the ford fight by chapter 2 (one step more).
  for (const [cls, name, x, y] of map.player) units.push(makeUnit('player', cls, name, x, y, { bonus: mapIndex + 1 }));
  for (const [cls, name, x, y, opts] of map.enemy) units.push(makeUnit('enemy', cls, name, x, y, opts));
  return {
    mapIndex, map, units,
    terrain: map.rows.map((row) => row.split('')),
    turn: 1, phase: 'player', // player | enemy | victory | defeat
    selectedId: null, cursor: { x: 1, y: 4 },
    mode: 'select', // select | moved | target | forecast | anim
    reachable: new Map(), attackTiles: new Set(), targets: [],
    pendingMove: null, forecast: null, targetId: null,
    log: ['The ash host holds the far bank. Advance!', 'Blue tiles: move. Red tiles: attack range.'],
    banner: null, floats: [], help: false, shot: 0, started: false,
    kills: 0, losses: 0,
  };
}

export const unitAt = (state, x, y) =>
  state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;
export const terrainAt = (state, x, y) => TERRAIN[state.terrain[y][x]];

function enterCost(state, unit, x, y) {
  const t = state.terrain[y][x];
  if (t === 'W') return 99;
  if (t === 'M' && unit.cls === 'cavalry') return 99;
  return TERRAIN[t].cost;
}

// Dijkstra over terrain costs. Enemies block the path; allies may be passed, not stopped on.
export function computeReachable(state, unit) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = enterCost(state, unit, x, y);
      if (step >= 99) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const prev = best.get(key(x, y));
      if (!prev || cost < prev.cost) {
        const node = { x, y, cost, path: [...cur.path, { x, y }] };
        best.set(key(x, y), node);
        queue.push(node);
      }
    }
  }
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k); // may pass an ally, may not end there
  }
  return best;
}

// Every tile this unit could attack from any tile it can reach (the red overlay).
export function computeAttackTiles(state, unit, reachable) {
  const tiles = new Set();
  for (const node of reachable.values()) {
    for (let dx = -unit.maxR; dx <= unit.maxR; dx++) {
      for (let dy = -unit.maxR; dy <= unit.maxR; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < unit.minR || d > unit.maxR) continue;
        const x = node.x + dx, y = node.y + dy;
        if (inBounds(x, y) && !reachable.has(key(x, y))) tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

export function targetsFrom(state, unit, x, y) {
  return state.units.filter((u) => {
    if (u.hp <= 0 || u.id === unit.id) return false;
    const d = Math.abs(u.x - x) + Math.abs(u.y - y);
    if (d < unit.minR || d > unit.maxR) return false;
    if (unit.cls === 'healer' && u.side === unit.side) return u.hp < u.maxHp;
    return u.side !== unit.side;
  });
}

function shieldWallBonus(state, defender) {
  const guarded = state.units.some((u) =>
    u.hp > 0 && u.id !== defender.id && u.side === defender.side &&
    u.cls === 'knight' && dist(u, defender) === 1);
  return guarded ? 2 : 0;
}

// The damage forecast shown before you commit: damage, hit, crit, and the counter.
export function makeForecast(state, attacker, defender, movedTiles = 0) {
  const charge = attacker.cls === 'cavalry' && movedTiles >= 4 ? 3 : 0;
  const ground = terrainAt(state, defender.x, defender.y);
  const guard = shieldWallBonus(state, defender);
  const dmg = Math.max(1, attacker.atk + charge - defender.def - ground.def - guard);
  const hit = Math.max(30, Math.min(100, attacker.hit - ground.avoid));
  const d = dist(attacker, defender);
  let counter = null;
  if (defender.hp - dmg > 0 && d >= defender.minR && d <= defender.maxR && defender.cls !== 'healer') {
    const atkGround = terrainAt(state, attacker.x, attacker.y);
    const atkGuard = shieldWallBonus(state, attacker);
    counter = {
      dmg: Math.max(1, defender.atk - attacker.def - atkGround.def - atkGuard),
      hit: Math.max(30, Math.min(100, defender.hit - atkGround.avoid)),
      crit: defender.crit,
    };
  }
  const splash = attacker.cls === 'mage'
    ? state.units.filter((u) => u.hp > 0 && u.side === defender.side && u.id !== defender.id && dist(u, defender) === 1)
    : [];
  return {
    attackerId: attacker.id, defenderId: defender.id, dmg, hit, crit: attacker.crit,
    charge, groundName: ground.name, groundDef: ground.def, guard, counter,
    splashIds: splash.map((u) => u.id), lethal: dmg >= defender.hp,
    heal: attacker.cls === 'healer' && defender.side === attacker.side
      ? Math.min(12, defender.maxHp - defender.hp) : 0,
  };
}

function strike(state, attacker, defender, fc, events, rng) {
  const roll = rng() * 100;
  if (roll >= fc.hit) {
    events.push({ kind: 'miss', unit: defender, text: 'MISS',
      why: fc.groundName === 'Forest' || fc.groundName === 'Mountain'
        ? `The ${fc.groundName.toLowerCase()} cover spoiled the shot!` : 'The blow went wide!' });
    return 0;
  }
  const crit = rng() * 100 < fc.crit;
  const dmg = crit ? Math.ceil(fc.dmg * 1.5) : fc.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.flash = 1;
  events.push({ kind: crit ? 'crit' : 'hit', unit: defender, text: '-' + dmg + (crit ? ' CRIT!' : ''),
    why: `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (critical!)' : ''}.` });
  if (defender.hp <= 0) {
    events.push({ kind: 'death', unit: defender, text: 'FALLEN', why: `${defender.name} has fallen!` });
    if (defender.side === 'enemy') state.kills++; else state.losses++;
  }
  return dmg;
}

// Resolve a confirmed attack: strike, mage splash, then the counterattack if it survives.
export function resolveCombat(state, attacker, defender, movedTiles = 0, rng = Math.random) {
  const fc = makeForecast(state, attacker, defender, movedTiles);
  const events = [];
  if (fc.heal > 0) {
    defender.hp += fc.heal;
    events.push({ kind: 'heal', unit: defender, text: '+' + fc.heal,
      why: `${attacker.name} mends ${defender.name} for ${fc.heal} HP.` });
    return events;
  }
  strike(state, attacker, defender, fc, events, rng);
  for (const id of fc.splashIds) {
    const victim = byId(state, id);
    if (victim && victim.hp > 0) {
      const splashDmg = Math.max(1, Math.floor(fc.dmg / 2));
      victim.hp = Math.max(0, victim.hp - splashDmg);
      victim.flash = 1;
      events.push({ kind: 'hit', unit: victim, text: '-' + splashDmg,
        why: `Ember Nova splashes ${victim.name} for ${splashDmg}.` });
      if (victim.hp <= 0) {
        events.push({ kind: 'death', unit: victim, text: 'FALLEN', why: `${victim.name} has fallen!` });
        if (victim.side === 'enemy') state.kills++; else state.losses++;
      }
    }
  }
  if (defender.hp > 0 && fc.counter) {
    const counterFc = { dmg: fc.counter.dmg, hit: fc.counter.hit, crit: fc.counter.crit, groundName: 'Plain' };
    events.push({ kind: 'counter', unit: defender, text: 'COUNTER', why: `${defender.name} counterattacks!` });
    strike(state, defender, attacker, counterFc, events, rng);
  }
  return events;
}

export function checkEnd(state) {
  const players = state.units.filter((u) => u.side === 'player' && u.hp > 0);
  const enemies = state.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  const seized = players.some((u) => state.terrain[u.y][u.x] === 'T');
  if (players.length === 0) state.phase = 'defeat';
  else if (enemies.length === 0 || seized) state.phase = 'victory';
  return state.phase;
}

export function startPlayerTurn(state) {
  state.phase = 'player';
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    u.done = false;
    if (state.terrain[u.y][u.x] === 'T' && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 4);
      state.floats.push({ x: u.x, y: u.y, text: '+4 fort', color: '#8fe388', t: 0 });
    }
  }
}

// Enemy brain: score every reachable tile + target pair, take the best; otherwise advance
// on the nearest foe (guards hold their ground until a player comes within aggro range).
export function planEnemyAction(state, unit) {
  const reachable = computeReachable(state, unit);
  const foes = state.units.filter((u) => u.side === 'player' && u.hp > 0);
  const nearest = Math.min(...foes.map((f) => dist(unit, f)));
  let best = null;
  for (const node of reachable.values()) {
    const moved = node.path.length - 1;
    for (const target of targetsFrom(state, unit, node.x, node.y)) {
      const ghost = { ...unit, x: node.x, y: node.y };
      const fc = makeForecast(state, ghost, target, moved);
      let score;
      if (fc.heal > 0) score = 40 + fc.heal * 3;
      else {
        score = (fc.dmg * fc.hit) / 10 + (fc.lethal ? 60 : 0) + fc.splashIds.length * 8;
        if (fc.counter) score -= (fc.counter.dmg * fc.counter.hit) / 14;
        if (target.cls === 'healer' || target.cls === 'mage') score += 3; // hunt the soft targets
      }
      score += terrainAt(state, node.x, node.y).def * 2 - node.cost * 0.1;
      if (!best || score > best.score) best = { score, node, targetId: target.id, moved };
    }
  }
  if (best && best.score > 4) return best;
  if (nearest > unit.aggro) return { node: reachable.get(key(unit.x, unit.y)), targetId: null, moved: 0, holding: true };
  // Advance along real terrain distance (so hunters find bridges and passes,
  // instead of pressing against a riverbank on Manhattan distance alone).
  const field = new Map(foes.map((f) => [key(f.x, f.y), 0]));
  const frontier = foes.map((f) => ({ x: f.x, y: f.y, d: 0 }));
  while (frontier.length) {
    frontier.sort((a, b) => a.d - b.d);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = enterCost(state, unit, x, y);
      if (step >= 99) continue;
      const d = cur.d + step;
      if (d < (field.get(key(x, y)) ?? Infinity)) {
        field.set(key(x, y), d);
        frontier.push({ x, y, d });
      }
    }
  }
  let advance = null;
  for (const node of reachable.values()) {
    const d = field.get(key(node.x, node.y)) ?? 99;
    const score = -d * 10 + terrainAt(state, node.x, node.y).def * 2;
    if (!advance || score > advance.score) advance = { score, node, targetId: null, moved: node.path.length - 1 };
  }
  return advance;
}
