// SIGNAL DRIFT — every tuning number, colour and piece of text in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// Deep space, one warm accent. UI colours mean things only:
// amber = fuel, red = danger, green = found, grey = unexplored.
export const COLORS = {
  space: '#120b1c',
  spaceDeep: '#0b0614',
  accent: '#eb6347',
  accentSoft: '#ffa873',
  ink: '#f5f1fa',
  muted: '#b9b3c9',
  dim: '#8b93a3',
  amber: '#f2c94c',
  danger: '#e5534b',
  found: '#7dd87d',
  panel: 'rgba(16, 10, 28, 0.82)',
  panelEdge: 'rgba(245, 241, 250, 0.22)',
  cream: '#fffdf8',
  creamInk: '#2a2118',
  creamMuted: '#6d6154',
  creamEdge: '#e5dcc8',
};

export const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

// One jump costs 1 fuel per 90px of route, rounded up; the cost is always
// shown before the player commits, so a route is a decision, not a surprise.
export const FUEL = { max: 24, start: 18, pxPerUnit: 90 };

// Sun-sails only drink at a star: +10 fuel, one whole day to sit in the light.
export const CHARGE = { fuel: 10 };

// The Long Signal goes quiet after this many days. Time is the other budget.
export const DAY_LIMIT = 30;
export const HULL_MAX = 3;
export const FRAGMENT_TOTAL = 5;

// The five pieces of the final coordinate, found in order. The log shows the
// coordinate assembling itself: KE ST ·· ·· ·  — exploration is the puzzle.
export const SIGNAL_PIECES = ['KE', 'ST', 'RE', 'L-', '7'];
export const SIGNAL_NAME = 'KESTREL-7';

// Score: ore is worth something, leftover fuel is worth something, and every
// day saved before the signal fades is worth the most.
export const SCORE = { perOre: 10, perFuel: 5, perDaySaved: 20 };

// Layout: three HUD clusters pinned to the edges, nothing else on the playfield.
export const LAYOUT = {
  hudTop: 16,
  hudHeight: 56,
  logHeight: 96,
  panelPad: 14,
};

// Where the best run is kept between visits (this browser only).
export const BEST_KEY = 'signal-drift.best';
