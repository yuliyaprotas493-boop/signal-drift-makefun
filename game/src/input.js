// SIGNAL DRIFT — mouse and keyboard, turned into game actions. The canvas is
// a fixed 1280x720 logical field scaled to the window, so every pointer event
// is mapped back into field coordinates before hit-testing.

import { FIELD } from './config.js';
import { nodeById } from './expedition.js';

function toField(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * FIELD.width,
    y: ((clientY - rect.top) / rect.height) * FIELD.height,
  };
}

function inside(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

/** The node under a field point, if any (nearest within its radius + 10). */
export function nodeAt(exp, point) {
  let best = null;
  let bestDist = Infinity;
  for (const node of exp.galaxy.nodes) {
    if (node.hidden) continue;
    const d = Math.hypot(point.x - node.x, point.y - node.y);
    if (d <= node.radius + 12 && d < bestDist) { bestDist = d; best = node; }
  }
  return best;
}

/**
 * Wire the canvas and the keyboard. `handlers` gets the plain-language actions:
 * onSelect(id), onJump(id), onCharge(), onButton(id), onRules(), onNewGame().
 * `buttons` is a function returning the current button rects, so clicks always
 * match what the renderer just drew.
 */
export function attachInput(canvas, exp, handlers, buttons) {
  let lastClick = { id: -1, at: 0 };

  canvas.addEventListener('pointermove', (event) => {
    const point = toField(canvas, event.clientX, event.clientY);
    const node = nodeAt(exp, point);
    canvas.style.cursor = node || buttons().some((b) => inside(point, b)) ? 'pointer' : 'default';
    handlers.onHover?.(node ? node.id : -1);
  });

  canvas.addEventListener('click', (event) => {
    const point = toField(canvas, event.clientX, event.clientY);
    for (const button of buttons()) {
      if (button.enabled !== false && inside(point, button)) {
        handlers.onButton(button.id);
        return;
      }
    }
    const node = nodeAt(exp, point);
    if (!node) return;
    const now = Date.now();
    const double = lastClick.id === node.id && now - lastClick.at < 350;
    lastClick = { id: node.id, at: now };
    handlers.onSelect(node.id);
    if (double) handlers.onJump(node.id);
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'r' || event.key === 'R') { handlers.onRules(); return; }
    if (event.key === 'n' || event.key === 'N') { handlers.onNewGame(); return; }
    if (event.key === 'c' || event.key === 'C') { handlers.onCharge(); return; }
    if (event.key === 'Enter') { handlers.onJump(exp.state.selected); return; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    const current = nodeById(exp, exp.state.selected) ?? exp.galaxy.nodes[0];
    let best = null;
    let bestScore = Infinity;
    for (const node of exp.galaxy.nodes) {
      if (node.hidden || node.id === current.id) continue;
      const dx = node.x - current.x;
      const dy = node.y - current.y;
      if (dx * step[0] + dy * step[1] <= 0) continue;
      const score = Math.hypot(dx, dy) + Math.abs(dx * step[1] - dy * step[0]) * 0.5;
      if (score < bestScore) { bestScore = score; best = node; }
    }
    if (best) handlers.onSelect(best.id);
  });
}
