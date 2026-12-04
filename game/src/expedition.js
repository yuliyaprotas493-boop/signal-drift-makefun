// SIGNAL DRIFT — the rules, with no drawing and no browser in them. An
// expedition is a ship, a fuel tank, a hull, a day count and a log. Every
// action is one decision: a jump spends fuel and a day, a charge at a star
// spends a day to buy fuel back, and every landing writes one line in the log.
// The game is won at the final coordinate, lost stranded, wrecked, or faded.

import { CHARGE, DAY_LIMIT, FRAGMENT_TOTAL, FUEL, HULL_MAX, SCORE, SIGNAL_PIECES } from './config.js';
import { createRandom } from './random.js';
import { distance, generateGalaxy, jumpCost, neighbours, revealSignal, signalProgress } from './galaxy.js';

export const STATUS_PLAYING = 'playing';
export const STATUS_WON = 'won';
export const STATUS_LOST = 'lost';

function addLog(state, text) {
  state.log.push({ day: state.day, text });
  if (state.log.length > 40) state.log.shift();
}

export function createExpedition(seed) {
  const random = createRandom(seed);
  const galaxy = generateGalaxy(random);
  galaxy.seed = seed;
  const state = {
    seed,
    shipNode: 0,
    selected: 1,
    fuel: FUEL.start,
    ore: 0,
    hull: HULL_MAX,
    day: 1,
    fragments: [],
    log: [],
    status: STATUS_PLAYING,
    loseReason: '',
    banner: null,
    score: 0,
  };
  galaxy.nodes[0].visited = true;
  addLog(state, 'Day 1 — Left Ember with a half-full tank. Five signal pieces are out there; the chart says KESTREL-7.');
  return { galaxy, state };
}

export function nodeById(exp, id) {
  return exp.galaxy.nodes.find((n) => n.id === id) ?? null;
}

export function currentNode(exp) {
  return nodeById(exp, exp.state.shipNode);
}

/** Can the ship jump from where it is to `id`, and what stops it if not. */
export function jumpCheck(exp, id) {
  const state = exp.state;
  if (state.status !== STATUS_PLAYING) return { ok: false, reason: 'the expedition is over' };
  const from = currentNode(exp);
  const to = nodeById(exp, id);
  if (!to || to.hidden) return { ok: false, reason: 'no such place on the chart' };
  if (id === state.shipNode) return { ok: false, reason: 'already here' };
  if (!neighbours(exp.galaxy, state.shipNode).includes(id)) return { ok: false, reason: 'no route — too far to jump' };
  const cost = jumpCost(from, to);
  if (state.fuel < cost) return { ok: false, reason: `needs ${cost} fuel — only ${state.fuel} left` };
  return { ok: true, cost };
}

/** Jump to the selected node. Arrival surveys the place: ore, fragments, risk. */
export function jump(exp, id) {
  const check = jumpCheck(exp, id);
  const state = exp.state;
  if (!check.ok) return check;
  const from = currentNode(exp);
  const to = nodeById(exp, id);
  state.fuel -= check.cost;
  state.day += 1;
  state.shipNode = id;
  state.selected = id;
  state.banner = null;
  // The signal goes quiet after day 30: a jump that lands on day 31 is too
  // late even for the final coordinate, so the fade is checked before arrival.
  if (state.day > DAY_LIMIT) {
    addLog(state, `Day ${state.day} — Jumped ${from.name} → ${to.name} (−${check.cost} fuel).`);
    lose(exp, 'faded', `Day ${state.day} — the Long Signal went quiet. The coordinate faded before it was reached.`);
    return { ok: true, cost: check.cost };
  }
  addLog(state, `Day ${state.day} — Jumped ${from.name} → ${to.name} (−${check.cost} fuel).`);
  arrive(exp, to);
  if (state.status === STATUS_PLAYING) checkStranded(exp);
  return { ok: true, cost: check.cost };
}

