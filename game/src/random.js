// A small seeded random number generator (mulberry32). The same seed gives the
// same galaxy, which is what makes the screenshot scenes repeatable and the
// playtest deterministic.

export function createRandom(seed) {
  let state = (seed | 0) >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one item from an array with the seeded random. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** An integer in [min, max] with the seeded random. */
export function intBetween(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
