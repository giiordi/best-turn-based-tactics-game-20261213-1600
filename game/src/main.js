// main.js — input, turn flow and animation for Emberfall Tactics.
// Rules live in engine.js, drawing in render.js, data in data.js, bleeps in audio.js.
import {
  createGame, computeReachable, computeAttackTiles, targetsFrom, makeForecast,
  resolveCombat, checkEnd, startPlayerTurn, planEnemyAction, byId, unitAt, key, dist,
} from './engine.js';
import { render, getButtons, TILE, BOARD_X, BOARD_Y, W, H } from './render.js';
import { COLS, ROWS } from './data.js';
import { sfx, setMuted, isMuted, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let state = createGame(0);
let runToken = 0; // bumped on restart so stale enemy-phase timers stop

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, state.shot ? 0 : ms));
const selected = () => byId(state, state.selectedId);

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
}

function banner(textValue, sub, enemy = false) {
  state.banner = { text: textValue, sub, enemy, since: performance.now() };
}

function clearSelection() {
  state.selectedId = null;
  state.reachable = new Map();
  state.attackTiles = new Set();
  state.targets = [];
  state.forecast = null;
  state.targetId = null;
  state.pendingMove = null;
  if (state.mode !== 'anim') state.mode = 'select';
}

function selectUnit(unit) {
  state.selectedId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  state.reachable = computeReachable(state, unit);
  state.attackTiles = computeAttackTiles(state, unit, state.reachable);
  state.targets = [];
  state.mode = 'select';
  sfx.select();
  log(`${unit.name} ready — MOV ${unit.move}, range ${unit.minR}-${unit.maxR}.`);
}

async function animateMove(unit, path) {
  state.mode = 'anim';
  for (const step of path.slice(1)) {
    const fromX = unit.drawX, fromY = unit.drawY;
    const frames = state.shot ? 1 : 7;
    for (let i = 1; i <= frames; i++) {
      unit.drawX = fromX + (step.x - fromX) * (i / frames);
      unit.drawY = fromY + (step.y - fromY) * (i / frames);
      await sleep(18);
    }
    unit.x = step.x; unit.y = step.y;
  }
  unit.drawX = unit.x; unit.drawY = unit.y;
}

async function playCombat(attacker, defender, movedTiles) {
  state.mode = 'anim';
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  attacker.lungeX = dx * 14; attacker.lungeY = dy * 14;
  await sleep(170);
  attacker.lungeX = 0; attacker.lungeY = 0;
  const events = resolveCombat(state, attacker, defender, movedTiles);
  for (const ev of events) {
    log(ev.why);
    state.floats.push({
      x: ev.unit.x, y: ev.unit.y, text: ev.text, t: 0,
      color: ev.kind === 'heal' ? '#8fe388' : ev.kind === 'miss' ? '#cfd8dc'
        : ev.kind === 'crit' ? '#ffd94d' : ev.kind === 'counter' ? '#ffb3ab' : '#ff8a80',
    });
    if (ev.kind === 'hit') sfx.hit();
    else if (ev.kind === 'crit') sfx.crit();
    else if (ev.kind === 'miss') sfx.miss();
    else if (ev.kind === 'heal') sfx.heal();
    else if (ev.kind === 'death') sfx.death();
    await sleep(340);
  }
  await sleep(220);
}

function finishUnit(unit) {
  unit.done = true;
  clearSelection();
  state.mode = 'select';
  checkEnd(state);
  if (state.phase === 'victory') { sfx.victory(); banner('VICTORY!', state.map.name + ' is won'); return; }
  if (state.phase === 'defeat') { sfx.defeat(); return; }
  const ready = state.units.filter((u) => u.side === 'player' && u.hp > 0 && !u.done);
  if (ready.length === 0 && state.phase === 'player') {
    log('Every unit has acted — enemy phase!');
    setTimeout(() => endPlayerTurn(), state.shot ? 0 : 450);
  } else if (ready.length) {
    state.cursor = { x: ready[0].x, y: ready[0].y };
  }
}

