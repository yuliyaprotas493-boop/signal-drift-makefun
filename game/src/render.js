// SIGNAL DRIFT — everything the player sees, drawn on one canvas. Deep space
// (#120b1c) with one warm accent (#eb6347); every word sits on a dark panel so
// it survives the thumbnail shrink; the rules and ending screens are cream
// (#fffdf8), where dense text reads best.

import { CHARGE, COLORS, DAY_LIMIT, FIELD, FONT, FRAGMENT_TOTAL, FUEL, LAYOUT } from './config.js';
import { createRandom } from './random.js';
import { distance, jumpCost, neighbours, signalProgress } from './galaxy.js';
import { STATUS_LOST, STATUS_WON, currentNode, jumpCheck, nodeById } from './expedition.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_RULES = 'rules';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

/** The backdrop behind the chart: seeded stars and nebula blobs, fixed per seed. */
export function makeScene(seed) {
  const random = createRandom(seed * 7919 + 13);
  const stars = [];
  for (let i = 0; i < 170; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 0.5 + random() * 1.6, a: 0.25 + random() * 0.65 });
  }
  const nebulae = [];
  const nebulaColors = ['#2a1745', '#3d1f2e', '#1d2a4a', '#452a1a'];
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      x: random() * FIELD.width,
      y: 120 + random() * 480,
      r: 120 + random() * 180,
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  return { stars, nebulae };
}

function panel(ctx, x, y, w, h, fill = COLORS.panel) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function chipText(ctx, str, x, y, size, color) {
  ctx.font = `600 ${size}px ${FONT}`;
  const w = ctx.measureText(str).width + 12;
  ctx.fillStyle = 'rgba(10, 6, 18, 0.72)';
  roundRect(ctx, x - w / 2, y - size - 2, w, size + 8, 5);
  ctx.fill();
  text(ctx, str, x, y + 2, size, color, 600, 'center');
}

