// Aurora Post: Polar Night Run — pure-logic tests.
// Run: node tests/logic.test.mjs
// Drives the same world.js + logic.js the browser loads (classic scripts
// that also export for Node), so every rule proven here is the shipped rule.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const World = require('../game/src/world.js');
const Logic = require('../game/src/logic.js');

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`);
  }
}
const idle = { roll: 0, pitch: 0, throttleDelta: 0, boost: false };
function fly(state, input, seconds, dt = 1 / 60) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) Logic.step(state, input, dt);
  return state;
}
function airborne(overrides = {}) {
  const s = Logic.newGame();
  s.phase = 'flying';
  Object.assign(s.plane, {
    x: 0, z: 0, y: World.terrainHeight(0, 0) + 220,
    heading: 0, pitch: 0, roll: 0, speed: 50, throttle: 0.7,
    onGround: false,
  }, overrides);
  return s;
}

console.log('world');
check('eight mail stations', World.STATIONS.length === 8);
check('stations sit on finite terrain',
  World.STATIONS.every((s) => Number.isFinite(s.y) && s.y > -50 && s.y < 420));
check('stations are spread across the chart',
  new Set(World.STATIONS.map((s) => Math.round(s.x / 500))).size >= 5);
check('home strip surface is strip', World.surfaceAt(World.HOME.x, World.HOME.z) === 'strip');
check('lake centre surface is lake',
  World.surfaceAt(World.LAKES[0].x, World.LAKES[0].z) === 'lake');
check('lake ice is flat',
  Math.abs(World.terrainHeight(World.LAKES[0].x + 200, World.LAKES[0].z)
    - World.LAKES[0].level) < 2);
check('northern ridge rises high', World.terrainHeight(0, -3900) > 220);
check('forest was scattered', World.TREES.length > 1200, String(World.TREES.length));
check('no trees on the strip',
  World.TREES.every((t) => !World.onStrip(t.x, t.z, 40)));
check('terrain is deterministic',
  World.terrainHeight(123, -456) === World.terrainHeight(123, -456));

console.log('take-off and flight');
{
  const s = Logic.newGame();
  check('starts parked on the home strip',
    s.plane.onGround && World.onStrip(s.plane.x, s.plane.z, 0));
  fly(s, { ...idle, throttleSet: 1 }, 6);
  check('full throttle builds ski speed', s.plane.speed > 24, String(s.plane.speed));
  fly(s, { ...idle, pitch: 1 }, 3);
  check('pulling back at speed lifts the skis', !s.plane.onGround);
  check('sortie clock started', s.phase === 'flying' && s.night < Logic.NIGHT_SECONDS);
}
{
  const s = airborne();
  const h0 = s.plane.heading;
  fly(s, { ...idle, roll: 1 }, 2.5);
  check('banking right turns right', s.plane.heading > h0 + 0.25,
    `${h0} -> ${s.plane.heading}`);
  check('bank is held while input held', s.plane.roll > 0.5);
}
{
  const s = airborne({ speed: 20, throttle: 0.1 });
  fly(s, { ...idle, pitch: 1 }, 1.2);
  check('slow flight stalls', s.plane.stalled || s.plane.pitch < 0.1,
    `pitch=${s.plane.pitch} stalled=${s.plane.stalled}`);
}
{
  const s = airborne({ throttle: 0.4 });
  const fuel0 = s.fuel;
  fly(s, idle, 5);
  check('fuel burns in flight', s.fuel < fuel0 - 2, `${fuel0} -> ${s.fuel}`);
  const boosted = airborne({ throttle: 0.9 });
  fly(boosted, { ...idle, boost: true }, 4);
  check('boost adds speed', boosted.plane.speed > 62, String(boosted.plane.speed));
}

console.log('parcel drops');
{
  const s = airborne();
  const st = World.STATIONS[0];
  s.plane.x = st.x; s.plane.z = st.z + 30;
  s.plane.y = st.y + 60; s.plane.speed = 34; s.plane.heading = 0;
  const predicted = Logic.predictImpact(s);
  check('impact predictor returns a ground point',
    predicted && Math.abs(predicted.y - World.terrainHeight(predicted.x, predicted.z)) < 3);
  check('drop releases a parcel', Logic.dropParcel(s) && s.falling.length === 1);
  check('parcel count decrements', s.parcels === 11 && s.drops === 1);
  fly(s, idle, 14);
  check('parcel under chute lands and is judged', s.falling.length === 0);
  check('a centred low drop delivers', s.delivered === 1 && s.score > 500,
    `delivered=${s.delivered} score=${s.score}`);
  check('delivery buys back night', s.night > Logic.NIGHT_SECONDS - 20);
  check('next target advances', Logic.targetIndex(s) === 1);
}
{
  const s = airborne();
  s.plane.x = 3000; s.plane.z = 2500; // far from every station
  s.plane.y = World.terrainHeight(3000, 2500) + 80;
  Logic.dropParcel(s);
  s.combo = 3;
  fly(s, idle, 16);
  check('a wild drop misses and breaks the combo',
    s.delivered === 0 && s.combo === 0);
}
{
  const s = Logic.newGame();
  check('cannot drop while parked', Logic.dropParcel(s) === false);
  const air = airborne();
  air.parcels = 0;
  check('cannot drop with an empty sack', Logic.dropParcel(air) === false);
}

console.log('landings');
check('gentle arrival is smooth',
  Logic.judgeTouchdown({ vy: -1.5, pitch: 0.05, roll: 0.05, speed: 34, surface: 'strip' })
    .outcome === 'smooth');
check('firm arrival does a little damage', (() => {
  const v = Logic.judgeTouchdown({ vy: -5.2, pitch: 0, roll: 0.1, speed: 40, surface: 'lake' });
  return v.damage > 0 && v.outcome !== 'crash';
})());
check('steep fast arrival crashes',
  Logic.judgeTouchdown({ vy: -12, pitch: -0.2, roll: 0, speed: 60, surface: 'snow' })
    .outcome === 'crash');
check('mountainside at speed crashes',
  Logic.judgeTouchdown({ vy: -1, pitch: 0, roll: 0, speed: 44, surface: 'steep' })
    .outcome === 'crash');
check('wing-down arrival crashes',
  Logic.judgeTouchdown({ vy: -2, pitch: 0, roll: 1.0, speed: 38, surface: 'strip' })
    .outcome === 'crash');
{
  const s = airborne({
    x: World.HOME.x, z: World.HOME.z + 420,
    y: World.HOME.level + 26, speed: 37, throttle: 0.25, pitch: -0.05,
  });
  fly(s, { ...idle, pitch: -0.08 }, 12);
  check('a flown final ends on the skis or rolling home',
    s.plane.onGround || s.phase === 'over',
    `onGround=${s.plane.onGround} phase=${s.phase} y=${s.plane.y}`);
}
{
  const s = airborne({
    x: 0, z: -3600, y: World.terrainHeight(0, -3600) + 6,
    speed: 58, pitch: -0.3, throttle: 0.8,
  });
  fly(s, idle, 4);
  check('flying into the ridge ends the run',
    s.phase === 'over' && !s.result.win);
}

console.log('mission outcomes');
{
  const s = Logic.newGame();
  s.phase = 'flying';
  s.delivered = 8;
  s.stations.forEach((st) => { st.done = true; });
  s.plane.speed = 0; s.plane.throttle = 0;
  fly(s, idle, 0.5);
  check('stopping home with all mail wins',
    s.phase === 'over' && s.result.win, JSON.stringify(s.result));
  check('a win earns a grade', 'SABCD'.includes(s.result.grade));
}
{
  const s = airborne();
  s.night = 0.4;
  fly(s, idle, 1);
  check('deep night ends the run', s.phase === 'over' && !s.result.win);
}
{
  const s = airborne({ x: 2000, z: 2000, y: World.terrainHeight(2000, 2000) + 3, speed: 8 });
  s.plane.onGround = true; s.plane.speed = 0; s.plane.throttle = 0;
  s.fuel = 0;
  fly(s, idle, 0.5);
  check('stranded without fuel loses', s.phase === 'over' && !s.result.win);
}
{
  const s = Logic.newGame();
  s.phase = 'flying';
  s.fuel = 20; s.hull = 55; s.parcels = 1;
  s.plane.speed = 0; s.plane.throttle = 0;
  fly(s, idle, 0.5);
  check('home crew refuels, repairs and restocks',
    s.fuel > 99 && s.hull > 55 && s.parcels >= 8,
    `fuel=${s.fuel} hull=${s.hull} parcels=${s.parcels}`);
}
{
  const s = airborne();
  const storm = World.STORMS[0];
  s.plane.x = storm.x; s.plane.z = storm.z;
  s.plane.y = World.terrainHeight(storm.x, storm.z) + 160;
  const hull0 = s.hull;
  fly(s, idle, 3);
  check('blizzard ice eats the hull', s.hull < hull0, `${hull0} -> ${s.hull}`);
}
check('grade ladder is ordered', (() => {
  const mk = (score) => {
    const s = Logic.newGame();
    s.result = { win: true, reason: '', grade: '—' };
    s.score = score; s.hull = 100; s.night = 200;
    return Logic.gradeFor(s);
  };
  return mk(9000) === 'S' && mk(0) === 'D';
})());

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
