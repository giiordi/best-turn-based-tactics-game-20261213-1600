// render.js — all canvas drawing for Emberfall Tactics: terrain tiles, unit silhouettes,
// range overlays, side panel, forecast popup, banners and end screens. No game rules here.
import { COLS, ROWS, CLASSES, TERRAIN } from './data.js';
import { key, byId, unitAt, terrainAt } from './engine.js';

export const TILE = 60;
export const BOARD_X = 24;
export const BOARD_Y = 84;
export const PANEL_X = 880;
export const W = 1200;
export const H = 760;

const PLAYER_COLORS = { knight: '#3f7fbf', archer: '#3f9e57', mage: '#8b5cc7', healer: '#e8e3d5', cavalry: '#c78a2e' };
const ENEMY_COLORS = { knight: '#8e2f35', archer: '#6e3b2a', mage: '#5a2d6e', healer: '#7a4a52', cavalry: '#93392b' };

// Clickable buttons for the current state; main.js hit-tests the same list.
export function getButtons(state) {
  const btns = [];
  const add = (id, label, x, y, w, h, enabled = true) => btns.push({ id, label, x, y, w, h, enabled });
  if (!state.started) { add('start', '▶  BEGIN THE CAMPAIGN', 400, 560, 400, 58); return btns; }
  if (state.phase === 'victory') {
    if (state.mapIndex === 0) add('next', '▶  MARCH TO CHAPTER 2', 400, 520, 400, 56);
    add('restart', '↻  PLAY AGAIN', 400, state.mapIndex === 0 ? 592 : 520, 400, 52);
    return btns;
  }
  if (state.phase === 'defeat') { add('restart', '↻  TRY AGAIN', 400, 540, 400, 56); return btns; }
  if (state.phase !== 'player') return btns;
  if (state.mode === 'forecast') {
    add('confirm', '⚔  CONFIRM ATTACK', PANEL_X + 16, 470, 264, 52);
    add('cancel', '✕  BACK', PANEL_X + 16, 532, 264, 42);
  } else if (state.mode === 'moved' || state.mode === 'target') {
    const sel = byId(state, state.selectedId);
    const canHit = state.targets.some((t) => t.side === 'enemy');
    const canHeal = state.targets.some((t) => t.side === 'player');
    if (canHit) add('attack', '⚔  ATTACK', PANEL_X + 16, 430, 128, 48);
    if (canHeal) add('heal', '✚  MEND', PANEL_X + 152, 430, 128, 48);
    add('wait', '⛨  WAIT', PANEL_X + 16, 488, 128, 46);
    add('undo', '↩  UNDO MOVE', PANEL_X + 152, 488, 128, 46);
    if (sel) { /* buttons above already cover the moved unit */ }
  } else if (state.mode === 'select') {
    add('endturn', '⏭  END TURN  (E)', PANEL_X + 16, 470, 264, 54);
  }
  return btns;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size, color, lineH = 19) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + ' ' + word).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', 'normal');
      line = word; yy += lineH;
    } else line = line ? line + ' ' + word : word;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', 'normal');
  return yy + lineH;
}

