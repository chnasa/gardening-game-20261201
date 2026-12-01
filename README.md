# Mossbell Allotments

[![make.fun](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/chnasa/gardening-game-20261201/rank.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/chnasa/gardening-game-20261201/reward.svg)](https://make.fun/c/best-gardening-game-20261201-2200)

A gardening game for the [make.fun best gardening game bounty](https://make.fun/c/best-gardening-game-20261201-2200): run a community garden on a terraced hill through four seasons. Plant 8 crops that pay off on different schedules, water beds whose moisture carries between days, mind the rain, mulch and compost, chase off aphids, finish 12 garden jobs, buy upgrades, and earn medals — or just tend the free garden.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network, no assets: Canvas 2D art drawn in code, WebAudio synth sounds, localStorage saves.

- **Plant** — click a seed (keys 1–8), then a bed. Lettuce is quick (2 days), pumpkin is slow (6 days) and pays best in Autumn.
- **Water** — the can (C) adds moisture; moisture 0–100 carries between days and dries 15/day (8 with mulch). Rain waters for free.
- **Harvest** — click a ripe crop; sell the basket for coins. Each season rewards one crop at 1.5×.
- **Wilting** — a bed left dry for 2 days wilts, and the garden tells you why, with a tip. Clear it with the hoe (H).
- **Jobs** — 12 contracts (J), from "First Sprout" to "Master Gardener", plus upgrades in the Shop (B): a big can, a sprinkler, two more beds, a compost bin.
- **Watch it grow** (T) — replay the season so far as a timelapse.
- **End Day** (E) ends the day cleanly; the game autosaves (S saves, L loads).

## Layout

```
game/
  index.html        page + canvas
  src/
    config.js       crops, seasons, jobs, prices, upgrades, layout
    random.js       seeded PRNG (mulberry32) — the game's only randomness
    world.js        garden simulation: beds, moisture, growth, seasons
    input.js        mouse + keyboard
    render.js       canvas drawing: beds, crops, HUD, overlays
    audio.js        WebAudio synth sounds
    save.js         versioned localStorage save/load
    shots.js        seeded screenshot scenes (?shot= + seed)
    main.js         game loop + day cycle
tests/              node --test (growth, seasons, inventory, wilt)
                    + tests/playtest.mjs (Playwright: real play loop,
                    0 errors, 4 seeded screenshots)
main.ts             hand-in program (Node 22 stdlib only)
```

## Tests

```sh
node --test tests/
node tests/playtest.mjs   # needs playwright-core + a Chromium
```

## License

MIT — see [LICENSE](LICENSE).