async function moveSelectedTo(node) {
  const unit = selected();
  if (!unit) return;
  state.pendingMove = { unitId: unit.id, from: { x: unit.x, y: unit.y }, moved: node.path.length - 1 };
  state.reachable = new Map();
  state.attackTiles = new Set();
  sfx.move();
  await animateMove(unit, node.path);
  state.cursor = { x: unit.x, y: unit.y };
  state.targets = targetsFrom(state, unit, unit.x, unit.y);
  state.mode = 'moved';
  checkEnd(state); // seizing the fort wins the moment you step on it
  if (state.phase === 'victory') { sfx.victory(); log(`${unit.name} seizes the fort!`); }
  else if (state.targets.length) log(`${unit.name} moved ${state.pendingMove.moved} tiles — target in range!`);
  else log(`${unit.name} moved. WAIT to end, or UNDO.`);
}

function openForecast(target) {
  const unit = selected();
  if (!unit) return;
  state.targetId = target.id;
  state.forecast = makeForecast(state, unit, target, state.pendingMove ? state.pendingMove.moved : 0);
  state.mode = 'forecast';
  sfx.cursor();
}

async function confirmForecast() {
  const unit = selected();
  const target = byId(state, state.targetId);
  if (!unit || !target) return;
  const moved = state.pendingMove ? state.pendingMove.moved : 0;
  state.forecast = null;
  state.targets = [];
  await playCombat(unit, target, moved);
  finishUnit(unit);
}

async function undoMove() {
  const unit = selected();
  if (!unit || !state.pendingMove) return;
  const from = state.pendingMove.from;
  unit.x = from.x; unit.y = from.y; unit.drawX = from.x; unit.drawY = from.y;
  state.pendingMove = null;
  state.targets = [];
  selectUnit(unit);
  log(`${unit.name} steps back. Choose again.`);
}

async function enemyPhase() {
  const token = runToken;
  state.phase = 'enemy';
  clearSelection();
  state.mode = 'anim';
  banner('ENEMY PHASE', `Turn ${state.turn} — the ash host moves`, true);
  sfx.enemyPhase();
  await sleep(1150);
  const foes = state.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  for (const foe of foes) {
    if (token !== runToken || foe.hp <= 0) continue;
    if (state.phase !== 'enemy') return;
    state.selectedId = foe.id;
    state.cursor = { x: foe.x, y: foe.y };
    const plan = planEnemyAction(state, foe);
    if (plan.holding) {
      log(`${foe.name} holds position, guarding.`);
      await sleep(320);
      continue;
    }
    if (plan.node && plan.node.path.length > 1) {
      sfx.move();
      await animateMove(foe, plan.node.path);
    }
    const target = plan.targetId ? byId(state, plan.targetId) : null;
    if (target && target.hp > 0) {
      log(`${foe.name} ${foe.cls === 'healer' && target.side === 'enemy' ? 'mends' : 'attacks'} ${target.name}!`);
      await playCombat(foe, target, plan.moved);
    } else {
      log(`${foe.name} advances.`);
      await sleep(300);
    }
    checkEnd(state);
    if (state.phase === 'defeat') { sfx.defeat(); banner('DEFEAT', 'The band has fallen', true); return; }
    if (state.phase === 'victory') { sfx.victory(); return; }
  }
  if (token !== runToken) return;
  state.selectedId = null;
  state.turn++;
  startPlayerTurn(state);
  state.mode = 'select';
  banner('PLAYER PHASE', `Turn ${state.turn} — ${state.map.objective}`);
  sfx.playerPhase();
  log(`Turn ${state.turn}. Your move, commander.`);
  const first = state.units.find((u) => u.side === 'player' && u.hp > 0);
  if (first) state.cursor = { x: first.x, y: first.y };
}

function endPlayerTurn() {
  if (state.phase !== 'player' || state.mode === 'anim') return;
  clearSelection();
  enemyPhase();
}

function startCampaign(mapIndex = 0) {
  runToken++;
  const shot = state.shot;
  state = createGame(mapIndex);
  state.shot = shot;
  state.started = true;
  banner('PLAYER PHASE', `Turn 1 — ${state.map.objective}`);
  sfx.playerPhase();
}

function nextChapter() {
  const kills = state.kills, losses = state.losses;
  startCampaign(1);
  state.kills = kills; state.losses = losses;
  log('Chapter 2: the Warlord waits on Ashen Ridge.');
}

// ---- pointer input -------------------------------------------------------
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

async function onClick(event) {
  unlockAudio();
  const p = canvasPoint(event);
  if (state.help) { state.help = false; return; }
  for (const b of getButtons(state)) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      await pressButton(b.id);
      return;
    }
  }
  if (!state.started || state.phase !== 'player' || state.mode === 'anim') return;
  const gx = Math.floor((p.x - BOARD_X) / TILE);
  const gy = Math.floor((p.y - BOARD_Y) / TILE);
  if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) return;
  await clickTile(gx, gy);
}

