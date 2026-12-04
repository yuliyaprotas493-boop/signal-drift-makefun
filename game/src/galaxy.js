// The galaxy: fifteen places worth reaching, laid out once per seed and linked
// into a chart the player can actually plan on. Positions are fixed anchors
// with a seeded jitter, so every seed is a new chart with the same shape of
// problem: two stars to drink from, five signal fragments far from home, and
// a long way between them.

import { COLORS, FRAGMENT_TOTAL, FUEL, SIGNAL_PIECES } from './config.js';
import { intBetween } from './random.js';

// kind: star | planet | derelict | field | signal. `sub` is the one-line
// description the scan panel shows; `home` marks where the ship starts.
const ANCHORS = [
  { name: 'Ember', sub: 'home star · sun-sails drink here', kind: 'star', x: 150, y: 360, home: true },
  { name: 'Vessa', sub: 'dust plains · old riverbeds', kind: 'planet', x: 300, y: 200 },
  { name: 'Keth', sub: 'sulphur vents · yellow skies', kind: 'planet', x: 330, y: 500 },
  { name: 'Ilo', sub: 'ice caps · buried ocean', kind: 'planet', x: 470, y: 130 },
  { name: 'Marrow', sub: 'iron ridges · hollow hills', kind: 'planet', x: 500, y: 330 },
  { name: 'Thess', sub: 'storm belts · lightning fields', kind: 'planet', x: 520, y: 540 },
  { name: 'Orrin', sub: 'fungal forests · spore rain', kind: 'planet', x: 660, y: 220 },
  { name: 'Pale', sub: 'white deserts · glass dunes', kind: 'planet', x: 700, y: 470 },
  { name: 'Nadir', sub: 'deep trenches · black water', kind: 'planet', x: 830, y: 140 },
  { name: 'Quill', sub: 'crystal spires · singing stone', kind: 'planet', x: 860, y: 350 },
  { name: 'Fen', sub: 'tidal marshes · low moons', kind: 'planet', x: 880, y: 560 },
  { name: 'Rook', sub: 'volcanic isles · ash seas', kind: 'planet', x: 1010, y: 240 },
  { name: 'Ash', sub: 'far star · sun-sails drink here', kind: 'star', x: 1050, y: 450 },
  { name: 'Hulk', sub: 'derelict station · quiet decks', kind: 'derelict', x: 1150, y: 140 },
  { name: 'Shatter', sub: 'asteroid field · hull risk', kind: 'field', x: 1160, y: 580 },
];

// The final coordinate, uncharted until all five fragments are found.
const SIGNAL_ANCHOR = { name: 'The Long Signal', sub: 'final coordinate · KESTREL-7', kind: 'signal', x: 1190, y: 330 };

const PLANET_COLORS = ['#c96f4a', '#7fb3d5', '#a8c686', '#d5a06b', '#9b8ec4', '#6fc2b4', '#d97b8f', '#8fa3c9', '#c9b458', '#7d9b76', '#b5763f'];

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Fuel a jump between two nodes costs: 1 per 90px, rounded up, at least 1. */
export function jumpCost(a, b) {
  return Math.max(1, Math.ceil(distance(a, b) / FUEL.pxPerUnit));
}