// Deterministic per-tile pseudo-random so grass and trees never shimmer between frames.
function hash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  n = (n ^ (n >> 13)) >>> 0;
  return ((n * 1274126177) >>> 0) / 4294967295;
}

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      const t = state.terrain[y][x];
      const checker = (x + y) % 2 === 0;
      if (t === 'W') {
        ctx.fillStyle = checker ? '#2e6da8' : '#2a649c';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(200,230,255,.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const wy = py + 14 + i * 17 + Math.sin(time / 500 + x + i) * 2;
          ctx.beginPath();
          ctx.moveTo(px + 8 + hash(x, y, i) * 14, wy);
          ctx.quadraticCurveTo(px + 30, wy - 5, px + 48, wy);
          ctx.stroke();
        }
      } else if (t === 'M') {
        ctx.fillStyle = checker ? '#7d7468' : '#756b5f';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = '#5d554b';
        ctx.beginPath();
        ctx.moveTo(px + 6, py + 52); ctx.lineTo(px + 30, py + 8); ctx.lineTo(px + 54, py + 52); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#8d8378';
        ctx.beginPath();
        ctx.moveTo(px + 30, py + 8); ctx.lineTo(px + 54, py + 52); ctx.lineTo(px + 30, py + 52); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f4f1ea';
        ctx.beginPath();
        ctx.moveTo(px + 22, py + 24); ctx.lineTo(px + 30, py + 8); ctx.lineTo(px + 38, py + 24);
        ctx.lineTo(px + 33, py + 20); ctx.lineTo(px + 30, py + 25); ctx.lineTo(px + 27, py + 20);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = t === 'R' || t === 'B' ? '#b99a68' : checker ? '#7fa653' : '#769c4d';
        if (t === 'F') ctx.fillStyle = checker ? '#5d8a45' : '#568040';
        if (t === 'T') ctx.fillStyle = '#9a8f7a';
        ctx.fillRect(px, py, TILE, TILE);
        if (t === 'R' || t === 'B') {
          ctx.fillStyle = 'rgba(120,90,55,.5)';
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.ellipse(px + 12 + hash(x, y, i) * 36, py + 12 + hash(y, x, i) * 36, 6, 4, 0, 0, 7);
            ctx.fill();
          }
          if (t === 'B') {
            ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(px, py + 6); ctx.lineTo(px + TILE, py + 6); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(px, py + TILE - 6); ctx.lineTo(px + TILE, py + TILE - 6); ctx.stroke();
          }
        } else if (t === 'F') {
          for (let i = 0; i < 3; i++) {
            const tx = px + 14 + i * 17 + hash(x, y, i) * 6;
            const ty = py + 44 - (i % 2) * 12;
            ctx.fillStyle = '#5a3d22';
            ctx.fillRect(tx - 2, ty, 4, 9);
            ctx.fillStyle = i % 2 ? '#2e5d33' : '#356b3a';
            ctx.beginPath();
            ctx.moveTo(tx - 11, ty + 2); ctx.lineTo(tx, ty - 26); ctx.lineTo(tx + 11, ty + 2); ctx.closePath(); ctx.fill();
            ctx.beginPath();
            ctx.moveTo(tx - 8, ty - 10); ctx.lineTo(tx, ty - 32); ctx.lineTo(tx + 8, ty - 10); ctx.closePath(); ctx.fill();
          }
        } else if (t === 'T') {
          ctx.fillStyle = '#6e6353';
          ctx.fillRect(px + 8, py + 18, 44, 36);
          ctx.fillStyle = '#857a66';
          for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 12, py + 10, 8, 12);
          ctx.fillStyle = '#3d3428';
          ctx.beginPath(); ctx.arc(px + 30, py + 54, 9, Math.PI, 0); ctx.fillRect(px + 21, py + 44, 18, 10); ctx.fill();
          ctx.fillStyle = '#c0392b';
          ctx.beginPath();
          ctx.moveTo(px + 30, py + 2); ctx.lineTo(px + 46, py + 7); ctx.lineTo(px + 30, py + 13); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#3d3428'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(px + 30, py + 2); ctx.lineTo(px + 30, py + 16); ctx.stroke();
          text(ctx, 'FORT', px + 30, py + 34, 11, '#f7e8c8', 'center');
        } else {
          ctx.strokeStyle = 'rgba(60,90,35,.55)';
          ctx.lineWidth = 1.6;
          for (let i = 0; i < 3; i++) {
            const gx = px + 10 + hash(x, y, i + 9) * 40, gy = py + 16 + hash(y, x, i + 9) * 34;
            ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
            ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 8); ctx.stroke();
          }
        }
      }
      ctx.strokeStyle = 'rgba(40,30,18,.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
}

function drawOverlays(ctx, state, time) {
  const pulse = 0.55 + Math.sin(time / 280) * 0.15;
  for (const k of state.attackTiles) {
    const [x, y] = k.split(',').map(Number);
    ctx.fillStyle = `rgba(214,48,49,${pulse * 0.72})`;
    ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(255,120,110,.9)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(BOARD_X + x * TILE + 2.5, BOARD_Y + y * TILE + 2.5, TILE - 5, TILE - 5);
  }
  for (const node of state.reachable.values()) {
    ctx.fillStyle = `rgba(52,132,255,${pulse * 0.5})`;
    ctx.fillRect(BOARD_X + node.x * TILE + 2, BOARD_Y + node.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(190,220,255,.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(BOARD_X + node.x * TILE + 2.5, BOARD_Y + node.y * TILE + 2.5, TILE - 5, TILE - 5);
  }
  if (state.mode === 'target' || state.mode === 'moved') {
    for (const t of state.targets) {
      ctx.strokeStyle = t.side === 'enemy' ? '#ff3b30' : '#2ecc71';
      ctx.lineWidth = 3.5;
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      text(ctx, t.side === 'enemy' ? '⚔' : '✚', px + TILE - 11, py + 12, 17, t.side === 'enemy' ? '#ff3b30' : '#2ecc71', 'center');
    }
  }
  if (state.phase === 'victory' || state.phase === 'defeat') return;
  // Keyboard cursor: corner brackets.
  const cx = BOARD_X + state.cursor.x * TILE, cy = BOARD_Y + state.cursor.y * TILE;
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3.5;
  const L = 15;
  for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * TILE + dx * 3, cy + sy * TILE + dy * (3 + L));
    ctx.lineTo(cx + sx * TILE + dx * 3, cy + sy * TILE + dy * 3);
    ctx.lineTo(cx + sx * TILE + dx * (3 + L), cy + sy * TILE + dy * 3);
    ctx.stroke();
  }
}

