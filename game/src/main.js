// SIGNAL DRIFT — boot, the frame loop, and the wiring between the rules, the
// renderer and the input. A jump is one decision and one short flight: the
// rules move the ship at once, and the renderer flies it there over 0.7 s so
// thrust and drift are visible. ?shot=start|play|find|end stages a scene for
// screenshots; ?selftest=1 plays a whole expedition in the page and reports.

import { FIELD } from './config.js';
import { attachInput } from './input.js';
import { buttonsFor, draw, makeScene, SCREEN_LOSE, SCREEN_PLAY, SCREEN_RULES, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { charge, createExpedition, currentNode, jump, nodeById, STATUS_LOST, STATUS_WON } from './expedition.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shotName = params.get('shot') || '';
const selftest = params.get('selftest') === '1';

let scene = makeScene(seed);
let exp = createExpedition(seed);
let screen = SCREEN_TITLE;
let previousScreen = SCREEN_TITLE;
let anim = null;
let scan = null;
let bannerSince = 0;
let lastBanner = null;
let hoverNode = -1;
let startTime = performance.now();

/** Keep the 1280x720 field letterboxed in the window, never stretched. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function buttons() {
  return buttonsFor(exp, screen);
}

function describeState() {
  const s = exp.state;
  const where = currentNode(exp).name;
  return `Day ${s.day} at ${where}. Fuel ${s.fuel}, ore ${s.ore}, hull ${s.hull}, signal ${s.fragments.length} of 5. ${s.status}.`;
}

function announce() {
  statusLine.textContent = describeState();
}

function saveBest() {
  try {
    const best = Number(localStorage.getItem('signal-drift.best') || 0);
    if (exp.state.score > best) localStorage.setItem('signal-drift.best', String(exp.state.score));
  } catch { /* private mode or a host that blocks storage: the game plays on */ }
}

function endIfOver() {
  if (exp.state.status === STATUS_WON) { saveBest(); screen = SCREEN_WIN; }
  else if (exp.state.status === STATUS_LOST) { saveBest(); screen = SCREEN_LOSE; }
  announce();
}

function doJump(id) {
  if (screen !== SCREEN_PLAY || anim) return;
  const from = currentNode(exp);
  const target = nodeById(exp, id);
  if (!target) return;
  const before = exp.state.fragments.length;
  const result = jump(exp, id);
  if (!result.ok) return;
  const angle = Math.atan2(target.y - from.y, target.x - from.x);
  anim = { from: { x: from.x + 34, y: from.y - 26 }, to: { x: target.x + 34, y: target.y - 26 }, angle, t: 0 };
  if (exp.state.banner && exp.state.fragments.length > before) bannerSince = performance.now() / 1000;
  endIfOver();
}

function doCharge() {
  if (screen !== SCREEN_PLAY) return;
  const result = charge(exp);
  if (result.ok) endIfOver();
}

function newExpedition() {
  exp = createExpedition(seed);
  scene = makeScene(seed);
  anim = null;
  scan = null;
  bannerSince = 0;
  lastBanner = null;
  screen = SCREEN_TITLE;
  announce();
}

function onButton(id) {
  if (id === 'start') { screen = SCREEN_PLAY; announce(); }
  else if (id === 'rules') { previousScreen = screen; screen = SCREEN_RULES; }
  else if (id === 'back') { screen = previousScreen; }
  else if (id === 'again') { newExpedition(); screen = SCREEN_PLAY; announce(); }
  else if (id === 'jump') { doJump(exp.state.selected); }
  else if (id === 'charge') { doCharge(); }
}

attachInput(canvas, exp, {
  onSelect(id) {
    exp.state.selected = id;
    scan = { id, since: performance.now() / 1000 };
  },
  onJump(id) { doJump(id); },
  onCharge() { doCharge(); },
  onButton,
  onRules() { previousScreen = screen; screen = SCREEN_RULES; },
  onNewGame() { newExpedition(); },
  onHover(id) { hoverNode = id; },
}, buttons);

// --- screenshot scenes: a staged expedition, one fixed frame, no loop needed.
let fixedTime = null;
if (shotName) {
  const staged = stageShot(shotName, seed);
  exp = staged.exp;
  screen = staged.screen;
  bannerSince = staged.bannerSince ?? 0;
  fixedTime = 2.0;
  if (exp.state.banner) lastBanner = exp.state.banner;
  announce();
  document.title = `SIGNAL DRIFT — shot ${shotName}`;
}

// --- in-page self-test: play a whole expedition with the real rules and report.
if (selftest) {
  const { autoplay } = await import('./expedition.js');
  const moves = autoplay(exp, 60);
  const s = exp.state;
  const verdict = s.status === 'won' ? 'WIN' : s.status === 'lost' ? `LOSE(${s.loseReason})` : 'STUCK';
  const report = `SELFTEST ${verdict} days=${s.day} fuel=${s.fuel} ore=${s.ore} hull=${s.hull} fragments=${s.fragments.length}/5 score=${s.score} moves=${moves.length}`;
  statusLine.textContent = report;
  document.title = report;
  screen = s.status === 'won' ? SCREEN_WIN : s.status === 'lost' ? SCREEN_LOSE : SCREEN_PLAY;
  announce();
  statusLine.textContent = report;
}

// Exposed for the playtest harness in a real browser: the live expedition.
window.__game = { get exp() { return exp; }, get screen() { return screen; } };

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const time = fixedTime ?? now / 1000;
  if (anim) {
    anim.t += dt / 0.7;
    if (anim.t >= 1) anim = null;
  }
  if (scan && time - scan.since > 1.6) scan = null;
  if (exp.state.banner !== lastBanner) {
    lastBanner = exp.state.banner;
    if (lastBanner) bannerSince = time;
  }
  draw(ctx, exp, { scene, screen, time, anim, scan, bannerSince, buttons: buttons(), hoverNode });
  if (!fixedTime) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (fixedTime) {
  // One deterministic frame now; the loop above draws it once more on the
  // first animation frame, at the same fixed time.
  draw(ctx, exp, { scene, screen, time: fixedTime, anim, scan, bannerSince, buttons: buttons(), hoverNode });
}
announce();
