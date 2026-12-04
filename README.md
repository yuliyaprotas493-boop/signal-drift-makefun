# SIGNAL DRIFT （信号漂流）

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/yuliyaprotas493-boop/signal-drift-makefun/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/yuliyaprotas493-boop/signal-drift-makefun/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A turn-based star-chart expedition. A small ship, a seeded chart of fifteen
places, a tank of fuel, and thirty days before the Long Signal goes quiet.

## The game

Five signal fragments are hidden on five far planets. Find them all and the
final coordinate — KESTREL-7 — appears on the far edge of the chart. Reach it
to win.

- **Fuel is the route.** Every jump costs 1 fuel per 90 km, and the price is
  shown before you commit. The tank holds 24.
- **Sunlight is the only refill.** Sit at a star and charge +10 fuel — it
  costs a day, so charging is a decision too.
- **Time is the other budget.** Each jump and each charge takes a day. On day
  30 the Long Signal goes quiet.
- **The log is the puzzle.** Every landing writes one line; the five fragments
  spell the coordinate out as you find them: `KE ST RE L- 7`.
- **Hazards.** Asteroid fields cost 1 hull to cross (you have 3). Running dry
  between worlds strands the ship.

## Controls

Click a planet to select it, then **JUMP** — or double-click to jump at once.
`C` charges at a star, `R` rules, `N` new expedition, arrow keys move the
selection, `Enter` jumps to the selected planet.

## Play it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open `game/index.html` in desktop Chrome. No build step, no network request,
no library: one canvas, eight small modules, zero external resources.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | The page: canvas, status line, module entry |
| `game/src/config.js` | Every tuning number, colour and piece of text |
| `game/src/random.js` | Seeded random (mulberry32) |
| `game/src/galaxy.js` | Chart generation: nodes, links, fragments |
| `game/src/expedition.js` | The rules: jump, charge, harvest, win, lose |
| `game/src/render.js` | Everything drawn on the canvas |
| `game/src/input.js` | Mouse and keyboard, turned into actions |
| `game/src/shots.js` | Staged screenshot scenes (real rules, autopilot) |
| `game/src/main.js` | Boot, frame loop, jump flight, self-test hook |
| `main.ts` | Hands the game in: copies `game/` + `screenshots/`, writes `dossier.json` |
| `playtest.js` | 47 automated checks (`node playtest.js`) |
| `shots.json` | The four screenshots and the scene behind each |

## Screenshots

1. `1-cover.jpg` — title screen: ship, ringed worlds, the whole chart.
2. `2-play.jpg` — mid-expedition: HUD, scan panel with a priced jump, log.
3. `3-find.jpg` — the moment a signal fragment lands.
4. `4-end.jpg` — the win screen, cream, with the assembled coordinate and the log.

Every screenshot is a real render of the game's own code in a browser, staged
with `?shot=start|play|find|end&seed=7` — the autopilot plays the real rules
forward, nothing is drawn by hand.

## Verification

See [VERIFICATION.md](VERIFICATION.md): 47 playtest checks pass, a real
browser playthrough wins an expedition with zero page errors, and two
`main.ts` runs write byte-identical output with a 399,747-byte dossier.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=n77bkpqh&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
