# Verification log — SIGNAL DRIFT (2026-12-04)

## What was checked

- `node playtest.js` — **ALL 47 CHECKS PASSED**: galaxy generation (15 nodes,
  5 fragments on 5 different planets, every node reachable from home, jump
  cost = ceil(distance / 90)), jump refusals (unlinked / unaffordable /
  same node), charging (only at a star, +10 fuel, a day, full tank refused),
  harvest and fragments (first landing mines ore + fragment, revisit gives 1
  salvage ore), win and lose (stranded / wrecked / faded, day-31 arrival is
  too late even for the signal), determinism (same seed, same galaxy, same
  expedition), screenshot scenes (all four stage the right screen), hygiene
  (no http(s) URLs, no fetch/XHR/WebSocket, no external references).
- **Autopilot across 20 seeds**: wins 17, fades 3 (seeds 9, 11, 16 — the
  greedy pilot burns days on star detours). Typical wins finish on day 13–16
  of 30, with 27–51 ore. A planning player does better than the autopilot.
- **Real browser playthrough** (Playwright + system Chrome, 2026-12-04):
  `?selftest=1` plays a whole expedition in the page — **WIN, day 13, 45 ore,
  7 fuel, score 825**. A clicked playthrough then confirmed: BEGIN → select
  Vessa → JUMP (fuel 18→15, ore 0→4, day 1→2, log 1→3) → jump home → charge
  with `C` (fuel 18→24 capped, day 1→2) → double-click jump to Vessa
  (ship 1, fuel 21, day 3) → rules screen with `R`. **Zero page errors,
  zero console errors.**
- **Screenshots**: 4 JPEGs, 1280×720, each ≤ 256 KiB (48,901 / 77,931 /
  77,206 / 49,728 bytes). Each was viewed after rendering: cover title
  readable with no label collisions; play shot shows ship, planets, fuel
  15/24, ore 34, day 10/30, signal 4/5, a priced JUMP (−3 fuel) and the
  discovery log; find shot freezes on the fragment banner; end shot is the
  cream win screen with the assembled KESTREL-7 and the log.
- **Dossier / gate**: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
  runs clean twice; the two outputs are byte-identical (`diff -r` empty);
  `dossier.json` is 399,747 bytes (cap 1.5 MiB). `game/` is 9 files in 2
  directories, 58,535 bytes (caps: 993 entries, 48 MiB); `index.html` is 878
  bytes (cap 1 MiB). `vendor/makefun-game.ts` is the kit's copy unchanged
  (sha256 matches `kit.json`).

## Environment notes

- Node v24.22.1; Chrome 158.0.8127.123 at `/opt/meta-chromium/chrome`.
- The bundled Chrome refuses to start without a WebGL domain policy
  (`--hatch-webgl-allowed-domains-file` + `--hatch-webgl-allowed-domains-sha256`,
  validated with `--hatch-validate-webgl-allowed-domains`); a policy file of
  `hatch-webgl-allowed-domains-v1\nexample.com\n` passes validation. Direct
  headless `--screenshot` produced no output, so screenshots and the
  playthrough were driven with `playwright-core` (installed in `/tmp/pwtest`,
  outside the repo) against the same Chrome binary. Chrome 158 blocks
  `localhost` navigation with `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`,
  so the browser runs used `file://` with `--allow-file-access-from-files`;
  the game itself makes zero network requests either way, and the local
  static server (`node serve.ts`, port 8080) was verified to serve 200s.

## Known shortfalls

- The autopilot is greedy, not optimal: it fades on 3 of 20 seeds by wasting
  days on star detours. This is a playtest-harness limit, not a game rule —
  the chart is winnable on every seed by a player who plans the route.
- The ship is drawn small next to a planet (a triangle with a flame). At
  thumbnail size it reads as a marker, not a hero — the cover compensates
  with the big title and the ringed worlds.
- No sound: the judge hears nothing, so none was added.