function arrive(exp, node) {
  const state = exp.state;
  if (node.kind === 'star') {
    if (!node.visited) addLog(state, `${node.name} — a star. Sun-sails can drink here: press C to charge (+${CHARGE.fuel} fuel, 1 day).`);
    node.visited = true;
    return;
  }
  if (node.kind === 'field') {
    if (!node.harvested) {
      node.harvested = true;
      node.visited = true;
      state.hull -= 1;
      state.ore += node.ore;
      addLog(state, `${node.name} — scraped ${node.ore} ore out of the rocks, hull took a hit (−1 hull).`);
      if (state.hull <= 0) return lose(exp, 'wrecked', 'The hull gave out in the Shatter field.');
    } else {
      state.ore += 1;
      addLog(state, `${node.name} — picked up 1 ore from the charted lane.`);
    }
    return;
  }
  if (node.kind === 'derelict') {
    if (!node.harvested) {
      node.harvested = true;
      node.visited = true;
      state.ore += node.ore;
      addLog(state, `${node.name} — pried ${node.ore} ore from the quiet decks. Nobody home.`);
    } else {
      state.ore += 1;
      addLog(state, `${node.name} — 1 ore from the stores.`);
    }
    return;
  }
  if (node.kind === 'signal') {
    node.visited = true;
    return win(exp);
  }
  // Planets: first landing harvests ore and maybe a signal fragment.
  if (!node.harvested) {
    node.harvested = true;
    node.visited = true;
    state.ore += node.ore;
    let line = `${node.name} — landed, mined ${node.ore} ore.`;
    if (node.fragmentIndex >= 0 && !state.fragments.includes(node.fragmentIndex)) {
      state.fragments.push(node.fragmentIndex);
      const piece = SIGNAL_PIECES[node.fragmentIndex];
      line += ` Signal fragment ${state.fragments.length}/${FRAGMENT_TOTAL}: “${piece}”.`;
      state.banner = { title: `SIGNAL FRAGMENT ${state.fragments.length}/${FRAGMENT_TOTAL}`, sub: `“${piece}” — ${signalProgress(state.fragments)}` };
      addLog(state, line);
      if (state.fragments.length === FRAGMENT_TOTAL) {
        const signal = revealSignal(exp.galaxy);
        addLog(state, `All five pieces: ${signalProgress(state.fragments)}. The coordinate is ${signal.name} — KESTREL-7, on the far edge of the chart.`);
        state.banner = { title: 'COORDINATE COMPLETE', sub: 'KESTREL-7 — jump to The Long Signal' };
      }
      return;
    }
    addLog(state, line);
    return;
  }
  node.visited = true;
  state.ore += 1;
  addLog(state, `${node.name} — already surveyed, picked up 1 ore.`);
}

/** Sit in a star's light: fuel back, a day gone. Only at a star. */
export function charge(exp) {
  const state = exp.state;
  if (state.status !== STATUS_PLAYING) return { ok: false, reason: 'the expedition is over' };
  const node = currentNode(exp);
  if (node.kind !== 'star') return { ok: false, reason: 'sun-sails only drink at a star' };
  if (state.fuel >= FUEL.max) return { ok: false, reason: 'tank already full' };
  state.fuel = Math.min(FUEL.max, state.fuel + CHARGE.fuel);
  state.day += 1;
  state.banner = null;
  addLog(state, `Day ${state.day} — Charged at ${node.name} (+${CHARGE.fuel} fuel, tank ${state.fuel}/${FUEL.max}).`);
  checkStranded(exp);
  return { ok: true };
}

function checkStranded(exp) {
  const state = exp.state;
  if (state.status !== STATUS_PLAYING) return;
  if (state.day > DAY_LIMIT) return lose(exp, 'faded', `Day ${state.day} — the Long Signal went quiet. The coordinate faded before it was reached.`);
  const here = currentNode(exp);
  const cheapest = neighbours(exp.galaxy, state.shipNode)
    .map((id) => jumpCost(here, nodeById(exp, id)))
    .reduce((min, cost) => Math.min(min, cost), Infinity);
  if (state.fuel < cheapest && here.kind !== 'star') {
    lose(exp, 'stranded', `Out of fuel at ${here.name}, no star in reach. The drift ends here.`);
  }
}

function win(exp) {
  const state = exp.state;
  state.status = STATUS_WON;
  state.score = state.ore * SCORE.perOre + state.fuel * SCORE.perFuel + Math.max(0, DAY_LIMIT - state.day) * SCORE.perDaySaved;
  addLog(state, `Day ${state.day} — KESTREL-7. The Long Signal answers. Expedition complete: ${state.ore} ore, ${state.fuel} fuel left, ${state.day} days.`);
}

function lose(exp, reason, text) {
  const state = exp.state;
  state.status = STATUS_LOST;
  state.loseReason = reason;
  state.score = state.ore * SCORE.perOre;
  addLog(state, text);
}

/**
 * Cheapest routes (by fuel, not by jumps) from `fromId`, Dijkstra over the
 * chart. Returns the cost to every node and the previous hop on its best route.
 */
function cheapestRoutes(exp, fromId) {
  const cost = new Map([[fromId, 0]]);
  const prev = new Map([[fromId, -1]]);
  const done = new Set();
  for (;;) {
    let current = -1;
    let best = Infinity;
    for (const [id, c] of cost) {
      if (!done.has(id) && c < best) { best = c; current = id; }
    }
    if (current === -1) break;
    done.add(current);
    for (const next of neighbours(exp.galaxy, current)) {
      const node = nodeById(exp, next);
      if (!node || node.hidden) continue;
      const nextCost = best + jumpCost(nodeById(exp, current), node);
      if (!cost.has(next) || nextCost < cost.get(next)) {
        cost.set(next, nextCost);
        prev.set(next, current);
      }
    }
  }
  return { cost, prev };
}