function drawBackground(ctx, scene) {
  const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  gradient.addColorStop(0, COLORS.space);
  gradient.addColorStop(1, COLORS.spaceDeep);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  for (const nebula of scene.nebulae) {
    const glow = ctx.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
    glow.addColorStop(0, nebula.color);
    glow.addColorStop(1, 'rgba(18, 11, 28, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
  }
  for (const star of scene.stars) {
    ctx.globalAlpha = star.a;
    ctx.fillStyle = '#f5f1fa';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLinks(ctx, exp) {
  const state = exp.state;
  const here = currentNode(exp);
  for (const [a, b] of exp.galaxy.links) {
    const na = nodeById(exp, a);
    const nb = nodeById(exp, b);
    if (!na || !nb || na.hidden || nb.hidden) continue;
    const active = a === state.shipNode || b === state.shipNode;
    ctx.strokeStyle = active ? 'rgba(242, 201, 76, 0.55)' : 'rgba(245, 241, 250, 0.16)';
    ctx.lineWidth = active ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(na.x, na.y);
    ctx.lineTo(nb.x, nb.y);
    ctx.stroke();
  }
  // The route the player is considering: a dashed amber line with its price.
  const selected = nodeById(exp, state.selected);
  if (selected && selected.id !== state.shipNode && !selected.hidden) {
    const check = jumpCheck(exp, selected.id);
    if (check.ok) {
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(here.x, here.y);
      ctx.lineTo(selected.x, selected.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const midX = (here.x + selected.x) / 2;
      const midY = (here.y + selected.y) / 2;
      chipText(ctx, `−${check.cost} fuel`, midX, midY - 10, 14, COLORS.amber);
    }
  }
}

function drawNode(ctx, exp, node, time, showLabel = true) {
  if (node.hidden) return;
  const state = exp.state;
  const isHere = node.id === state.shipNode;
  const isSelected = node.id === state.selected;
  const isNeighbour = neighbours(exp.galaxy, state.shipNode).includes(node.id);
  const unexplored = !node.visited;

  if (node.kind === 'star') {
    const glow = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, node.radius * 2.6);
    glow.addColorStop(0, 'rgba(255, 168, 115, 0.55)');
    glow.addColorStop(1, 'rgba(255, 168, 115, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd9a8';
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3dd';
    ctx.beginPath();
    ctx.arc(node.x - 6, node.y - 6, node.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'field') {
    ctx.fillStyle = '#9aa3b2';
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2 + 0.4;
      const r = node.radius * (0.5 + ((i * 37) % 10) / 18);
      ctx.beginPath();
      ctx.arc(node.x + Math.cos(angle) * r, node.y + Math.sin(angle) * r, 3 + ((i * 13) % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'derelict') {
    ctx.strokeStyle = '#c9c2d4';
    ctx.lineWidth = 2;
    ctx.strokeRect(node.x - 14, node.y - 10, 28, 20);
    ctx.beginPath();
    ctx.moveTo(node.x - 14, node.y);
    ctx.lineTo(node.x + 14, node.y);
    ctx.moveTo(node.x, node.y - 10);
    ctx.lineTo(node.x, node.y + 10);
    ctx.stroke();
  } else if (node.kind === 'signal') {
    const pulse = 1 + 0.12 * Math.sin(time * 3);
    ctx.strokeStyle = COLORS.found;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.found;
    ctx.beginPath();
    ctx.arc(node.x, node.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Planet: banded disc, a ring on some, a crater or two for character.
    ctx.fillStyle = node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let i = 0; i < node.bands; i += 1) {
      const bandY = node.y - node.radius + ((i + 0.7) * node.radius * 2) / (node.bands + 0.4);
      ctx.fillRect(node.x - node.radius, bandY, node.radius * 2, node.radius * 0.22);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.arc(node.x - node.radius * 0.3, node.y - node.radius * 0.35, node.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (node.ring) {
      ctx.strokeStyle = 'rgba(245, 241, 250, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(node.x, node.y, node.radius * 1.7, node.radius * 0.5, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Selection ring, and a green tick on a found fragment world.
  if (isSelected) {
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius + 9, 0, Math.PI * 2);
    ctx.stroke();
  } else if (isNeighbour) {
    ctx.strokeStyle = 'rgba(245, 241, 250, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (node.fragmentIndex >= 0 && exp.state.fragments.includes(node.fragmentIndex)) {
    text(ctx, '✓', node.x + node.radius + 2, node.y - node.radius - 2, 16, COLORS.found, 700);
  }
  if (!showLabel) return;
  if (unexplored && node.kind === 'planet') {
    ctx.fillStyle = COLORS.dim;
    ctx.beginPath();
    ctx.arc(node.x, node.y - node.radius - 14, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  chipText(ctx, node.name, node.x, node.y + node.radius + 20, 13, isHere ? COLORS.amber : '#f5f1fa');
  if (isHere) {
    text(ctx, 'YOU', node.x, node.y + node.radius + 38, 11, COLORS.amber, 700, 'center');
  }
}

/** The ship: a hull you know at a glance, with a visible engine flame while it moves. */
function drawShip(ctx, x, y, angle, thrust, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (thrust) {
    const flicker = 10 + 4 * Math.sin(time * 30);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.lineTo(-12 - flicker, 0);
    ctx.lineTo(-12, -5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = COLORS.accent;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, 10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3dd';
  ctx.beginPath();
  ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, exp) {
  const state = exp.state;
  // Left cluster: the numbers that run the game.
  panel(ctx, 16, LAYOUT.hudTop, 316, LAYOUT.hudHeight);
  const fuelW = 150;
  text(ctx, 'FUEL', 30, 40, 13, COLORS.muted, 700);
  ctx.fillStyle = 'rgba(245, 241, 250, 0.18)';
  roundRect(ctx, 78, 28, fuelW, 12, 6);
  ctx.fill();
  ctx.fillStyle = state.fuel <= 4 ? COLORS.danger : COLORS.amber;
  roundRect(ctx, 78, 28, Math.max(6, (fuelW * state.fuel) / FUEL.max), 12, 6);
  ctx.fill();
  text(ctx, `${state.fuel}/${FUEL.max}`, 236, 40, 14, COLORS.ink, 700);
  text(ctx, `ORE ${state.ore}`, 30, 62, 14, COLORS.ink, 700);
  text(ctx, `HULL ${'◆'.repeat(state.hull)}${'◇'.repeat(3 - state.hull)}`, 108, 62, 14, state.hull <= 1 ? COLORS.danger : COLORS.ink, 700);
  text(ctx, `DAY ${state.day}/${DAY_LIMIT}`, 236, 62, 14, state.day >= DAY_LIMIT - 4 ? COLORS.danger : COLORS.ink, 700);

  // Right cluster: the objective, always in sight.
  panel(ctx, FIELD.width - 332, LAYOUT.hudTop, 316, LAYOUT.hudHeight);
  text(ctx, `SIGNAL ${state.fragments.length}/${FRAGMENT_TOTAL}`, FIELD.width - 318, 40, 14, COLORS.found, 700);
  text(ctx, signalProgress(state.fragments), FIELD.width - 318, 62, 14, COLORS.ink, 600);
  text(ctx, state.fragments.length === FRAGMENT_TOTAL ? '→ KESTREL-7' : 'FIND 5 PIECES', FIELD.width - 30, 40, 12, state.fragments.length === FRAGMENT_TOTAL ? COLORS.found : COLORS.muted, 600, 'right');

  // Bottom cluster: the discovery log — the last three lines, always legible.
  panel(ctx, 16, FIELD.height - LAYOUT.logHeight - 12, FIELD.width - 332, LAYOUT.logHeight);
  text(ctx, 'DISCOVERY LOG', 30, FIELD.height - LAYOUT.logHeight + 8, 12, COLORS.muted, 700);
  const recent = state.log.slice(-3);
  recent.forEach((entry, i) => {
    text(ctx, entry.text, 30, FIELD.height - LAYOUT.logHeight + 32 + i * 22, 14, i === recent.length - 1 ? COLORS.ink : COLORS.muted, i === recent.length - 1 ? 600 : 400);
  });
}

/** The scan panel: what the selected place is, what it costs, and the buttons. */
export function scanPanelRect() {
  return { x: FIELD.width - 316, y: FIELD.height - LAYOUT.logHeight - 178, w: 300, h: 166 };
}

export function buttonsFor(exp, screen) {
  const buttons = [];
  if (screen === SCREEN_TITLE) {
    buttons.push({ id: 'start', label: 'BEGIN THE DRIFT', x: 440, y: 520, w: 400, h: 56, primary: true });
    buttons.push({ id: 'rules', label: 'HOW TO PLAY', x: 440, y: 588, w: 400, h: 44, primary: false });
    return buttons;
  }
  if (screen === SCREEN_RULES) {
    buttons.push({ id: 'back', label: 'BACK', x: 540, y: 636, w: 200, h: 48, primary: true });
    return buttons;
  }
  if (screen === SCREEN_WIN || screen === SCREEN_LOSE) {
    buttons.push({ id: 'again', label: 'DRIFT AGAIN', x: 490, y: 560, w: 300, h: 52, primary: true });
    return buttons;
  }
  if (screen !== SCREEN_PLAY) return buttons;
  const rect = scanPanelRect();
  const state = exp.state;
  const selected = nodeById(exp, state.selected);
  if (selected && state.status === 'playing') {
    const check = jumpCheck(exp, selected.id);
    const here = currentNode(exp);
    const canJump = check.ok;
    buttons.push({
      id: 'jump', label: canJump ? `JUMP  −${check.cost} FUEL` : 'JUMP', x: rect.x + 14, y: rect.y + rect.h - 52, w: rect.w - 28, h: 40, primary: true, enabled: canJump,
    });
    if (here.kind === 'star') {
      buttons.push({ id: 'charge', label: `CHARGE +${CHARGE.fuel} FUEL · 1 DAY`, x: rect.x + 14, y: rect.y + rect.h - 96, w: rect.w - 28, h: 36, primary: false, enabled: state.fuel < FUEL.max });
    }
  }
  buttons.push({ id: 'rules', label: '?  RULES', x: FIELD.width - 116, y: LAYOUT.hudTop + LAYOUT.hudHeight + 10, w: 100, h: 34, primary: false });
  return buttons;
}

function drawScanPanel(ctx, exp, buttons) {
  const rect = scanPanelRect();
  const state = exp.state;
  const selected = nodeById(exp, state.selected);
  if (!selected || state.status !== 'playing') return;
  panel(ctx, rect.x, rect.y, rect.w, rect.h);
  text(ctx, selected.name.toUpperCase(), rect.x + 14, rect.y + 28, 19, COLORS.ink, 700);
  const kindLabel = selected.kind === 'star' ? 'STAR — sun-sails drink here'
    : selected.kind === 'field' ? 'ASTEROID FIELD — costs 1 hull'
    : selected.kind === 'derelict' ? 'DERELICT — salvage inside'
    : selected.kind === 'signal' ? 'FINAL COORDINATE'
    : selected.fragmentIndex >= 0 && !state.fragments.includes(selected.fragmentIndex) ? 'PLANET — signal fragment here'
    : selected.visited ? 'PLANET — surveyed' : 'PLANET — unsurveyed';
  text(ctx, kindLabel, rect.x + 14, rect.y + 50, 12, selected.fragmentIndex >= 0 && !state.fragments.includes(selected.fragmentIndex) ? COLORS.found : COLORS.muted, 600);
  text(ctx, selected.sub, rect.x + 14, rect.y + 70, 13, COLORS.muted, 400);
  const check = jumpCheck(exp, selected.id);
  const here = currentNode(exp);
  if (selected.id === state.shipNode) {
    text(ctx, 'You are here.', rect.x + 14, rect.y + 92, 14, COLORS.amber, 600);
  } else if (check.ok) {
    text(ctx, `Jump from ${here.name}: ${check.cost} fuel · ${Math.round(distance(here, selected))} km`, rect.x + 14, rect.y + 92, 14, COLORS.ink, 600);
  } else {
    text(ctx, check.reason, rect.x + 14, rect.y + 92, 14, COLORS.danger, 600);
  }
  for (const button of buttons) {
    if (button.id !== 'jump' && button.id !== 'charge') continue;
    drawButton(ctx, button);
  }
}

function drawButton(ctx, button) {
  const enabled = button.enabled !== false;
  ctx.fillStyle = button.primary ? (enabled ? COLORS.accent : 'rgba(235, 99, 71, 0.35)') : 'rgba(245, 241, 250, 0.12)';
  ctx.strokeStyle = button.primary ? COLORS.accent : COLORS.panelEdge;
  roundRect(ctx, button.x, button.y, button.w, button.h, 9);
  ctx.fill();
  ctx.stroke();
  text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 5, button.primary ? 16 : 14, enabled ? COLORS.ink : COLORS.dim, 700, 'center');
}

function drawBanner(ctx, banner, time) {
  if (!banner) return;
  const age = time - banner.since;
  if (age > 4) return;
  const alpha = age < 0.4 ? age / 0.4 : age > 3.2 ? (4 - age) / 0.8 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  panel(ctx, 390, 96, 500, 64, 'rgba(16, 10, 28, 0.88)');
  ctx.strokeStyle = COLORS.found;
  ctx.lineWidth = 2;
  roundRect(ctx, 390, 96, 500, 64, 10);
  ctx.stroke();
  text(ctx, banner.title, 640, 122, 20, COLORS.found, 700, 'center');
  text(ctx, banner.sub, 640, 146, 14, COLORS.ink, 600, 'center');
  ctx.restore();
}

function drawTitle(ctx, exp, scene, buttons, time) {
  const state = exp.state;
  drawBackground(ctx, scene);
  for (const node of exp.galaxy.nodes) {
    if (node.kind === 'planet' || node.kind === 'star') drawNode(ctx, exp, node, time, false);
  }
  const here = currentNode(exp);
  drawShip(ctx, here.x + 46, here.y - 30, -0.5, false, time);
  ctx.fillStyle = 'rgba(10, 6, 18, 0.58)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  text(ctx, 'SIGNAL DRIFT', 640, 190, 72, COLORS.ink, 800, 'center');
  text(ctx, '信号漂流 · a turn-based star-chart expedition', 640, 232, 20, COLORS.accentSoft, 600, 'center');
  text(ctx, 'Five signal pieces. Two stars to drink from. One coordinate to find', 640, 268, 17, COLORS.muted, 400, 'center');
  text(ctx, 'before the Long Signal goes quiet on day 30.', 640, 292, 17, COLORS.muted, 400, 'center');
  for (const button of buttons) drawButton(ctx, button);
  text(ctx, 'Click a planet to jump · every jump costs fuel · charge only at a star', 640, 664, 14, COLORS.muted, 400, 'center');
}

function drawCreamScreen(ctx, title, lines, buttons, accent) {
  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = COLORS.creamEdge;
  ctx.fillRect(0, 0, FIELD.width, 6);
  text(ctx, title, 640, 110, 44, COLORS.creamInk, 800, 'center');
  let y = 170;
  for (const line of lines) {
    if (line === '') { y += 18; continue; }
    if (line.startsWith('## ')) {
      text(ctx, line.slice(3), 640, y, 20, accent, 700, 'center');
      y += 34;
    } else if (line.startsWith('%% ')) {
      ctx.save();
      ctx.letterSpacing = '8px';
      text(ctx, line.slice(3), 640, y, 34, accent, 800, 'center');
      ctx.restore();
      y += 52;
    } else {
      text(ctx, line, 640, y, 17, COLORS.creamInk, 400, 'center');
      y += 28;
    }
  }
  for (const button of buttons) drawButton(ctx, button);
}

function drawRules(ctx, buttons) {
  drawCreamScreen(ctx, 'HOW TO PLAY', [
    '## The job',
    'Five signal fragments are hidden on five far planets. Find them all,',
    'and the final coordinate — KESTREL-7 — appears on the far edge. Reach it.',
    '',
    '## Fuel is the route',
    'Every jump costs fuel: 1 per 90 km, shown before you commit. Your tank',
    `holds 24. The only refill is sunlight: sit at a star and charge +${CHARGE.fuel} fuel.`,
    'Plan the route, or drift dead between worlds.',
    '',
    '## Time is the other budget',
    'Each jump and each charge takes a day. On day 30 the Long Signal goes',
    'quiet. Asteroid fields cost 1 hull to cross; you have 3.',
    '',
    '## Controls',
    'Click a planet to select it, then JUMP — or double-click to jump at once.',
    'C charges at a star · R rules · N new expedition · arrow keys move the selection.',
  ], buttons, COLORS.accent);
}

function readBest() {
  try {
    return Number(localStorage.getItem('signal-drift.best') || 0);
  } catch {
    return 0; // a host that blocks storage: the game plays on without a best score
  }
}

function drawEnd(ctx, exp, screen, buttons) {
  const state = exp.state;
  const best = readBest();
  const lastLog = state.log.slice(-3).map((entry) => entry.text);
  if (screen === SCREEN_WIN) {
    drawCreamScreen(ctx, 'THE LONG SIGNAL ANSWERS', [
      'KESTREL-7. Five pieces, one coordinate, and a voice at the end of it.',
      '',
      '%% KESTREL-7',
      '',
      `## The expedition`,
      `Finished on day ${state.day} of 30 · ${state.ore} ore mined · ${state.fuel} fuel left`,
      `Score ${state.score}${state.score > best ? ' — a new best run' : ` · best ${best}`}`,
      '',
      '## The log',
      ...lastLog,
    ], buttons, COLORS.found);
  } else {
    drawCreamScreen(ctx, 'THE DRIFT ENDS', [
      state.loseReason === 'stranded' ? 'Out of fuel, no star in reach.' : state.loseReason === 'wrecked' ? 'The hull gave out.' : 'The Long Signal went quiet on day 30.',
      '',
      `%% ${signalProgress(state.fragments)}`,
      '',
      '## The expedition',
      `${state.fragments.length} of 5 signal pieces found · ${state.ore} ore mined · day ${state.day}`,
      '',
      '## The log',
      ...lastLog,
    ], buttons, COLORS.danger);
  }
}

/** Draw one frame. `ui` carries the screen, the animation clocks and the hover. */
export function draw(ctx, exp, ui) {
  const { scene, screen, time } = ui;
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  if (screen === SCREEN_RULES) {
    drawBackground(ctx, scene);
    drawRules(ctx, ui.buttons);
    return;
  }
  if (screen === SCREEN_WIN || screen === SCREEN_LOSE) {
    drawBackground(ctx, scene);
    drawEnd(ctx, exp, screen, ui.buttons);
    return;
  }
  drawBackground(ctx, scene);
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, exp, scene, ui.buttons, time);
    return;
  }
  // Play screen.
  drawLinks(ctx, exp);
  for (const node of exp.galaxy.nodes) drawNode(ctx, exp, node, time);
  const state = exp.state;
  const ship = currentNode(exp);
  if (ui.anim) {
    const { from, to, t, angle } = ui.anim;
    const eased = t * t * (3 - 2 * t);
    const x = from.x + (to.x - from.x) * eased;
    const y = from.y + (to.y - from.y) * eased;
    ctx.strokeStyle = 'rgba(255, 179, 71, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    drawShip(ctx, x, y, angle, true, time);
  } else {
    drawShip(ctx, ship.x + 34, ship.y - 26, -0.45, false, time);
  }
  if (ui.scan) {
    const node = nodeById(exp, ui.scan.id);
    if (node) {
      const age = time - ui.scan.since;
      const r = 14 + age * 90;
      ctx.globalAlpha = Math.max(0, 0.8 - age * 0.5);
      ctx.strokeStyle = COLORS.accentSoft;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  drawHud(ctx, exp);
  drawScanPanel(ctx, exp, ui.buttons);
  for (const button of ui.buttons) {
    if (button.id === 'rules') drawButton(ctx, button);
  }
  const banner = state.banner ? { ...state.banner, since: ui.bannerSince ?? time } : null;
  drawBanner(ctx, banner, time);
}
