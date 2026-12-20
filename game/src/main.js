// Aurora Post: Polar Night Run — shell: input, frame loop, screen flow and
// the deterministic ?shot= states the screenshots are taken from.
// Keyboard and mouse both fly the aeroplane: the mouse is the stick, the
// wheel is the throttle, Space drops the mail, Shift boosts.
(function () {
  'use strict';
  var W = window.AP.World;
  var Logic = window.AP.Logic;
  var Render = window.AP.Render;
  var Sound = window.AP.Audio;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var state = Logic.newGame();
  var screen = 'title';            // title | flying | over (mirrors state)
  var camera = 'chase';            // chase | cockpit
  var paused = false;
  var keys = {};
  var mouse = { x: 0.5, y: 0.5, active: false };
  var wheelThrottle = 0;
  var lastTs = 0;
  var simT = 0;
  var warnCooldown = 0;

  var params = new URLSearchParams(window.location.search);
  var shotName = params.get('shot');

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  function startRun() {
    state = Logic.newGame();
    screen = 'flying';
    camera = 'chase';
    paused = false;
    Sound.ensure();
  }

  window.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    keys[k] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) >= 0) {
      ev.preventDefault();
    }
    if (shotName) return;
    if (k === 'enter') {
      if (screen === 'title' || state.phase === 'over') startRun();
    } else if (k === 'c' && screen === 'flying') {
      camera = camera === 'chase' ? 'cockpit' : 'chase';
    } else if ((k === 'p' || k === 'escape') && screen === 'flying'
      && state.phase !== 'over') {
      paused = !paused;
    } else if (k === 'm') {
      Sound.ensure();
      Sound.toggleMute();
    } else if (k === ' ' && screen === 'flying' && !paused) {
      Sound.ensure();
      Logic.dropParcel(state);
    }
  });
  window.addEventListener('keyup', function (ev) {
    keys[ev.key.toLowerCase()] = false;
  });
  window.addEventListener('mousemove', function (ev) {
    mouse.x = ev.clientX / window.innerWidth;
    mouse.y = ev.clientY / window.innerHeight;
    mouse.active = true;
  });
  window.addEventListener('mousedown', function () {
    Sound.ensure();
    if (shotName) return;
    if (screen === 'title' || state.phase === 'over') startRun();
    else if (!paused) Logic.dropParcel(state);
  });
  window.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    wheelThrottle += ev.deltaY < 0 ? 0.07 : -0.07;
  }, { passive: false });

  function readInput(dt) {
    var roll = 0, pitch = 0;
    if (keys['a'] || keys['arrowleft']) roll -= 1;
    if (keys['d'] || keys['arrowright']) roll += 1;
    if (keys['w'] || keys['arrowup']) pitch += 1;
    if (keys['s'] || keys['arrowdown']) pitch -= 1;
    // Mouse stick: offset from centre, with a calm dead zone in the middle.
    if (mouse.active && roll === 0 && pitch === 0) {
      var mx = (mouse.x - 0.5) * 2;
      var my = (0.5 - mouse.y) * 2;
      roll = Math.abs(mx) < 0.09 ? 0 : (mx - Math.sign(mx) * 0.09) * 1.35;
      pitch = Math.abs(my) < 0.09 ? 0 : (my - Math.sign(my) * 0.09) * 1.25;
    }
    var throttleDelta = wheelThrottle;
    wheelThrottle = 0;
    if (keys['r']) throttleDelta += dt * 0.55;
    if (keys['f']) throttleDelta -= dt * 0.55;
    if (keys['shift'] && state.plane.onGround) throttleDelta += dt * 0.5;
    if (keys['control']) throttleDelta -= dt * 0.5;
    return {
      roll: Math.max(-1, Math.min(1, roll)),
      pitch: Math.max(-1, Math.min(1, pitch)),
      throttleDelta: throttleDelta,
      boost: !!keys['shift'] && !state.plane.onGround
    };
  }

  // ---- deterministic screenshot states --------------------------------------
  // Each pose is a real game state rendered by the real renderer: the cover
  // banks toward Pinewatch's lit ring, the cockpit flies final for the ice
  // strip, the landing shot flares over the edge lights, the debrief shows
  // a finished mail run. Nothing is composited or retouched.
  function setupShot(name) {
    state = Logic.newGame();
    screen = 'flying';
    var p = state.plane;
    if (name === 'cover') {
      var s = W.STATIONS[0]; // Pinewatch Cabin
      p.x = s.x + 520; p.z = s.z + 640;
      p.y = W.terrainHeight(p.x, p.z) + 118;
      p.heading = Math.atan2(s.x - p.x, -(s.z - p.z)) - 0.17;
      p.pitch = -0.03; p.roll = -0.34;
      p.speed = 52; p.throttle = 0.78; p.onGround = false;
      state.phase = 'flying';
      state.score = 1450; state.delivered = 0;
      state.message = 'Drop the mail into the gold ring';
      state.messageT = 4;
      camera = 'chase';
      simT = 14.2;
    } else if (name === 'cockpit') {
      p.x = W.HOME.x + 22; p.z = W.HOME.z + 760;
      p.y = W.HOME.level + 86;
      p.heading = 0.015; p.pitch = -0.055; p.roll = 0.05;
      p.speed = 41; p.throttle = 0.42; p.onGround = false;
      state.phase = 'flying';
      state.delivered = 8;
      state.stations.forEach(function (st) { st.done = true; });
      state.score = 6240; state.fuel = 46; state.hull = 88;
      state.night = 214;
      state.message = 'All mail delivered — bring her home';
      state.messageT = 4;
      camera = 'cockpit';
      simT = 22.6;
    } else if (name === 'landing') {
      p.x = W.HOME.x - 14; p.z = W.HOME.z + 560;
      p.y = W.HOME.level + 52;
      p.heading = -0.02; p.pitch = 0.045; p.roll = -0.07;
      p.speed = 36; p.throttle = 0.3; p.onGround = false;
      state.phase = 'flying';
      state.delivered = 5;
      state.stations.forEach(function (st, i) { st.done = i < 5; });
      state.score = 3980; state.fuel = 31; state.hull = 92;
      state.message = 'Final for the ice strip — flare gently';
      state.messageT = 4;
      camera = 'chase';
      simT = 31.4;
    } else if (name === 'debrief') {
      p.x = W.HOME.x; p.z = W.HOME.z + 40;
      p.y = W.HOME.level + Logic.GEAR_H;
      p.heading = 0; p.speed = 0; p.throttle = 0; p.onGround = true;
      state.phase = 'over';
      state.delivered = 8;
      state.stations.forEach(function (st) { st.done = true; });
      state.score = 7180; state.bestCombo = 4; state.combo = 4;
      state.drops = 9; state.parcels = 3;
      state.landings = 2; state.hull = 91; state.fuel = 38;
      state.night = 186;
      state.result = {
        win: true,
        reason: 'Every parcel delivered and home under the aurora.',
        grade: 'S'
      };
      camera = 'chase';
      simT = 40.8;
    } else {
      screen = 'title';
      simT = 6.0;
    }
    state.time = simT;
  }

  if (shotName) setupShot(shotName);

  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    var input = { roll: 0, pitch: 0, throttleDelta: 0, boost: false };

    if (shotName) {
      // Frozen pose, living sky: aurora and beacon pulse, physics holds.
      simT += dt * 0.35;
    } else if (screen === 'title') {
      simT += dt;
    } else if (!paused && state.phase !== 'over') {
      input = readInput(dt);
      simT += dt;
      Logic.step(state, input, dt);
      state.events.forEach(function (name) { Sound.cue(name); });
      state.events.length = 0;
      warnCooldown -= dt;
      var p = state.plane;
      if (warnCooldown <= 0 && state.phase === 'flying'
        && ((p.stalled && !p.onGround) || state.fuel < 14)) {
        Sound.cue('warn');
        warnCooldown = 2.4;
      }
      Sound.update(state.plane, state.phase);
    } else {
      input = readInput(0);
      Sound.update(state.plane, 'over');
    }

    var view = {
      camera: screen === 'title' ? 'title' : camera,
      t: simT,
      paused: paused,
      input: input,
      predict: screen === 'flying' && !state.plane.onGround
        ? Logic.predictImpact(state) : null,
      chaseDist: shotName === 'landing' ? 31 : shotName === 'cover' ? 29 : undefined,
      chaseHeight: shotName === 'landing' ? 5.5 : shotName === 'cover' ? 5 : undefined
    };
    Render.draw(ctx, canvas.width, canvas.height, state, view);
    if (shotName) window.__shotReady = true;
  }
  requestAnimationFrame(frame);

  // Small handle for smoke tests and curious pilots in the console.
  window.AuroraPost = {
    state: function () { return state; },
    screen: function () { return screen; },
    camera: function () { return camera; },
    start: startRun
  };
})();