/** The route from `fromId` to `toId` on the cheapest-fuel paths, as node ids. */
function cheapestPath(exp, fromId, toId) {
  const { cost, prev } = cheapestRoutes(exp, fromId);
  if (!cost.has(toId)) return null;
  const path = [toId];
  let at = toId;
  while (prev.get(at) !== -1) { at = prev.get(at); path.unshift(at); }
  return path;
}

/** The nearest node matching `wanted`, by fuel then by distance, with its route. */
function nearestByRoute(exp, fromId, wanted) {
  const { cost } = cheapestRoutes(exp, fromId);
  let best = null;
  let bestCost = Infinity;
  let bestDist = Infinity;
  for (const node of exp.galaxy.nodes) {
    if (node.hidden || !wanted(node)) continue;
    if (!cost.has(node.id)) continue;
    const d = distance(nodeById(exp, fromId), node);
    if (cost.get(node.id) < bestCost || (cost.get(node.id) === bestCost && d < bestDist)) {
      bestCost = cost.get(node.id);
      bestDist = d;
      best = { node, path: cheapestPath(exp, fromId, node.id), cost: bestCost };
    }
  }
  return best;
}

/** Cheapest fuel from `nodeId` to any star: the reserve a ship must keep. */
function fuelToStar(exp, nodeId) {
  const { cost } = cheapestRoutes(exp, nodeId);
  let best = Infinity;
  for (const node of exp.galaxy.nodes) {
    if (node.kind === 'star' && cost.has(node.id)) best = Math.min(best, cost.get(node.id));
  }
  return best;
}

/** The next sensible move, for the autopilot behind screenshots and playtests. */
export function planNext(exp) {
  const state = exp.state;
  if (state.status !== STATUS_PLAYING) return null;
  const here = currentNode(exp);

  // At a star with room in the tank: drink. A half-empty tank is a dead ship.
  if (here.kind === 'star' && state.fuel <= FUEL.max - CHARGE.fuel) return { action: 'charge' };

  // Where to go: the signal once it is charted, else the nearest fragment
  // planet, else the nearest place never visited.
  let goal = null;
  if (state.fragments.length === FRAGMENT_TOTAL) {
    goal = nearestByRoute(exp, state.shipNode, (n) => n.kind === 'signal');
  }
  if (!goal) {
    goal = nearestByRoute(exp, state.shipNode, (n) => n.kind === 'planet' && n.fragmentIndex >= 0 && !state.fragments.includes(n.fragmentIndex));
  }
  if (!goal) {
    goal = nearestByRoute(exp, state.shipNode, (n) => !n.visited && n.kind !== 'signal');
  }
  if (!goal) return null;

  const hop = goal.path[1];
  const hopCost = jumpCost(here, nodeById(exp, hop));
  // Keep the reserve: after this hop, the ship must still reach a star —
  // unless the hop lands on the signal itself and ends the expedition.
  const endsGame = goal.node.kind === 'signal' && hop === goal.node.id;
  const reserve = endsGame || nodeById(exp, hop).kind === 'star' ? 0 : fuelToStar(exp, hop);
  if (state.fuel - hopCost < reserve) {
    // Detour to the nearest star first.
    const star = nearestByRoute(exp, state.shipNode, (n) => n.kind === 'star');
    if (star && star.path.length > 1) {
      const starHop = star.path[1];
      if (state.fuel >= jumpCost(here, nodeById(exp, starHop))) return { action: 'jump', id: starHop };
    }
    if (here.kind === 'star') return { action: 'charge' };
    // This hop is unaffordable and no star is in reach: take any affordable
    // hop that gets nearer to a star, or admit the route is dead.
    const options = neighbours(exp.galaxy, state.shipNode)
      .map((id) => ({ id, cost: jumpCost(here, nodeById(exp, id)), starFuel: fuelToStar(exp, id) }))
      .filter((o) => state.fuel >= o.cost)
      .sort((a, b) => a.starFuel - b.starFuel || a.cost - b.cost);
    if (options.length > 0 && options[0].starFuel < fuelToStar(exp, state.shipNode)) return { action: 'jump', id: options[0].id };
    return null;
  }
  if (state.fuel >= hopCost) return { action: 'jump', id: hop };
  return null;
}

/** Run the autopilot until it stops or `maxSteps` actions pass. Returns the log of what it did. */
export function autoplay(exp, maxSteps) {
  const moves = [];
  for (let step = 0; step < maxSteps; step += 1) {
    const next = planNext(exp);
    if (!next) break;
    if (next.action === 'charge') {
      const result = charge(exp);
      moves.push({ action: 'charge', ok: result.ok });
    } else {
      const result = jump(exp, next.id);
      moves.push({ action: 'jump', id: next.id, ok: result.ok, cost: result.cost });
    }
    if (exp.state.status !== STATUS_PLAYING) break;
  }
  return moves;
}