// Distinct silhouettes per class, drawn with simple shapes; enemies wear ash-red.
function drawUnit(ctx, state, unit, time) {
  const px = BOARD_X + unit.drawX * TILE + TILE / 2 + unit.lungeX;
  const py = BOARD_Y + unit.drawY * TILE + TILE / 2 + 4 + unit.lungeY;
  const bob = state.shot ? 0 : Math.sin(time / 420 + unit.id * 1.7) * 1.6;
  const base = unit.side === 'player' ? PLAYER_COLORS[unit.cls] : ENEMY_COLORS[unit.cls];
  const dark = unit.side === 'player' ? '#23405e' : '#3a1518';
  const scale = unit.boss ? 1.22 : 1;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.scale(scale, scale);
  if (unit.done && unit.side === 'player') ctx.globalAlpha = 0.45;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(0, 20, 19, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#57b6ff' : '#ff5147';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 20, 19, 6.5, 0, 0, 7); ctx.stroke();
  if (state.selectedId === unit.id) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 20, 24, 8.5, 0, 0, 7); ctx.stroke();
  }
  const skin = '#f0c8a0';
  if (unit.cls === 'cavalry') {
    // horse
    ctx.fillStyle = unit.side === 'player' ? '#8a5a33' : '#4c3a3a';
    ctx.beginPath(); ctx.ellipse(-2, 8, 20, 10, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, -2, 9, 6, -0.6, 0, 7); ctx.fill(); // head
    ctx.fillRect(-16, 12, 5, 12); ctx.fillRect(8, 12, 5, 12); // legs
    ctx.strokeStyle = '#2e2018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-20, 4); ctx.quadraticCurveTo(-27, 12, -24, 22); ctx.stroke(); // tail
    // rider + lance
    ctx.fillStyle = base; ctx.fillRect(-8, -18, 13, 18);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(-1, -23, 6.5, 0, 7); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(-1, -25, 7, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#d9d9d9'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(30, -24); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.moveTo(30, -24); ctx.lineTo(22, -18); ctx.lineTo(24, -27); ctx.closePath(); ctx.fill();
  } else {
    // robe / armour body: a tapered cloak shape
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(-13, 20); ctx.lineTo(-9, -8); ctx.quadraticCurveTo(0, -14, 9, -8);
    ctx.lineTo(13, 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.fillRect(-3, -8, 6, 28);
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -17, 7.5, 0, 7); ctx.fill();
    if (unit.cls === 'knight') {
      ctx.fillStyle = '#c7ccd4';
      ctx.beginPath(); ctx.arc(0, -18, 8.5, Math.PI, 0); ctx.fillRect(-8.5, -18, 17, 5); ctx.fill();
      ctx.fillStyle = unit.side === 'player' ? '#e74c3c' : '#ffd94d'; // plume
      ctx.beginPath(); ctx.ellipse(0, -28, 3.5, 7, 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#d7dde6'; // shield
      ctx.beginPath();
      ctx.moveTo(-20, -8); ctx.lineTo(-9, -11); ctx.lineTo(-9, 6); ctx.quadraticCurveTo(-14, 14, -20, 6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = base; ctx.fillRect(-16.5, -9, 4, 17);
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 3.5; // sword
      ctx.beginPath(); ctx.moveTo(11, -2); ctx.lineTo(24, -20); ctx.stroke();
    } else if (unit.cls === 'archer') {
      ctx.fillStyle = dark; // hood
      ctx.beginPath(); ctx.arc(0, -18, 9, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(7, -10); ctx.lineTo(-7, -10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3.5; // bow
      ctx.beginPath(); ctx.arc(15, -4, 16, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#f2ead8'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(20, -19); ctx.lineTo(20, 11); ctx.stroke();
      ctx.strokeStyle = '#d9d9d9'; ctx.lineWidth = 2.4; // arrow
      ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(24, -4); ctx.stroke();
    } else if (unit.cls === 'mage') {
      ctx.fillStyle = dark; // tall hat
      ctx.beginPath(); ctx.moveTo(-11, -20); ctx.lineTo(2, -42); ctx.lineTo(11, -20); ctx.closePath(); ctx.fill();
      ctx.fillRect(-13, -22, 26, 4);
      ctx.fillStyle = '#ffd94d'; text(ctx, '★', 1, -29, 11, '#ffd94d', 'center');
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.5; // staff
      ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(17, -22); ctx.stroke();
      const glow = 0.6 + Math.sin(time / 240 + unit.id) * 0.35;
      ctx.fillStyle = `rgba(255,140,40,${glow})`;
      ctx.beginPath(); ctx.arc(17, -26, 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe6b0';
      ctx.beginPath(); ctx.arc(17, -26, 3, 0, 7); ctx.fill();
    } else if (unit.cls === 'healer') {
      ctx.fillStyle = unit.side === 'player' ? '#f5efe0' : '#8a6a72'; // veil
      ctx.beginPath(); ctx.arc(0, -18, 9.5, Math.PI, 0); ctx.lineTo(9, -4); ctx.lineTo(-9, -4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -16, 6.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#a87c3f'; ctx.lineWidth = 3.5; // staff
      ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(14, -20); ctx.stroke();
      ctx.fillStyle = '#2ecc71'; // cross
      ctx.fillRect(11, -30, 6, 16); ctx.fillRect(6, -25, 16, 6);
    }
    if (unit.boss) {
      ctx.fillStyle = '#ffd94d'; // warlord crown
      ctx.beginPath();
      ctx.moveTo(-9, -30); ctx.lineTo(-9, -40); ctx.lineTo(-4, -33); ctx.lineTo(0, -42);
      ctx.lineTo(4, -33); ctx.lineTo(9, -40); ctx.lineTo(9, -30); ctx.closePath(); ctx.fill();
      text(ctx, '☠', 0, 8, 15, '#ffd94d', 'center');
    }
  }
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, -4, 20, 26, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // name + HP bar (unscaled, always readable)
  const bw = 46;
  ctx.fillStyle = 'rgba(20,14,8,.78)';
  rr(ctx, px - bw / 2 - 2, py + 24, bw + 4, 15, 4); ctx.fill();
  ctx.fillStyle = '#4a2020';
  ctx.fillRect(px - bw / 2, py + 32, bw, 5);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58d158' : frac > 0.25 ? '#f2c94c' : '#eb5757';
  ctx.fillRect(px - bw / 2, py + 32, bw * frac, 5);
  const shortName = unit.side === 'player' ? unit.name : unit.name.split(' ').slice(-1)[0];
  text(ctx, `${shortName} ${unit.hp}`, px, py + 28.5, 10.5, '#fff7e6', 'center');
}

function drawPanel(ctx, state) {
  ctx.fillStyle = '#2a1d12';
  rr(ctx, PANEL_X, BOARD_Y, 296, ROWS * TILE, 10); ctx.fill();
  ctx.strokeStyle = '#8a6a3f'; ctx.lineWidth = 2;
  rr(ctx, PANEL_X, BOARD_Y, 296, ROWS * TILE, 10); ctx.stroke();
  const x = PANEL_X + 16;
  let y = BOARD_Y + 26;
  text(ctx, state.map.name, x, y, 19, '#ffd98a'); y += 26;
  y = wrap(ctx, '🎯 ' + state.map.objective, x, y, 264, 14.5, '#f3e6cf', 19) + 4;
  const foes = state.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  const mine = state.units.filter((u) => u.side === 'player' && u.hp > 0).length;
  text(ctx, `⚔ Enemies left: ${foes}    🛡 Your band: ${mine}`, x, y, 15, '#ffb3ab'); y += 24;

  // Turn order strip: who still has to act this phase.
  text(ctx, 'TURN ORDER', x, y, 12, '#c9a86a'); y += 18;
  const order = state.units.filter((u) => u.hp > 0)
    .sort((a, b) => (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
  order.forEach((u, i) => {
    const cx = x + 13 + (i % 9) * 30, cy = y + Math.floor(i / 9) * 30;
    ctx.fillStyle = u.side === 'player' ? '#2c5d8f' : '#7c2d31';
    if (u.done) ctx.fillStyle = '#4a4238';
    ctx.beginPath(); ctx.arc(cx, cy, 12.5, 0, 7); ctx.fill();
    ctx.strokeStyle = state.selectedId === u.id ? '#ffd94d' : 'rgba(255,255,255,.35)';
    ctx.lineWidth = state.selectedId === u.id ? 3 : 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, 12.5, 0, 7); ctx.stroke();
    text(ctx, { knight: '♞', archer: '➶', mage: '✦', healer: '✚', cavalry: '♘' }[u.cls], cx, cy + 0.5, 15, '#fff7e6', 'center');
  });
  y += Math.ceil(order.length / 9) * 30 + 12;

  // Selected / hovered unit card, else terrain card.
  const sel = byId(state, state.selectedId);
  const hovered = unitAt(state, state.cursor.x, state.cursor.y);
  const shown = sel || hovered;
  ctx.fillStyle = 'rgba(255,240,210,.07)';
  rr(ctx, x - 4, y - 14, 272, 118, 8); ctx.fill();
  if (shown) {
    const c = CLASSES[shown.cls];
    text(ctx, `${shown.name} — ${c.label}${shown.boss ? ' ☠ BOSS' : ''}`,
      x + 4, y + 2, 17, shown.side === 'player' ? '#9fd0ff' : '#ffb3ab');
    text(ctx, `HP ${shown.hp}/${shown.maxHp}   ATK ${shown.atk}   DEF ${shown.def}   MOV ${shown.move}`, x + 4, y + 26, 15, '#f3e6cf');
    text(ctx, `Range ${shown.minR}-${shown.maxR}   Hit ${shown.hit}%   Crit ${shown.crit}%`, x + 4, y + 48, 15, '#f3e6cf');
    wrap(ctx, c.ability, x + 4, y + 70, 256, 13.5, '#d8c9a8', 17);
  } else {
    const t = terrainAt(state, state.cursor.x, state.cursor.y);
    text(ctx, `Terrain: ${t.name}`, x + 4, y + 2, 17, '#ffd98a');
    text(ctx, `Move cost ${t.cost >= 99 ? '—' : t.cost}   DEF +${t.def}   Avoid ${t.avoid}%`, x + 4, y + 26, 15, '#f3e6cf');
    wrap(ctx, t.blurb, x + 4, y + 50, 256, 13.5, '#d8c9a8', 17);
    wrap(ctx, 'Click one of your blue-ringed units, or Tab to cycle.', x + 4, y + 84, 256, 13.5, '#b7a888', 17);
  }

  if (state.mode !== 'moved' && state.mode !== 'target' && state.phase !== 'victory' && state.phase !== 'defeat') {
    text(ctx, '🌲 Forest +2 DEF · ⛰ Mountain +3 DEF', x, 436, 13.5, '#c9b896');
    text(ctx, '🏰 Fort +3, heals, seize · 🌊 Bridge only', x, 456, 13.5, '#c9b896');
  }
  // Buttons
  for (const b of getButtons(state)) {
    if (b.x < PANEL_X) continue;
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad.addColorStop(0, b.id === 'confirm' || b.id === 'attack' ? '#b03a2e' : '#8a5a2b');
    grad.addColorStop(1, b.id === 'confirm' || b.id === 'attack' ? '#7c241c' : '#5f3d1a');
    ctx.fillStyle = grad;
    rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.6;
    rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w > 200 ? 19 : 16, '#fff7e6', 'center');
  }

  // Battle log
  const logY = BOARD_Y + ROWS * TILE - 78;
  text(ctx, 'BATTLE LOG', x, logY, 12, '#c9a86a');
  state.log.slice(-3).forEach((line, i) => {
    wrap(ctx, '• ' + line, x, logY + 20 + i * 19, 264, 13, i === 2 ? '#f3e6cf' : '#b7a888', 16);
  });
}

function drawForecast(ctx, state) {
  const fc = state.forecast;
  if (!fc) return;
  const atk = byId(state, fc.attackerId), def = byId(state, fc.defenderId);
  if (!atk || !def) return;
  const x = 250, y = 196, w = 420, h = fc.heal ? 220 : 348;
  ctx.fillStyle = 'rgba(10,6,4,.38)';
  ctx.fillRect(BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);
  ctx.fillStyle = '#2e2013';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  text(ctx, fc.heal ? '✚ MEND FORECAST' : '⚔ DAMAGE FORECAST', x + w / 2, y + 32, 24, '#ffd94d', 'center');
  text(ctx, `${atk.name} (${CLASSES[atk.cls].label})`, x + 24, y + 72, 19, '#9fd0ff');
  text(ctx, '➜', x + w / 2, y + 72, 22, '#ffd98a', 'center');
  text(ctx, `${def.name} (${CLASSES[def.cls].label})`, x + w - 24, y + 72, 19,
    def.side === 'player' ? '#9fd0ff' : '#ffb3ab', 'right');
  let yy = y + 112;
  if (fc.heal) {
    text(ctx, `Restores ${fc.heal} HP   (${def.hp} → ${def.hp + fc.heal} / ${def.maxHp})`, x + w / 2, yy, 20, '#8fe388', 'center');
    yy += 40;
    text(ctx, 'Mending cannot miss and draws no counter.', x + w / 2, yy, 15, '#d8c9a8', 'center');
  } else {
    text(ctx, `Damage  ${fc.dmg}${fc.charge ? `  (incl. +${fc.charge} charge)` : ''}`, x + 30, yy, 20, '#fff7e6'); yy += 34;
    text(ctx, `Hit chance  ${fc.hit}%      Crit  ${fc.crit}%  (×1.5)`, x + 30, yy, 18, '#f3e6cf'); yy += 34;
    text(ctx, `${def.name} HP  ${def.hp} → ${Math.max(0, def.hp - fc.dmg)}${fc.lethal ? '   ☠ LETHAL!' : ''}`,
      x + 30, yy, 18, fc.lethal ? '#ff8a80' : '#f3e6cf'); yy += 34;
    if (fc.groundDef || fc.guard) {
      text(ctx, `Cover counted: ${fc.groundDef ? `${fc.groundName} +${fc.groundDef} DEF` : 'open ground'}${fc.guard ? ' · Shield Wall +2' : ''}.`,
        x + 30, yy, 14.5, '#d8c9a8'); yy += 28;
    }
    if (fc.splashIds.length) {
      text(ctx, `✦ Ember Nova splashes ${fc.splashIds.length} neighbour(s) for ${Math.max(1, Math.floor(fc.dmg / 2))}.`,
        x + 30, yy, 15, '#ffb26b'); yy += 28;
    }
    if (fc.counter) {
      text(ctx, `Counter: ${fc.counter.dmg} dmg at ${fc.counter.hit}% if ${def.name.split(' ')[0]} survives.`,
        x + 30, yy, 16, '#ffb3ab');
    } else if (!fc.lethal) {
      text(ctx, `No counter — ${def.name.split(' ')[0]} cannot reach back.`, x + 30, yy, 16, '#8fe388');
    }
  }
  text(ctx, 'Enter / CONFIRM to strike · Esc to reconsider', x + w / 2, y + h - 24, 14.5, '#c9a86a', 'center');
}

function drawBanner(ctx, state, time) {
  if (!state.banner) return;
  const age = state.shot ? 400 : time - state.banner.since;
  if (!state.shot && age > 1600) return;
  const slide = Math.min(1, age / 260);
  const alpha = state.shot ? 1 : age > 1250 ? Math.max(0, 1 - (age - 1250) / 350) : 1;
  const y = 158;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = state.banner.enemy ? 'rgba(90,18,22,.92)' : 'rgba(24,58,96,.92)';
  const w = 560 * slide;
  ctx.fillRect(450 - w / 2, y - 42, w, 84);
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5;
  ctx.strokeRect(450 - w / 2, y - 42, w, 84);
  if (slide > 0.55) {
    text(ctx, state.banner.text, 450, y - 13, 33, '#fff7e6', 'center');
    text(ctx, state.banner.sub, 450, y + 21, 16.5, '#ffd98a', 'center');
  }
  ctx.restore();
}

function drawTopBar(ctx, state) {
  ctx.fillStyle = '#241809';
  rr(ctx, 16, 12, W - 32, 58, 10); ctx.fill();
  ctx.strokeStyle = '#8a6a3f'; ctx.lineWidth = 2;
  rr(ctx, 16, 12, W - 32, 58, 10); ctx.stroke();
  text(ctx, '🔥 EMBERFALL TACTICS', 36, 41, 27, '#ffd94d');
  const phaseLabel = state.phase === 'player' ? '🔵 PLAYER PHASE'
    : state.phase === 'enemy' ? '🔴 ENEMY PHASE'
    : state.phase === 'victory' ? '🏆 VICTORY' : '☠ DEFEAT';
  ctx.fillStyle = state.phase === 'enemy' ? '#7c241c' : state.phase === 'player' ? '#1f4d7a' : '#5f4a1a';
  rr(ctx, 452, 22, 246, 38, 19); ctx.fill();
  text(ctx, phaseLabel, 575, 42, 19, '#fff7e6', 'center');
  text(ctx, `TURN ${state.turn}`, 772, 41, 23, '#ffd98a', 'center');
  text(ctx, state.mapIndex === 0 ? 'Chapter 1 / 2' : 'Chapter 2 / 2', 972, 41, 18, '#d8c9a8', 'center');
  text(ctx, 'H help · M mute', 1118, 41, 13.5, '#b7a888', 'center');
}

function drawBottomBar(ctx, state) {
  ctx.fillStyle = '#241809';
  rr(ctx, 16, H - 62, W - 32, 48, 10); ctx.fill();
  ctx.strokeStyle = '#8a6a3f'; ctx.lineWidth = 1.6;
  rr(ctx, 16, H - 62, W - 32, 48, 10); ctx.stroke();
  const hint = state.mode === 'forecast' ? 'Forecast: check damage, hit% and the counter, then CONFIRM or go BACK.'
    : state.mode === 'target' ? 'Click a red-ringed enemy to see the damage forecast before you strike.'
    : state.mode === 'moved' ? 'Moved! Now ATTACK / MEND, WAIT to end this unit, or UNDO the move.'
    : state.phase === 'enemy' ? 'The ash host is moving… watch who they hunt, then answer on your phase.'
    : 'Click a unit → blue tiles move, red tiles are attack range.  Arrows/WASD cursor · Enter select · Tab next unit · E end turn.';
  text(ctx, hint, W / 2, H - 38, 16.5, '#f3e6cf', 'center', 'normal');
}

function drawTitle(ctx, state, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2b1a2e');
  grad.addColorStop(0.55, '#57281e');
  grad.addColorStop(1, '#1c110a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // ember particles + far mountains
  for (let i = 0; i < 70; i++) {
    const ex = hash(i, 3) * W;
    const ey = (hash(i, 7) * H + (state.shot ? 0 : time / (14 + hash(i, 9) * 22))) % H;
    ctx.fillStyle = `rgba(255,${140 + hash(i, 5) * 80},60,${0.35 + hash(i, 11) * 0.5})`;
    ctx.beginPath(); ctx.arc(ex, H - ey, 1.6 + hash(i, 13) * 2.6, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(24,14,22,.85)';
  ctx.beginPath();
  ctx.moveTo(0, 560);
  for (let x = 0; x <= W; x += 100) ctx.lineTo(x, 470 + hash(x, 1) * 90);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  text(ctx, '🔥', W / 2, 108, 54, '#ffb26b', 'center');
  text(ctx, 'EMBERFALL TACTICS', W / 2, 172, 66, '#ffd94d', 'center');
  text(ctx, 'A turn-based grid campaign in two chapters', W / 2, 222, 22, '#f3e6cf', 'center', 'italic');
  wrap(ctx, 'The ash host has seized Ember Ford and the ridge beyond. Lead Bram\'s band of six — knight, archer, mage, healer and cavalry — across river and mountain. Terrain is armour: forests and forts blunt every blow, bridges are chokepoints, and a cavalry charge hits like a falling gate.',
    300, 272, 600, 17, '#e8dcc2', 24);
  const lines = [
    '🖱 Click a unit: blue = move range, red = attack range',
    '⚔ Every attack shows a damage forecast — and the counter',
    '✚ Healer mends · ✦ Mage splashes · ♘ Cavalry charges · ♞ Knight guards',
    '⌨ Arrows/WASD + Enter also play · Tab next unit · E end turn',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, 392 + i * 34, 18.5, '#ffd98a', 'center'));
  for (const b of getButtons(state)) {
    const grad2 = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad2.addColorStop(0, '#c0392b'); grad2.addColorStop(1, '#7c241c');
    ctx.fillStyle = grad2;
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5;
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 24, '#fff7e6', 'center');
  }
  text(ctx, 'or press Enter', W / 2, 652, 15, '#b7a888', 'center', 'italic');
}

function drawEndScreen(ctx, state) {
  const victory = state.phase === 'victory';
  ctx.fillStyle = victory ? 'rgba(20,40,18,.72)' : 'rgba(40,10,10,.78)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, victory ? '🏆' : '☠', W / 2, 190, 64, '#ffd94d', 'center');
  text(ctx, victory ? (state.mapIndex === 0 ? 'EMBER FORD IS OURS!' : 'THE RIDGE IS FREE!') : 'THE BAND HAS FALLEN',
    W / 2, 268, 52, victory ? '#ffd94d' : '#ff8a80', 'center');
  text(ctx, victory
    ? (state.mapIndex === 0 ? 'The fort banner burns gold again. But the Warlord still holds Ashen Ridge…'
      : 'The Ember Warlord is beaten and the valley can breathe again. Campaign complete!')
    : 'The ash host keeps the ford — this time. Regroup and try a new line.',
    W / 2, 322, 19, '#f3e6cf', 'center', 'italic');
  text(ctx, `Finished on turn ${state.turn} · Enemies defeated ${state.kills} · Allies lost ${state.losses}`,
    W / 2, 372, 20, '#ffd98a', 'center');
  const survivors = state.units.filter((u) => u.side === 'player');
  survivors.forEach((u, i) => {
    const x = W / 2 - 250 + i * 100;
    text(ctx, u.hp > 0 ? '🛡' : '✝', x, 428, 26, u.hp > 0 ? '#8fe388' : '#8a8078', 'center');
    text(ctx, u.name, x, 458, 15, u.hp > 0 ? '#f3e6cf' : '#8a8078', 'center');
    text(ctx, u.hp > 0 ? `${u.hp} HP` : 'fallen', x, 480, 13, '#b7a888', 'center');
  });
  for (const b of getButtons(state)) {
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad.addColorStop(0, '#8a5a2b'); grad.addColorStop(1, '#5f3d1a');
    ctx.fillStyle = grad;
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5;
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 22, '#fff7e6', 'center');
  }
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(12,8,5,.82)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2e2013';
  rr(ctx, 270, 110, 660, 540, 16); ctx.fill();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5;
  rr(ctx, 270, 110, 660, 540, 16); ctx.stroke();
  text(ctx, 'HOW TO PLAY', W / 2, 152, 32, '#ffd94d', 'center');
  const lines = [
    'Goal: rout the ash host, or end a move on the FORT to seize it.',
    'Each player phase, every blue-ringed unit may move once and act once.',
    'Blue tiles = where it can move (terrain costs movement).',
    'Red tiles = everywhere it could attack from. Forest +2 DEF,',
    'mountain and fort +3 DEF — and cover makes shots miss.',
    'Archer strikes at range 2-3 · Mage splashes neighbours ·',
    'Healer mends 12 HP · Cavalry +3 ATK on a 4+ tile charge ·',
    'Knight Shield Wall: adjacent allies take -2 damage.',
    'Defenders counterattack if you stand in their range —',
    'the forecast always warns you first. Guards hold their',
    'ground until you come close; riders hunt your soft units.',
    '',
    'Mouse: click unit, click tile, click target, confirm.',
    'Keys: Arrows/WASD cursor · Enter select/confirm · Esc back',
    'Tab next unit · A attack · W wait · E end turn · R restart',
    '',
    'Press H or click to close.',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, 196 + i * 27, 17.5, '#f3e6cf', 'center', 'normal'));
}

export function render(ctx, state, time) {
  ctx.clearRect(0, 0, W, H);
  if (!state.started) { drawTitle(ctx, state, time); return; }
  ctx.fillStyle = '#1c130c';
  ctx.fillRect(0, 0, W, H);
  drawTopBar(ctx, state);
  // board frame
  ctx.fillStyle = '#3a2817';
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 10); ctx.fill();
  drawTerrain(ctx, state, state.shot ? 1200 : time);
  drawOverlays(ctx, state, state.shot ? 900 : time);
  const sorted = state.units.filter((u) => u.hp > 0).sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) drawUnit(ctx, state, unit, state.shot ? 1000 : time);
  // floating combat text
  for (const f of state.floats) {
    const px = BOARD_X + f.x * TILE + TILE / 2;
    const py = BOARD_Y + f.y * TILE + 6 - f.t * 44;
    ctx.globalAlpha = Math.max(0, 1 - f.t);
    text(ctx, f.text, px, py, 21, f.color || '#fff', 'center');
    ctx.globalAlpha = 1;
  }
  drawPanel(ctx, state);
  drawBottomBar(ctx, state);
  if (state.mode === 'forecast') drawForecast(ctx, state);
  drawBanner(ctx, state, time);
  if (state.phase === 'victory' || state.phase === 'defeat') drawEndScreen(ctx, state);
  if (state.help) drawHelp(ctx);
}
