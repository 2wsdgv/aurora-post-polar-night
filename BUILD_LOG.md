# Build log — Aurora Post: Polar Night Run

Human-readable build record. This is NOT a session transcript and must not
be submitted as one; the transcript bundle is made with the kit CLI.

- 2026-12-20 ~20:08 Asia/Shanghai (after the 20:00 opening of
  best-flight-game-20261220-1200, $100 / 50 places / min $1, deadline
  2026-12-21 20:00 Asia/Shanghai): downloaded the official kit from
  https://make.fun/c/best-flight-game-20261220-1200/kit, verified all 24
  files' sha256 and sizes against kit.json (all match), grepped
  vendor/makefun-game.ts — no network or subprocess calls (only a regex
  `.exec`). Read RULES.txt: session must start at/after opening; cockpit
  or chase view over recognisable terrain, aircraft in frame with
  instruments lit, runway or target ring ahead, altitude/speed/heading
  HUD; 3–4 screenshots ≤256 KiB, long side ≤1280; README live badges and
  GitHub About (website on make.fun, topic `makefun`) required;
  vendor/makefun-game.ts unchanged (sha256 dc671875…6129).
- Read the previous round's README/BUILD_LOG/SUBMISSION only for process
  lessons (classic scripts for file://, README badges, screenshots-b64 for
  text-only GitHub pushes, shots.json). No code was copied; this is a new
  game with a new theme, world, mission and code, written from scratch in
  this session: `game/src/world.js` (polar-night heightfield, frozen
  lakes, ridge, ice strip, 8 mail stations, blizzard walls, seeded
  forest), `logic.js` (ski take-off, banked turns, stall, parcel
  ballistics with chute + breeze + impact predictor, touchdown judgement,
  fuel/hull/night clocks, home service, grades D–S), `render.js`
  (software 3D: aurora ribbons, star field, moon, painter-sorted
  snowfield, lit stations with beacon pillars and drop rings, twin-engine
  ski plane, cockpit gauges, HUD with compass tape, speed/altitude tapes
  and polar-chart minimap), `audio.js` (synthesised twin engines, wind,
  chimes), `main.js` (mouse stick, wheel throttle, Space drop, Shift
  boost, chase/cockpit, pause, deterministic `?shot=` states).
- Tests: `node tests/logic.test.mjs` → 43 passed (terrain/stations,
  take-off, turn, stall, boost, fuel, parcel prediction/delivery/miss,
  landing judgement, ridge crash, service, blizzard, win/lose, grades).
- Screenshots rendered headlessly with the locally cached Chromium
  headless shell via CDP (free, no new download) at 1280×800 from the
  game's own `?shot=` states: cover (chase bank toward Pinewatch's gold
  ring under the aurora), cockpit (lit gauges, ice strip ahead), landing
  (final flare over the edge lights), debrief (S grade + stats). Each
  JPEG 58–110 KiB, under the 256 KiB cap. Iterated on night palette
  (snow was daylight-bright), aurora opacity/clipping, cockpit HUD
  overlap and debrief row spacing.
- Smoke test in the same browser: title → Enter → throttle → take-off →
  climb → Space drop (parcel falling) → cockpit toggle → mouse turn →
  pause (clock frozen) → resume, zero page errors.
- README with the competition's three live make.fun badges for
  2wsdgv/aurora-post-polar-night, MIT LICENSE, shots.json, .gitignore
  (out/, transcripts.tar.gz). main.ts header rewritten for this game;
  vendor/makefun-game.ts byte-identical to this round's kit.
- The build agent did not create a GitHub repository, bundle transcripts,
  run the official check, submit, sign or pay anything — those steps
  belong to the coordinating agent after this session ends, so the
  transcript bundle can include the finished build session.
