// SIGNAL DRIFT verification: run with `node playtest.js`.
// Simulates real expeditions with the autopilot, checks every rule, and
// reports stats. No network, no DOM needed — expedition.js is pure logic.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHARGE, DAY_LIMIT, FRAGMENT_TOTAL, FUEL, HULL_MAX } from './game/src/config.js';
import { generateGalaxy, jumpCost, neighbours, signalProgress } from './game/src/galaxy.js';
import {
  autoplay, charge, createExpedition, currentNode, jump, jumpCheck, nodeById, planNext,
} from './game/src/expedition.js';
import { stageShot } from './game/src/shots.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let failures = 0;
let passes = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log(`  PASS  ${name}`); }
  else { failures++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ''}`); }
}

// --- 1. Galaxy generation ----------------------------------------------------
console.log('\n[1] Galaxy');
{
  const g = generateGalaxy(() => 0.5);
  check('15 charted nodes plus a hidden signal node', g.nodes.length === 15 && g.signal.hidden === true, `nodes=${g.nodes.length}`);
  const fragments = g.nodes.filter((n) => n.fragmentIndex >= 0);
  check('exactly 5 signal fragments, on 5 different planets',
    fragments.length === FRAGMENT_TOTAL && fragments.every((n) => n.kind === 'planet') &&
    new Set(fragments.map((n) => n.fragmentIndex)).size === FRAGMENT_TOTAL,
    `fragments=${fragments.length}`);
  check('fragment pieces spell the coordinate in order',
    fragments.slice().sort((a, b) => a.fragmentIndex - b.fragmentIndex).map((n) => n.fragmentIndex).join(',') === '0,1,2,3,4');
  // Connectivity: every node reachable from home through links.
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [a, b] of g.links) {
      const next = a === cur ? b : b === cur ? a : -1;
      if (next >= 0 && !seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  check('every node reachable from home', seen.size === g.nodes.length, `reachable=${seen.size}/${g.nodes.length}`);
  check('every link joins two real nodes',
    g.links.every(([a, b]) => a >= 0 && a < g.nodes.length && b >= 0 && b < g.nodes.length));
  check('two stars on the chart', g.nodes.filter((n) => n.kind === 'star').length === 2);
  check('jump cost is ceil(distance / 90), at least 1',
    g.links.every(([a, b]) => jumpCost(g.nodes[a], g.nodes[b]) === Math.max(1, Math.ceil(Math.hypot(g.nodes[a].x - g.nodes[b].x, g.nodes[a].y - g.nodes[b].y) / FUEL.pxPerUnit))));
  check('signal progress blanks the unfound pieces', signalProgress([0, 2]) === 'KE ·· RE ·· ··');
}

// --- 2. Jump rules ----------------------------------------------------------
console.log('\n[2] Jumps');
{
  const exp = createExpedition(7);
  const from = currentNode(exp);
  const firstLink = neighbours(exp.galaxy, 0)[0];
  const target = nodeById(exp, firstLink);
  const cost = jumpCost(from, target);
  const fuelBefore = exp.state.fuel;
  const dayBefore = exp.state.day;
  const result = jump(exp, firstLink);
  check('a linked jump succeeds', result.ok === true && result.cost === cost);
  check('jump spends fuel and a day', exp.state.fuel === fuelBefore - cost && exp.state.day === dayBefore + 1);
  check('ship is at the new node', exp.state.shipNode === firstLink);
  check('jumping to the node you are on is refused', jump(exp, firstLink).ok === false);
  const unlinked = exp.galaxy.nodes.find((n) => n.id !== exp.state.shipNode && !neighbours(exp.galaxy, exp.state.shipNode).includes(n.id));
  check('jumping to an unlinked node is refused', jumpCheck(exp, unlinked.id).ok === false);
  const poor = createExpedition(7);
  poor.state.fuel = 1;
  const far = neighbours(poor.galaxy, 0).map((id) => ({ id, cost: jumpCost(currentNode(poor), nodeById(poor, id)) })).find((c) => c.cost > 1);
  if (far) check('a jump you cannot afford is refused', jumpCheck(poor, far.id).ok === false, `cost=${far.cost} fuel=1`);
  else console.log('  SKIP  no unaffordable neighbour on seed 7');
}

// --- 3. Charge rules --------------------------------------------------------
console.log('\n[3] Charging');
{
  const exp = createExpedition(7);
  check('home is a star, so the tank can drink there', currentNode(exp).kind === 'star');
  exp.state.fuel = 10;
  const before = exp.state.day;
  const result = charge(exp);
  check('charging at a star works', result.ok === true);
  check(`charge adds ${CHARGE.fuel} fuel and a day`, exp.state.fuel === 10 + CHARGE.fuel && exp.state.day === before + 1, `fuel=${exp.state.fuel} day=${exp.state.day}`);
  exp.state.fuel = FUEL.max;
  check('charging a full tank is refused', charge(exp).ok === false);
  // Move off the star: charging anywhere else is refused.
  const planet = neighbours(exp.galaxy, 0).find((id) => nodeById(exp, id).kind === 'planet');
  exp.state.fuel = FUEL.max;
  jump(exp, planet);
  check('charging away from a star is refused', charge(exp).ok === false);
}

// --- 4. Harvest, fragments, hull -------------------------------------------
console.log('\n[4] Harvest and fragments');
{
  const exp = createExpedition(7);
  const fragmentNode = exp.galaxy.nodes.find((n) => n.fragmentIndex === 0);
  // Teleport the ship next door for the test: walk the chart with the autopilot
  // until the fragment is collected, then inspect what happened.
  const moves = autoplay(exp, 60);
  check('autopilot collects the first fragment', exp.state.fragments.includes(0), `moves=${moves.length} fragments=${exp.state.fragments}`);
  const node = nodeById(exp, fragmentNode.id);
  check('fragment planet is marked harvested', node.harvested === true);
  check('ore grew from mining', exp.state.ore > 0, `ore=${exp.state.ore}`);
  const oreBefore = exp.state.ore;
  // Revisit the same planet through the chart: salvage is +1 ore.
  const back = neighbours(exp.galaxy, exp.state.shipNode)[0];
  const backNode = nodeById(exp, back);
  const backWasHarvested = backNode.harvested;
  const backOre = backNode.ore;
  const jumpedAway = jump(exp, back);
  const revisit = jumpedAway.ok ? jump(exp, fragmentNode.id) : { ok: false };
  if (revisit.ok) check('revisiting a surveyed planet gives 1 salvage ore', exp.state.ore === oreBefore + (backWasHarvested ? 1 : backOre) + 1, `ore=${exp.state.ore} before=${oreBefore}`);
  else console.log('  SKIP  fragment planet not one jump back');
}

// --- 5. Win, lose, and the day limit ---------------------------------------
console.log('\n[5] Win and lose');
{
  let wins = 0;
  let losses = 0;
  let totalDays = 0;
  let totalMoves = 0;
  const outcomes = {};
  for (let seed = 1; seed <= 20; seed += 1) {
    const exp = createExpedition(seed);
    const moves = autoplay(exp, 80);
    outcomes[exp.state.status] = (outcomes[exp.state.status] || 0) + 1;
    if (exp.state.status === 'won') { wins++; totalDays += exp.state.day; totalMoves += moves.length; }
    else if (exp.state.status === 'lost') losses++;
  }
  check('autopilot wins on most seeds (20 seeds)', wins >= 15, `won=${wins} lost=${losses} outcomes=${JSON.stringify(outcomes)}`);
  check('wins finish inside the 30-day limit', totalDays / Math.max(1, wins) <= DAY_LIMIT, `avg days=${(totalDays / Math.max(1, wins)).toFixed(1)}`);
  const exp = createExpedition(7);
  autoplay(exp, 80);
  check('a win reveals the signal node and scores', exp.state.status === 'won' && exp.state.score > 0, `status=${exp.state.status} score=${exp.state.score}`);
  check('a win collected all 5 fragments', exp.state.fragments.length === FRAGMENT_TOTAL);
  check('the signal node is on the chart after the win', exp.galaxy.nodes.some((n) => n.kind === 'signal' && !n.hidden));

  // Stranded: spend the last fuel landing somewhere with no star in reach.
  const stranded = createExpedition(7);
  let strandedDone = false;
  for (const [a, b] of stranded.galaxy.links) {
    const cost = jumpCost(stranded.galaxy.nodes[a], stranded.galaxy.nodes[b]);
    if (stranded.galaxy.nodes[b].kind === 'planet' && cost <= FUEL.start) {
      stranded.state.shipNode = a;
      stranded.state.fuel = cost;
      stranded.state.day = 5;
      jump(stranded, b);
      strandedDone = true;
      break;
    }
  }
  check('landing with 0 fuel and no star in reach strands the ship',
    strandedDone && stranded.state.status === 'lost' && stranded.state.loseReason === 'stranded',
    `done=${strandedDone} status=${stranded.state.status} reason=${stranded.state.loseReason}`);

  // Faded: day 30 passes without reaching the coordinate.
  const faded = createExpedition(7);
  faded.state.day = DAY_LIMIT;
  const link = neighbours(faded.galaxy, 0)[0];
  faded.state.fuel = FUEL.max;
  jump(faded, link);
  check('day 31 without the coordinate fades the signal',
    faded.state.status === 'lost' && faded.state.loseReason === 'faded', `status=${faded.state.status}`);

  // Wrecked: hull 1, cross the field.
  const wrecked = createExpedition(7);
  wrecked.state.hull = 1;
  const field = wrecked.galaxy.nodes.find((n) => n.kind === 'field');
  const fieldLink = neighbours(wrecked.galaxy, wrecked.state.shipNode).find((id) => id === field.id)
    ?? (() => { wrecked.state.shipNode = neighbours(wrecked.galaxy, field.id)[0]; return field.id; })();
  wrecked.state.fuel = FUEL.max;
  jump(wrecked, fieldLink);
  check('crossing the field at hull 1 wrecks the ship',
    wrecked.state.status === 'lost' && wrecked.state.loseReason === 'wrecked', `status=${wrecked.state.status} reason=${wrecked.state.loseReason}`);
}

// --- 6. Determinism ---------------------------------------------------------
console.log('\n[6] Determinism');
{
  const a = createExpedition(7);
  const b = createExpedition(7);
  const strip = (exp) => JSON.stringify({ nodes: exp.galaxy.nodes, links: exp.galaxy.links });
  check('same seed gives the same galaxy', strip(a) === strip(b));
  const movesA = autoplay(a, 80);
  const movesB = autoplay(b, 80);
  check('same seed gives the same expedition', JSON.stringify(movesA) === JSON.stringify(movesB) && a.state.status === b.state.status && a.state.score === b.state.score);
}

// --- 7. Screenshot scenes ---------------------------------------------------
console.log('\n[7] Screenshot scenes');
{
  for (const name of ['start', 'play', 'find', 'end']) {
    const staged = stageShot(name, 7);
    const want = name === 'start' ? 'title' : name === 'end' ? (staged.exp.state.status === 'won' ? 'win' : staged.exp.state.status === 'lost' ? 'lose' : 'play') : 'play';
    check(`shot ${name} stages screen ${want}`, staged.screen === want, `got ${staged.screen}`);
  }
  const find = stageShot('find', 7);
  check('shot find freezes on a fresh fragment banner', find.exp.state.fragments.length >= 1 && find.exp.state.banner !== null);
  const end = stageShot('end', 7);
  check('shot end reaches the win screen on seed 7', end.exp.state.status === 'won' && end.screen === 'win');
}

// --- 8. Repo hygiene: zero network, zero outside references ----------------
console.log('\n[8] Hygiene');
{
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(path.join(here, 'game'));
  const text = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  check('no http(s) URLs in game files', !/https?:\/\//.test(text));
  check('no fetch / XHR / WebSocket in game files', !/\bfetch\s*\(|XMLHttpRequest|WebSocket/.test(text));
  check('no external script, image or font references', !/<script[^>]+src="http|<link[^>]+href="http|<img[^>]+src="http/.test(text));
  check('game/index.html is under 1 MiB', fs.statSync(path.join(here, 'game', 'index.html')).size < 1024 * 1024);
  const shots = fs.readdirSync(path.join(here, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  check('3 or 4 screenshots present', shots.length >= 3 && shots.length <= 4, `shots=${shots.length}`);
  for (const shot of shots) {
    const size = fs.statSync(path.join(here, 'screenshots', shot)).size;
    check(`screenshot ${shot} is at most 256 KiB`, size <= 256 * 1024, `${size} bytes`);
  }
}

console.log(`\n${passes} passed, ${failures} failed.`);
process.exitCode = failures === 0 ? 0 : 1;
