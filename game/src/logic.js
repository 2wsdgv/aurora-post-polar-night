// Aurora Post: Polar Night Run — flight model and mission rules.
// Pure logic: no DOM, no canvas. The browser loop and the Node tests drive
// the same step() with the same inputs, so a rule proven in a test is the
// rule the pilot feels. Units are metres, seconds and radians; heading 0
// is north (-z), pitch up is positive, roll right is positive.
(function (global) {
  'use strict';
  var W = (global.AP && global.AP.World)
    || (typeof require !== 'undefined' ? require('./world.js') : null);
  var clamp = W.clamp;

  var GEAR_H = 1.7;          // ski bottom to fuselage datum
  var STALL_SPEED = 23;      // m/s, below this the wing gives up
  var ROTATE_SPEED = 27;     // m/s, skis can leave the ice
  var MAX_SPEED = 74;
  var NIGHT_SECONDS = 480;   // the deep polar night window
  var DELIVERY_NIGHT_BONUS = 18;
  var COMBO_WINDOW = 50;     // seconds to chain the next delivery

  function newGame() {
    var home = W.HOME;
    return {
      phase: 'ready',        // ready | flying | over
      result: null,          // {win, reason, grade}
      time: 0,
      plane: {
        x: home.x, y: home.level + GEAR_H, z: home.z + home.len / 2 - 70,
        heading: home.heading, pitch: 0, roll: 0,
        speed: 0, throttle: 0, vy: 0,
        onGround: true, boost: false, stalled: false, inStorm: false
      },
      fuel: 100, hull: 100, night: NIGHT_SECONDS,
      score: 0, combo: 0, bestCombo: 0, comboTimer: 0,
      parcels: 12, drops: 0, delivered: 0,
      stations: W.STATIONS.map(function () { return { done: false }; }),
      falling: [],           // parcels under their little orange chutes
      dropCooldown: 0,
      landings: 0, hardLandings: 0, serviced: false,
      message: '', messageT: 0,
      events: []             // sound / banner cues for the shell
    };
  }

  function targetIndex(state) {
    for (var i = 0; i < state.stations.length; i++) {
      if (!state.stations[i].done) return i;
    }
    return -1;
  }

  function say(state, text) { state.message = text; state.messageT = 4.2; }
  function cue(state, name) { state.events.push(name); }

  // Judge a touchdown before it happens: exported so tests can pin the rules.
  // Returns {outcome: 'smooth'|'firm'|'hard'|'crash', damage}.
  function judgeTouchdown(t) {
    var sink = -t.vy; // positive when descending
    if (t.surface === 'steep' && t.speed > 16) return { outcome: 'crash', damage: 100 };
    if (sink > 9.5 || Math.abs(t.roll) > 0.85 || t.pitch < -0.42) {
      return { outcome: 'crash', damage: 100 };
    }
    var damage = 0;
    if (sink > 4.2) damage += (sink - 4.2) * 9;
    if (Math.abs(t.roll) > 0.38) damage += (Math.abs(t.roll) - 0.38) * 55;
    if (t.speed > 52) damage += (t.speed - 52) * 0.9;
    if (t.surface === 'snow') damage += 3;      // hidden drifts under the skis
    if (t.surface === 'steep') damage += 16;
    if (damage >= 55) return { outcome: 'crash', damage: 100 };
    if (damage >= 16) return { outcome: 'hard', damage: Math.round(damage) };
    if (damage >= 5) return { outcome: 'firm', damage: Math.round(damage) };
    return { outcome: 'smooth', damage: 0 };
  }

  function gradeFor(state) {
    if (!state.result || !state.result.win) return '—';
    var s = state.score + state.hull * 6 + Math.max(0, state.night) * 2;
    if (s >= 8200) return 'S';
    if (s >= 6800) return 'A';
    if (s >= 5400) return 'B';
    if (s >= 4100) return 'C';
    return 'D';
  }

  function finish(state, win, reason) {
    state.phase = 'over';
    state.result = { win: win, reason: reason, grade: '—' };
    state.result.grade = gradeFor(state);
    cue(state, win ? 'win' : 'lose');
  }

  function dropParcel(state) {
    var p = state.plane;
    if (state.phase !== 'flying' || p.onGround) return false;
    if (state.parcels <= 0 || state.dropCooldown > 0) return false;
    state.parcels--;
    state.drops++;
    state.dropCooldown = 0.9;
    var fwd = forward(p);
    state.falling.push({
      x: p.x, y: p.y - 2.2, z: p.z,
      vx: fwd.x * p.speed * 0.94, vy: Math.sin(p.pitch) * p.speed * 0.6 - 1,
      vz: fwd.z * p.speed * 0.94,
      spin: 0, chute: 0
    });
    cue(state, 'drop');
    return true;
  }

  function forward(p) {
    return { x: Math.sin(p.heading), z: -Math.cos(p.heading) };
  }

  // Where would a parcel dropped now land? Same integrator as the real one,
  // run ahead — the bombsight the HUD draws on the snow.
  function predictImpact(state) {
    var p = state.plane;
    if (p.onGround) return null;
    var fwd = forward(p);
    var q = {
      x: p.x, y: p.y - 2.2, z: p.z,
      vx: fwd.x * p.speed * 0.94, vy: Math.sin(p.pitch) * p.speed * 0.6 - 1,
      vz: fwd.z * p.speed * 0.94, chute: 0
    };
    for (var i = 0; i < 600; i++) {
      stepParcel(q, 1 / 30, state.time);
      if (q.y <= W.terrainHeight(q.x, q.z) + 0.4) return q;
    }
    return q;
  }

  function stepParcel(q, dt, time) {
    q.chute = Math.min(1, q.chute + dt * 1.6);
    var drag = 0.25 + q.chute * 1.15;         // chute opens, parcel slows
    q.vx -= q.vx * drag * dt;
    q.vz -= q.vz * drag * dt;
    // A steady polar breeze pushes parcels east; plan the drop upwind.
    q.vx += (2.6 - q.vx) * 0.12 * dt * q.chute;
    q.vy -= 9.8 * dt;
    var terminal = -13 + q.chute * 7.5;       // settles to about -5.5 m/s
    if (q.vy < terminal) q.vy = terminal;
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    q.spin += dt * 2.2;
    return q;
  }

  function parcelLanded(state, q) {
    var best = -1, bestD = 1e9;
    for (var i = 0; i < W.STATIONS.length; i++) {
      if (state.stations[i].done) continue;
      var s = W.STATIONS[i];
      var d = Math.hypot(q.x - s.x, q.z - s.z);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0 && bestD <= W.RING_R) {
      state.stations[best].done = true;
      state.delivered++;
      state.combo++;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.comboTimer = COMBO_WINDOW;
      var closeness = Math.round(420 * (1 - bestD / W.RING_R));
      var lowBonus = q.dropAlt !== undefined && q.dropAlt < 90 ? 160 : 0;
      var gained = 500 + closeness + lowBonus + (state.combo - 1) * 150;
      state.score += gained;
      state.night += DELIVERY_NIGHT_BONUS;
      cue(state, 'delivered');
      if (state.delivered >= W.STATIONS.length) {
        say(state, 'All mail delivered — bring her home to the ice strip!');
      } else {
        say(state, 'Delivered to ' + W.STATIONS[best].name + '  +' + gained
          + (state.combo > 1 ? '  (combo x' + state.combo + ')' : ''));
      }
    } else {
      state.combo = 0;
      state.comboTimer = 0;
      cue(state, 'miss');
      say(state, best >= 0
        ? 'Parcel lost in the snow, ' + Math.round(bestD) + ' m from ' + W.STATIONS[best].name
        : 'Parcel lost in the snow');
    }
  }

  function serviceAtHome(state) {
    // Stopped on the home strip: fuel, repairs and a fresh mail sack.
    var need = state.fuel < 99 || state.hull < 99 || state.parcels < 6;
    state.fuel = 100;
    state.hull = Math.min(100, state.hull + 60);
    state.parcels = Math.max(state.parcels, 8);
    if (need && !state.serviced) {
      say(state, 'Aurora Post crew: fuelled, patched, mail sack topped up');
      cue(state, 'service');
    }
    state.serviced = true;
  }

  function step(state, input, dt) {
    if (state.phase === 'over') return state;
    dt = Math.min(dt, 0.05);
    state.time += dt;
    if (state.messageT > 0) state.messageT -= dt;
    state.dropCooldown = Math.max(0, state.dropCooldown - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    var p = state.plane;

    // Throttle: wheel / keys nudge it, it stays where the pilot leaves it.
    if (input.throttleDelta) p.throttle = clamp(p.throttle + input.throttleDelta, 0, 1);
    if (input.throttleSet !== undefined && input.throttleSet !== null) {
      p.throttle = clamp(input.throttleSet, 0, 1);
    }
    p.boost = !!input.boost && state.fuel > 0 && !p.onGround;
    if (state.phase === 'ready' && p.throttle > 0.25) state.phase = 'flying';

    // Blizzard walls drift slowly; inside one the air fights back.
    var storm = null;
    for (var si = 0; si < W.STORMS.length; si++) {
      var st = W.STORMS[si];
      var sx = st.x + Math.sin(state.time * st.drift) * 260;
      if (Math.hypot(p.x - sx, p.z - st.z) < st.r && p.y < W.terrainHeight(p.x, p.z) + 420) {
        storm = st; break;
      }
    }
    p.inStorm = !!storm && !p.onGround;

    if (p.onGround) stepGround(state, input, dt);
    else stepAir(state, input, dt, storm);

    // Fuel and the night clock only run once the sortie has begun.
    if (state.phase === 'flying') {
      var burn = dt * (0.55 + p.throttle * 1.5 + (p.boost ? 1.6 : 0));
      state.fuel = Math.max(0, state.fuel - burn);
      state.night -= dt;
      if (state.night <= 0 && state.phase !== 'over') {
        finish(state, false, 'The deep polar night closed in — no light left to fly by.');
        return state;
      }
      if (state.fuel <= 0 && p.onGround && p.speed < 1 && !W.onStrip(p.x, p.z, 30)) {
        finish(state, false, 'Out of fuel on the snow, far from the strip. The mail waits for spring.');
        return state;
      }
    }

    // Falling parcels.
    for (var i = state.falling.length - 1; i >= 0; i--) {
      var q = state.falling[i];
      if (q.dropAlt === undefined) q.dropAlt = q.y - W.terrainHeight(q.x, q.z);
      stepParcel(q, dt, state.time);
      if (q.y <= W.terrainHeight(q.x, q.z) + 0.4) {
        state.falling.splice(i, 1);
        parcelLanded(state, q);
      }
    }
    return state;
  }

  function stepGround(state, input, dt) {
    var p = state.plane;
    var surface = W.surfaceAt(p.x, p.z);
    var friction = surface === 'strip' || surface === 'lake' ? 0.055 : 0.16;
    var thrust = state.fuel > 0 ? p.throttle * 13.5 : 0;
    p.speed += (thrust - friction * p.speed - 0.012 * p.speed * Math.abs(p.speed) * 0.1) * dt * 2.2;
    if (p.throttle < 0.05) p.speed -= dt * 6;               // ski brakes
    p.speed = clamp(p.speed, 0, 62);
    // Steering: rudder and differential ski drag, stronger with speed.
    p.heading += input.roll * dt * clamp(p.speed / 26, 0, 1) * 0.55;
    p.roll += ((input.roll * clamp(p.speed / 40, 0, 1) * 0.12) - p.roll) * dt * 4;
    p.pitch += ((input.pitch > 0 && p.speed > 18 ? input.pitch * 0.16 : 0) - p.pitch) * dt * 3;
    var fwd = forward(p);
    p.x += fwd.x * p.speed * dt;
    p.z += fwd.z * p.speed * dt;
    p.y = W.terrainHeight(p.x, p.z) + GEAR_H;
    p.vy = 0;
    p.stalled = false;

    // Rotate: enough speed and a pull on the stick lifts the skis.
    if (p.speed >= ROTATE_SPEED && input.pitch > 0.25) {
      p.onGround = false;
      p.pitch = 0.14;
      p.vy = 2.2;
      state.serviced = false;
      cue(state, 'takeoff');
      say(state, state.delivered >= W.STATIONS.length
        ? 'Airborne — one last landing at home finishes the run'
        : 'Airborne. Next drop: ' + W.STATIONS[targetIndex(state)].name);
      return;
    }
    // Rolling into a mountainside at speed ends the sortie.
    if (surface === 'steep' && p.speed > 20) {
      state.hull = 0;
      finish(state, false, 'The skis dug into the ridge and the nose went over.');
      return;
    }
    if (p.speed < 0.6 && p.throttle < 0.08) {
      p.speed = 0;
      if (W.onStrip(p.x, p.z, 24)) {
        if (state.delivered >= W.STATIONS.length && state.phase === 'flying') {
          state.score += Math.round(state.hull * 4 + Math.max(0, state.night));
          finish(state, true, 'Every parcel delivered and home under the aurora.');
          return;
        }
        if (state.phase === 'flying') serviceAtHome(state);
      }
    }
  }

  function stepAir(state, input, dt, storm) {
    var p = state.plane;
    var groundH = W.terrainHeight(p.x, p.z);
    var agl = p.y - groundH;

    // Bank and pitch answer the stick; both ease back toward level.
    var targetRoll = clamp(input.roll, -1, 1) * 0.95;
    p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.4);
    var pitchRate = clamp(input.pitch, -1, 1) * 0.62;
    p.pitch = clamp(p.pitch + pitchRate * dt - p.pitch * dt * 0.22, -0.62, 0.55);

    p.stalled = p.speed < STALL_SPEED;
    if (p.stalled) p.pitch -= dt * 0.85;                    // nose drops
    if (storm) {
      p.roll += Math.sin(state.time * 7.3) * dt * 0.55;     // white-out buffet
      p.pitch += Math.cos(state.time * 5.9) * dt * 0.22;
      state.hull -= dt * 1.1;                               // ice accretion
      if (state.hull <= 0) {
        state.hull = 0;
        finish(state, false, 'Ice and turbulence tore the airframe apart in the blizzard.');
        return;
      }
    }

    // Coordinated turn from bank; the faster, the wider.
    p.heading += (Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.8 / Math.max(p.speed, 18)) * dt;

    // Speed: throttle sets the cruise, gravity trades height for knots.
    var cruise = 17 + p.throttle * 46 + (p.boost ? 13 : 0);
    if (state.fuel <= 0) cruise = 12;
    p.speed += (cruise - p.speed) * dt * 0.32;
    p.speed -= Math.sin(p.pitch) * 9.8 * dt * 0.85;
    p.speed = clamp(p.speed, 9, MAX_SPEED + (p.boost ? 10 : 0));
    if (p.speed > 82) {                                     // overspeed stress
      state.hull -= dt * 6;
      if (state.hull <= 0) {
        state.hull = 0;
        finish(state, false, 'Overspeed tore a wing panel loose over the snowfield.');
        return;
      }
    }

    var fwd = forward(p);
    var sink = p.stalled ? (STALL_SPEED - p.speed) * 0.55 + 2.5 : 0;
    p.vy = Math.sin(p.pitch) * p.speed - sink;
    p.x += fwd.x * Math.cos(p.pitch) * p.speed * dt;
    p.z += fwd.z * Math.cos(p.pitch) * p.speed * dt;
    p.y += p.vy * dt;

    // Chart edge: a gentle headwind of common sense turns you back.
    var r = Math.hypot(p.x, p.z);
    if (r > W.WORLD_R) {
      var push = (r - W.WORLD_R) / r;
      p.x -= p.x * push; p.z -= p.z * push;
      if (state.messageT <= 0) say(state, 'Nothing but night that way — turn back to the stations');
    }
    p.y = Math.min(p.y, 950);

    // Touchdown.
    groundH = W.terrainHeight(p.x, p.z);
    if (p.y <= groundH + GEAR_H) {
      var verdict = judgeTouchdown({
        vy: p.vy, pitch: p.pitch, roll: p.roll, speed: p.speed,
        surface: W.surfaceAt(p.x, p.z)
      });
      p.y = groundH + GEAR_H;
      if (verdict.outcome === 'crash') {
        state.hull = 0;
        finish(state, false, W.surfaceAt(p.x, p.z) === 'steep'
          ? 'She struck the mountainside and broke up in the snow.'
          : 'A hard arrival on the ice — the airframe folded around the mail.');
        cue(state, 'crash');
        return;
      }
      state.hull -= verdict.damage;
      state.landings++;
      if (verdict.outcome === 'hard') state.hardLandings++;
      p.onGround = true;
      p.pitch = 0;
      p.roll *= 0.3;
      cue(state, verdict.outcome === 'smooth' ? 'land-soft' : 'land-hard');
      if (state.hull <= 0) {
        state.hull = 0;
        finish(state, false, 'The last landing was one too many for the old airframe.');
        return;
      }
      say(state, verdict.outcome === 'smooth'
        ? (W.onStrip(p.x, p.z, 24) ? 'Smooth on the home ice' : 'Smooth ski landing')
        : 'Rough arrival — hull ' + Math.round(state.hull) + '%');
    }
    void agl;
  }

  var Logic = {
    GEAR_H: GEAR_H,
    STALL_SPEED: STALL_SPEED,
    ROTATE_SPEED: ROTATE_SPEED,
    NIGHT_SECONDS: NIGHT_SECONDS,
    newGame: newGame,
    step: step,
    dropParcel: dropParcel,
    predictImpact: predictImpact,
    judgeTouchdown: judgeTouchdown,
    targetIndex: targetIndex,
    gradeFor: gradeFor,
    forward: forward
  };

  global.AP = global.AP || {};
  global.AP.Logic = Logic;
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
})(typeof window !== 'undefined' ? window : globalThis);
