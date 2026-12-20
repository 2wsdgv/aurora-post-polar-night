// Aurora Post: Polar Night Run — hand-rolled software 3D on a 2D canvas.
// Painter-sorted snowfield mesh, aurora ribbons over a star field, lit mail
// stations with beacon pillars, a twin-engine ski plane for the chase view
// and a lamplit instrument panel for the cockpit. No images, no libraries.
(function (global) {
  'use strict';
  var W = global.AP.World;
  var clamp = W.clamp, lerp = W.lerp;

  var MOON = { az: 0.62, el: 0.58 };
  var FOG = [16, 34, 58];

  function mix(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }
  function css(c, alpha) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ','
      + (alpha === undefined ? 1 : alpha) + ')';
  }
  function shade(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }

  // ---- camera ---------------------------------------------------------------
  function makeCamera(x, y, z, heading, pitch, roll, width, height) {
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var fwd = [Math.sin(heading) * cp, sp, -Math.cos(heading) * cp];
    var right0 = [Math.cos(heading), 0, Math.sin(heading)];
    var up0 = [
      right0[1] * fwd[2] - right0[2] * fwd[1],
      right0[2] * fwd[0] - right0[0] * fwd[2],
      right0[0] * fwd[1] - right0[1] * fwd[0]
    ];
    var cr = Math.cos(roll), sr = Math.sin(roll);
    var right = [
      right0[0] * cr - up0[0] * sr,
      right0[1] * cr - up0[1] * sr,
      right0[2] * cr - up0[2] * sr
    ];
    var up = [
      right0[0] * sr + up0[0] * cr,
      right0[1] * sr + up0[1] * cr,
      right0[2] * sr + up0[2] * cr
    ];
    return {
      x: x, y: y, z: z, heading: heading, pitch: pitch, roll: roll,
      fwd: fwd, right: right, up: up,
      cx: width / 2, cy: height / 2, f: height * 0.94,
      width: width, height: height
    };
  }

  function project(cam, x, y, z) {
    var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    var cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
    var cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    var cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    var zc = Math.max(cz, 1.2);
    return {
      x: cam.cx + (cx / zc) * cam.f,
      y: cam.cy - (cy / zc) * cam.f,
      z: cz,
      dist: Math.sqrt(dx * dx + dy * dy + dz * dz)
    };
  }

  function poly(ctx, pts, fill) {
    if (pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function line(ctx, a, b, stroke, width) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width || 1;
    ctx.stroke();
  }

  // ---- sky ------------------------------------------------------------------
  function drawSky(ctx, cam, t) {
    var h = cam.height, w = cam.width;
    var horizonY = cam.cy + Math.tan(-cam.pitch) * cam.f * 0.92;
    var g = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
    g.addColorStop(0, '#02040e');
    g.addColorStop(0.45, '#071426');
    g.addColorStop(0.8, '#0d2c46');
    g.addColorStop(1, '#17506b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Stars, projected by azimuth/elevation so they swing with the nose.
    for (var i = 0; i < W.STARS.length; i++) {
      var s = W.STARS[i];
      var dir = [
        Math.sin(s.az) * Math.cos(s.el),
        Math.sin(s.el),
        -Math.cos(s.az) * Math.cos(s.el)
      ];
      var cz = dir[0] * cam.fwd[0] + dir[1] * cam.fwd[1] + dir[2] * cam.fwd[2];
      if (cz < 0.12) continue;
      var cx = dir[0] * cam.right[0] + dir[1] * cam.right[1] + dir[2] * cam.right[2];
      var cy = dir[0] * cam.up[0] + dir[1] * cam.up[1] + dir[2] * cam.up[2];
      var sx = cam.cx + (cx / cz) * cam.f;
      var sy = cam.cy - (cy / cz) * cam.f;
      if (sx < -4 || sx > w + 4 || sy < -4 || sy > horizonY) continue;
      var tw = 0.65 + 0.35 * Math.sin(t * 2.1 + s.tw);
      ctx.fillStyle = 'rgba(220,238,255,' + (0.85 * s.mag * tw).toFixed(3) + ')';
      var r = s.mag > 0.85 ? 1.7 : 1.1;
      ctx.fillRect(sx - r / 2, sy - r / 2, r, r);
    }

    drawAurora(ctx, cam, t, horizonY);
    drawMoon(ctx, cam);
  }

  function drawAurora(ctx, cam, t, horizonY) {
    var w = cam.width, h = cam.height;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Ribbons hang over the northern sky; they parallax with heading.
    var northness = 0.35 + 0.65 * Math.max(0, Math.cos(cam.heading));
    for (var b = 0; b < W.AURORA.length; b++) {
      var band = W.AURORA[b];
      var steps = 56;
      var top = [], bottom = [];
      for (var i = 0; i <= steps; i++) {
        var u = i / steps;
        var x = u * w;
        var wave = Math.sin(u * band.freq * Math.PI * 2 + band.phase
          + cam.heading * 1.7 + t * 0.07)
          + 0.45 * Math.sin(u * band.freq * 5.1 - t * 0.11 + band.phase * 2);
        var yBase = h * (1 - band.base) - h * 0.055 + wave * h * band.amp
          + cam.pitch * h * 0.55;
        var depth = h * band.width * 0.72 * (0.75 + 0.35 * Math.sin(u * 9 + t * 0.23 + b));
        top.push([x, yBase]);
        bottom.push([x, Math.min(yBase + depth, horizonY - 4)]);
      }
      var grad = ctx.createLinearGradient(0, h * (1 - band.base) - 40, 0,
        h * (1 - band.base) + h * band.width + 60);
      var a = band.alpha * northness * 0.58;
      grad.addColorStop(0, 'rgba(' + band.hue + ',0)');
      grad.addColorStop(0.25, 'rgba(' + band.hue + ',' + (a * 0.85).toFixed(3) + ')');
      grad.addColorStop(0.62, 'rgba(' + band.hue + ',' + (a * 0.38).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + band.hue + ',0)');
      ctx.beginPath();
      ctx.moveTo(top[0][0], top[0][1]);
      for (var j = 1; j < top.length; j++) ctx.lineTo(top[j][0], top[j][1]);
      for (var k = bottom.length - 1; k >= 0; k--) ctx.lineTo(bottom[k][0], bottom[k][1]);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      // Vertical rays shimmering inside the curtain.
      ctx.lineWidth = 1.4;
      for (var rIdx = 0; rIdx < top.length; rIdx += 2) {
        var shimmer = 0.5 + 0.5 * Math.sin(rIdx * 1.7 + t * 1.4 + b * 3);
        ctx.strokeStyle = 'rgba(' + band.hue + ',' + (a * 0.55 * shimmer).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(top[rIdx][0], top[rIdx][1] + 6);
        ctx.lineTo(bottom[rIdx][0] + 7, bottom[rIdx][1] - 8);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawMoon(ctx, cam) {
    var dir = [
      Math.sin(MOON.az) * Math.cos(MOON.el),
      Math.sin(MOON.el),
      -Math.cos(MOON.az) * Math.cos(MOON.el)
    ];
    var cz = dir[0] * cam.fwd[0] + dir[1] * cam.fwd[1] + dir[2] * cam.fwd[2];
    if (cz < 0.05) return;
    var cx = dir[0] * cam.right[0] + dir[1] * cam.right[1] + dir[2] * cam.right[2];
    var cy = dir[0] * cam.up[0] + dir[1] * cam.up[1] + dir[2] * cam.up[2];
    var sx = cam.cx + (cx / cz) * cam.f;
    var sy = cam.cy - (cy / cz) * cam.f;
    var glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 120);
    glow.addColorStop(0, 'rgba(210,230,255,0.5)');
    glow.addColorStop(1, 'rgba(210,230,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 120, sy - 120, 240, 240);
    ctx.beginPath();
    ctx.arc(sx, sy, 27, 0, Math.PI * 2);
    ctx.fillStyle = '#e8f1fb';
    ctx.fill();
    ctx.fillStyle = 'rgba(170,190,215,0.55)';
    [[-8, -5, 6], [7, 8, 4.5], [10, -9, 3.4], [-3, 11, 3]].forEach(function (c) {
      ctx.beginPath();
      ctx.arc(sx + c[0], sy + c[1], c[2], 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ---- terrain ----------------------------------------------------------------
  var SNOW = [146, 172, 208];
  var SNOW_SHADOW = [66, 94, 138];
  var ROCK = [52, 66, 90];
  var ICE = [66, 138, 176];
  var FOREST_FLOOR = [60, 92, 110];

  function terrainColor(x, z, h, slope, dist) {
    var lf = W.lakeFactor(x, z);
    var c;
    if (lf.f > 0.55) {
      var streak = 0.5 + 0.5 * Math.sin((x * 0.6 + z) * 0.012);
      c = mix(ICE, [128, 196, 226], streak * 0.45);
    } else if (h > 210) {
      c = mix(ROCK, SNOW, clamp((h - 210) / 190, 0, 1) * 0.85);
    } else if (h < 34 && z > -1900) {
      c = mix(FOREST_FLOOR, SNOW, 0.55 + clamp(h / 90, 0, 0.4));
    } else {
      c = SNOW.slice();
    }
    var lit = clamp(0.98 - slope * 1.15, 0.38, 1.04);
    c = mix(SNOW_SHADOW, shade(c, lit), clamp(0.35 + lit * 0.75, 0, 1));
    if (lf.f > 0.2 && lf.f <= 0.55) c = mix(c, ICE, (lf.f - 0.2) * 1.4);
    var fogT = clamp((dist - 900) / 3300, 0, 0.92);
    return css(mix(c, FOG, fogT));
  }

  function drawTerrain(ctx, cam) {
    var step = 95, cells = 27;
    var ox = Math.round(cam.x / step) * step;
    var oz = Math.round(cam.z / step) * step;
    var quads = [];
    var heights = {};
    function H(gx, gz) {
      var key = gx + ',' + gz;
      if (heights[key] === undefined) heights[key] = W.terrainHeight(gx, gz);
      return heights[key];
    }
    for (var i = -cells; i < cells; i++) {
      for (var j = -cells; j < cells; j++) {
        var x0 = ox + i * step, z0 = oz + j * step;
        var mx = x0 + step / 2, mz = z0 + step / 2;
        var mh = H(mx, mz);
        var c = project(cam, mx, mh, mz);
        if (c.z < -step) continue;
        if (c.x < -420 || c.x > cam.width + 420 || c.y < -420 || c.y > cam.height + 420) continue;
        quads.push({ x0: x0, z0: z0, mx: mx, mz: mz, mh: mh, depth: c.z, dist: c.dist });
      }
    }
    quads.sort(function (a, b) { return b.depth - a.depth; });
    for (var q = 0; q < quads.length; q++) {
      var quad = quads[q];
      var x1 = quad.x0 + step, z1 = quad.z0 + step;
      var corners = [
        [quad.x0, quad.z0], [x1, quad.z0], [x1, z1], [quad.x0, z1]
      ];
      var pts = corners.map(function (cn) {
        return project(cam, cn[0], H(cn[0], cn[1]), cn[1]);
      });
      var slope = Math.abs(H(x1, quad.mz) - H(quad.x0, quad.mz)) / step
        + Math.abs(H(quad.mx, z1) - H(quad.mx, quad.z0)) / step;
      ctx.fillStyle = terrainColor(quad.mx, quad.mz, quad.mh, slope, quad.dist);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var p = 1; p < 4; p++) ctx.lineTo(pts[p].x, pts[p].y);
      ctx.closePath();
      ctx.fill();
      // Hairline stroke hides seams between neighbouring quads.
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // ---- world objects ------------------------------------------------------------
  function boxFaces(ctx, cam, cx, cy, cz, sx, sy, sz, yaw, colors) {
    // Axis-aligned box rotated by yaw; faces painter-sorted locally.
    var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    function corner(dx, dy, dz) {
      return project(cam,
        cx + dx * cosY + dz * sinY,
        cy + dy,
        cz - dx * sinY + dz * cosY);
    }
    var v = [];
    for (var i = 0; i < 8; i++) {
      v.push(corner((i & 1 ? 1 : -1) * sx / 2, (i & 2 ? 1 : -1) * sy / 2,
        (i & 4 ? 1 : -1) * sz / 2));
    }
    var faces = [
      { idx: [0, 1, 3, 2], c: colors[0] },  // south
      { idx: [5, 4, 6, 7], c: colors[0] },  // north
      { idx: [4, 0, 2, 6], c: colors[1] },  // west
      { idx: [1, 5, 7, 3], c: colors[1] },  // east
      { idx: [2, 3, 7, 6], c: colors[2] }   // roof
    ];
    faces.forEach(function (f) {
      f.depth = f.idx.reduce(function (s, i) { return s + v[i].z; }, 0) / 4;
    });
    faces.sort(function (a, b) { return b.depth - a.depth; });
    faces.forEach(function (f) {
      if (f.depth < 1) return;
      poly(ctx, f.idx.map(function (i) { return v[i]; }), f.c);
    });
    return v;
  }

  function glowDot(ctx, p, r, color, alpha) {
    if (p.z < 1) return;
    var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
    g.addColorStop(0, color.replace('A', String(alpha)));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r * 3.2, p.y - r * 3.2, r * 6.4, r * 6.4);
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(r * 0.42, 1.1), 0, Math.PI * 2);
    ctx.fillStyle = color.replace('A', '1');
    ctx.fill();
  }

  function drawRing(ctx, cam, s, isTarget, done, t) {
    var segs = 44, pts = [];
    for (var i = 0; i <= segs; i++) {
      var a = (i / segs) * Math.PI * 2;
      var x = s.x + Math.cos(a) * W.RING_R;
      var z = s.z + Math.sin(a) * W.RING_R;
      pts.push(project(cam, x, W.terrainHeight(x, z) + 1.6, z));
    }
    var pulse = isTarget ? 0.72 + 0.28 * Math.sin(t * 3.4) : 1;
    ctx.beginPath();
    var started = false;
    pts.forEach(function (p) {
      if (p.z < 2) { started = false; return; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = done ? 'rgba(90,255,170,0.5)'
      : isTarget ? 'rgba(255,196,64,' + (0.95 * pulse).toFixed(3) + ')'
        : 'rgba(110,220,255,0.42)';
    ctx.lineWidth = isTarget ? 4 : 2.4;
    ctx.stroke();
    // Corner flags so the ring reads from low altitude too.
    for (var f = 0; f < 4; f++) {
      var fa = f * Math.PI / 2 + Math.PI / 4;
      var fx = s.x + Math.cos(fa) * W.RING_R;
      var fz = s.z + Math.sin(fa) * W.RING_R;
      var fy = W.terrainHeight(fx, fz);
      var base = project(cam, fx, fy, fz);
      var top = project(cam, fx, fy + 11, fz);
      if (base.z > 2) {
        line(ctx, base, top, 'rgba(230,240,250,0.8)', 1.6);
        glowDot(ctx, top, isTarget ? 4.5 : 3,
          isTarget ? 'rgba(255,190,70,A)' : 'rgba(120,225,255,A)', 0.8);
      }
    }
  }

  function drawStation(ctx, cam, s, isTarget, done, t) {
    var yaw = (s.x * 0.37 + s.z * 0.11) % Math.PI;
    // Beacon pillar: the mail pilot's lighthouse in the polar night.
    var topY = s.y + (isTarget ? 300 : 170);
    var base = project(cam, s.x, s.y, s.z);
    var top = project(cam, s.x, topY, s.z);
    if (base.z > 4) {
      var grad = ctx.createLinearGradient(0, top.y, 0, base.y);
      var hue = done ? '90,255,170' : isTarget ? '255,196,64' : '110,220,255';
      grad.addColorStop(0, 'rgba(' + hue + ',0)');
      grad.addColorStop(1, 'rgba(' + hue + ',' + (isTarget ? 0.34 : 0.16) + ')');
      ctx.beginPath();
      var wTop = Math.max(2, 2600 / base.z), wBase = Math.max(5, 9000 / base.z);
      ctx.moveTo(top.x - wTop, top.y);
      ctx.lineTo(top.x + wTop, top.y);
      ctx.lineTo(base.x + wBase, base.y);
      ctx.lineTo(base.x - wBase, base.y);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
    drawRing(ctx, cam, s, isTarget, done, t);

    // Buildings: warm walls, snow roof, lamplit windows, a radio mast.
    var wall = '#5a4030', wallSide = '#46301f', roof = '#dfeaf6';
    boxFaces(ctx, cam, s.x, s.y + 6, s.z, 30, 12, 20, yaw, [wall, wallSide, roof]);
    boxFaces(ctx, cam, s.x + 26, s.y + 4, s.z + 12, 16, 8, 13, yaw + 0.5,
      ['#4c3828', '#3a2a1c', '#cfe0f2']);
    if (s.kind === 'relay' || s.kind === 'beacon') {
      var mastTop = project(cam, s.x - 22, s.y + 58, s.z - 8);
      var mastBase = project(cam, s.x - 22, s.y, s.z - 8);
      line(ctx, mastBase, mastTop, 'rgba(200,215,235,0.75)', 2);
      if (Math.sin(t * 2.6 + s.x) > 0.25) {
        glowDot(ctx, mastTop, 5, 'rgba(255,80,80,A)', 0.9);
      }
    }
    // Windows: four warm squares on the main cabin.
    for (var wi = 0; wi < 4; wi++) {
      var wx = s.x - 11 + wi * 7.4;
      var wp = project(cam, wx, s.y + 6.5, s.z + 10.6);
      if (wp.z > 2 && wp.dist < 2400) {
        var wr = clamp(260 / wp.z, 1.2, 5);
        glowDot(ctx, wp, wr, 'rgba(255,176,84,A)', 0.95);
      }
    }
    glowDot(ctx, project(cam, s.x, s.y + 15, s.z), 6, 'rgba(255,190,100,A)', 0.85);
    if (base.z > 2 && base.dist < 2600) {
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(4,12,24,0.55)';
      var label = s.name + (done ? ' ✓' : '');
      var tw = ctx.measureText(label).width;
      ctx.fillRect(base.x - tw / 2 - 7, base.y - 44, tw + 14, 20);
      ctx.fillStyle = done ? '#8dffc4' : isTarget ? '#ffd166' : '#cfe6ff';
      ctx.fillText(label, base.x, base.y - 30);
    }
  }

  function drawStrip(ctx, cam, state, t) {
    var home = W.HOME;
    var hw = home.wid / 2, hl = home.len / 2;
    var corners = [
      [home.x - hw, home.z - hl], [home.x + hw, home.z - hl],
      [home.x + hw, home.z + hl], [home.x - hw, home.z + hl]
    ].map(function (c) { return project(cam, c[0], home.level + 0.5, c[1]); });
    if (corners.some(function (p) { return p.z > 2; })) {
      poly(ctx, corners, 'rgba(104,156,196,0.94)');
      // Centreline dashes and threshold bars.
      for (var i = -5; i <= 5; i++) {
        var a = project(cam, home.x, home.level + 0.7, home.z + i * 52 - 14);
        var b = project(cam, home.x, home.level + 0.7, home.z + i * 52 + 14);
        if (a.z > 2 && b.z > 2) line(ctx, a, b, 'rgba(255,244,214,0.9)', 3);
      }
      [-1, 1].forEach(function (side) {
        for (var k = -2; k <= 2; k++) {
          var p1 = project(cam, home.x + k * 8, home.level + 0.7, home.z + side * (hl - 16));
          var p2 = project(cam, home.x + k * 8, home.level + 0.7, home.z + side * (hl - 44));
          if (p1.z > 2 && p2.z > 2) line(ctx, p1, p2, 'rgba(255,255,255,0.95)', 4);
        }
      });
      // Edge lights, warm orange against the blue ice.
      for (var e = -6; e <= 6; e++) {
        [-1, 1].forEach(function (side) {
          var p = project(cam, home.x + side * (hw + 4), home.level + 1.6,
            home.z + e * (home.len / 12.5));
          if (p.z > 2 && p.dist < 3200) {
            glowDot(ctx, p, clamp(1500 / p.z, 1.6, 6), 'rgba(255,150,60,A)', 0.9);
          }
        });
      }
    }
    // Hangar, fuel drums and the Aurora Post office.
    boxFaces(ctx, cam, home.x + 128, W.terrainHeight(home.x + 128, home.z + 150) + 11, home.z + 150, 64, 22, 44, 0,
      ['#2e4a5e', '#22384a', '#e6f0fa']);
    boxFaces(ctx, cam, home.x - 112, W.terrainHeight(home.x - 112, home.z + 90) + 7, home.z + 90, 38, 14, 26, 0.2,
      ['#5a4030', '#46301f', '#dfeaf6']);
    for (var wi = 0; wi < 5; wi++) {
      var wp = project(cam, home.x - 126 + wi * 7.5, home.level + 8, home.z + 103.5);
      if (wp.z > 2) glowDot(ctx, wp, 3.4, 'rgba(255,176,84,A)', 0.95);
    }
    // PAPI-style glide lights beside the south threshold.
    var p = state.plane;
    var glide = Math.atan2(p.y - home.level, Math.max(60, p.z - (home.z + hl)));
    for (var pi = 0; pi < 4; pi++) {
      var pp = project(cam, home.x - hw - 14 - pi * 5, home.level + 1.4, home.z + hl - 30);
      var onGlide = glide > 0.045 + pi * 0.016;
      if (pp.z > 2) {
        glowDot(ctx, pp, 4, onGlide ? 'rgba(255,255,255,A)' : 'rgba(255,70,60,A)', 0.95);
      }
    }
    void t;
  }

  function drawStorms(ctx, cam, state, t) {
    W.STORMS.forEach(function (st) {
      var sx = st.x + Math.sin(state.time * st.drift) * 260;
      var baseY = W.terrainHeight(sx, st.z);
      var centre = project(cam, sx, baseY + 150, st.z);
      if (centre.z < 10 || centre.dist > 3900) return;
      var wpx = (st.r / centre.z) * cam.f;
      var hpx = (330 / centre.z) * cam.f;
      ctx.save();
      for (var i = 0; i < 7; i++) {
        var yy = centre.y + hpx * 0.42 - i * hpx * 0.13;
        var wob = Math.sin(t * 0.7 + i * 1.9 + st.x) * wpx * 0.08;
        var g = ctx.createRadialGradient(centre.x + wob, yy, 4,
          centre.x + wob, yy, wpx * (0.75 + i * 0.05));
        g.addColorStop(0, 'rgba(196,214,236,0.11)');
        g.addColorStop(0.7, 'rgba(170,196,228,0.055)');
        g.addColorStop(1, 'rgba(170,196,228,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(centre.x + wob, yy, wpx * (0.8 + i * 0.04), hpx * 0.30, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Snow streaks tearing sideways through the wall.
      ctx.strokeStyle = 'rgba(230,242,255,0.22)';
      ctx.lineWidth = 1.4;
      for (var sIdx = 0; sIdx < 26; sIdx++) {
        var seed = sIdx * 37.7 + st.x;
        var px = centre.x + Math.sin(seed) * wpx * 0.8
          + ((t * 260 + seed * 13) % (wpx * 1.2)) - wpx * 0.6;
        var py = centre.y + Math.cos(seed * 1.3) * hpx * 0.38;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + 26, py + 5);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  // ---- the aeroplane --------------------------------------------------------------
  function planeBasis(p) {
    var cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    var fwd = [Math.sin(p.heading) * cp, sp, -Math.cos(p.heading) * cp];
    var right0 = [Math.cos(p.heading), 0, Math.sin(p.heading)];
    var up0 = [
      right0[1] * fwd[2] - right0[2] * fwd[1],
      right0[2] * fwd[0] - right0[0] * fwd[2],
      right0[0] * fwd[1] - right0[1] * fwd[0]
    ];
    var cr = Math.cos(p.roll), sr = Math.sin(p.roll);
    return {
      fwd: fwd,
      right: [right0[0] * cr - up0[0] * sr, right0[1] * cr - up0[1] * sr, right0[2] * cr - up0[2] * sr],
      up: [right0[0] * sr + up0[0] * cr, right0[1] * sr + up0[1] * cr, right0[2] * sr + up0[2] * cr]
    };
  }

  function drawPlane(ctx, cam, state, t) {
    var p = state.plane;
    var basis = planeBasis(p);
    function V(lx, ly, lz) {
      // local: x right, y up, z toward tail
      return project(cam,
        p.x + basis.right[0] * lx + basis.up[0] * ly - basis.fwd[0] * lz,
        p.y + basis.right[1] * lx + basis.up[1] * ly - basis.fwd[1] * lz,
        p.z + basis.right[2] * lx + basis.up[2] * ly - basis.fwd[2] * lz);
    }
    var TEAL = '#1b7d90', TEAL_D = '#125664', CREAM = '#f2ead8',
      ORANGE = '#ff7a2f', DARK = '#1b2733', GLASS = '#bfe6ff';
    var faces = [];
    function face(pts, color) {
      var depth = pts.reduce(function (s, q) { return s + q.z; }, 0) / pts.length;
      faces.push({ pts: pts, color: color, depth: depth });
    }
    // Fuselage: three tapered sections, nose at z=-6.4, tail at z=6.8.
    var sections = [
      { z: -6.4, w: 0.55, top: 0.75, bot: -0.55 },
      { z: -3.4, w: 1.25, top: 1.45, bot: -1.05 },
      { z: 1.6, w: 1.3, top: 1.5, bot: -1.1 },
      { z: 5.2, w: 0.72, top: 1.05, bot: -0.55 },
      { z: 6.8, w: 0.3, top: 0.72, bot: -0.1 }
    ];
    for (var i = 0; i < sections.length - 1; i++) {
      var a = sections[i], b = sections[i + 1];
      face([V(-a.w, a.top, a.z), V(a.w, a.top, a.z), V(b.w, b.top, b.z), V(-b.w, b.top, b.z)], CREAM);
      face([V(a.w, a.top, a.z), V(a.w, a.bot, a.z), V(b.w, b.bot, b.z), V(b.w, b.top, b.z)], TEAL);
      face([V(-a.w, a.bot, a.z), V(-a.w, a.top, a.z), V(-b.w, b.top, b.z), V(-b.w, b.bot, b.z)], TEAL_D);
      face([V(-a.w, a.bot, a.z), V(a.w, a.bot, a.z), V(b.w, b.bot, b.z), V(-b.w, b.bot, b.z)], TEAL_D);
      // Orange cheatline along each flank.
      face([V(a.w + 0.02, 0.18, a.z), V(a.w + 0.02, -0.22, a.z),
        V(b.w + 0.02, -0.22, b.z), V(b.w + 0.02, 0.18, b.z)], ORANGE);
      face([V(-a.w - 0.02, -0.22, a.z), V(-a.w - 0.02, 0.18, a.z),
        V(-b.w - 0.02, 0.18, b.z), V(-b.w - 0.02, -0.22, b.z)], ORANGE);
    }
    // Cockpit glazing.
    face([V(-1.05, 1.5, -3.3), V(1.05, 1.5, -3.3), V(0.72, 0.78, -5.1), V(-0.72, 0.78, -5.1)], GLASS);
    face([V(1.28, 1.32, -3.2), V(1.28, 0.62, -3.2), V(1.3, 0.62, -0.6), V(1.3, 1.32, -0.6)], GLASS);
    face([V(-1.28, 0.62, -3.2), V(-1.28, 1.32, -3.2), V(-1.3, 1.32, -0.6), V(-1.3, 0.62, -0.6)], GLASS);
    // High wing with orange tips.
    face([V(-8.6, 1.95, -2.2), V(8.6, 1.95, -2.2), V(8.6, 1.95, 0.4), V(-8.6, 1.95, 0.4)], CREAM);
    face([V(-8.6, 1.78, 0.4), V(8.6, 1.78, 0.4), V(8.6, 1.78, -2.2), V(-8.6, 1.78, -2.2)], TEAL_D);
    face([V(-8.6, 1.95, 0.4), V(8.6, 1.95, 0.4), V(8.6, 1.78, 0.4), V(-8.6, 1.78, 0.4)], TEAL);
    face([V(-8.6, 1.8, -2.2), V(8.6, 1.8, -2.2), V(8.6, 1.95, -2.2), V(-8.6, 1.95, -2.2)], TEAL);
    face([V(7.3, 1.97, -2.2), V(8.6, 1.97, -2.2), V(8.6, 1.97, 0.4), V(7.3, 1.97, 0.4)], ORANGE);
    face([V(-8.6, 1.97, -2.2), V(-7.3, 1.97, -2.2), V(-7.3, 1.97, 0.4), V(-8.6, 1.97, 0.4)], ORANGE);
    // Twin nacelles under the wing.
    [-3.6, 3.6].forEach(function (nx) {
      face([V(nx - 0.62, 1.75, -3.9), V(nx + 0.62, 1.75, -3.9),
        V(nx + 0.55, 1.8, -0.4), V(nx - 0.55, 1.8, -0.4)], TEAL);
      face([V(nx + 0.62, 1.75, -3.9), V(nx + 0.62, 0.75, -3.9),
        V(nx + 0.55, 0.85, -0.4), V(nx + 0.55, 1.8, -0.4)], TEAL_D);
      face([V(nx - 0.62, 0.75, -3.9), V(nx - 0.62, 1.75, -3.9),
        V(nx - 0.55, 1.8, -0.4), V(nx - 0.55, 0.85, -0.4)], TEAL);
      face([V(nx - 0.62, 0.75, -3.9), V(nx + 0.62, 0.75, -3.9),
        V(nx + 0.55, 0.85, -0.4), V(nx - 0.55, 0.85, -0.4)], DARK);
    });
    // Tail fin and stabiliser, orange fin flash.
    face([V(0, 0.7, 5.0), V(0, 2.75, 6.1), V(0, 2.75, 7.0), V(0, 0.6, 6.9)], ORANGE);
    face([V(-3.1, 0.95, 6.0), V(3.1, 0.95, 6.0), V(3.1, 0.95, 7.1), V(-3.1, 0.95, 7.1)], CREAM);
    // Skis and struts.
    [-1.35, 1.35].forEach(function (sx) {
      face([V(sx - 0.3, -2.15, -4.6), V(sx + 0.3, -2.15, -4.6),
        V(sx + 0.3, -2.15, 1.9), V(sx - 0.3, -2.15, 1.9)], ORANGE);
      face([V(sx - 0.3, -2.15, -4.6), V(sx + 0.3, -2.15, -4.6),
        V(sx + 0.3, -1.55, -5.5), V(sx - 0.3, -1.55, -5.5)], ORANGE);
    });

    faces.sort(function (a, b) { return b.depth - a.depth; });
    faces.forEach(function (f) { if (f.depth > 0.5) poly(ctx, f.pts, f.color); });

    // Struts, prop discs and nav lights drawn over the airframe.
    [-1.35, 1.35].forEach(function (sx) {
      line(ctx, V(sx, -2.1, -2.6), V(sx * 0.7, -0.9, -2.2), DARK, 2.4);
      line(ctx, V(sx, -2.1, 0.9), V(sx * 0.7, -0.9, 0.4), DARK, 2.4);
    });
    [-3.6, 3.6].forEach(function (nx, idx) {
      var hub = V(nx, 1.28, -4.15);
      if (hub.z < 0.5) return;
      var rPx = (1.85 / hub.z) * cam.f;
      ctx.beginPath();
      ctx.ellipse(hub.x, hub.y, rPx, rPx * 0.96, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200,220,240,0.13)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,235,250,0.35)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      var ang = t * (14 + p.throttle * 46) * (idx ? -1 : 1);
      for (var bl = 0; bl < 3; bl++) {
        var a2 = ang + bl * Math.PI * 2 / 3;
        line(ctx, hub, { x: hub.x + Math.cos(a2) * rPx * 0.92, y: hub.y + Math.sin(a2) * rPx * 0.92 },
          'rgba(30,40,52,0.55)', 3);
      }
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, Math.max(2.4, rPx * 0.13), 0, Math.PI * 2);
      ctx.fillStyle = ORANGE;
      ctx.fill();
    });
    glowDot(ctx, V(-8.6, 1.9, -0.9), 4.5, 'rgba(255,60,60,A)', 0.95);
    glowDot(ctx, V(8.6, 1.9, -0.9), 4.5, 'rgba(60,255,140,A)', 0.95);
    if (Math.sin(t * 5.2) > 0.72) {
      glowDot(ctx, V(0, 2.8, 6.6), 6, 'rgba(255,255,255,A)', 1);
    }
    // Landing light cone when low.
    var agl = p.y - W.terrainHeight(p.x, p.z);
    if (!p.onGround && agl < 160) {
      var lamp = V(0, -0.4, -6.2);
      var fwd = basis.fwd;
      var hit = project(cam, p.x + fwd[0] * 90, W.terrainHeight(p.x + fwd[0] * 90, p.z + fwd[2] * 90) + 1,
        p.z + fwd[2] * 90);
      if (lamp.z > 0.5 && hit.z > 0.5) {
        ctx.beginPath();
        ctx.moveTo(lamp.x, lamp.y);
        ctx.lineTo(hit.x - 46, hit.y);
        ctx.lineTo(hit.x + 46, hit.y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,240,200,0.10)';
        ctx.fill();
        glowDot(ctx, hit, 16, 'rgba(255,240,200,A)', 0.35);
      }
    }
  }

  function drawShadow(ctx, cam, state) {
    var p = state.plane;
    var gy = W.terrainHeight(p.x, p.z);
    var agl = p.y - gy;
    if (agl > 260) return;
    var c = project(cam, p.x + agl * 0.35, gy + 0.8, p.z - agl * 0.2);
    if (c.z < 2) return;
    var r = (10 / c.z) * cam.f;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r, r * 0.34, -p.heading, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8,18,36,' + clamp(0.42 - agl * 0.0012, 0.05, 0.42).toFixed(3) + ')';
    ctx.fill();
  }

  function drawParcels(ctx, cam, state) {
    state.falling.forEach(function (q) {
      var c = project(cam, q.x, q.y, q.z);
      if (c.z < 2) return;
      var s = clamp((1.6 / c.z) * cam.f, 2, 26);
      // Orange canopy, lines, and the mail sack swinging beneath.
      ctx.beginPath();
      ctx.arc(c.x, c.y - s * 1.5, s * 1.5, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#ff7a2f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,240,240,0.8)';
      ctx.lineWidth = 1;
      [-1, 0, 1].forEach(function (k) {
        ctx.beginPath();
        ctx.moveTo(c.x + k * s * 1.4, c.y - s * 1.5);
        ctx.lineTo(c.x, c.y);
        ctx.stroke();
      });
      ctx.fillStyle = '#8a6a42';
      ctx.fillRect(c.x - s * 0.62, c.y, s * 1.24, s * 0.95);
      ctx.fillStyle = '#f2ead8';
      ctx.fillRect(c.x - s * 0.62, c.y + s * 0.34, s * 1.24, s * 0.24);
    });
  }

  function drawImpactMarker(ctx, cam, state, predict) {
    if (!predict || state.plane.onGround || state.phase !== 'flying') return;
    var c = project(cam, predict.x, W.terrainHeight(predict.x, predict.z) + 1.4, predict.z);
    if (c.z < 2) return;
    var r = clamp((13 / c.z) * cam.f, 6, 44);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c.x - r * 1.5, c.y); ctx.lineTo(c.x - r * 0.4, c.y);
    ctx.moveTo(c.x + r * 0.4, c.y); ctx.lineTo(c.x + r * 1.5, c.y);
    ctx.moveTo(c.x, c.y - r * 1.5); ctx.lineTo(c.x, c.y - r * 0.4);
    ctx.moveTo(c.x, c.y + r * 0.4); ctx.lineTo(c.x, c.y + r * 1.5);
    ctx.stroke();
  }

  // ---- cockpit ----------------------------------------------------------------------
  function gauge(ctx, x, y, r, label, value01, text, arcColor) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#10161f';
    ctx.fill();
    ctx.strokeStyle = '#3d4c5e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, Math.PI * 0.75, Math.PI * 2.25);
    ctx.strokeStyle = arcColor || '#ffb45e';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68);
      ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      ctx.strokeStyle = '#d8e6f2';
      ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
      ctx.stroke();
    }
    var na = Math.PI * 0.75 + clamp(value01, 0, 1) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(na) * r * 0.16, y - Math.sin(na) * r * 0.16);
    ctx.lineTo(x + Math.cos(na) * r * 0.72, y + Math.sin(na) * r * 0.72);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#d8e6f2';
    ctx.fill();
    ctx.font = '700 ' + Math.max(10, r * 0.3) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf4ff';
    ctx.fillText(text, x, y + r * 0.52);
    ctx.font = '600 ' + Math.max(8, r * 0.22) + 'px system-ui, sans-serif';
    ctx.fillStyle = '#ffb45e';
    ctx.fillText(label, x, y - r * 0.42);
  }

  function drawCockpit(ctx, cam, state, view, t) {
    var w = cam.width, h = cam.height;
    var p = state.plane;
    // Prop arcs sweeping past both windows.
    [0.015, 0.985].forEach(function (u, idx) {
      var px = w * u, py = h * 0.52, r = h * 0.25;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(190,215,240,0.045)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(210,230,250,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
      var ang = t * (16 + p.throttle * 44) * (idx ? -1 : 1);
      for (var bl = 0; bl < 3; bl++) {
        var a = ang + bl * Math.PI * 2 / 3;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * r * 0.96, py + Math.sin(a) * r * 0.96);
        ctx.strokeStyle = 'rgba(24,34,46,0.4)';
        ctx.lineWidth = 7;
        ctx.stroke();
      }
    });
    // Windshield pillars and glareshield.
    ctx.fillStyle = '#141e2a';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w * 0.085, 0); ctx.lineTo(w * 0.16, h * 0.72); ctx.lineTo(0, h * 0.78);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, 0); ctx.lineTo(w * 0.915, 0); ctx.lineTo(w * 0.84, h * 0.72); ctx.lineTo(w, h * 0.78);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, w, h * 0.035);
    // Nose cowl between the engines.
    ctx.beginPath();
    ctx.moveTo(w * 0.40, h * 0.74);
    ctx.quadraticCurveTo(w * 0.5, h * 0.60, w * 0.60, h * 0.74);
    ctx.lineTo(w * 0.60, h * 0.80);
    ctx.lineTo(w * 0.40, h * 0.80);
    ctx.closePath();
    ctx.fillStyle = '#0d4652';
    ctx.fill();
    ctx.fillStyle = '#ff7a2f';
    ctx.fillRect(w * 0.492, h * 0.635, w * 0.016, h * 0.1);

    // Instrument panel.
    var panelY = h * 0.715;
    var grad = ctx.createLinearGradient(0, panelY, 0, h);
    grad.addColorStop(0, '#232f3e');
    grad.addColorStop(1, '#10161f');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h);
    ctx.lineTo(w * 0.10, panelY + 14);
    ctx.quadraticCurveTo(w * 0.5, panelY - 26, w * 0.90, panelY + 14);
    ctx.lineTo(w * 0.94, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,94,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    var gy = h * 0.845, gr = h * 0.082;
    var kmh = p.speed * 3.6;
    var agl = Math.max(0, p.y - W.terrainHeight(p.x, p.z));
    gauge(ctx, w * 0.205, gy, gr, 'AIRSPEED', kmh / 300, Math.round(kmh) + '', '#7ee2a8');
    // Artificial horizon.
    var hx = w * 0.335, hy = gy;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, gr, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(hx, hy);
    ctx.rotate(-p.roll);
    var pitchPx = p.pitch * gr * 1.7;
    ctx.fillStyle = '#1c4d75';
    ctx.fillRect(-gr * 1.5, -gr * 1.5 + pitchPx, gr * 3, gr * 1.5);
    ctx.fillStyle = '#4a3a28';
    ctx.fillRect(-gr * 1.5, pitchPx, gr * 3, gr * 1.5);
    ctx.fillStyle = '#eaf4ff';
    ctx.fillRect(-gr * 1.5, pitchPx - 1.2, gr * 3, 2.4);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(hx, hy, gr, 0, Math.PI * 2);
    ctx.strokeStyle = '#3d4c5e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(hx - gr * 0.55, hy); ctx.lineTo(hx - gr * 0.16, hy);
    ctx.lineTo(hx, hy + gr * 0.14); ctx.lineTo(hx + gr * 0.16, hy);
    ctx.lineTo(hx + gr * 0.55, hy);
    ctx.stroke();
    gauge(ctx, w * 0.465, gy, gr, 'ALT AGL', agl / 600, Math.round(agl) + 'm', '#7ec8ff');
    var headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    gauge(ctx, w * 0.595, gy, gr, 'HEADING', headingDeg / 360,
      String(Math.round(headingDeg)).padStart(3, '0') + '°', '#ffb45e');
    gauge(ctx, w * 0.715, gy, gr * 0.86, 'FUEL', state.fuel / 100,
      Math.round(state.fuel) + '%', state.fuel < 22 ? '#ff6b5e' : '#ffd166');
    gauge(ctx, w * 0.815, gy, gr * 0.86, 'HULL', state.hull / 100,
      Math.round(state.hull) + '%', state.hull < 35 ? '#ff6b5e' : '#7ee2a8');

    // Warning lamps.
    var lamps = [
      ['STALL', p.stalled && !p.onGround, '#ff5040'],
      ['BLIZZARD', p.inStorm, '#ffb45e'],
      ['LOW FUEL', state.fuel < 22, '#ffb45e'],
      ['MAIL ' + state.parcels, state.parcels > 0, '#7ee2a8']
    ];
    lamps.forEach(function (lamp, i) {
      var lx = w * 0.40 + i * w * 0.072, ly = h * 0.745;
      var lit = lamp[1] && (lamp[0] !== 'STALL' || Math.sin(t * 9) > -0.2);
      ctx.fillStyle = lit ? lamp[2] : 'rgba(70,86,104,0.7)';
      ctx.beginPath();
      ctx.roundRect(lx - 30, ly - 10, 60, 20, 5);
      ctx.fill();
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = lit ? '#10161f' : '#8fa6bc';
      ctx.fillText(lamp[0], lx, ly + 3.5);
    });

    // Yoke that follows the stick, throttle quadrant on the right.
    var input = view.input || { roll: 0, pitch: 0 };
    var yokeX = w * 0.5 + input.roll * 26;
    var yokeY = h * 0.965 - input.pitch * 14;
    ctx.strokeStyle = '#2c3a4a';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 1.02);
    ctx.lineTo(yokeX, yokeY);
    ctx.stroke();
    ctx.strokeStyle = '#43586e';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(yokeX, yokeY, 44, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
    var thrX = w * 0.905, thrTop = h * 0.76, thrBot = h * 0.93;
    ctx.fillStyle = '#10161f';
    ctx.beginPath();
    ctx.roundRect(thrX - 17, thrTop - 12, 34, thrBot - thrTop + 24, 8);
    ctx.fill();
    ctx.strokeStyle = '#3d4c5e';
    ctx.lineWidth = 2;
    ctx.stroke();
    var knobY = thrBot - p.throttle * (thrBot - thrTop);
    ctx.beginPath();
    ctx.moveTo(thrX, thrBot);
    ctx.lineTo(thrX, knobY);
    ctx.strokeStyle = '#8fa6bc';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(thrX, knobY, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#ff7a2f';
    ctx.fill();
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb45e';
    ctx.fillText('THR', thrX, thrTop - 20);
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(190,214,238,0.75)';
    ctx.fillText('AURORA POST · AP-2 SKI TWIN', w * 0.5, h * 0.985);
  }

  // ---- HUD ---------------------------------------------------------------------------
  function panel(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(5,14,26,' + (alpha || 0.58) + ')';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(126,200,255,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  function drawHUD(ctx, cam, state, view, t) {
    var w = cam.width, h = cam.height;
    var p = state.plane;
    var target = global.AP.Logic.targetIndex(state);
    var headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;

    // Compass tape.
    var tapeW = Math.min(520, w * 0.46), tapeX = w / 2 - tapeW / 2, tapeY = 16;
    panel(ctx, tapeX, tapeY, tapeW, 40, 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.rect(tapeX + 4, tapeY + 2, tapeW - 8, 36);
    ctx.clip();
    var pxPerDeg = tapeW / 90;
    var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (var d = -60; d <= 60; d += 5) {
      var deg = Math.round((headingDeg + d) / 5) * 5;
      var off = ((deg - headingDeg + 540) % 360) - 180;
      var x = w / 2 + off * pxPerDeg;
      var norm = ((deg % 360) + 360) % 360;
      ctx.strokeStyle = 'rgba(220,238,255,0.75)';
      ctx.lineWidth = norm % 45 === 0 ? 2.2 : 1.1;
      ctx.beginPath();
      ctx.moveTo(x, tapeY + 26);
      ctx.lineTo(x, tapeY + (norm % 45 === 0 ? 34 : 31));
      ctx.stroke();
      if (names[norm] !== undefined) {
        ctx.font = '700 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = norm === 0 ? '#ffd166' : '#eaf4ff';
        ctx.fillText(names[norm], x, tapeY + 20);
      }
    }
    if (target >= 0) {
      var s = W.STATIONS[target];
      var bearing = Math.atan2(s.x - p.x, -(s.z - p.z)) * 180 / Math.PI;
      var boff = ((bearing - headingDeg + 540) % 360) - 180;
      if (Math.abs(boff) < 46) {
        var bx = w / 2 + boff * pxPerDeg;
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(bx, tapeY + 36);
        ctx.lineTo(bx - 6, tapeY + 27);
        ctx.lineTo(bx + 6, tapeY + 27);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(w / 2, tapeY + 44);
    ctx.lineTo(w / 2 - 7, tapeY + 34);
    ctx.lineTo(w / 2 + 7, tapeY + 34);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf4ff';
    ctx.fillText(String(Math.round(headingDeg)).padStart(3, '0') + '°', w / 2, tapeY + 60);

    // Mission card, top-left.
    panel(ctx, 16, 16, 252, 96, 0.55);
    ctx.textAlign = 'left';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffb45e';
    ctx.fillText('AURORA POST — POLAR NIGHT RUN', 28, 38);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#eaf4ff';
    if (target >= 0) {
      var ts = W.STATIONS[target];
      var dist = Math.hypot(ts.x - p.x, ts.z - p.z);
      ctx.fillText('Drop: ' + ts.name, 28, 62);
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillStyle = '#9fd0ff';
      ctx.fillText((dist / 1000).toFixed(1) + ' km · delivered '
        + state.delivered + '/' + W.STATIONS.length, 28, 84);
    } else {
      ctx.fillText('All mail delivered!', 28, 62);
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillStyle = '#8dffc4';
      ctx.fillText('Land home on the ice strip', 28, 84);
    }
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('Score ' + state.score
      + (state.combo > 1 ? '   combo x' + state.combo : ''), 28, 104);

    // Speed / altitude tapes.
    drawTape(ctx, 16, h * 0.34, p.speed * 3.6, 20, 'km/h', '#7ee2a8');
    var agl = Math.max(0, p.y - W.terrainHeight(p.x, p.z));
    drawTape(ctx, w - 92, h * 0.34, agl, 25, 'm AGL', '#7ec8ff');

    if (view.camera !== 'cockpit') {
      drawMinimap(ctx, state, w, h);
      drawStatusBars(ctx, state, w, h, t);
    }

    // Centre reticle and target marker / off-screen arrow.
    ctx.strokeStyle = 'rgba(234,244,255,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w / 2 - 24, h / 2); ctx.lineTo(w / 2 - 16, h / 2);
    ctx.moveTo(w / 2 + 16, h / 2); ctx.lineTo(w / 2 + 24, h / 2);
    ctx.stroke();
    var goal = target >= 0 ? W.STATIONS[target] : W.HOME;
    var gp = project(cam, goal.x, (goal.y || W.HOME.level) + 26, goal.z);
    var goalDist = Math.hypot(goal.x - p.x, goal.z - p.z);
    if (gp.z > 2 && gp.x > 30 && gp.x < w - 30 && gp.y > 70 && gp.y < h - 40) {
      ctx.save();
      ctx.translate(gp.x, gp.y);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.restore();
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.fillText((goalDist / 1000).toFixed(1) + ' km', gp.x, gp.y + 30);
    } else {
      var ang = Math.atan2(goal.x - p.x, -(goal.z - p.z)) - p.heading;
      var ax = w / 2 + Math.sin(ang) * Math.min(w, h) * 0.36;
      var ay = h / 2 - Math.cos(ang) * Math.min(w, h) * 0.30;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255,209,102,0.92)';
      ctx.beginPath();
      ctx.moveTo(0, -16); ctx.lineTo(11, 10); ctx.lineTo(0, 4); ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Message banner and warnings.
    if (state.messageT > 0 && state.message) {
      ctx.font = '700 19px system-ui, sans-serif';
      var mw = ctx.measureText(state.message).width + 36;
      panel(ctx, w / 2 - mw / 2, 84, mw, 38, 0.62);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9bd';
      ctx.fillText(state.message, w / 2, 109);
    }
    var warn = null;
    if (p.stalled && !p.onGround) warn = 'STALL — nose down, add power';
    else if (p.inStorm) warn = 'BLIZZARD — ice building, get out';
    else if (state.night < 60 && state.phase === 'flying') warn = 'Deep night in ' + Math.ceil(state.night) + ' s';
    else if (state.fuel < 16 && state.phase === 'flying') warn = 'Fuel low — the home strip refuels you';
    if (warn && Math.sin(t * 6) > -0.35) {
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8a70';
      ctx.fillText(warn, w / 2, h * 0.24);
    }
    if (view.camera === 'chase') {
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(190,214,238,0.8)';
      ctx.fillText('C cockpit · Space drop · Shift boost · P pause · M mute', w - 16, 34);
    }
  }

  function drawTape(ctx, x, y, value, step, unit, color) {
    var w = 76, h = 168;
    panel(ctx, x, y, w, h, 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 3, y + 3, w - 6, h - 6);
    ctx.clip();
    var pxPer = 1.15;
    var base = Math.round(value / step) * step;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    for (var v = base - step * 4; v <= base + step * 4; v += step) {
      if (v < 0) continue;
      var yy = y + h / 2 - (v - value) * pxPer * (20 / step);
      ctx.strokeStyle = 'rgba(220,238,255,0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + w - 18, yy);
      ctx.lineTo(x + w - 8, yy);
      ctx.stroke();
      ctx.fillStyle = '#cfe6ff';
      ctx.fillText(String(v), x + 8, yy + 4);
    }
    ctx.restore();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + w - 2, y + h / 2);
    ctx.lineTo(x + w - 14, y + h / 2 - 8);
    ctx.lineTo(x + w - 14, y + h / 2 + 8);
    ctx.closePath();
    ctx.fill();
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(Math.round(value)), x + w / 2, y + h + 22);
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(unit, x + w / 2, y + h + 38);
  }

  function drawMinimap(ctx, state, w, h) {
    var size = 172, x = 16, y = h - size - 16;
    panel(ctx, x, y, size, size, 0.82);
    var scale = size / 9200;
    function mx(wx) { return x + size / 2 + wx * scale; }
    function mz(wz) { return y + size / 2 + (wz + 700) * scale; }
    // Lakes and storm walls.
    W.LAKES.forEach(function (lake) {
      ctx.beginPath();
      ctx.ellipse(mx(lake.x), mz(lake.z), lake.rx * scale, lake.rz * scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(110,200,235,0.4)';
      ctx.fill();
    });
    W.STORMS.forEach(function (st) {
      var sx = st.x + Math.sin(state.time * st.drift) * 260;
      ctx.beginPath();
      ctx.arc(mx(sx), mz(st.z), st.r * scale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(210,228,248,0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(230,242,255,0.5)';
      ctx.stroke();
    });
    var target = global.AP.Logic.targetIndex(state);
    W.STATIONS.forEach(function (s, i) {
      ctx.beginPath();
      ctx.arc(mx(s.x), mz(s.z), i === target ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = state.stations[i].done ? '#5dffaa' : i === target ? '#ffd166' : '#7ec8ff';
      ctx.fill();
    });
    ctx.fillStyle = '#ff7a2f';
    ctx.fillRect(mx(W.HOME.x) - 3, mz(W.HOME.z) - 7, 6, 14);
    // The aeroplane, nose up the chart.
    var p = state.plane;
    ctx.save();
    ctx.translate(mx(p.x), mz(p.z));
    ctx.rotate(p.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd0ff';
    ctx.fillText('POLAR CHART · N ↑', x + 10, y + 17);
  }

  function drawStatusBars(ctx, state, w, h, t) {
    var bw = 208, x = w - bw - 16, y = h - 148;
    panel(ctx, x, y, bw, 132, 0.55);
    var rows = [
      ['FUEL', state.fuel / 100, state.fuel < 22 ? '#ff6b5e' : '#ffd166',
        Math.round(state.fuel) + '%'],
      ['HULL', state.hull / 100, state.hull < 35 ? '#ff6b5e' : '#7ee2a8',
        Math.round(state.hull) + '%'],
      ['NIGHT', clamp(state.night / 480, 0, 1), state.night < 60 ? '#ff6b5e' : '#7ec8ff',
        Math.floor(Math.max(0, state.night) / 60) + ':'
          + String(Math.floor(Math.max(0, state.night) % 60)).padStart(2, '0')]
    ];
    rows.forEach(function (row, i) {
      var ry = y + 16 + i * 30;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#cfe6ff';
      ctx.fillText(row[0], x + 12, ry + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.roundRect(x + 58, ry - 6, 96, 11, 5);
      ctx.fill();
      ctx.fillStyle = row[2];
      ctx.beginPath();
      ctx.roundRect(x + 58, ry - 6, Math.max(4, 96 * clamp(row[1], 0, 1)), 11, 5);
      ctx.fill();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(row[3], x + bw - 10, ry + 4);
    });
    ctx.textAlign = 'left';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText('✉ parcels ' + state.parcels
      + (state.comboTimer > 0 && state.combo > 0
        ? '   combo window ' + Math.ceil(state.comboTimer) + 's' : ''), x + 12, y + 118);
    void t;
  }

  // ---- overlays -----------------------------------------------------------------------
  function drawTitle(ctx, cam, state, t) {
    var w = cam.width, h = cam.height;
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(2,6,16,0.30)');
    grad.addColorStop(0.55, 'rgba(2,6,16,0)');
    grad.addColorStop(1, 'rgba(2,6,16,0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(4,14,28,0.65)';
    ctx.fillText('AURORA POST', w / 2 + 3, h * 0.20 + 3);
    ctx.fillStyle = '#f4f9ff';
    ctx.fillText('AURORA POST', w / 2, h * 0.20);
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = '#7dffc8';
    ctx.fillText('P O L A R   N I G H T   R U N', w / 2, h * 0.20 + 42);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#d9ecff';
    ctx.fillText('Eight stations are waiting for their mail under the aurora.', w / 2, h * 0.20 + 76);
    ctx.fillText('Drop each parcel into the lit ring, mind the blizzards, and land home before deep night.', w / 2, h * 0.20 + 102);

    var bw = Math.min(680, w * 0.72), bx = w / 2 - bw / 2, by = h * 0.66;
    panel(ctx, bx, by, bw, 168, 0.66);
    var lines = [
      ['Mouse', 'stick — bank & pitch', 'Wheel / R F', 'throttle'],
      ['Space', 'drop parcel', 'Shift', 'boost'],
      ['A D · W S', 'bank · climb/dive', 'C', 'chase / cockpit'],
      ['P / Esc', 'pause', 'M', 'mute']
    ];
    ctx.font = '600 15px system-ui, sans-serif';
    lines.forEach(function (row, i) {
      var ry = by + 34 + i * 30;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(row[0], bx + 128, ry);
      ctx.fillText(row[2], bx + bw - 196, ry);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#eaf4ff';
      ctx.fillText(row[1], bx + 142, ry);
      ctx.fillText(row[3], bx + bw - 182, ry);
    });
    if (Math.sin(t * 3.2) > -0.25) {
      ctx.textAlign = 'center';
      ctx.font = '800 24px system-ui, sans-serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText('Press ENTER to start the mail run', w / 2, by + 196);
    }
    void state;
  }

  function drawDebrief(ctx, cam, state) {
    var w = cam.width, h = cam.height;
    ctx.fillStyle = 'rgba(2,8,18,0.45)';
    ctx.fillRect(0, 0, w, h);
    var bw = Math.min(560, w * 0.8), bh = 472;
    var bx = w / 2 - bw / 2, by = h / 2 - bh / 2;
    panel(ctx, bx, by, bw, bh, 0.86);
    var r = state.result;
    ctx.textAlign = 'center';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.fillStyle = r.win ? '#8dffc4' : '#ff9a86';
    ctx.fillText(r.win ? 'MAIL RUN COMPLETE' : 'THE RUN ENDS HERE', w / 2, by + 58);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#d9ecff';
    wrapText(ctx, r.reason, w / 2, by + 90, bw - 80, 22);
    if (r.win) {
      ctx.font = '800 92px system-ui, sans-serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(r.grade, w / 2, by + 208);
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillStyle = '#ffb45e';
      ctx.fillText(r.grade === 'S' ? 'AURORA LEGEND' : 'POSTAL GRADE', w / 2, by + 234);
    }
    var rows = [
      ['Score', String(state.score)],
      ['Parcels delivered', state.delivered + ' / ' + W.STATIONS.length
        + '  (' + state.drops + ' dropped)'],
      ['Best combo', 'x' + Math.max(1, state.bestCombo)],
      ['Landings', state.landings + (state.hardLandings ? '  (' + state.hardLandings + ' hard)' : '')],
      ['Hull remaining', Math.round(state.hull) + '%'],
      ['Night to spare', Math.max(0, Math.round(state.night)) + ' s']
    ];
    ctx.font = '600 16px system-ui, sans-serif';
    rows.forEach(function (row, i) {
      var ry = by + (r.win ? 268 : 196) + i * 26;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9fd0ff';
      ctx.fillText(row[0], bx + 70, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(row[1], bx + bw - 70, ry);
    });
    ctx.textAlign = 'center';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('Press ENTER to fly the night mail again', w / 2, by + bh - 26);
  }

  function wrapText(ctx, text, x, y, maxW, lineH) {
    var words = text.split(' ');
    var lineText = '', yy = y;
    words.forEach(function (word) {
      var test = lineText ? lineText + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && lineText) {
        ctx.fillText(lineText, x, yy);
        yy += lineH;
        lineText = word;
      } else lineText = test;
    });
    if (lineText) ctx.fillText(lineText, x, yy);
  }

  function drawPause(ctx, cam) {
    ctx.fillStyle = 'rgba(2,8,18,0.5)';
    ctx.fillRect(0, 0, cam.width, cam.height);
    ctx.textAlign = 'center';
    ctx.font = '800 42px system-ui, sans-serif';
    ctx.fillStyle = '#f4f9ff';
    ctx.fillText('PAUSED', cam.width / 2, cam.height / 2 - 12);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#cfe6ff';
    ctx.fillText('The aurora waits. Press P or Esc to fly on.', cam.width / 2, cam.height / 2 + 28);
  }

  // ---- frame ----------------------------------------------------------------------------
  function cameraFor(state, view, width, height, t) {
    var p = state.plane;
    if (view.camera === 'title') {
      var a = 0.65 + Math.sin(t * 0.05) * 0.12;
      var cx = p.x + Math.sin(a) * 34;
      var cz = p.z + Math.cos(a) * 34;
      var cy = p.y + 8.5;
      var heading = Math.atan2(p.x - cx, -(p.z - cz));
      return makeCamera(cx, cy, cz, heading, -0.10, 0, width, height);
    }
    if (view.camera === 'cockpit') {
      var basis = planeBasis(p);
      return makeCamera(
        p.x + basis.up[0] * 2.1 + basis.fwd[0] * 0.6,
        p.y + basis.up[1] * 2.1 + basis.fwd[1] * 0.6,
        p.z + basis.up[2] * 2.1 + basis.fwd[2] * 0.6,
        p.heading, p.pitch - 0.035, p.roll, width, height);
    }
    // Chase: behind and above, easing with the bank so the horizon breathes.
    var dist = view.chaseDist || (27 + p.speed * 0.14);
    var back = [Math.sin(p.heading), -Math.cos(p.heading)];
    var cx2 = p.x - back[0] * dist;
    var cz2 = p.z - back[1] * dist;
    var cy2 = p.y + (view.chaseHeight || 7.5) + Math.max(0, -p.pitch) * 6;
    cy2 = Math.max(cy2, W.terrainHeight(cx2, cz2) + 3.2);
    return makeCamera(cx2, cy2, cz2, p.heading,
      p.pitch * 0.5 - 0.075, p.roll * 0.55, width, height);
  }

  function draw(ctx, width, height, state, view) {
    var t = view.t;
    var cam = cameraFor(state, view, width, height, t);
    drawSky(ctx, cam, t);
    drawTerrain(ctx, cam);

    // Objects far-to-near: trees, rocks, stations, strip, storms, parcels.
    var p = state.plane;
    var drawables = [];
    for (var i = 0; i < W.TREES.length; i++) {
      var tree = W.TREES[i];
      var d2 = (tree.x - cam.x) * (tree.x - cam.x) + (tree.z - cam.z) * (tree.z - cam.z);
      if (d2 < 2300 * 2300) drawables.push({ d: d2, kind: 'tree', o: tree });
    }
    for (var ri = 0; ri < W.ROCKS.length; ri++) {
      var rock = W.ROCKS[ri];
      var rd2 = (rock.x - cam.x) * (rock.x - cam.x) + (rock.z - cam.z) * (rock.z - cam.z);
      if (rd2 < 2600 * 2600) drawables.push({ d: rd2, kind: 'rock', o: rock });
    }
    var target = global.AP.Logic.targetIndex(state);
    W.STATIONS.forEach(function (s, idx) {
      var d2s = (s.x - cam.x) * (s.x - cam.x) + (s.z - cam.z) * (s.z - cam.z);
      drawables.push({ d: d2s, kind: 'station', o: s, idx: idx });
    });
    drawables.push({
      d: (W.HOME.x - cam.x) * (W.HOME.x - cam.x) + (W.HOME.z - cam.z) * (W.HOME.z - cam.z),
      kind: 'strip'
    });
    drawables.sort(function (a, b) { return b.d - a.d; });

    drawables.forEach(function (item) {
      if (item.kind === 'tree') {
        var tr = item.o;
        var base = project(cam, tr.x, tr.y - 1, tr.z);
        if (base.z < 3) return;
        var th = (21 * tr.s / base.z) * cam.f;
        var tw2 = (6.4 * tr.s / base.z) * cam.f;
        if (th < 2) return;
        var leanPx = tr.lean * th;
        ctx.fillStyle = 'rgba(10,38,34,0.96)';
        ctx.beginPath();
        ctx.moveTo(base.x - tw2, base.y);
        ctx.lineTo(base.x + leanPx, base.y - th);
        ctx.lineTo(base.x + tw2, base.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(16,58,50,0.96)';
        ctx.beginPath();
        ctx.moveTo(base.x - tw2 * 0.66, base.y - th * 0.42);
        ctx.lineTo(base.x + leanPx, base.y - th);
        ctx.lineTo(base.x + tw2 * 0.66, base.y - th * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(226,240,252,0.9)';
        ctx.beginPath();
        ctx.moveTo(base.x + leanPx - tw2 * 0.2, base.y - th * 0.86);
        ctx.lineTo(base.x + leanPx, base.y - th);
        ctx.lineTo(base.x + leanPx + tw2 * 0.2, base.y - th * 0.86);
        ctx.closePath();
        ctx.fill();
      } else if (item.kind === 'rock') {
        var rk = item.o;
        var rc = project(cam, rk.x, rk.y + rk.s * 0.4, rk.z);
        if (rc.z < 3) return;
        var rr = (rk.s / rc.z) * cam.f;
        if (rr < 1.4) return;
        ctx.fillStyle = 'rgba(84,100,126,0.95)';
        ctx.beginPath();
        ctx.moveTo(rc.x - rr, rc.y + rr * 0.4);
        ctx.lineTo(rc.x - rr * 0.3, rc.y - rr * 0.7);
        ctx.lineTo(rc.x + rr * 0.55, rc.y - rr * 0.45);
        ctx.lineTo(rc.x + rr, rc.y + rr * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(226,240,252,0.75)';
        ctx.beginPath();
        ctx.moveTo(rc.x - rr * 0.3, rc.y - rr * 0.7);
        ctx.lineTo(rc.x + rr * 0.55, rc.y - rr * 0.45);
        ctx.lineTo(rc.x + rr * 0.2, rc.y - rr * 0.2);
        ctx.closePath();
        ctx.fill();
      } else if (item.kind === 'station') {
        drawStation(ctx, cam, item.o, item.idx === target,
          state.stations[item.idx].done, t);
      } else if (item.kind === 'strip') {
        drawStrip(ctx, cam, state, t);
      }
    });

    drawStorms(ctx, cam, state, t);
    drawShadow(ctx, cam, state);
    if (view.predict) drawImpactMarker(ctx, cam, state, view.predict);
    drawParcels(ctx, cam, state);
    if (view.camera !== 'cockpit') drawPlane(ctx, cam, state, t);
    else drawCockpit(ctx, cam, state, view, t);

    // Falling snow motes near the camera sell the cold.
    if (view.camera !== 'title') {
      ctx.fillStyle = 'rgba(235,245,255,0.5)';
      for (var si2 = 0; si2 < 46; si2++) {
        var seed = si2 * 61.3;
        var sx = ((seed * 13 + t * (30 + p.speed * 2.4)) % (width + 60)) - 30;
        var sy = ((seed * 29 + t * 46) % (height + 40)) - 20;
        ctx.fillRect(sx, sy, 1.8, 1.8);
      }
    }

    if (view.camera === 'title') drawTitle(ctx, cam, state, t);
    else if (state.phase === 'over') drawDebrief(ctx, cam, state);
    else {
      drawHUD(ctx, cam, state, view, t);
      if (view.paused) drawPause(ctx, cam);
      if (state.phase === 'ready' && !view.paused) {
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe9bd';
        ctx.fillText('Wheel or R for throttle — pull back at 100 km/h to lift the skis',
          width / 2, height * 0.80);
      }
    }
    return cam;
  }

  global.AP = global.AP || {};
  global.AP.Render = { draw: draw, project: project, makeCamera: makeCamera };
})(typeof window !== 'undefined' ? window : globalThis);
