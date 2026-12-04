// The screenshot scenes behind ?shot=start|play|find|end. Each one plays the
// real rules forward from a fresh expedition, steered by the same autopilot a
// careful player would follow, so the frame is what a real game looks like
// and the same seed always gives the same frame. No scene is drawn by hand.

import { SCREEN_LOSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { autoplay, charge, createExpedition, jump, nodeById, planNext } from './expedition.js';
import { neighbours } from './galaxy.js';

const PLAY_STEPS = 9;
const END_LIMIT_STEPS = 60;

/** Point the selection at a neighbour worth jumping to, so the scan panel shows a live JUMP with its price. */
function selectNextJump(exp) {
  const links = neighbours(exp.galaxy, exp.state.shipNode);
  const unvisited = links.find((id) => !nodeById(exp, id).visited && nodeById(exp, id).kind !== 'signal');
  exp.state.selected = unvisited ?? links[0] ?? exp.state.shipNode;
}

/**
 * Set the expedition to the named scene and return the screen to draw over it.
 * `staged` carries the banner clock so a discovery banner is caught mid-flash.
 */
export function stageShot(name, seed) {
  const exp = createExpedition(seed);
  if (name !== 'play' && name !== 'find' && name !== 'end') {
    return { exp, screen: SCREEN_TITLE, bannerSince: 0 };
  }
  if (name === 'find') {
    // Play until the first signal fragment lands, then freeze on the banner.
    for (let step = 0; step < END_LIMIT_STEPS; step += 1) {
      const before = exp.state.fragments.length;
      const next = planNext(exp);
      if (!next) break;
      if (next.action === 'charge') {
        charge(exp);
      } else {
        jump(exp, next.id);
      }
      if (exp.state.fragments.length > before) break;
      if (exp.state.status !== 'playing') break;
    }
    selectNextJump(exp);
    return { exp, screen: SCREEN_PLAY, bannerSince: 1.2 };
  }
  const moves = autoplay(exp, name === 'end' ? END_LIMIT_STEPS : PLAY_STEPS);
  if (name === 'end') {
    if (exp.state.status === 'won') return { exp, screen: SCREEN_WIN, bannerSince: 0 };
    if (exp.state.status === 'lost') return { exp, screen: SCREEN_LOSE, bannerSince: 0 };
    return { exp, screen: SCREEN_PLAY, bannerSince: 0 };
  }
  selectNextJump(exp);
  return { exp, screen: SCREEN_PLAY, bannerSince: 0, moves };
}