function linkKey(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function generateGalaxy(random) {
  const nodes = ANCHORS.map((anchor, id) => {
    const jitterX = (random() - 0.5) * 36;
    const jitterY = (random() - 0.5) * 36;
    const isPlanet = anchor.kind === 'planet';
    return {
      id,
      name: anchor.name,
      sub: anchor.sub,
      kind: anchor.kind,
      home: Boolean(anchor.home),
      x: Math.round(anchor.x + jitterX),
      y: Math.round(anchor.y + jitterY),
      radius: anchor.kind === 'star' ? 30 : isPlanet ? intBetween(random, 16, 28) : 20,
      color: anchor.kind === 'star' ? COLORS.accentSoft : isPlanet ? PLANET_COLORS[id % PLANET_COLORS.length] : '#9aa3b2',
      ring: isPlanet && random() < 0.35,
      bands: isPlanet ? intBetween(random, 2, 4) : 0,
      ore: isPlanet ? intBetween(random, 3, 7) : anchor.kind === 'derelict' ? 6 : anchor.kind === 'field' ? 5 : 0,
      fragmentIndex: -1,
      visited: false,
      harvested: false,
      hidden: false,
    };
  });

  // The five signal fragments live on the five planets farthest from home,
  // nearest of those first, so the puzzle assembles as the route pushes out.
  const home = nodes[0];
  const planets = nodes.filter((n) => n.kind === 'planet');
  const farthest = [...planets].sort((a, b) => distance(b, home) - distance(a, home)).slice(0, FRAGMENT_TOTAL);
  farthest.sort((a, b) => distance(a, home) - distance(b, home));
  farthest.forEach((node, index) => { node.fragmentIndex = index; });

  // Links: every node reaches its two nearest neighbours, then the chart is
  // checked for stranded islands and stitched together.
  const links = new Map();
  const addLink = (a, b) => { if (a !== b) links.set(linkKey(a, b), [a, b]); };
  for (const node of nodes) {
    const nearest = [...nodes]
      .filter((other) => other.id !== node.id)
      .sort((a, b) => distance(node, a) - distance(node, b))
      .slice(0, 2);
    nearest.forEach((other) => addLink(node.id, other.id));
  }
  const linked = new Set();
  const walk = (start) => {
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const [a, b] of links.values()) {
        const next = a === current ? b : b === current ? a : -1;
        if (next >= 0 && !seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    return seen;
  };
  let connected = walk(0);
  while (connected.size < nodes.length) {
    let best = null;
    let bestDist = Infinity;
    for (const node of nodes) {
      if (connected.has(node.id)) continue;
      for (const inside of connected) {
        const d = distance(node, nodes[inside]);
        if (d < bestDist) { bestDist = d; best = [node.id, inside]; }
      }
    }
    addLink(best[0], best[1]);
    connected = walk(0);
  }
  // Three long cross-chart links, so a good route is a choice, not a corridor.
  let extra = 0;
  let guard = 0;
  while (extra < 3 && guard < 200) {
    guard += 1;
    const a = Math.floor(random() * nodes.length);
    const b = Math.floor(random() * nodes.length);
    if (a === b || links.has(linkKey(a, b))) continue;
    const d = distance(nodes[a], nodes[b]);
    if (d < 240 || d > 420) continue;
    addLink(a, b);
    extra += 1;
  }

  const signal = {
    id: nodes.length,
    name: SIGNAL_ANCHOR.name,
    sub: SIGNAL_ANCHOR.sub,
    kind: 'signal',
    home: false,
    x: SIGNAL_ANCHOR.x,
    y: SIGNAL_ANCHOR.y,
    radius: 24,
    color: COLORS.found,
    ring: true,
    bands: 0,
    ore: 0,
    fragmentIndex: -1,
    visited: false,
    harvested: false,
    hidden: true,
  };

  return { nodes, signal, links: [...links.values()], seed: 0 };
}

/** Reveal the final coordinate and link it to its two nearest neighbours. */
export function revealSignal(galaxy) {
  const signal = galaxy.signal;
  signal.hidden = false;
  galaxy.nodes.push(signal);
  const nearest = [...galaxy.nodes]
    .filter((n) => n.id !== signal.id)
    .sort((a, b) => distance(signal, a) - distance(signal, b))
    .slice(0, 2);
  nearest.forEach((n) => galaxy.links.push([signal.id, n.id]));
  return signal;
}

/** Node ids directly linked to `id`. */
export function neighbours(galaxy, id) {
  const out = [];
  for (const [a, b] of galaxy.links) {
    if (a === id) out.push(b);
    else if (b === id) out.push(a);
  }
  return out;
}

/** The signal fragment pieces found so far, in order, blanks for the rest. */
export function signalProgress(fragmentsFound) {
  return SIGNAL_PIECES.map((piece, i) => (fragmentsFound.includes(i) ? piece : '··')).join(' ');
}
