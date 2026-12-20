# Aurora Post: Polar Night Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/2wsdgv/aurora-post-polar-night/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/2wsdgv/aurora-post-polar-night/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

An entry for the [make.fun "Make the best flight game" bounty](https://make.fun/bounty/best-flight-game-20261220-1200).

Polar night over the snowfields, and the aurora is your runway light. You
fly **AP-2**, a teal-and-orange twin-engine ski plane for the Aurora Post,
carrying mail to eight lit stations — Pinewatch Cabin, Lake Sisu Hut, Fox
Hollow, Mirror Tarn Camp, Ridge Relay, Icefall Post, Beacon Nine and
Northlight Hut. Drop each parcel under its little orange chute into the
gold ring, route around the drifting blizzard walls, put the skis down on
lake ice or the home strip to refuel and patch the hull, and land home
before the deep night closes in.

## Play

Open `game/index.html` in a desktop browser — it runs offline, even from
`file://`, with no build step and no network requests. Or serve the folder:

```sh
node serve.ts   # then open http://localhost:8080
```

### Controls

| Input | Action |
| --- | --- |
| Mouse (offset from centre) | bank & pitch — the mouse is your stick |
| `A`/`D` or `←`/`→` | bank and turn |
| `W`/`S` or `↑`/`↓` | climb and dive |
| Mouse wheel, `R`/`F` | throttle |
| `Space` or click | drop a mail parcel |
| `Shift` | boost (in the air) |
| `C` | chase / cockpit camera |
| `P` or `Esc` | pause |
| `M` | mute |
| `Enter` | start / fly again |

## The mail run

- **Eight drops, in chart order.** The next station wears a gold ring, a
  beacon pillar, a compass diamond and an off-screen arrow. A white
  impact predictor on the snow shows where a parcel dropped *now* would
  land — mind the east breeze under the chute. Centred, low drops and
  quick chains (combo window 50 s) score more, and every delivery buys
  back 18 seconds of night.
- **Fuel, hull, night** are your three clocks. Land on the home ice strip
  any time: the crew refuels, repairs and tops up the mail sack. Frozen
  lakes make honest emergency strips; deep snow and mountainsides do not.
- **Blizzard walls** drift across the chart — inside one the air buffets
  the airframe and ice eats the hull, so route around or climb over.
- **Real flight feel:** ski take-off roll and rotation, banked turns,
  stall with nose-drop, overspeed stress, touchdown judgement (sink,
  bank, speed and surface all count), PAPI-style glide lights, a landing
  light, and a ground shadow to judge the flare.
- **Win** by delivering all eight parcels and stopping on the home strip;
  your postal grade runs D to S (Aurora Legend). **Lose** to a crash, a
  blizzard break-up, empty tanks far from home, or deep night.

## How it is built

No libraries, no images, no audio files — a hand-rolled software 3D
pipeline on a 2D canvas, and WebAudio synthesis for the twin engines,
slipstream and postal chimes.

- `game/src/world.js` — the polar night: analytic snowfield heightfield,
  frozen lakes, northern ridge, home ice strip, eight stations, blizzard
  walls, seeded spruce forest, stars and aurora ribbons.
- `game/src/logic.js` — pure flight model and mission rules (take-off,
  stall, parcel ballistics with chute and breeze, touchdown judgement,
  service, win/lose grades), shared with the Node tests.
- `game/src/render.js` — painter-sorted terrain, aurora sky, lit stations
  with beacon pillars, chase plane, cockpit instruments, HUD (compass
  tape, speed/altitude tapes, polar chart minimap, status bars).
- `game/src/audio.js` — synthesised twin piston engines, wind, chimes.
- `game/src/main.js` — keyboard/mouse input, frame loop, screenshot states.
- `main.ts` + `vendor/makefun-game.ts` — the make.fun entry point that
  builds the dossier (`MAKEFUN_OUTPUT_DIR=out node main.ts`).

## Tests

```sh
node tests/logic.test.mjs
```

43 checks: terrain and station sanity, take-off, banked turn, stall,
boost and fuel burn, parcel prediction/delivery/miss, gentle/firm/crash
landings, ridge impact, home service, blizzard damage, win and loss paths.

## License

MIT — see [LICENSE](LICENSE).