async function pressButton(id) {
  if (id === 'start') startCampaign(0);
  else if (id === 'restart') startCampaign(0);
  else if (id === 'next') nextChapter();
  else if (id === 'endturn') endPlayerTurn();
  else if (id === 'attack' || id === 'heal') { state.mode = 'target'; sfx.select(); log('Pick a ringed target.'); }
  else if (id === 'wait') { const u = selected(); if (u) { log(`${u.name} waits.`); finishUnit(u); } }
  else if (id === 'undo') await undoMove();
  else if (id === 'confirm') await confirmForecast();
  else if (id === 'cancel') { state.forecast = null; state.mode = 'target'; }
}

async function clickTile(gx, gy) {
  state.cursor = { x: gx, y: gy };
  const clicked = unitAt(state, gx, gy);
  if (state.mode === 'forecast') return;
  if (state.mode === 'target' || state.mode === 'moved') {
    const target = state.targets.find((t) => t.x === gx && t.y === gy);
    if (target) { openForecast(target); return; }
    if (state.mode === 'target') { state.mode = 'moved'; return; }
  }
  if (state.mode === 'select') {
    const unit = selected();
    if (unit && state.reachable.has(key(gx, gy)) && !(gx === unit.x && gy === unit.y)) {
      await moveSelectedTo(state.reachable.get(key(gx, gy)));
      return;
    }
    if (clicked && clicked.side === 'player' && !clicked.done) { selectUnit(clicked); return; }
    if (clicked && clicked.side === 'player' && clicked.done) { log(`${clicked.name} has already acted this turn.`); sfx.cursor(); return; }
    if (unit && gx === unit.x && gy === unit.y) {
      // Staying put still allows an attack from here.
      state.pendingMove = { unitId: unit.id, from: { x: unit.x, y: unit.y }, moved: 0 };
      state.reachable = new Map(); state.attackTiles = new Set();
      state.targets = targetsFrom(state, unit, unit.x, unit.y);
      state.mode = 'moved';
      log(`${unit.name} holds position.`);
      return;
    }
    clearSelection();
  }
}

// ---- keyboard input ------------------------------------------------------
function cycleUnit() {
  const ready = state.units.filter((u) => u.side === 'player' && u.hp > 0 && !u.done);
  if (!ready.length) return;
  const idx = ready.findIndex((u) => u.id === state.selectedId);
  selectUnit(ready[(idx + 1) % ready.length]);
}

async function onKey(event) {
  unlockAudio();
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  if (k === 'h') { state.help = !state.help; return; }
  if (k === 'm') { setMuted(!isMuted()); log(isMuted() ? 'Sound off.' : 'Sound on.'); return; }
  if (!state.started) { if (k === 'enter' || k === ' ') startCampaign(0); return; }
  if (state.phase === 'victory' || state.phase === 'defeat') {
    if (k === 'enter' && state.phase === 'victory' && state.mapIndex === 0) nextChapter();
    else if (k === 'r' || k === 'enter') startCampaign(0);
    return;
  }
  if (state.phase !== 'player' || state.mode === 'anim') return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: null, arrowright: [1, 0], d: [1, 0] };
  if (k === 'a' && (state.mode === 'moved')) { await pressButton('attack'); return; }
  if (k in moves && moves[k]) {
    state.cursor.x = Math.max(0, Math.min(COLS - 1, state.cursor.x + moves[k][0]));
    state.cursor.y = Math.max(0, Math.min(ROWS - 1, state.cursor.y + moves[k][1]));
    sfx.cursor();
    return;
  }
  if (k === 'a') { state.cursor.x = Math.max(0, state.cursor.x - 1); return; } // WASD left when not attacking
  if (k === 'tab') { event.preventDefault(); if (state.mode === 'select') cycleUnit(); return; }
  if (k === 'enter' || k === ' ') {
    if (state.mode === 'forecast') await confirmForecast();
    else await clickTile(state.cursor.x, state.cursor.y);
    return;
  }
  if (k === 'escape') {
    if (state.mode === 'forecast') { state.forecast = null; state.mode = 'target'; }
    else if (state.mode === 'target') state.mode = 'moved';
    else if (state.mode === 'moved') await undoMove();
    else clearSelection();
    return;
  }
  if (k === 'e' && state.mode === 'select') endPlayerTurn();
  if (k === 'r') startCampaign(state.mapIndex);
}

