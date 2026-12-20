// Aurora Post: Polar Night Run — the polar night itself.
// A hand-built arctic: rolling snowfields, two frozen lakes with glassy ice,
// a spruce forest belt, a mountain ridge along the north, eight lit mail
// stations and one home ice strip. Everything here is analytic and seeded,
// so the terrain the tests measure is the terrain the pilot flies over.
(function (global) {
  'use strict';

  // Small deterministic PRNG (mulberry32) so scenery is identical every run.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, v) {
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function dist2(ax, az, bx, bz) {
    var dx = ax - bx, dz = az - bz;
    return dx * dx + dz * dz;
  }

  var WORLD_R = 4600; // soft edge of the charted polar night, metres

  // Frozen lakes: flat ellipses of blue ice, good emergency landing ground.
  var LAKES = [
    { name: 'Lake Sisu', x: -1250, z: -1750, rx: 780, rz: 520, level: 14 },
    { name: 'Mirror Tarn', x: 1650, z: 350, rx: 620, rz: 430, level: 10 },
    { name: 'Long Glass', x: 350, z: -3150, rx: 900, rz: 380, level: 18 }
  ];

  // Home: the Aurora Post ice strip, heading north (heading 0 = -z).
  var HOME = { name: 'Aurora Post Strip', x: 0, z: 1500, heading: 0, len: 620, wid: 46, level: 22 };

  // The eight mail stations. Each wants one parcel dropped into its lit ring.
  var STATIONS = [
    { name: 'Pinewatch Cabin', x: -950, z: 250, kind: 'cabin' },
    { name: 'Lake Sisu Hut', x: -1500, z: -1400, kind: 'hut' },
    { name: 'Fox Hollow', x: 750, z: -650, kind: 'cabin' },
    { name: 'Mirror Tarn Camp', x: 1900, z: 150, kind: 'camp' },
    { name: 'Ridge Relay', x: -450, z: -2650, kind: 'relay' },
    { name: 'Icefall Post', x: 1250, z: -2250, kind: 'post' },
    { name: 'Beacon Nine', x: -2150, z: -3050, kind: 'beacon' },
    { name: 'Northlight Hut', x: 550, z: -3550, kind: 'hut' }
  ];
  var RING_R = 95; // drop-ring radius, metres

  // Blizzard walls: slow-moving white-out columns to route around.
  var STORMS = [
    { x: -350, z: -1150, r: 430, drift: 0.012 },
    { x: 950, z: -1550, r: 380, drift: -0.009 },
    { x: -1450, z: -2350, r: 360, drift: 0.007 }
  ];

  // Raw snowfield before lakes / pads / strip are flattened into it.
  function rawHeight(x, z) {
    var h = 26
      + 16 * Math.sin(x * 0.00042 + 1.7) * Math.cos(z * 0.00038 - 0.6)
      + 9 * Math.sin(x * 0.0011 - z * 0.0007)
      + 4.5 * Math.sin(x * 0.0031 + 2.0) * Math.sin(z * 0.0027);
    // Mountain ridge sweeping across the north, plus a western shoulder.
    var ridgeLine = -2750 - 420 * Math.sin(x * 0.00045);
    var ridge = Math.max(0, (ridgeLine - z) / 900);
    h += 330 * Math.pow(Math.min(ridge, 1.6), 1.7)
      * (0.72 + 0.28 * Math.sin(x * 0.0016 + Math.sin(z * 0.0012) * 2.2));
    var west = Math.max(0, (-2350 - x) / 1000);
    h += 190 * Math.pow(Math.min(west, 1.4), 1.8)
      * (0.7 + 0.3 * Math.cos(z * 0.0014 + 1.0));
    var east = Math.max(0, (2650 - Math.abs(z + 400)) / 2600) * Math.max(0, (x - 2400) / 1100);
    h += 130 * Math.pow(Math.min(east, 1.2), 1.6);
    // Gentle bowl so the far chart edge rises into dark hills.
    var r = Math.sqrt(x * x + z * z);
    h += 90 * Math.pow(smoothstep(3600, 5200, r), 2);
    return h;
  }

  function lakeFactor(x, z) {
    // 1 deep inside a lake, 0 outside; also reports which lake.
    var best = 0, which = -1;
    for (var i = 0; i < LAKES.length; i++) {
      var L = LAKES[i];
      var e = Math.sqrt(dist2(x / L.rx, z / L.rz, L.x / L.rx, L.z / L.rz));
      var f = 1 - smoothstep(0.78, 1.04, e);
      if (f > best) { best = f; which = i; }
    }
    return { f: best, lake: which };
  }

  function terrainHeight(x, z) {
    var h = rawHeight(x, z);
    var lf = lakeFactor(x, z);
    if (lf.f > 0) h = lerp(h, LAKES[lf.lake].level, lf.f);
    // Flatten a pad under every station so its buildings sit level.
    for (var i = 0; i < STATIONS.length; i++) {
      var s = STATIONS[i];
      var d = Math.sqrt(dist2(x, z, s.x, s.z));
      if (d < 260) {
        if (s.padH === undefined) s.padH = rawHeight(s.x, s.z);
        h = lerp(s.padH, h, smoothstep(90, 260, d));
      }
    }
    // Flatten the home strip and its apron.
    var along = Math.abs(z - HOME.z), across = Math.abs(x - HOME.x);
    var stripF = (1 - smoothstep(HOME.len / 2, HOME.len / 2 + 190, along))
      * (1 - smoothstep(HOME.wid / 2 + 26, HOME.wid / 2 + 210, across));
    if (stripF > 0) h = lerp(h, HOME.level, stripF);
    return h;
  }

  function surfaceAt(x, z) {
    // What the skis would meet: 'strip' | 'lake' | 'snow' | 'steep'
    if (Math.abs(x - HOME.x) <= HOME.wid / 2 && Math.abs(z - HOME.z) <= HOME.len / 2) return 'strip';
    if (lakeFactor(x, z).f > 0.72) return 'lake';
    var e = 14;
    var slope = Math.abs(terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e)
      + Math.abs(terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
    return slope > 0.55 ? 'steep' : 'snow';
  }

  function onStrip(x, z, pad) {
    pad = pad || 0;
    return Math.abs(x - HOME.x) <= HOME.wid / 2 + pad
      && Math.abs(z - HOME.z) <= HOME.len / 2 + pad;
  }

  // ---- seeded scenery -------------------------------------------------------
  var rand = rng(20261220);
  var TREES = [];
  var ROCKS = [];
  (function scatter() {
    var tries = 0;
    while (TREES.length < 2400 && tries < 30000) {
      tries++;
      var x = (rand() * 2 - 1) * 4200;
      var z = (rand() * 2 - 1) * 4200 - 600;
      var h = terrainHeight(x, z);
      if (h > 150 || lakeFactor(x, z).f > 0.25 || onStrip(x, z, 90)) continue;
      var nearStation = false;
      for (var i = 0; i < STATIONS.length; i++) {
        if (dist2(x, z, STATIONS[i].x, STATIONS[i].z) < 150 * 150) { nearStation = true; break; }
      }
      if (nearStation) continue;
      // Forest belt: denser in the south and along the lake shores.
      var density = 0.25 + 0.75 * smoothstep(-2600, 1400, z);
      if (rand() > density) continue;
      TREES.push({ x: x, z: z, y: h, s: 0.75 + rand() * 0.9, lean: (rand() - 0.5) * 0.08 });
    }
    tries = 0;
    while (ROCKS.length < 420 && tries < 12000) {
      tries++;
      var rx = (rand() * 2 - 1) * 4300;
      var rz = (rand() * 2 - 1) * 4300 - 700;
      var rh = terrainHeight(rx, rz);
      if (lakeFactor(rx, rz).f > 0.4 || onStrip(rx, rz, 60)) continue;
      ROCKS.push({ x: rx, z: rz, y: rh, s: 2 + rand() * 7, a: rand() * Math.PI * 2 });
    }
  })();

  // Stars and aurora ribbons are described once; render.js paints them.
  var STARS = [];
  (function stars() {
    var r = rng(777);
    for (var i = 0; i < 520; i++) {
      STARS.push({
        az: r() * Math.PI * 2,
        el: Math.asin(r() * 0.98),
        mag: 0.35 + r() * 0.65,
        tw: r() * Math.PI * 2
      });
    }
  })();

  var AURORA = [
    { base: 0.62, amp: 0.10, freq: 1.6, phase: 0.0, hue: '64,255,170', width: 0.30, alpha: 0.50 },
    { base: 0.74, amp: 0.13, freq: 1.1, phase: 2.1, hue: '64,220,255', width: 0.24, alpha: 0.34 },
    { base: 0.50, amp: 0.08, freq: 2.3, phase: 4.4, hue: '150,110,255', width: 0.18, alpha: 0.26 }
  ];

  STATIONS.forEach(function (s) { s.y = terrainHeight(s.x, s.z); s.ringR = RING_R; });

  var World = {
    WORLD_R: WORLD_R,
    LAKES: LAKES,
    HOME: HOME,
    STATIONS: STATIONS,
    STORMS: STORMS,
    TREES: TREES,
    ROCKS: ROCKS,
    STARS: STARS,
    AURORA: AURORA,
    RING_R: RING_R,
    rng: rng,
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    terrainHeight: terrainHeight,
    surfaceAt: surfaceAt,
    lakeFactor: lakeFactor,
    onStrip: onStrip
  };

  global.AP = global.AP || {};
  global.AP.World = World;
  if (typeof module !== 'undefined' && module.exports) module.exports = World;
})(typeof window !== 'undefined' ? window : globalThis);
