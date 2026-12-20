// Aurora Post: Polar Night Run — synthesised sound, no audio files.
// Twin piston engines (two detuned saws through a low-pass), slipstream
// noise that follows airspeed, a soft postal chime for deliveries, ski
// scrape on the ice and a low warning tone when the night runs short.
(function (global) {
  'use strict';

  var ctx = null, master = null, engineOsc = [], engineGain = null;
  var windGain = null, windFilter = null, muted = false, started = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);

    // Engines: two saws a few hertz apart beat like real twin props.
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    var engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain.connect(engineFilter);
    engineFilter.connect(master);
    [55, 58.5, 110.5].forEach(function (f, i) {
      var osc = ctx.createOscillator();
      osc.type = i === 2 ? 'triangle' : 'sawtooth';
      osc.frequency.value = f;
      var g = ctx.createGain();
      g.gain.value = i === 2 ? 0.35 : 0.6;
      osc.connect(g); g.connect(engineGain);
      osc.start();
      engineOsc.push({ osc: osc, base: f });
    });

    // Wind / slipstream: looped noise through a band-pass.
    var len = ctx.sampleRate * 2;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;   // soften toward pink
      data[i] = last * 3.2;
    }
    var noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 600;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();
    started = true;
    return true;
  }

  // Called every frame with the plane's state; cheap parameter ramps only.
  function update(plane, phase) {
    if (!ctx || !started) return;
    var t = ctx.currentTime;
    var rpm = phase === 'ready' || phase === 'over'
      ? plane.throttle * 0.25
      : 0.3 + plane.throttle * 0.9 + (plane.boost ? 0.25 : 0);
    engineOsc.forEach(function (e) {
      e.osc.frequency.setTargetAtTime(e.base * (0.7 + rpm * 1.5), t, 0.08);
    });
    engineGain.gain.setTargetAtTime(phase === 'over' ? 0 : 0.028 + rpm * 0.05, t, 0.1);
    var wind = plane.onGround ? plane.speed * 0.0006 : 0.012 + plane.speed * 0.0011;
    if (plane.inStorm) wind += 0.05;
    windGain.gain.setTargetAtTime(phase === 'over' ? 0 : Math.min(wind, 0.11), t, 0.15);
    windFilter.frequency.setTargetAtTime(420 + plane.speed * 11, t, 0.2);
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx) return;
    var t = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx) return;
    var len = Math.floor(ctx.sampleRate * dur);
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq || 900;
    var g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  function cue(name) {
    if (!ctx || muted) return;
    switch (name) {
      case 'drop': tone(880, 0.5, 'sine', 0.05, 320); break;
      case 'delivered':
        tone(784, 0.35, 'sine', 0.12); tone(1175, 0.5, 'sine', 0.12, null, 0.12);
        tone(1568, 0.7, 'triangle', 0.08, null, 0.24);
        break;
      case 'miss': tone(220, 0.45, 'triangle', 0.1, 147); break;
      case 'takeoff': noiseBurst(0.6, 0.05, 1400); break;
      case 'land-soft': noiseBurst(0.35, 0.08, 700); tone(98, 0.3, 'sine', 0.1); break;
      case 'land-hard': noiseBurst(0.55, 0.2, 500); tone(65, 0.6, 'sine', 0.18, 40); break;
      case 'crash': noiseBurst(1.1, 0.32, 380); tone(52, 1.2, 'sawtooth', 0.12, 30); break;
      case 'service': tone(523, 0.25, 'triangle', 0.09); tone(659, 0.35, 'triangle', 0.09, null, 0.14); break;
      case 'warn': tone(440, 0.18, 'square', 0.045); tone(440, 0.18, 'square', 0.045, null, 0.24); break;
      case 'win':
        [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.8, 'triangle', 0.11, null, i * 0.17); });
        break;
      case 'lose': tone(392, 0.9, 'triangle', 0.1, 196); break;
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.8;
    return muted;
  }

  global.AP = global.AP || {};
  global.AP.Audio = {
    ensure: ensure, update: update, cue: cue, toggleMute: toggleMute,
    isMuted: function () { return muted; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