// ---- deterministic screenshot states (?shot=1..4) -------------------------
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
  if (hp !== undefined) unit.hp = hp;
}
const find = (name) => state.units.find((u) => u.name === name);

function setupShot(n) {
  state.shot = n;
  state.started = true;
  if (n === 1) {
    // Mid-battle at the ford: cavalry selected, blue move + red attack overlay up.
    state.turn = 3;
    place(find('Bram'), 5, 4, 24); place(find('Sella'), 5, 6, 27);
    place(find('Tovin'), 4, 3, 22); place(find('Iska'), 4, 5, 17);
    place(find('Miren'), 3, 5, 21); place(find('Odo'), 5, 7, 30);
    place(find('Ash Rider'), 8, 6, 19);
    state.log = ['Turn 3. The bridge is ours — push across!', 'Sella selected: blue move, red attack range.'];
    banner('PLAYER PHASE', 'Turn 3 — seize the FORT or rout the ash host');
    selectUnit(find('Sella'));
  } else if (n === 2) {
    // Damage forecast: Iska's Ember Nova about to splash the garrison.
    state.turn = 4;
    place(find('Bram'), 8, 4, 21); place(find('Sella'), 8, 7, 24);
    place(find('Tovin'), 7, 3, 22); place(find('Iska'), 9, 5, 16);
    place(find('Miren'), 7, 5, 21); place(find('Odo'), 8, 6, 27);
    place(find('Cinder Mage'), 10, 5, 14);
    place(find('Ash Guard'), 10, 4, 18);
    place(find('Ash Acolyte'), 11, 5, 16);
    state.log = ['Iska lines up Ember Nova on the garrison.', 'Forecast: damage, hit%, splash and counter.'];
    banner('PLAYER PHASE', 'Turn 4 — check the forecast, then strike');
    const iska = find('Iska');
    selectUnit(iska);
    state.pendingMove = { unitId: iska.id, from: { x: 8, y: 5 }, moved: 1 };
    state.reachable = new Map(); state.attackTiles = new Set();
    state.targets = targetsFrom(state, iska, iska.x, iska.y);
    const mage = state.units.find((u) => u.name === 'Cinder Mage');
    openForecast(mage);
  } else if (n === 3) {
    // Chapter 2, enemy phase: the Warlord's host advances through the passes.
    const keep = state.shot;
    state = createGame(1);
    state.shot = keep;
    state.started = true;
    state.turn = 5;
    state.phase = 'enemy';
    state.mode = 'anim';
    place(find('Bram'), 5, 4, 19); place(find('Sella'), 5, 6, 22);
    place(find('Tovin'), 4, 2, 15); place(find('Iska'), 4, 5, 20);
    place(find('Miren'), 3, 5, 18); place(find('Odo'), 5, 7, 25);
    const rider = state.units.find((u) => u.name === 'Ash Rider' && u.y === 6);
    place(rider, 7, 6, 20);
    state.selectedId = rider.id;
    state.cursor = { x: rider.x, y: rider.y };
    state.log = ['The Ash Rider charges the southern pass!', 'Guards hold the ridge; riders hunt soft targets.'];
    banner('ENEMY PHASE', 'Turn 5 — the ash host moves', true);
  } else if (n === 4) {
    const keep = state.shot;
    state = createGame(1);
    state.shot = keep;
    state.started = true;
    state.turn = 9;
    state.kills = 15; state.losses = 1;
    for (const u of state.units) if (u.side === 'enemy') u.hp = 0;
    place(find('Bram'), 12, 2, 14); place(find('Sella'), 10, 6, 18);
    place(find('Tovin'), 9, 3, 22); place(find('Iska'), 10, 4, 11);
    place(find('Miren'), 9, 5, 21); place(find('Odo'), 8, 7, 0);
    state.phase = 'victory';
    state.log = ['The Ember Warlord has fallen!', 'Ashen Ridge is free.'];
  }
}

// ---- main loop -----------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2.4);
  for (const f of state.floats) f.t += dt * 0.85;
  state.floats = state.floats.filter((f) => f.t < 1);
  render(ctx, state, now);
  requestAnimationFrame(frame);
}

canvas.addEventListener('click', onClick);
window.addEventListener('keydown', onKey);
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) setupShot(Math.max(1, Math.min(4, parseInt(shotParam, 10) || 1)));
requestAnimationFrame(frame);
