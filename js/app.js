// Solar System Lab - view, pattern lines, measurements, hypothesis tools.
(function () {
  'use strict';
  var P = Physics, DATA = SOLAR_DATA, AU = P.AU_KM;
  var $ = function (id) { return document.getElementById(id); };
  var CAP = 64, ETA = 0.012, DEG = Math.PI / 180;
  var PANEL_W = 396;         // width taken by the tools panel on the right (panel + margins)
  var STAR_GM = 2.3e-5;      // about 0.08 solar masses: heavier bodies are drawn as stars

  var GAL = P.GAL;      // Sun's motion through the Milky Way (defined in physics.js)
  var SATURN_POLE = [0.08548, 0.46245, 0.88252];   // ring axis in ecliptic coordinates

  // ---------------------------------------------------------------- simulation track
  // Holds the integrator state plus the previous step, so any time in between can be interpolated exactly.
  function Track(sys) {
    this.head = sys; this.t = sys.t; this.dir = 1;
    this.pT = sys.t; this.pX = new Float64Array(3 * CAP); this.pV = new Float64Array(3 * CAP);
    this.dx = new Float64Array(3 * CAP); this.dv = new Float64Array(3 * CAP);
    this.tmp = new Float64Array(6);
    this.snap(); this.updateDisplay();
  }
  Track.prototype.snap = function () {
    var n3 = 3 * this.head.n; this.pT = this.head.t;
    this.pX.set(this.head.x.subarray(0, n3)); this.pV.set(this.head.v.subarray(0, n3));
  };
  Track.prototype.sample = function (t, i, out) {
    return P.interp(this.pT, this.pX, this.pV, this.head.t, this.head.x, this.head.v, t, i, out);
  };
  Track.prototype.updateDisplay = function () {
    var act = this.head.active, o = this.tmp;
    for (var k = 0; k < act.length; k++) {
      var i = act[k]; this.sample(this.t, i, o);
      this.dx[3 * i] = o[0]; this.dx[3 * i + 1] = o[1]; this.dx[3 * i + 2] = o[2];
      this.dv[3 * i] = o[3]; this.dv[3 * i + 1] = o[4]; this.dv[3 * i + 2] = o[5];
    }
  };
  Track.prototype.syncHead = function () {           // make the integrator state = what is on screen
    var n3 = 3 * this.head.n;
    this.head.x.set(this.dx.subarray(0, n3)); this.head.v.set(this.dv.subarray(0, n3));
    this.head.t = this.t; this.snap();
  };
  Track.prototype.advanceTo = function (t, cap) {    // plain advance, no events (used for the ghost system)
    var d = Math.sign(t - this.t); if (!d) return;
    if (d !== this.dir) { this.syncHead(); this.dir = d; }
    while (d > 0 ? this.head.t < t : this.head.t > t) { this.snap(); P.step(this.head, d * P.chooseDt(this.head, cap, ETA)); }
    this.t = t; this.updateDisplay();
  };

  // ---------------------------------------------------------------- state
  var T = null, ref = null, modified = false;
  var meta = [], trails = [], parents = [];
  var links = [], measures = [], selMeasure = null, linkSel = [];
  var selected = -1, playing = true, dirSign = 1, rate = 5, capDt = 0.04;
  var bary = { t: 0, x: [0, 0, 0], v: [0, 0, 0] }, E0 = 0;
  var frame = { origin: 0, corot: -1, tGal: 0, galScale: 1 };
  var cam = { yaw: 0, el: 55 * DEG, scale: 30, off: [0, 0, 0], follow: -1 };
  var opt = { trails: true, orbits: true, labels: true, grid: false, compass: false, galaxy: false, ghost: true };
  var stats = { steps: 0, simDays: 0, lastT: 0, sps: 0, rateNow: 0, limited: false, fps: 0, frames: 0 };
  var trailCap = 2000, startJd = 0, bodySetDirty = false, lastFit = 0;
  var EXTRA_COLORS = ['#ff7ad9', '#9dff7a', '#ffa54a', '#7afff0', '#c69bff', '#ff5f5f', '#ffe14a'];

  var cv = $('view'), ctx = cv.getContext('2d'), dpr = 1, stars = null;
  var scr = [], fp = new Float64Array(3 * CAP), F = { ox: 0, oy: 0, oz: 0, c: 1, s: 0 }, FE = { ox: 0, oy: 0, oz: 0, c: 1, s: 0 };
  var tA3 = [0, 0, 0], tB3 = [0, 0, 0], q3 = [0, 0, 0], va = [0, 0, 0], vb = [0, 0, 0], vc = [0, 0, 0], tmp6 = new Float64Array(6);
  var sampleT = 0, curEv = null;

  // ---------------------------------------------------------------- formatting
  function sig(x, n) { if (!isFinite(x)) return '—'; return Number(x.toPrecision(n || 4)).toString(); }
  function fmtKm(km) {
    var a = Math.abs(km);
    if (a >= 1e9) return sig(km / 1e9, 4) + ' billion km';
    if (a >= 1e6) return sig(km / 1e6, 4) + ' million km';
    if (a >= 100) return Math.round(km).toLocaleString('en-US') + ' km';
    return sig(km, 3) + ' km';
  }
  function fmtAU(au) { return Math.abs(au) < 0.01 ? fmtKm(au * AU) : sig(au, 6) + ' AU'; }
  function fmtLight(au) {
    var s = au * AU / P.C_KMS;
    return s < 120 ? sig(s, 3) + ' light-s' : s < 7200 ? sig(s / 60, 4) + ' light-min' : sig(s / 3600, 4) + ' light-h';
  }
  function fmtDays(d) { return !isFinite(d) ? 'not bound' : d < 800 ? sig(d, 6) + ' d' : sig(d / 365.25, 6) + ' yr'; }
  function fmtDate(jd) { return P.formatJd(jd, false); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function gmToKg(gm) { return gm / P.GM_SCALE * 1e9 / P.G_SI; }
  function toast(msg, ms) { var t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(function () { t.style.display = 'none'; }, ms || 3500); }
  function logEvent(msg) { var d = document.createElement('div'); d.textContent = fmtDate(T.t) + '  ' + msg; $('log').prepend(d); }
  function download(name, text) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // ---------------------------------------------------------------- position sources (i = -1 means barycentre)
  function baryAt(t, out) { for (var k = 0; k < 3; k++) out[k] = bary.x[k] + bary.v[k] * (t - bary.t); return true; }
  function getDisp(i, out) {
    if (i < 0) return baryAt(T.t, out);
    if (!T.head.alive[i]) return false;
    out[0] = T.dx[3 * i]; out[1] = T.dx[3 * i + 1]; out[2] = T.dx[3 * i + 2]; return true;
  }
  function getAt(i, out) {                       // interpolated at sampleT
    if (i < 0) return baryAt(sampleT, out);
    if (!T.head.alive[i]) return false;
    T.sample(sampleT, i, tmp6); out[0] = tmp6[0]; out[1] = tmp6[1]; out[2] = tmp6[2]; return true;
  }
  function getEv(i, out) {                       // from a stored pattern-line event
    var a = curEv, last = a.length - 3, k = i < 0 ? last : 3 * i;
    if ((i >= 0 && k >= last) || a[k] !== a[k]) return false;
    out[0] = a[k]; out[1] = a[k + 1]; out[2] = a[k + 2]; return true;
  }
  function getRef(i, out) {
    if (!ref || i < 0 || i >= ref.head.n || !ref.head.alive[i]) return false;
    out[0] = ref.dx[3 * i]; out[1] = ref.dx[3 * i + 1]; out[2] = ref.dx[3 * i + 2]; return true;
  }

  // ---------------------------------------------------------------- reference frame
  function frameAt(t, getPos, f) {
    var o = frame.origin;
    if (typeof o !== 'number' || !getPos(o, tA3)) {
      getPos(-1, tA3);
      if (o === 'gal') { var k = frame.galScale * (t - frame.tGal); tA3[0] -= GAL.vAud[0] * k; tA3[1] -= GAL.vAud[1] * k; tA3[2] -= GAL.vAud[2] * k; }
    }
    f.ox = tA3[0]; f.oy = tA3[1]; f.oz = tA3[2]; f.c = 1; f.s = 0;
    if (frame.corot >= 0 && frame.corot !== o && getPos(frame.corot, tB3)) {
      var ang = Math.atan2(tB3[1] - f.oy, tB3[0] - f.ox); f.c = Math.cos(ang); f.s = Math.sin(ang);
    }
  }
  function applyFrame(f, p, out, k) {
    var dx = p[0] - f.ox, dy = p[1] - f.oy;
    out[k] = f.c * dx + f.s * dy; out[k + 1] = -f.s * dx + f.c * dy; out[k + 2] = p[2] - f.oz;
  }

  // ---------------------------------------------------------------- orbits / parents
  function elemOf(i, p) {
    var X = T.dx, V = T.dv, s = T.head;
    return P.elements(X[3 * i] - X[3 * p], X[3 * i + 1] - X[3 * p + 1], X[3 * i + 2] - X[3 * p + 2],
      V[3 * i] - V[3 * p], V[3 * i + 1] - V[3 * p + 1], V[3 * i + 2] - V[3 * p + 2], s.gm[i] + s.gm[p]);
  }
  function dist(i, j) { var X = T.dx; return Math.hypot(X[3 * i] - X[3 * j], X[3 * i + 1] - X[3 * j + 1], X[3 * i + 2] - X[3 * j + 2]); }
  function computeParents() {
    var s = T.head, act = s.active, pr = s.primary;
    for (var a = 0; a < act.length; a++) {
      var i = act[a];
      if (i === pr || act.length < 2) { parents[i] = -1; continue; }
      var best = pr, bestHill = Infinity;
      for (var b = 0; b < act.length; b++) {
        var j = act[b];
        if (j === i || j === pr || s.gm[j] <= s.gm[i]) continue;
        var hill = dist(j, pr) * Math.cbrt(s.gm[j] / (3 * s.gm[pr]));
        if (dist(i, j) < hill && hill < bestHill && elemOf(i, j).bound) { best = j; bestHill = hill; }
      }
      parents[i] = best;
    }
  }
  function periodOf(i) {
    var p = parents[i]; if (p == null || p < 0 || !T.head.alive[p]) return 4000;
    var el = elemOf(i, p); return el.bound ? el.period : Math.max(1, 20 * el.r / el.speed);
  }
  function updateTrailIntervals() {
    computeParents();
    var o = frame.origin, c = frame.corot, pf = Infinity, act = T.head.active;
    if (typeof o === 'number' && T.head.alive[o]) pf = periodOf(o);
    if (c >= 0 && T.head.alive[c]) pf = Math.min(pf, periodOf(c));
    for (var k = 0; k < act.length; k++) {
      var i = act[k]; trails[i].interval = Math.max(0.004, Math.min(100, Math.min(periodOf(i), pf) / 360));
    }
  }

  // ---------------------------------------------------------------- trails
  function newTrail(on) { return { on: on !== false, buf: new Float64Array(3 * trailCap), cap: trailCap, len: 0, start: 0, nextT: 0, interval: 1 }; }
  function clearTrails() {
    for (var i = 0; i < trails.length; i++) {
      var tr = trails[i]; if (!tr) continue;
      if (tr.cap !== trailCap) { tr.buf = new Float64Array(3 * trailCap); tr.cap = trailCap; }
      tr.len = 0; tr.start = 0; tr.nextT = T.t;
    }
  }
  function sampleTrail(i, ts) {
    var tr = trails[i]; sampleT = ts;
    frameAt(ts, getAt, FE); if (!getAt(i, q3)) return;
    var idx = (tr.start + tr.len) % tr.cap;
    applyFrame(FE, q3, tr.buf, 3 * idx);
    if (tr.len < tr.cap) tr.len++; else tr.start = (tr.start + 1) % tr.cap;
  }

  // ---------------------------------------------------------------- pattern lines + measurements (time grids)
  function gridInsert(obj, t, val) {
    var ts = obj.times, n = ts.length;
    if (!n || t > ts[n - 1]) { ts.push(t); obj.vals.push(val); if (n >= obj.limit) { ts.shift(); obj.vals.shift(); } return true; }
    if (t < ts[0]) { ts.unshift(t); obj.vals.unshift(val); if (n >= obj.limit) { ts.pop(); obj.vals.pop(); } return true; }
    return false;
  }
  function gridNext(obj, d) {
    var ts = obj.times, n = ts.length;
    if (!n) return T.t;
    var nx = d > 0 ? ts[n - 1] + obj.interval : ts[0] - obj.interval;
    if (d * (nx - T.t) < 0) nx += d * Math.ceil(Math.abs(T.t - nx) / obj.interval) * obj.interval;   // catch up after a pause
    return nx;
  }
  function recordLink(g, t) {
    var n = T.head.n, arr = new Float64Array(3 * n + 3), act = T.head.active;
    arr.fill(NaN);
    for (var k = 0; k < act.length; k++) { var i = act[k]; T.sample(t, i, tmp6); arr[3 * i] = tmp6[0]; arr[3 * i + 1] = tmp6[1]; arr[3 * i + 2] = tmp6[2]; }
    baryAt(t, q3); arr[3 * n] = q3[0]; arr[3 * n + 1] = q3[1]; arr[3 * n + 2] = q3[2];
    gridInsert(g, t, arr);
  }
  function measureValue(m, getPos) {
    if (!getPos(m.a, va) || !getPos(m.b, vb)) return NaN;
    if (m.kind === 'dist') return Math.hypot(va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]);
    if (!getPos(m.c, vc)) return NaN;
    var ux = va[0] - vc[0], uy = va[1] - vc[1], uz = va[2] - vc[2], wx = vb[0] - vc[0], wy = vb[1] - vc[1], wz = vb[2] - vc[2];
    var cs = (ux * wx + uy * wy + uz * wz) / (Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz));
    return Math.acos(Math.max(-1, Math.min(1, cs))) / DEG;
  }
  function recordMeasure(m, t) {
    sampleT = t; var v = measureValue(m, getAt); if (v !== v) return;
    if (gridInsert(m, t, v)) {
      if (v < m.min) { m.min = v; m.minT = t; }
      if (v > m.max) { m.max = v; m.maxT = t; }
    }
  }
  function reschedule() {
    var d = T.dir, i;
    for (i = 0; i < trails.length; i++) if (trails[i]) trails[i].nextT = T.t;
    for (i = 0; i < links.length; i++) links[i].nextT = gridNext(links[i], d);
    for (i = 0; i < measures.length; i++) measures[i].nextT = gridNext(measures[i], d);
  }
  function processEvents(tA, tB, d) {
    var k, i, guard, act = T.head.active;
    if (opt.trails) {
      for (k = 0; k < act.length; k++) {
        i = act[k]; var tr = trails[i];
        if (!tr.on || (i === frame.origin && frame.corot < 0)) continue;
        guard = 0;
        while (d * (tr.nextT - tB) <= 0) {
          if (guard++ > 6) { tr.nextT = tB + d * tr.interval; break; }
          var ts = d * (tr.nextT - tA) < 0 ? tA : tr.nextT;
          sampleTrail(i, ts); tr.nextT = ts + d * tr.interval;
        }
      }
    }
    for (k = 0; k < links.length; k++) {
      var g = links[k]; if (g.paused) continue; guard = 0;
      while (d * (g.nextT - tB) <= 0 && guard++ < 5000) { if (d * (g.nextT - tA) >= 0) recordLink(g, g.nextT); g.nextT += d * g.interval; }
    }
    for (k = 0; k < measures.length; k++) {
      var m = measures[k]; guard = 0;
      while (d * (m.nextT - tB) <= 0 && guard++ < 5000) { if (d * (m.nextT - tA) >= 0) recordMeasure(m, m.nextT); m.nextT += d * m.interval; }
    }
  }

  // ---------------------------------------------------------------- advancing time
  function advanceSim(tTarget) {
    var d = Math.sign(tTarget - T.t); if (!d) return;
    if (d !== T.dir) { T.syncHead(); T.dir = d; clearTrails(); reschedule(); }
    var t0 = performance.now(), budget = ref ? 7 : 12, tStart = T.t, n = 0;
    stats.limited = false;
    for (;;) {
      var h = T.head.t, segEnd = d > 0 ? Math.min(h, tTarget) : Math.max(h, tTarget);
      if (segEnd !== T.t) { processEvents(T.t, segEnd, d); T.t = segEnd; }
      if (T.t === tTarget) break;
      if (performance.now() - t0 > budget) { stats.limited = true; break; }
      T.snap();
      var ev = P.step(T.head, d * P.chooseDt(T.head, capDt, ETA)); n++;
      if (ev) onCollision(ev);
      if (enc && d > 0) enc.mon.update(T.head);
    }
    T.updateDisplay();
    if (ref) ref.advanceTo(T.t, capDt);
    stats.steps += n; stats.simDays += Math.abs(T.t - tStart);
    if (bodySetDirty) { bodySetDirty = false; afterStateChange(true); }
  }
  function advanceBlocking(t) { for (var k = 0; k < 2000 && T.t !== t; k++) advanceSim(t); }
  function onCollision(ev) {
    var msg = meta[ev.absorbed].name + ' collided with ' + meta[ev.absorber].name + ' and merged into it';
    logEvent(msg); toast('Collision: ' + msg, 6000); bodySetDirty = true; modified = true;
    if (enc) enc.events.push(ev);
  }
  function refreshBary() { var b = P.barycenter(T.head); bary.t = T.head.t; bary.x = [b[0], b[1], b[2]]; bary.v = [b[3], b[4], b[5]]; }

  // ---------------------------------------------------------------- loading / resetting
  function defaultMeta() {
    meta = DATA.bodies.map(function (B) { return { name: B.name, key: B.key, color: B.color, radiusKm: B.radius, albedo: B.albedo, custom: false }; });
  }
  function jumpTo(jd) {
    var s = P.loadReal(DATA, jd, { gr: true, cap: capDt });
    s.collide = $('optCollide').checked;
    T = new Track(s); T.dir = dirSign; ref = null; modified = false; $('optGR').checked = true;
    enc = null; $('encLive').textContent = '';
    defaultMeta();
    var keepTrail = trails.map(function (t) { return t ? t.on : true; });
    trails = meta.map(function (m, i) { return newTrail(keepTrail[i]); });
    var n = meta.length, ok = function (i) { return i < n; };
    links = links.filter(function (g) { return g.bodies.every(ok); });
    links.forEach(function (g) { g.times = []; g.vals = []; });
    measures = measures.filter(function (m) { return ok(m.a) && ok(m.b) && (m.kind === 'dist' || ok(m.c)); });
    measures.forEach(function (m) { m.times = []; m.vals = []; m.min = Infinity; m.max = -Infinity; });
    if (typeof frame.origin === 'number' && !ok(frame.origin)) frame.origin = 0;
    if (!ok(frame.corot)) frame.corot = -1;
    if (!ok(selected)) selected = -1;
    if (!ok(cam.follow)) cam.follow = -1;
    linkSel = linkSel.filter(ok);
    frame.tGal = jd; startJd = jd;
    afterStateChange(true);
    clearTrails(); reschedule();
  }
  function afterStateChange(rebuild) {
    var s = T.head;
    if (typeof frame.origin === 'number' && !s.alive[frame.origin]) frame.origin = s.primary >= 0 ? s.primary : 'bary';
    if (frame.corot >= 0 && !s.alive[frame.corot]) frame.corot = -1;
    if (cam.follow >= 0 && !s.alive[cam.follow]) cam.follow = -1;
    if (selected >= 0 && !s.alive[selected]) selected = -1;
    refreshBary(); E0 = P.energy(s); updateTrailIntervals();
    if (rebuild) rebuildBodyUI();
  }
  // Every change to the system goes through here so the ghost comparison and bookkeeping stay consistent.
  function modify(desc, fn) {
    T.syncHead();
    if (!ref && opt.ghost) { ref = new Track(T.head.clone()); ref.dir = T.dir; }
    fn(T.head);
    P.accel(T.head); T.snap(); T.updateDisplay();
    modified = true; logEvent(desc);
    afterStateChange(true); reschedule();
  }

  // ---------------------------------------------------------------- edits
  function satellitesOf(i) { var out = []; T.head.active.forEach(function (j) { if (parents[j] === i) out.push(j); }); return out; }
  function shiftBody(s, i, dX, dV) {
    [i].concat(satellitesOf(i)).forEach(function (j) { for (var k = 0; k < 3; k++) { s.x[3 * j + k] += dX[k]; s.v[3 * j + k] += dV[k]; } });
  }
  function editDistance(i, f) {
    computeParents(); var p = parents[i]; if (p < 0) return toast('The central body has no orbit to move.');
    modify(meta[i].name + ': orbit distance × ' + f + ' (around ' + meta[p].name + ')', function (s) {
      var dX = [0, 0, 0], dV = [0, 0, 0], g = 1 / Math.sqrt(f);
      for (var k = 0; k < 3; k++) {
        dX[k] = (s.x[3 * i + k] - s.x[3 * p + k]) * (f - 1);
        dV[k] = (s.v[3 * i + k] - s.v[3 * p + k]) * (g - 1);
      }
      shiftBody(s, i, dX, dV);
    });
  }
  function editSpeed(i, f) {
    computeParents(); var p = parents[i]; if (p < 0) return toast('The central body has no orbital speed to change.');
    modify(meta[i].name + ': orbital speed × ' + f, function (s) {
      var dV = [0, 0, 0]; for (var k = 0; k < 3; k++) dV[k] = (s.v[3 * i + k] - s.v[3 * p + k]) * (f - 1);
      shiftBody(s, i, [0, 0, 0], dV);
    });
  }
  function editMass(i, f) {
    modify(meta[i].name + ': mass × ' + f, function (s) { s.gm[i] *= f; s.radius[i] *= Math.cbrt(f); meta[i].radiusKm *= Math.cbrt(f); s.refresh(); });
  }
  function removeBody(i) { modify(meta[i].name + ' removed', function (s) { s.remove(i); }); }
  function addBody() {
    var s0 = T.head, pr = s0.primary;
    if (s0.n >= CAP) return toast('Body limit reached.');
    var unit = { earth: DATA.bodies[3].gm, jupiter: DATA.bodies[6].gm, sun: DATA.bodies[0].gm }[$('nbUnit').value];
    var mass = parseFloat($('nbMass').value), d = parseFloat($('nbDist').value), lon = parseFloat($('nbLon').value) * DEG;
    var inc = parseFloat($('nbInc').value) * DEG, sp = parseFloat($('nbSpeed').value) / 100, name = $('nbName').value.trim() || 'Body';
    if (!(mass >= 0) || !(d > 0) || !isFinite(lon) || !isFinite(inc) || !isFinite(sp)) return toast('Please fill in valid numbers.');
    var gm = mass * unit * P.GM_SCALE, mE = mass * unit / DATA.bodies[3].gm, rKm;
    if (mE < 2) rKm = 6371 * Math.pow(Math.max(mE, 1e-6), 0.28); else if (mE < 130) rKm = 7735 * Math.pow(mE / 2, 0.59);
    else if (mE < 26000) rKm = 80000; else rKm = 695700 * Math.pow(mE / 332946, 0.8);
    modify('Added ' + name + ' (' + mass + ' ' + $('nbUnit').selectedOptions[0].text + ') at ' + d + ' AU', function (s) {
      var vc0 = Math.sqrt((s.gm[pr] + gm) / d) * sp, st = [0, 0, 0, 0, 0, 0];
      var px = Math.cos(lon), py = Math.sin(lon), ux = -Math.sin(lon) * Math.cos(inc), uy = Math.cos(lon) * Math.cos(inc), uz = Math.sin(inc);
      st[0] = s.x[3 * pr] + d * px; st[1] = s.x[3 * pr + 1] + d * py; st[2] = s.x[3 * pr + 2];
      st[3] = s.v[3 * pr] + vc0 * ux; st[4] = s.v[3 * pr + 1] + vc0 * uy; st[5] = s.v[3 * pr + 2] + vc0 * uz;
      var i = s.add(gm, rKm / AU, st);
      meta[i] = { name: name, key: 'custom' + i, color: EXTRA_COLORS[(i - DATA.bodies.length) % EXTRA_COLORS.length], radiusKm: rKm, albedo: 0.3, custom: true };
      trails[i] = newTrail(true); trails[i].nextT = T.t;
      selected = i;
    });
  }

  // ---------------------------------------------------------------- body info
  function sunSlot() { return T.head.alive[0] ? 0 : -1; }
  function selectedInfoHtml() {
    var i = selected, s = T.head; if (i < 0 || !s.alive[i]) return null;
    var m = meta[i], kg = gmToKg(s.gm[i]), mE = s.gm[i] / (DATA.bodies[3].gm * P.GM_SCALE), h = '';
    var kv = function (a, b) { h += '<span>' + a + '</span><span>' + b + '</span>'; };
    h += '<b style="color:' + m.color + '">' + esc(m.name) + '</b><div class="kv">';
    kv('Mass', kg.toExponential(4) + ' kg (' + sig(mE, 4) + ' Earths)');
    kv('Radius', fmtKm(m.radiusKm) + (m.custom ? ' (estimate)' : ''));
    var p = parents[i], sun = sunSlot();
    if (sun >= 0 && i !== sun) { var ds = dist(i, sun); kv('Distance to Sun', sig(ds, 7) + ' AU'); kv('', fmtKm(ds * AU) + ' · ' + fmtLight(ds)); }
    if (p != null && p >= 0 && s.alive[p]) {
      var el = elemOf(i, p);
      kv('Orbits', esc(meta[p].name));
      kv('Speed', sig(el.speed * AU / 86400, 5) + ' km/s');
      kv('Average distance (a)', el.bound ? fmtAU(el.a) : 'escaping');
      kv('Eccentricity', sig(el.e, 5));
      kv('Tilt to ecliptic', sig(el.inc / DEG, 4) + '°');
      kv('Period', fmtDays(el.period));
      kv('Closest / farthest', fmtAU(el.peri) + ' / ' + (el.bound ? fmtAU(el.apo) : '∞'));
    } else {
      var vb2 = Math.hypot(T.dv[3 * i] - bary.v[0], T.dv[3 * i + 1] - bary.v[1], T.dv[3 * i + 2] - bary.v[2]);
      getDisp(-1, q3);
      kv('From barycentre', fmtKm(Math.hypot(T.dx[3 * i] - q3[0], T.dx[3 * i + 1] - q3[1], T.dx[3 * i + 2] - q3[2]) * AU));
      kv('Speed about barycentre', sig(vb2 * AU / 86400 * 1000, 4) + ' m/s');
      kv('Speed through galaxy', sig(GAL.speed, 4) + ' km/s');
    }
    if (sun >= 0 && i !== sun) {
      var d2 = dist(i, sun), S = 1361 / (d2 * d2), Teq = Math.pow(S * (1 - m.albedo) / (4 * 5.670374e-8), 0.25);
      kv('Sunlight', sig(S, 4) + ' W/m² (' + sig(S / 1361 * 100, 3) + "% of Earth's average)");
      kv('Temperature, no greenhouse', Math.round(Teq) + ' K (' + Math.round(Teq - 273.15) + ' °C)');
    }
    h += '</div>';
    // strongest pulls
    var rows = [], rad = m.radiusKm / AU;
    s.active.forEach(function (j) {
      if (j === i) return; var r = dist(i, j);
      rows.push({ n: meta[j].name, g: s.gm[j] / (r * r) * AU * 1000 / (86400 * 86400), tide: 2 * s.gm[j] * rad / (r * r * r) * AU * 1000 / (86400 * 86400) });
    });
    rows.sort(function (a, b) { return b.tide - a.tide; });
    if (rows.length) {
      h += '<table style="margin-top:4px"><tr><th>Pull from</th><th>gravity m/s²</th><th>tide m/s²</th></tr>';
      rows.slice(0, 5).forEach(function (r) { h += '<tr><td>' + esc(r.n) + '</td><td class="mono">' + r.g.toExponential(3) + '</td><td class="mono">' + r.tide.toExponential(3) + '</td></tr>'; });
      h += '</table>';
    }
    return h;
  }

  // ---------------------------------------------------------------- UI lists
  function aliveList() { return T.head.active.slice(); }
  function fillSelect(sel, items, value) {
    sel.innerHTML = items.map(function (it) { return '<option value="' + it[0] + '">' + esc(it[1]) + '</option>'; }).join('');
    sel.value = String(value); if (sel.selectedIndex < 0) sel.selectedIndex = 0;
  }
  var bodyCells = {};
  function rebuildBodyUI() {
    var act = aliveList(), bodies = act.map(function (i) { return [i, meta[i].name]; });
    fillSelect($('frameOrigin'), bodies.concat([['bary', 'Solar System barycentre'], ['gal', 'Milky Way (galactic motion)']]), frame.origin);
    fillSelect($('frameCorot'), [[-1, 'nothing']].concat(bodies), frame.corot);
    var keep = function (id, def) { var v = $(id).value; fillSelect($(id), bodies, v !== '' && T.head.alive[+v] ? v : def); };
    keep('mA', 3); keep('mB', 5); keep('mC', 3); keep('encMover', 6); keep('encTarget', 3);
    $('galRow').style.display = frame.origin === 'gal' ? '' : 'none';
    // body table
    var tb = $('bodyTable'); tb.innerHTML = '<tr><th>Body</th><th>from Sun (AU)</th><th>km/s</th><th>trail</th></tr>'; bodyCells = {};
    act.forEach(function (i) {
      var tr = document.createElement('tr'); tr.dataset.i = i;
      tr.innerHTML = '<td><span class="dot" style="background:' + meta[i].color + '"></span>' + esc(meta[i].name) + '</td><td class="mono"></td><td class="mono"></td><td><input type="checkbox"' + (trails[i].on ? ' checked' : '') + '></td>';
      tr.addEventListener('click', function (e) { if (e.target.tagName !== 'INPUT') { selected = i; updateUi(); } });
      tr.querySelector('input').addEventListener('change', function (e) { trails[i].on = e.target.checked; trails[i].len = 0; trails[i].nextT = T.t; });
      tb.appendChild(tr); bodyCells[i] = tr;
    });
    // link chips
    linkSel = linkSel.filter(function (i) { return T.head.alive[i]; });
    var ch = $('linkChips'); ch.innerHTML = '';
    act.forEach(function (i) {
      var c = document.createElement('span'); c.className = 'chip' + (linkSel.indexOf(i) >= 0 ? ' on' : ''); c.textContent = meta[i].name;
      c.addEventListener('click', function () { var k = linkSel.indexOf(i); if (k >= 0) linkSel.splice(k, 1); else linkSel.push(i); c.classList.toggle('on'); });
      ch.appendChild(c);
    });
    rebuildLinkList(); rebuildMeasureList();
  }
  function linkTitle(g) { return g.bodies.map(function (i) { return meta[i].name; }).join(' – ') + ' · every ' + g.interval + ' d'; }
  function rebuildLinkList() {
    var box = $('linkList'); box.innerHTML = '';
    links.forEach(function (g) {
      var d = document.createElement('div'); d.className = 'item';
      d.innerHTML = '<div><span class="dot" style="background:' + g.color + '"></span><b>' + esc(linkTitle(g)) + '</b></div><div class="hint cnt"></div><div class="row"><button class="p"></button><button class="c">Clear lines</button><button class="x">CSV</button><button class="d danger">Delete</button></div>';
      var pb = d.querySelector('.p'); pb.textContent = g.paused ? 'Resume' : 'Pause';
      pb.addEventListener('click', function () { g.paused = !g.paused; g.nextT = gridNext(g, T.dir); pb.textContent = g.paused ? 'Resume' : 'Pause'; });
      d.querySelector('.c').addEventListener('click', function () { g.times = []; g.vals = []; g.nextT = T.t; });
      d.querySelector('.x').addEventListener('click', function () { exportLink(g); });
      d.querySelector('.d').addEventListener('click', function () { links.splice(links.indexOf(g), 1); rebuildLinkList(); });
      g.cntEl = d.querySelector('.cnt'); box.appendChild(d);
    });
  }
  function addLink(bodies, interval, color, closed) {
    var g = { bodies: bodies.slice(), interval: interval, color: color, closed: closed, paused: false, times: [], vals: [], limit: 20000, nextT: T.t };
    links.push(g); recordLink(g, T.t); g.nextT = gridNext(g, T.dir); rebuildLinkList(); return g;
  }
  function exportLink(g) {
    var pairs = []; for (var k = 0; k + 1 < g.bodies.length; k++) pairs.push([g.bodies[k], g.bodies[k + 1]]);
    if (g.closed && g.bodies.length > 2) pairs.push([g.bodies[g.bodies.length - 1], g.bodies[0]]);
    var out = 'date,julian_date,' + pairs.map(function (p) { return 'dist_' + meta[p[0]].name + '_' + meta[p[1]].name + '_AU'; }).join(',') + '\n';
    for (var e = 0; e < g.times.length; e++) {
      curEv = g.vals[e];
      out += P.formatJd(g.times[e], true) + ',' + g.times[e].toFixed(5) + ',' + pairs.map(function (p) {
        return getEv(p[0], va) && getEv(p[1], vb) ? Math.hypot(va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]).toFixed(9) : '';
      }).join(',') + '\n';
    }
    download('pattern_' + g.bodies.map(function (i) { return meta[i].name; }).join('-') + '.csv', out);
  }
  function measureTitle(m) {
    return m.kind === 'dist' ? meta[m.a].name + ' ↔ ' + meta[m.b].name : 'Angle ' + meta[m.a].name + ' – ' + meta[m.b].name + ' seen from ' + meta[m.c].name;
  }
  function fmtMeasure(m, v) { return v !== v ? '—' : m.kind === 'dist' ? fmtAU(v) : sig(v, 5) + '°'; }
  function rebuildMeasureList() {
    var box = $('measureList'); box.innerHTML = '';
    measures.forEach(function (m) {
      var d = document.createElement('div'); d.className = 'item' + (m === selMeasure ? ' sel' : ''); d.style.cursor = 'pointer';
      d.innerHTML = '<div><b>' + esc(measureTitle(m)) + '</b></div><div class="mono now"></div><div class="hint mm"></div><div class="row"><button class="x">CSV</button><button class="c">Clear log</button><button class="d danger">Delete</button></div>';
      d.addEventListener('click', function (e) { if (e.target.tagName !== 'BUTTON') { selMeasure = m; rebuildMeasureList(); drawChart(); } });
      d.querySelector('.x').addEventListener('click', function () {
        var out = 'date,julian_date,' + (m.kind === 'dist' ? 'distance_AU,distance_km' : 'angle_deg') + '\n';
        for (var k = 0; k < m.times.length; k++) out += P.formatJd(m.times[k], true) + ',' + m.times[k].toFixed(5) + ',' + (m.kind === 'dist' ? m.vals[k].toFixed(9) + ',' + (m.vals[k] * AU).toFixed(1) : m.vals[k].toFixed(6)) + '\n';
        download('measure_' + measureTitle(m).replace(/[^A-Za-z0-9]+/g, '_') + '.csv', out);
      });
      d.querySelector('.c').addEventListener('click', function () { m.times = []; m.vals = []; m.min = Infinity; m.max = -Infinity; m.nextT = T.t; });
      d.querySelector('.d').addEventListener('click', function () { measures.splice(measures.indexOf(m), 1); if (selMeasure === m) selMeasure = measures[0] || null; rebuildMeasureList(); drawChart(); });
      m.nowEl = d.querySelector('.now'); m.mmEl = d.querySelector('.mm'); box.appendChild(d);
    });
  }
  function addMeasure(kind, a, b, c) {
    var m = { kind: kind, a: a, b: b, c: c, interval: Math.max(0.001, parseFloat($('logEvery').value) || 1), times: [], vals: [], limit: 200000, min: Infinity, max: -Infinity, minT: 0, maxT: 0, nextT: T.t };
    measures.push(m); selMeasure = m; recordMeasureNow(m); m.nextT = gridNext(m, T.dir); rebuildMeasureList(); return m;
  }
  function recordMeasureNow(m) { recordMeasure(m, T.t); }
  function drawChart() {
    var c = $('chart'), g = c.getContext('2d'), W = c.width, H = c.height, m = selMeasure;
    g.clearRect(0, 0, W, H);
    if (!m || m.times.length < 2) { $('chartLbl').textContent = m ? 'Collecting data for the chart…' : 'Add a measurement, then click it to chart it over time.'; return; }
    var n = m.times.length, t0 = m.times[0], t1 = m.times[n - 1], lo = Infinity, hi = -Infinity, k;
    var stepK = Math.max(1, Math.floor(n / 1200));
    for (k = 0; k < n; k++) { var v = m.vals[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi - lo < 1e-12) { hi += 1e-6; lo -= 1e-6; }
    g.strokeStyle = '#263042'; g.beginPath(); g.moveTo(0, H - 14.5); g.lineTo(W, H - 14.5); g.stroke();
    g.strokeStyle = '#6cb6ff'; g.lineWidth = 1.2; g.beginPath();
    for (k = 0; k < n; k += stepK) {
      var x = (m.times[k] - t0) / (t1 - t0) * (W - 4) + 2, y = (H - 18) - (m.vals[k] - lo) / (hi - lo) * (H - 34) + 0;
      if (k === 0) g.moveTo(x, y + 2); else g.lineTo(x, y + 2);
    }
    g.stroke();
    g.fillStyle = '#8a96aa'; g.font = '10px Consolas,monospace';
    g.textAlign = 'left'; g.fillText('max ' + fmtMeasure(m, hi), 3, 10); g.fillText(fmtDate(t0), 3, H - 3);
    g.textAlign = 'right'; g.fillText(fmtDate(t1), W - 3, H - 3); g.fillText('min ' + fmtMeasure(m, lo), W - 3, 10);
    $('chartLbl').textContent = measureTitle(m) + ' — ' + n + ' logged values';
  }


  // ---------------------------------------------------------------- encounter lab (send one body towards another)
  var EN = window.Encounter, enc = null, batch = null, showTab = function () {};
  var SIDE_TXT = { behind: 'behind it', ahead: 'in front of it', sun: 'on its Sun side', out: 'on its far side from the Sun', above: 'above it', below: 'below it' };
  function numOf(id) { var v = parseFloat($(id).value); return isFinite(v) ? v : NaN; }
  function fmtSpan(d) { return d < 2 / 24 ? sig(d * 1440, 3) + ' minutes' : d < 2 ? sig(d * 24, 3) + ' hours' : sig(d, 3) + ' days'; }
  function encDays(d) { return !isFinite(d) ? 'not bound' : d < 800 ? sig(d, 4) + ' days' : sig(d / 365.25, 4) + ' years'; }
  function alongTxt(x) { return Math.abs(x) < 5e-4 ? 'none yet' : (x >= 0 ? '+' : '−') + sig(Math.abs(x), 3) + ' km/s · ' + (x >= 0 ? 'sped up' : 'slowed down'); }
  function tempC(dAU, albedo) { return Math.round(Math.pow(1361 / (dAU * dAU) * (1 - albedo) / (4 * 5.670374e-8), 0.25) - 273.15); }
  function encRead() {
    return { mover: +$('encMover').value, target: +$('encTarget').value, start: $('encStart').value, startDist: numOf('encD'), startSide: $('encSide').value,
      speedKms: numOf('encV'), passKm: numOf('encB') * 1e6, passSide: $('encPass').value, cap: capDt, names: meta.map(function (m) { return m ? m.name : ''; }) };
  }
  function encHint() {
    var o = encRead(), s = T.head; $('encPlaced').style.display = o.start === 'placed' ? '' : 'none';
    if (!s.alive[o.mover] || !s.alive[o.target] || o.mover === o.target || !(o.speedKms > 0)) { $('encTrip').textContent = ''; return; }
    var D = o.start === 'placed' ? o.startDist : dist(o.mover, o.target), days = D * AU / (o.speedKms * 86400);
    $('encTrip').textContent = 'Trip: ' + sig(D, 4) + ' AU at ' + o.speedKms + ' km/s takes about ' + fmtSpan(days) + '.';
  }
  function encSetup(o, cb) {
    o = o || encRead();
    if (!(o.passKm >= 0)) return toast('Enter the closest pass in million km (0 = direct hit).');
    T.syncHead(); setPlaying(false); $('encLive').textContent = 'Working out the path…';
    setTimeout(function () {
      var base = T.head.clone(), pl = EN.plan(base, o);
      if (!pl.ok) { $('encLive').textContent = pl.msg; toast(pl.msg, 7000); if (cb) cb(null); return; }
      var mv = meta[pl.mover].name, tg = meta[pl.target].name;
      encBegin(pl, base, mv + ' sent towards ' + tg + ' at ' + o.speedKms + ' km/s, closest pass ' + (pl.hit ? 'a direct hit' : fmtKm(pl.b * AU) + ' ' + SIDE_TXT[pl.passSide]));
      if (cb) cb(enc);
    }, 30);
  }
  function encBegin(pl, base, desc) {
    {
      modify(desc, function (s) { EN.applyPlan(s, pl); });
      showTab('encounter');
      enc = { pl: pl, base: base, events: [], mon: new EN.Monitor(T.head, pl.mover, pl.target, { geoAlbedo: geoAlbedo(pl.mover) }) };
      [pl.mover].concat(pl.kids).forEach(function (j) { if (trails[j]) { trails[j].len = 0; trails[j].nextT = T.t; } });
      selected = pl.target;
      if (!measures.some(function (m) { return m.kind === 'dist' && ((m.a === pl.mover && m.b === pl.target) || (m.a === pl.target && m.b === pl.mover)); })) {
        var m = addMeasure('dist', pl.mover, pl.target); m.interval = Math.max(0.001, Math.min(1, pl.T / 400)); m.nextT = gridNext(m, T.dir);
      }
      var sun = sunSlot();
      if (sun >= 0 && frame.origin === sun && frame.corot < 0) {          // look from above with both bodies in view
        cam.follow = -1; cam.off = [0, 0, 0]; cam.el = Math.PI / 2; cam.yaw = 0;
        fit(Math.max(0.3, 1.2 * Math.max(pl.mover === sun ? 0 : dist(pl.mover, sun), pl.target === sun ? 0 : dist(pl.target, sun))));
      }
      var want = pl.T / 15, best = null;                                    // arrive in roughly 15 seconds of watching
      [].forEach.call($('speed').options, function (x) { var v = +x.value; if (best === null || Math.abs(Math.log(v / want)) < Math.abs(Math.log(best / want))) best = v; });
      setRate(best); dirSign = 1; $('btnRev').classList.remove('on');
      setPlaying(true); updateUi();
    }
  }
  // While the pass is happening, run slowly enough to watch it
  function encRate() {
    if (!enc || dirSign < 0 || !$('encSlow').checked) return rate;
    var m = enc.mon, pl = enc.pl, s = T.head, a = pl.mover, b = pl.target, r = rate, sun = pl.sun;
    if (!s.alive[a]) return rate;
    if (sun >= 0 && s.alive[sun] && a !== sun && dist(a, sun) < 0.3) {     // the mover skimming past, or falling into, the Sun
      var ws = Math.hypot(T.dv[3 * a] - T.dv[3 * sun], T.dv[3 * a + 1] - T.dv[3 * sun + 1], T.dv[3 * a + 2] - T.dv[3 * sun + 2]);
      if (ws > 0) r = Math.min(r, Math.max(dist(a, sun) / ws / 2, 0.01));
    }
    if (m.ended || m.passOver || !s.alive[b]) return r;
    if (m.closing < 0 && T.t - m.tMin > 20 * m.dMin / Math.max(m.vMin, 1e-9)) return r;
    var w = Math.hypot(T.dv[3 * a] - T.dv[3 * b], T.dv[3 * a + 1] - T.dv[3 * b + 1], T.dv[3 * a + 2] - T.dv[3 * b + 2]); if (!(w > 0)) return r;
    return Math.min(r, Math.max(dist(a, b) / w / 2, pl.b / w / 1.5));
  }
  function moonText(mn, tg, mv) {
    var n = (meta[mn.slot].key === 'moon' ? 'The ' : '') + esc(meta[mn.slot].name), f = mn.fate;
    if (f.code === 'gone') return n + ' was destroyed in a collision.';
    if (f.code === 'orbits') return f.around === enc.pl.target ? n + ' still circles ' + tg + ' (one lap took ' + encDays(mn.before) + ', now ' + encDays(f.period) + ').' : n + ' was pulled away and now circles ' + mv + '.';
    if (f.code === 'sun') return n + ' was pulled away from ' + tg + ' and now circles the Sun on its own.';
    return n + ' was pulled away from ' + tg + ' and is leaving the Solar System.';
  }
  function encVerdict(r, approaching) {
    var pl = enc.pl, mv = esc(meta[pl.mover].name), tg = esc(meta[pl.target].name), out = [], f = r.fate, b = r.before, a = r.after;
    if (f.code === 'gone') out.push(tg + ' was destroyed in a collision.');
    else if (f.code === 'orbits') out.push(tg + ' was captured: it now circles ' + mv + ' every ' + encDays(f.period) + '.');
    else if (f.code === 'escape') out.push(tg + ' has been thrown out of the Solar System. It is leaving at ' + sig(f.vInfKms, 3) + ' km/s.');
    else if (f.code === 'sun' && b && a) {
      var t = tg + ' still circles the Sun. Its year went from ' + encDays(b.period) + ' to ' + encDays(a.period) + '.';
      if (r.passOver && r.pushAlongKms < 0 && a.period < b.period) t += ' It was slowed, so it dropped closer to the Sun, where orbits are shorter and faster.';
      if (r.passOver && r.pushAlongKms > 0 && a.period > b.period) t += ' It was sped up, so it climbed farther from the Sun, where orbits are longer and slower.';
      out.push(t);
    }
    r.moons.forEach(function (mn) { out.push(moonText(mn, tg, mv)); });
    var g = r.moverFate;
    if (g.code === 'sun') out.push(mv + ' is now on an orbit round the Sun that takes ' + encDays(g.period) + ', between ' + sig(g.peri, 3) + ' and ' + sig(g.apo, 3) + ' AU.');
    else if (g.code === 'escape') out.push(mv + ' is on a path out of the Solar System (it will leave at ' + sig(g.vInfKms, 3) + ' km/s).');
    else if (g.code === 'gone') {
      var end = r.events.filter(function (ev) { return ev.absorbed === pl.mover; })[0];
      out.push(end ? mv + ' fell into ' + (end.absorber === pl.sun ? 'the Sun' : esc(meta[end.absorber].name)) + ' on ' + fmtDate(end.t) + (end.absorber === pl.sun ? ', moving at ' + sig(enc.mon.vs * EN.KMS, 3) + ' km/s.' : '.') : mv + ' was destroyed in a collision.');
    }
    r.events.filter(function (ev) { return ev.absorbed !== pl.mover; }).forEach(function (ev) { out.push(esc(meta[ev.absorbed].name) + ' collided with ' + esc(meta[ev.absorber].name) + ' on ' + fmtDate(ev.t) + '.'); });
    if (!approaching && !r.passOver && f.code !== 'gone') out.push('The two are still close, so these numbers are still changing.');
    return out;
  }
  function encReportHtml() {
    var pl = enc.pl, mon = enc.mon, s = T.head, r = EN.summarize(enc.base, s, mon, pl, enc.events);
    var mv = esc(meta[pl.mover].name), tg = esc(meta[pl.target].name), h = '', both = s.alive[pl.mover] && s.alive[pl.target];
    var approaching = both && mon.prev && mon.tMin === mon.prev.t && mon.closing > 0;
    var kv = function (a, b) { h += '<span>' + a + '</span><span>' + b + '</span>'; };
    h += '<b>' + mv + ' → ' + tg + '</b><div class="hint">' + (pl.placed ? mv + ' was first placed ' + sig(pl.D0, 3) + ' AU from ' + tg + '. ' : '')
      + (pl.own ? mv + ' keeps its own speed of ' + sig(pl.launchKms, 4) + ' km/s round the Sun. Only its direction was turned, by ' + sig(pl.turnDeg, 3) + '°, on ' + fmtDate(pl.t0) + ', the day the line-up works. Gravity does the rest: it gains speed as it falls towards the Sun.</div><div class="kv">' : '')
      + (pl.own ? '' : mv + ' was given a speed of ' + sig(pl.launchKms, 4) + ' km/s' + (pl.sun >= 0 ? ' round the Sun' : '') + ', a change of ' + sig(pl.changeKms, 4) + ' km/s from its real motion. Since that push everything moves by gravity alone.'
      + (pl.sideChanged ? ' The pass was set ' + SIDE_TXT[pl.passSide] + ', because the side you chose lies along the direction of approach.' : '') + '</div><div class="kv">');
    if (s.alive[pl.mover] && pl.sun >= 0 && s.alive[pl.sun]) kv(mv + '’s speed round the Sun now', sig(mon.vs * EN.KMS, 4) + ' km/s · ' + sig(mon.ds, 4) + ' AU from it');
    if (both) {
      kv('Apart now', fmtAU(mon.d) + (mon.d >= 0.01 ? ' · ' + fmtKm(mon.d * AU) : ''));
      kv(mon.closing >= 0 ? 'Closing at' : 'Moving apart at', sig(Math.abs(mon.closing) * EN.KMS, 4) + ' km/s');
      kv(mv + '’s pull on ' + tg + ' now', (mon.pull * EN.MS2).toExponential(2) + ' m/s²' + (mon.sunPull > 0 ? ' · ' + sig(100 * mon.pull / mon.sunPull, 3) + '% of the Sun’s' : ''));
    }
    kv(approaching ? 'Closest so far' : 'Closest pass', fmtKm(r.dMinKm) + (approaching ? '' : ' on ' + fmtDate(r.tMin)));
    if (!approaching) kv('Speed at the closest pass', sig(r.vMinKms, 4) + ' km/s');
    kv('Strongest pull' + (approaching ? ' so far' : ''), r.pullMax.toExponential(2) + ' m/s²' + (isFinite(r.pullVsSun) ? ' · ' + sig(r.pullVsSun, 3) + ' × the Sun’s' : ''));
    if (!approaching) kv('Pull above half of that for', fmtSpan(r.halfDays));
    kv('Push given to ' + tg + (r.passOver ? ' by the pass' : ' so far'), sig(r.pushKms, 3) + ' km/s');
    kv('… along its path', alongTxt(r.pushAlongKms));
    h += '</div>';
    var b = r.before, a = r.after;
    if (b) {
      var ok = a && r.fate.code === 'sun', alb = meta[pl.target].albedo, light = pl.sun === 0;
      var row = function (name, x, y) { h += '<tr><td>' + name + '</td><td class="mono">' + x + '</td><td class="mono">' + (ok ? y : '—') + '</td></tr>'; };
      var pct = function (d) { return sig(100 / (d * d), 3) + '%'; };
      h += '<table style="margin-top:4px"><tr><th>' + tg + '’s orbit</th><th>before</th><th>now</th></tr>';
      row('Year length', encDays(b.period), ok && encDays(a.period));
      row('Average distance from Sun', sig(b.a, 4) + ' AU', ok && sig(a.a, 4) + ' AU');
      row('Shape (0 = circle)', sig(b.e, 3), ok && sig(a.e, 3));
      row('Closest / farthest from Sun', sig(b.peri, 3) + ' / ' + sig(b.apo, 3) + ' AU', ok && sig(a.peri, 3) + ' / ' + sig(a.apo, 3) + ' AU');
      row('Average speed', sig(b.meanKms, 4) + ' km/s', ok && sig(a.meanKms, 4) + ' km/s');
      if (light) {
        row('Sunlight, closest / farthest', pct(b.peri) + ' / ' + pct(b.apo), ok && pct(a.peri) + ' / ' + pct(a.apo));
        row('Temperature, no greenhouse', tempC(b.peri, alb) + ' / ' + tempC(b.apo, alb) + ' °C', ok && tempC(a.peri, alb) + ' / ' + tempC(a.apo, alb) + ' °C');
      }
      h += '</table>';
      if (light) h += '<div class="hint">Sunlight is in % of what Earth gets today on average.</div>';
    }
    h += '<div style="margin-top:4px">' + encVerdict(r, approaching).map(function (t) { return '<div>• ' + t + '</div>'; }).join('') + '</div>';
    return h + encExtrasHtml(r);
  }
  // ---- extra measurements shown under the encounter report
  var GEO_ALB = { mercury: 0.142, venus: 0.689, earth: 0.434, moon: 0.12, mars: 0.17, jupiter: 0.538, saturn: 0.499, uranus: 0.488, neptune: 0.442, pluto: 0.52 };
  function geoAlbedo(i) { var m = meta[i]; return GEO_ALB[m.key] || Math.max(0.05, 2 / 3 * (m.albedo || 0.3)); }
  function hms(sec) { var x = Math.round(sec), z = function (n) { return (n < 10 ? '0' : '') + n; }; return Math.floor(x / 3600) + ' h ' + z(Math.floor(x % 3600 / 60)) + ' m ' + z(x % 60) + ' s'; }
  // Day from noon to noon, worked out from the orbit. The planet's own spin (23 h 56 m 4 s for Earth) is left as it is.
  function solarDay(o, mu) {
    if (!o || !o.bound) return null;
    var SID = 86164.0905, spin = 2 * Math.PI / SID, hh = Math.sqrt(mu * o.a * (1 - o.e * o.e)), day = function (r) { return 2 * Math.PI / (spin - hh / (r * r) / 86400); };
    return { mean: SID / (1 - SID / (o.period * 86400)), longest: day(o.peri), shortest: day(o.apo) };
  }
  function lightWord(L) { return L >= 0.1 ? 'as bright as a cloudy day' : L >= 0.01 ? 'as bright as a dull, overcast day' : L >= 3.4e-5 ? 'like twilight' : L >= 2.5e-6 ? 'brighter than a full Moon' : 'fainter than a full Moon'; }
  function encExtrasHtml(r) {
    var pl = enc.pl, s = T.head, mv = esc(meta[pl.mover].name), tg = esc(meta[pl.target].name), h = '', sun = pl.sun;
    var head = function (t) { h += '<div style="margin-top:6px"><b>' + t + '</b></div>'; }, line = function (t) { h += '<div>' + t + '</div>'; };
    var light = enc.base.gm[pl.mover] >= enc.base.gm[pl.target] ? tg : mv;
    head('Would ' + light + ' survive?');
    line('Touching: ' + fmtKm(r.touchKm) + '. Break-up distance: ' + fmtKm(r.rocheKm) + '. Closest pass: ' + fmtKm(r.dMinKm) + ' → '
      + (r.dMinKm <= r.touchKm ? '<span class="bad">they collide.</span>' : r.insideRoche ? '<span class="bad">inside the break-up distance: ' + light + ' would be pulled apart. The simulator does not model that.</span>' : '<span class="ok">outside: ' + light + ' stays in one piece.</span>'));
    if (isFinite(r.tideM)) line('Tide raised on ' + tg + ' at the closest point: about ' + (r.tideM >= 2000 ? sig(r.tideM / 1000, 3) + ' km' : sig(r.tideM, 3) + ' m') + ' from low to high, if the sea had time to follow (the Moon raises 0.54 m). Things on the side facing '
      + mv + ' weigh ' + sig(100 * r.tideAcc / 9.81, 2) + '% less.');
    var li = r.light;
    if (li.max > 0) {
      head(mv + ' in ' + tg + '’s sky');
      line('At its brightest (' + fmtDate(li.t) + '): ' + sig(li.angDeg, 3) + '° wide (the Moon is 0.5°), ' + Math.round(li.litPct) + '% lit, ' + Math.round(li.elongDeg) + '° from the Sun. Its light on ' + tg + ': '
        + (100 * li.max).toPrecision(2) + '% of full sunlight, ' + lightWord(li.max) + '.');
      line('It lights about ' + Math.round(100 * li.elongDeg / 180) + '% of the night side. Brighter than a dull day for ' + fmtSpan(li.daysDay) + '; brighter than twilight for ' + fmtSpan(li.daysTwilight) + '; brighter than a full Moon for ' + fmtSpan(li.daysMoon) + '.');
    }
    if (meta[pl.target].key === 'earth' && r.before && sun >= 0) {
      var mu = enc.base.gm[sun] + enc.base.gm[pl.target], d0 = solarDay(r.before, mu), d1 = r.fate.code === 'sun' ? solarDay(r.after, mu) : null;
      head('Length of the day (noon to noon)');
      line('Before: ' + hms(d0.mean) + ' on average; longest ' + hms(d0.longest) + ', shortest ' + hms(d0.shortest) + '.');
      line(d1 ? 'Now: ' + hms(d1.mean) + ' on average; shortest ' + hms(d1.shortest) + ', longest ' + (d1.longest > 0 && d1.longest < 864000 ? hms(d1.longest) + '.'
        : 'has no limit: at its closest to the Sun, Earth swings round the Sun faster than it turns, so for a while the Sun stops and moves backwards in the sky.') : 'Now: no regular day, because Earth no longer circles the Sun.');
      h += '<div class="hint">Earth’s own spin (one turn in 23 h 56 m 4 s) is not changed by the pull, because gravity pulls every part of Earth almost equally. The day changes only because Earth now moves differently round the Sun. Tides could change the spin a little; the simulator does not model that.</div>';
    }
    var near = r.passes.filter(function (x) { return x.km < AU; });
    if (near.length) {
      head('Every pass of ' + mv + ' by ' + tg + ' (within 1 AU)');
      near.slice(0, 10).forEach(function (x) { line(fmtDate(x.t) + ' — ' + fmtKm(x.km) + ' at ' + sig(x.kms, 3) + ' km/s'); });
      if (near.length > 10) line('… and ' + (near.length - 10) + ' more');
    }
    if (r.perihelia.length) {
      head(mv + '’s closest points to the Sun');
      r.perihelia.slice(0, 8).forEach(function (x) {
        var rs = x.au / r.sun.radiusAU;
        line(fmtDate(x.t) + ' — ' + sig(x.au, 3) + ' AU (' + sig(rs, 3) + ' Sun radii) at ' + sig(x.kms, 3) + ' km/s' + (rs < 2.5 && rs > 1 ? ' <span class="bad">· that close, ' + mv + ' would be pulled apart</span>' : ''));
      });
    }
    if (sun >= 0) {
      head('The Sun');
      line('It normally drifts at ' + sig(r.sun.v0, 3) + ' m/s around the centre of the whole system. Fastest so far: ' + sig(r.sun.vMax, 3) + ' m/s (' + fmtDate(r.sun.tMax) + ').'
        + (r.sun.massGainPct > 1e-9 ? ' It has swallowed ' + mv + ': its mass grew by ' + sig(r.sun.massGainPct, 3) + '%.' : ''));
      var rows = '', skip = {}; skip[pl.mover] = 1; skip[pl.target] = 1; skip[sun] = 1; r.moons.forEach(function (m) { skip[m.slot] = 1; });
      for (var j = 0; j < enc.base.n; j++) {
        if (skip[j] || !enc.base.alive[j]) continue;
        var b = EN.describeOrbit(enc.base, j, sun); if (!b || !b.bound) continue;
        var a = s.alive[j] && s.alive[sun] ? EN.describeOrbit(s, j, sun) : null;
        rows += '<tr><td>' + esc(meta[j].name) + '</td><td class="mono">' + encDays(b.period) + '</td><td class="mono">' + (!s.alive[j] ? 'destroyed' : a && a.bound ? encDays(a.period) : 'thrown out') + '</td></tr>';
      }
      if (rows) h += '<table style="margin-top:4px"><tr><th>Other planets: one lap of the Sun</th><th>before</th><th>now</th></tr>' + rows + '</table>';
    }
    return h;
  }
  // Ready-made cases worked out by tools/jupiter_scenarios.js: Jupiter keeps its own speed and is only turned
  function encScenario(c) {
    capDt = 0.04; $('precision').value = '0.04';          // the launch was worked out for the normal time step
    setPlaying(false); jumpTo(c.jd);
    var mv = slotOf('jupiter'), tg = slotOf('earth'), s = T.head, base = s.clone(), vOld = [s.v[3 * mv], s.v[3 * mv + 1], s.v[3 * mv + 2]];
    var pl = { ok: true, mover: mv, target: tg, sun: sunSlot(), kids: [], dX: [0, 0, 0], v: c.vel.slice(), vOld: vOld, T: c.T, t0: c.jd, tAim: c.jd + c.T, D0: dist(mv, tg), b: c.passKm / AU, hit: false, placed: false,
      passSide: 'behind', sideChanged: false, launchKms: c.speedKms, changeKms: Math.hypot(c.vel[0] - vOld[0], c.vel[1] - vOld[1], c.vel[2] - vOld[2]) * EN.KMS, own: true, turnDeg: c.turnDeg, scName: c.name };
    encBegin(pl, base, 'Jupiter turned ' + sig(c.turnDeg, 3) + '° at its own speed: passes Earth at ' + fmtKm(c.passKm) + ', then ' + c.name);
  }
  function encView(which) {
    if (!enc) return toast('Send a planet first.'); var pl = enc.pl, s = T.head, sun = sunSlot();
    $('frameCorot').value = '-1'; frame.corot = -1; cam.el = Math.PI / 2; cam.yaw = 0; cam.off = [0, 0, 0];
    if (which === 'target' && s.alive[pl.target]) { cam.follow = pl.target; fit(Math.max(pl.b * 5, 4 * meta[pl.target].radiusKm / AU)); }
    else if (which === 'sun' && sun >= 0) { cam.follow = sun; fit(0.12); }
    else { cam.follow = -1; fit(Math.max(0.3, 1.2 * Math.max(s.alive[pl.mover] && sun >= 0 ? dist(pl.mover, sun) : 1, s.alive[pl.target] && sun >= 0 ? dist(pl.target, sun) : 1))); }
  }
  function encUi() { encHint(); if (enc) $('encLive').innerHTML = encReportHtml(); }

  // The same pass at six speeds, each on its own copy of the system
  function encCompare() {
    if (batch && !batch.finished) return toast('A comparison is already running.');
    var o = encRead(); if (!(o.speedKms > 0) || !(o.passKm >= 0)) return toast('Enter a speed and a closest pass first.');
    T.syncHead();
    var base = enc ? enc.base : T.head.clone();
    if (o.mover === o.target || !base.alive[o.mover] || !base.alive[o.target]) return toast('Pick two different bodies.');
    var sunB = (base.primary === o.target || base.primary === o.mover) ? -1 : base.primary, b0 = EN.describeOrbit(base, o.target, sunB);
    batch = { o: o, base: base, rows: [], k: 0, run: null, finished: false, mv: meta[o.mover].name, tg: meta[o.target].name, date: fmtDate(base.t),
      speeds: [0.25, 0.5, 1, 2, 4, 8].map(function (f) { return +(o.speedKms * f).toPrecision(3); }),
      after: b0 && b0.bound ? Math.max(60, Math.min(800, b0.period)) : 365.25, gmMover: base.gm[o.mover] };
    $('encBatch').style.display = 'block'; encBatchStep();
  }
  function encBatchStep() {
    var B = batch; if (!B || B.finished) return;
    if (!B.run) {
      if (B.k >= B.speeds.length) { B.finished = true; return encBatchShow(); }
      encBatchShow();
      return setTimeout(function () {                                    // let the progress text appear before the heavy part
        if (batch !== B) return;
        var oo = {}; for (var key in B.o) oo[key] = B.o[key]; oo.speedKms = B.speeds[B.k];
        var pl = EN.plan(B.base, oo);
        if (!pl.ok) { B.rows.push({ v: B.speeds[B.k], fail: pl.msg }); B.k++; } else B.run = new EN.Runner(B.base, pl, B.after, capDt, { geoAlbedo: geoAlbedo(pl.mover) });
        encBatchStep();
      }, 25);
    }
    if (B.run.advance(30)) { B.rows.push({ v: B.speeds[B.k], r: B.run.result(), pl: B.run.pl }); B.run = null; B.k++; }
    setTimeout(encBatchStep, 0);
  }
  function batchMoon(r, B) {
    if (!r.moons.length) return '—'; var f = r.moons[0].fate;
    return f.code === 'gone' ? 'destroyed' : f.code === 'orbits' ? (f.around === B.o.target ? 'kept' : 'taken by ' + esc(B.mv)) : f.code === 'sun' ? 'lost, circles Sun' : 'lost, leaving';
  }
  function batchFate(r, B) {
    var f = r.fate; return f.code === 'sun' ? 'circles the Sun' : f.code === 'orbits' ? 'captured by ' + esc(B.mv) : f.code === 'escape' ? 'thrown out' : f.code === 'gone' ? 'destroyed' : '—';
  }
  function encBatchShow() {
    var B = batch, tg = esc(B.tg), mv = esc(B.mv), h = '';
    h += '<b>' + mv + ' passing ' + tg + ' at six speeds</b> <span class="hint">start ' + B.date + ' · ' + (B.o.start === 'placed' ? 'placed ' + B.o.startDist + ' AU away' : 'from where it is') + ' · closest pass '
      + (B.o.passKm > 0 ? fmtKm(B.o.passKm) : 'direct hit') + ' · orbit read ' + Math.round(B.after) + ' days after the pass</span>';
    if (!B.finished) h += '<div class="warn">Running ' + (B.k + 1) + ' of ' + B.speeds.length + ' (' + B.speeds[B.k] + ' km/s)…</div>';
    h += '<table style="margin-top:4px"><tr><th>Approach speed</th><th>Trip</th><th>Speed at the pass</th><th>Closest pass</th><th>Strongest pull</th><th>vs Sun’s pull</th><th>Pull above half for</th><th>Push on ' + tg
      + '</th><th>Along its path</th><th>' + tg + '’s year after</th><th>Orbit shape</th><th>Moon</th><th>' + tg + '</th></tr>';
    B.rows.forEach(function (w) {
      if (w.fail) { h += '<tr><td class="mono">' + w.v + ' km/s</td><td colspan="12" class="hint" style="text-align:left;white-space:normal">' + esc(w.fail) + '</td></tr>'; return; }
      var r = w.r, ok = r.fate.code === 'sun' && r.after;
      h += '<tr><td class="mono">' + w.v + ' km/s</td><td class="mono">' + fmtSpan(w.pl.T) + '</td><td class="mono">' + sig(r.vMinKms, 3) + ' km/s</td><td class="mono">' + fmtKm(r.dMinKm) + '</td><td class="mono">' + r.pullMax.toExponential(2)
        + ' m/s²</td><td class="mono">' + (isFinite(r.pullVsSun) ? sig(r.pullVsSun, 3) + ' ×' : '—') + '</td><td class="mono">' + fmtSpan(r.halfDays) + '</td><td class="mono">' + sig(r.pushKms, 3) + ' km/s' + (r.passOver ? '' : ' *')
        + '</td><td class="mono">' + (r.pushAlongKms >= 0 ? '+' : '−') + sig(Math.abs(r.pushAlongKms), 3) + ' km/s</td><td class="mono">' + (ok ? encDays(r.after.period) : '—') + '</td><td class="mono">' + (ok ? sig(r.after.e, 3) : '—')
        + '</td><td>' + batchMoon(r, B) + '</td><td>' + batchFate(r, B) + '</td></tr>';
    });
    h += '</table>';
    if (B.finished) {
      var good = B.rows.filter(function (w) { return !w.fail; });
      h += '<div style="margin-top:6px;max-width:980px;white-space:normal">';
      if (good.length >= 2) {
        var lo = good[0], hi = good[good.length - 1], rule = 2 * B.gmMover / (hi.r.dMinKm / AU * hi.r.vMinKms / EN.KMS) * EN.KMS;
        h += 'Every row has the same closest distance, so the <b>strongest pull is the same</b>: ' + mv + ' changes ' + tg + '’s motion just as quickly at the closest point, fast or slow. What differs is <b>how long the pull lasts</b>. '
          + 'At ' + lo.v + ' km/s it stayed strong for ' + fmtSpan(lo.r.halfDays) + ' and pushed ' + tg + ' by ' + sig(lo.r.pushKms, 3) + ' km/s. At ' + hi.v + ' km/s it lasted ' + fmtSpan(hi.r.halfDays) + ' and pushed by only ' + sig(hi.r.pushKms, 3) + ' km/s. '
          + 'So a <b>fast pass changes ' + tg + ' less</b>, and a slow pass changes it more. For a fast pass the textbook rule is push = 2 × G × mass ÷ (closest distance × speed), which gives ' + sig(rule, 3) + ' km/s for the fastest row.';
      }
      if (good.some(function (w) { return !w.r.passOver; })) h += ' * = ' + mv + ' never drew away, so the push was still growing when the run ended.';
      h += '</div><div class="row" style="margin-top:6px"><button id="encCsv">Save as CSV</button></div>';
    }
    $('encBatchBody').innerHTML = h;
    if (B.finished) $('encCsv').onclick = function () {
      var out = 'approach_speed_km_s,trip_days,speed_at_pass_km_s,closest_pass_km,strongest_pull_m_s2,pull_vs_sun,pull_above_half_days,push_km_s,push_along_path_km_s,year_after_days,eccentricity_after,moon,outcome\n';
      B.rows.forEach(function (w) {
        if (w.fail) { out += w.v + ',no path\n'; return; } var r = w.r, ok = r.fate.code === 'sun' && r.after;
        out += [w.v, w.pl.T.toFixed(3), r.vMinKms.toFixed(3), r.dMinKm.toFixed(0), r.pullMax.toExponential(4), isFinite(r.pullVsSun) ? r.pullVsSun.toFixed(4) : '', r.halfDays.toFixed(4), r.pushKms.toFixed(4), r.pushAlongKms.toFixed(4),
          ok ? r.after.period.toFixed(3) : '', ok ? r.after.e.toFixed(5) : '', batchMoon(r, B), batchFate(r, B)].join(',') + '\n';
      });
      download('encounter_' + B.mv + '_' + B.tg + '.csv', out);
    };
  }
  // Give the selected body a new velocity around the body it circles
  function setOrbitVelocity(i, mode) {
    computeParents(); var p = parents[i]; if (p == null || p < 0) return toast('The central body has no orbit to change.');
    modify(meta[i].name + (mode === 'stop' ? ' stopped dead (no speed around ' + meta[p].name + ')' : ' put on a circular orbit around ' + meta[p].name), function (s) {
      var r = [0, 0, 0], v = [0, 0, 0], k; for (k = 0; k < 3; k++) { r[k] = s.x[3 * i + k] - s.x[3 * p + k]; v[k] = s.v[3 * i + k] - s.v[3 * p + k]; }
      var hx = r[1] * v[2] - r[2] * v[1], hy = r[2] * v[0] - r[0] * v[2], hz = r[0] * v[1] - r[1] * v[0], hl = Math.hypot(hx, hy, hz);
      if (!(hl > 1e-14)) { hx = 0; hy = 0; hz = 1; hl = 1; }
      var d = [hy * r[2] - hz * r[1], hz * r[0] - hx * r[2], hx * r[1] - hy * r[0]], dl = Math.hypot(d[0], d[1], d[2]) || 1, rl = Math.hypot(r[0], r[1], r[2]);
      var sp = mode === 'stop' ? 0 : Math.sqrt((s.gm[i] + s.gm[p]) / rl), dV = [0, 0, 0];
      for (k = 0; k < 3; k++) dV[k] = d[k] / dl * sp - v[k];
      shiftBody(s, i, [0, 0, 0], dV);
    });
  }

  // ---------------------------------------------------------------- periodic UI refresh
  function updateUi() {
    var s = T.head, sun = sunSlot(), i;
    computeParents();
    var slow = rate < 0.01;
    var dd = P.jdToDate(T.t), z = function (n) { return (n < 10 ? '0' : '') + n; };
    $('date').textContent = P.formatJd(T.t, true) + (slow ? ':' + z(dd.second) : '');
    $('jd').textContent = 'JD ' + T.t.toFixed(slow ? 5 : 2) + ' TDB' + (modified ? '  · MODIFIED' : '  · real');
    $('jd').style.color = modified ? '#ffb454' : '';
    for (var key in bodyCells) {
      i = +key; var tr = bodyCells[key]; if (!s.alive[i]) continue;
      tr.className = i === selected ? 'sel' : '';
      tr.children[1].textContent = sun >= 0 && i !== sun ? dist(i, sun).toFixed(4) : '—';
      var p = parents[i];
      tr.children[2].textContent = p >= 0 ? (Math.hypot(T.dv[3 * i] - T.dv[3 * p], T.dv[3 * i + 1] - T.dv[3 * p + 1], T.dv[3 * i + 2] - T.dv[3 * p + 2]) * AU / 86400).toFixed(2) : '—';
    }
    var info = selectedInfoHtml();
    $('selInfo').innerHTML = info || 'Nothing selected.'; $('selInfo').className = info ? '' : 'hint';
    $('selEdit').style.display = info ? '' : 'none';
    links.forEach(function (g) { if (g.cntEl) g.cntEl.textContent = g.times.length + ' lines' + (g.times.length ? ' · ' + fmtDate(g.times[0]) + ' → ' + fmtDate(g.times[g.times.length - 1]) : '') + (g.paused ? ' · paused' : ''); });
    measures.forEach(function (m) {
      var v = measureValue(m, getDisp);
      if (m.nowEl) m.nowEl.textContent = 'now ' + fmtMeasure(m, v) + (m.kind === 'dist' && v === v ? ' · ' + fmtKm(v * AU) + ' · ' + fmtLight(v) : '');
      if (m.mmEl) m.mmEl.textContent = m.min < Infinity ? 'min ' + fmtMeasure(m, m.min) + ' on ' + fmtDate(m.minT) + ' · max ' + fmtMeasure(m, m.max) + ' on ' + fmtDate(m.maxT) : '';
    });
    drawChart(); encUi();
    // deviation from the real system
    var dev = $('devTable');
    if (ref) {
      var h = '<tr><th>Body</th><th>shift from real position</th></tr>';
      s.active.forEach(function (j) {
        if (!getRef(j, va)) return;
        var dkm = Math.hypot(T.dx[3 * j] - va[0], T.dx[3 * j + 1] - va[1], T.dx[3 * j + 2] - va[2]) * AU;
        h += '<tr><td>' + esc(meta[j].name) + '</td><td class="mono">' + (dkm > 1.5e6 ? sig(dkm / AU, 4) + ' AU' : fmtKm(dkm)) + '</td></tr>';
      });
      dev.innerHTML = h;
    } else dev.innerHTML = '';
    // diagnostics
    var now = performance.now(), dtS = (now - stats.lastT) / 1000;
    if (dtS > 0.9) { stats.sps = stats.steps / dtS; stats.rateNow = stats.simDays / dtS; stats.fps = stats.frames / dtS; stats.steps = 0; stats.simDays = 0; stats.frames = 0; stats.lastT = now; updateTrailIntervals(); refreshBaryIfIdle(); }
    var dE = Math.abs((P.energy(s) - E0) / E0);
    $('diag').innerHTML = '<span>Step size now</span><span>' + sig(P.chooseDt(s, capDt, ETA), 3) + ' d</span>' +
      '<span>Steps per second</span><span>' + Math.round(stats.sps).toLocaleString('en-US') + '</span>' +
      '<span>Actual speed</span><span>' + sig(stats.rateNow, 3) + ' d/s' + (stats.limited ? ' (CPU limit)' : '') + '</span>' +
      '<span>Energy drift since last change</span><span>' + dE.toExponential(1) + '</span>' +
      '<span>Frames per second</span><span>' + Math.round(stats.fps) + '</span>';
    var fr = frame.origin === 'gal' ? 'Milky Way frame (Sun moving at ' + sig(GAL.speed * frame.galScale, 3) + ' km/s' + (frame.galScale < 1 ? ', NOT true scale' : '') + ')' : frame.origin === 'bary' ? 'centred on barycentre' : 'centred on ' + meta[frame.origin].name;
    if (frame.corot >= 0) fr += ', rotating with ' + meta[frame.corot].name;
    $('status').textContent = fr + '\n' + (playing ? (dirSign < 0 ? 'running backwards' : 'running') : 'paused') + ' · ' + s.active.length + ' bodies' + (stats.limited ? ' · speed limited by CPU' : '');
    if (opt.galaxy) drawGalaxy();
  }
  function refreshBaryIfIdle() { refreshBary(); }

  // ---------------------------------------------------------------- rendering
  var R3 = [1, 0, 0], U3 = [0, 1, 0], N3 = [0, 0, 1], C3 = [0, 0, 0], cx = 0, cy = 0, px = 0, py = 0, pz = 0, VW = 0, VH = 0;
  function proj(x, y, z) {
    x -= C3[0]; y -= C3[1]; z -= C3[2];
    px = cx + (x * R3[0] + y * R3[1] + z * R3[2]) * cam.scale;
    py = cy - (x * U3[0] + y * U3[1] + z * U3[2]) * cam.scale;
    pz = x * N3[0] + y * N3[1] + z * N3[2];
  }
  function outcode(x, y) { return (x < -VW ? 1 : x > 2 * VW ? 2 : 0) | (y < -VH ? 4 : y > 2 * VH ? 8 : 0); }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var wasEmpty = VW < 50 || VH < 50;
    VW = window.innerWidth; VH = window.innerHeight;
    if (wasEmpty && VW >= 50 && lastFit) fit(lastFit);     // window was hidden when the page loaded
    cv.width = Math.round(VW * dpr); cv.height = Math.round(VH * dpr);
    stars = document.createElement('canvas'); stars.width = VW; stars.height = VH;
    var g = stars.getContext('2d'), seed = 12345;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    for (var k = 0; k < VW * VH / 2600; k++) {
      var b = rnd(); g.fillStyle = 'rgba(' + (200 + 55 * rnd() | 0) + ',' + (205 + 50 * rnd() | 0) + ',255,' + (0.15 + 0.55 * b * b).toFixed(2) + ')';
      g.fillRect(rnd() * VW, rnd() * VH, b > 0.93 ? 1.6 : 1, b > 0.93 ? 1.6 : 1);
    }
  }
  function bodyRadiusPx(i) {
    var m = meta[i], trueR = m.radiusKm / AU * cam.scale;
    var minR = T.head.gm[i] > STAR_GM ? 5.5 : Math.max(1.8, Math.min(5, 2 + 0.9 * Math.log10(m.radiusKm / 1000)));
    return Math.max(minR, trueR);
  }
  function niceLength(target) { var e = Math.pow(10, Math.floor(Math.log10(target))), f = target / e; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * e; }

  function render() {
    var s = T.head, act = s.active, k, i, e;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, VW, VH);
    if (stars && stars.width && stars.height) ctx.drawImage(stars, 0, 0);   // a window opened at zero size has an empty star layer
    var panelW = $('side').classList.contains('hidden') ? 0 : PANEL_W;
    cx = (VW - panelW) / 2; cy = VH / 2 - 14;          // centre of the free area: left of the panel, between the name bar and the time bar
    var cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw), cel = Math.cos(cam.el), sel = Math.sin(cam.el);
    R3[0] = cyw; R3[1] = syw; R3[2] = 0;
    U3[0] = -sel * syw; U3[1] = sel * cyw; U3[2] = cel;
    N3[0] = syw * cel; N3[1] = -cyw * cel; N3[2] = sel;
    frameAt(T.t, getDisp, F);
    for (k = 0; k < act.length; k++) { i = act[k]; getDisp(i, q3); applyFrame(F, q3, fp, 3 * i); }
    C3[0] = cam.off[0]; C3[1] = cam.off[1]; C3[2] = cam.off[2];
    if (cam.follow >= 0 && s.alive[cam.follow]) { C3[0] += fp[3 * cam.follow]; C3[1] += fp[3 * cam.follow + 1]; C3[2] += fp[3 * cam.follow + 2]; }
    ctx.lineJoin = 'round';

    // distance rings in the ecliptic plane around the frame centre
    if (opt.grid) {
      var step = niceLength(110 / cam.scale);
      ctx.strokeStyle = 'rgba(120,140,170,.22)'; ctx.fillStyle = 'rgba(140,160,190,.6)'; ctx.font = '10px Consolas,monospace'; ctx.lineWidth = 1;
      for (var ring = 1; ring <= 8; ring++) {
        var rr = ring * step; ctx.beginPath();
        for (k = 0; k <= 96; k++) { var a = k / 96 * 2 * Math.PI; proj(rr * Math.cos(a), rr * Math.sin(a), 0); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.stroke(); proj(rr, 0, 0); ctx.fillText(rr < 0.01 ? fmtKm(rr * AU) : sig(rr, 3) + ' AU', px + 3, py - 3);
      }
    }

    // osculating orbit ellipses
    if (opt.orbits) {
      ctx.lineWidth = 1; ctx.globalAlpha = 0.28;
      for (k = 0; k < act.length; k++) {
        i = act[k]; var p = parents[i]; if (p == null || p < 0 || !s.alive[p]) continue;
        var el = elemOf(i, p); if (!el.bound || el.a * cam.scale < 5 || el.a * cam.scale > 4e6) continue;
        var pts = P.ellipsePoints(el, 128); if (!pts) continue;
        ctx.strokeStyle = meta[i].color; ctx.beginPath();
        for (e = 0; e <= 128; e++) {
          q3[0] = T.dx[3 * p] + pts[3 * e]; q3[1] = T.dx[3 * p + 1] + pts[3 * e + 1]; q3[2] = T.dx[3 * p + 2] + pts[3 * e + 2];
          applyFrame(F, q3, va, 0); proj(va[0], va[1], va[2]); if (e) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // trails
    if (opt.trails) {
      ctx.lineWidth = 1.2; ctx.globalAlpha = 0.85;
      for (k = 0; k < act.length; k++) {
        i = act[k]; var tr = trails[i]; if (!tr.on || tr.len < 2) continue;
        ctx.strokeStyle = meta[i].color; ctx.beginPath();
        var prev = 0, b = tr.buf;
        for (e = 0; e < tr.len; e++) {
          var idx = 3 * ((tr.start + e) % tr.cap); proj(b[idx], b[idx + 1], b[idx + 2]);
          var code = outcode(px, py);
          if (e === 0 || (prev & code)) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          prev = code;
        }
        { proj(fp[3 * i], fp[3 * i + 1], fp[3 * i + 2]); if (!(prev & outcode(px, py))) ctx.lineTo(px, py); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // pattern lines
    for (k = 0; k < links.length; k++) {
      var g = links[k], nb = g.bodies.length, ne = g.times.length;
      ctx.strokeStyle = g.color; ctx.lineWidth = 1; ctx.globalAlpha = ne > 3000 ? 0.3 : ne > 600 ? 0.45 : 0.65; ctx.beginPath();
      for (e = 0; e < ne; e++) {
        curEv = g.vals[e]; frameAt(g.times[e], getEv, FE);
        var first = true, fx = 0, fy = 0, cnt = 0;
        for (var bI = 0; bI < nb; bI++) {
          if (!getEv(g.bodies[bI], q3)) { first = true; continue; }
          applyFrame(FE, q3, va, 0); proj(va[0], va[1], va[2]);
          if (first) { ctx.moveTo(px, py); first = false; if (!cnt) { fx = px; fy = py; } } else ctx.lineTo(px, py);
          cnt++;
        }
        if (g.closed && cnt === nb && nb > 2) ctx.lineTo(fx, fy);
      }
      ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 1.6; ctx.beginPath();      // live line
      var started = false;
      for (var bJ = 0; bJ < nb; bJ++) { var bi = g.bodies[bJ]; if (!s.alive[bi]) { started = false; continue; } proj(fp[3 * bi], fp[3 * bi + 1], fp[3 * bi + 2]); if (started) ctx.lineTo(px, py); else { ctx.moveTo(px, py); started = true; } }
      if (g.closed && nb > 2 && s.alive[g.bodies[0]]) { proj(fp[3 * g.bodies[0]], fp[3 * g.bodies[0] + 1], fp[3 * g.bodies[0] + 2]); ctx.lineTo(px, py); }
      ctx.stroke();
    }

    // measurement lines
    ctx.font = '11px "Segoe UI",Arial'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1;
    for (k = 0; k < measures.length; k++) {
      var m = measures[k]; if (!s.alive[m.a] || !s.alive[m.b]) continue;
      var pairs = m.kind === 'dist' ? [[m.a, m.b]] : (s.alive[m.c] ? [[m.c, m.a], [m.c, m.b]] : []);
      ctx.strokeStyle = m === selMeasure ? '#ffffff' : 'rgba(255,255,255,.45)'; ctx.beginPath();
      var mx = 0, my = 0;
      pairs.forEach(function (pr) {
        proj(fp[3 * pr[0]], fp[3 * pr[0] + 1], fp[3 * pr[0] + 2]); ctx.moveTo(px, py); mx = px; my = py;
        proj(fp[3 * pr[1]], fp[3 * pr[1] + 1], fp[3 * pr[1] + 2]); ctx.lineTo(px, py); mx = (mx + px) / 2; my = (my + py) / 2;
      });
      ctx.stroke();
      if (pairs.length) { ctx.fillStyle = '#fff'; ctx.fillText(fmtMeasure(m, measureValue(m, getDisp)), mx + 6, my - 4); }
    }
    ctx.setLineDash([]);

    // ghosts of the unmodified system
    if (ref) {
      ctx.lineWidth = 1;
      for (k = 0; k < act.length; k++) {
        i = act[k]; if (!getRef(i, q3)) continue;
        applyFrame(F, q3, va, 0); proj(va[0], va[1], va[2]); var gx = px, gy = py;
        proj(fp[3 * i], fp[3 * i + 1], fp[3 * i + 2]);
        if (Math.hypot(gx - px, gy - py) < 2) continue;
        ctx.strokeStyle = meta[i].color; ctx.globalAlpha = 0.5; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(gx, gy, Math.max(3, bodyRadiusPx(i)), 0, 2 * Math.PI); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }

    // bodies, far to near
    var order = [];
    for (k = 0; k < act.length; k++) { i = act[k]; proj(fp[3 * i], fp[3 * i + 1], fp[3 * i + 2]); scr[i] = [px, py, bodyRadiusPx(i), pz]; order.push(i); }
    order.sort(function (a, b) { return scr[a][3] - scr[b][3]; });
    var sun = sunSlot(), sunScr = sun >= 0 ? scr[sun] : null;
    ctx.font = '11px "Segoe UI",Arial';
    for (k = 0; k < order.length; k++) {
      i = order[k]; var S = scr[i], x = S[0], y = S[1], r = S[2], mt = meta[i];
      if (x < -200 - r || x > VW + 200 + r || y < -200 - r || y > VH + 200 + r) continue;
      var isStar = s.gm[i] > STAR_GM;
      if (mt.key === 'saturn') drawRing(x, y, r, false);
      if (isStar) {
        var gl = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.8);
        gl.addColorStop(0, 'rgba(255,220,120,.55)'); gl.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2.8, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.fillStyle = mt.color; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
      if (!isStar && r > 2.6 && sunScr) {                // shade the night side
        var lx = sunScr[0] - x, ly = sunScr[1] - y, ll = Math.hypot(lx, ly) || 1;
        var sh = ctx.createRadialGradient(x + lx / ll * r * 0.55, y + ly / ll * r * 0.55, r * 0.2, x, y, r * 1.05);
        sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.62)');
        ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
      }
      if (mt.key === 'saturn') drawRing(x, y, r, true);
      if (i === selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 2 * Math.PI); ctx.stroke(); }
      if (opt.labels) {
        var par = parents[i], hide = par != null && par >= 0 && scr[par] && par !== s.primary && Math.hypot(scr[par][0] - x, scr[par][1] - y) < 18;
        if (!hide) { ctx.fillStyle = 'rgba(225,232,245,.92)'; ctx.fillText(mt.name, x + r + 4, y - r - 2); }
      }
    }

    // galactic compass
    if ((opt.compass || frame.origin === 'gal') && sunScr) {
      drawArrow(sunScr, GAL.dirMotion, '#7ee2a8', "Sun's motion through the galaxy (" + sig(GAL.speed, 3) + ' km/s, towards Cygnus)');
      drawArrow(sunScr, GAL.dirCentre, '#ffb454', 'to the Galactic centre (' + GAL.R0ly.toLocaleString('en-US') + ' light-years)');
    }

    // scale bar
    var L = niceLength(130 / cam.scale), Lpx = L * cam.scale, bx = 18, by = VH - 134;
    ctx.strokeStyle = '#d7deea'; ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + Lpx, by); ctx.lineTo(bx + Lpx, by - 4); ctx.stroke();
    ctx.fillStyle = '#d7deea'; ctx.font = '11px Consolas,monospace';
    ctx.fillText((L >= 0.01 ? sig(L, 3) + ' AU = ' : '') + fmtKm(L * AU), bx + Lpx + 8, by + 3);
    stats.frames++;
  }
  function drawRing(x, y, r, front) {
    var pz0 = SATURN_POLE, ax = [pz0[1], -pz0[0], 0], al = Math.hypot(ax[0], ax[1]); ax[0] /= al; ax[1] /= al;
    var bx = [pz0[1] * ax[2] - pz0[2] * ax[1], pz0[2] * ax[0] - pz0[0] * ax[2], pz0[0] * ax[1] - pz0[1] * ax[0]];
    ctx.strokeStyle = 'rgba(214,196,150,.8)'; ctx.lineWidth = Math.max(1, r * 0.75); ctx.beginPath();
    var pen = false;
    for (var k = 0; k <= 72; k++) {
      var a = k / 72 * 2 * Math.PI, c = Math.cos(a), sn = Math.sin(a);
      var vx = ax[0] * c + bx[0] * sn, vy = ax[1] * c + bx[1] * sn, vz = ax[2] * c + bx[2] * sn;
      var wx = F.c * vx + F.s * vy, wy = -F.s * vx + F.c * vy;       // rotate with the frame
      var sx = (wx * R3[0] + wy * R3[1] + vz * R3[2]), sy = (wx * U3[0] + wy * U3[1] + vz * U3[2]), dz = wx * N3[0] + wy * N3[1] + vz * N3[2];
      if ((dz > 0) === front) { var X = x + sx * r * 1.85, Y = y - sy * r * 1.85; if (pen) ctx.lineTo(X, Y); else { ctx.moveTo(X, Y); pen = true; } } else pen = false;
    }
    ctx.stroke();
  }
  function drawArrow(from, dir, color, label) {
    var wx = F.c * dir[0] + F.s * dir[1], wy = -F.s * dir[0] + F.c * dir[1], wz = dir[2];
    var sx = wx * R3[0] + wy * R3[1] + wz * R3[2], sy = wx * U3[0] + wy * U3[1] + wz * U3[2];
    var len = 95, x0 = from[0] + sx * 16, y0 = from[1] - sy * 16, x1 = from[0] + sx * len, y1 = from[1] - sy * len, m = Math.hypot(sx, sy);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (m > 0.05) {
      var ux = sx / m, uy = -sy / m;
      ctx.beginPath(); ctx.moveTo(x1 + ux * 8, y1 + uy * 8); ctx.lineTo(x1 - uy * 4, y1 + ux * 4); ctx.lineTo(x1 + uy * 4, y1 - ux * 4); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(from[0], from[1], 14, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.font = '11px "Segoe UI",Arial'; ctx.fillText(label, x1 + 10, y1 + 4);
  }
  function drawGalaxy() {
    var c = $('galaxy'), g = c.getContext('2d'), W = c.width, H = c.height, ox = W / 2, oy = H / 2 - 8, sc = 5.6;   // px per kpc
    g.clearRect(0, 0, W, H);
    var gr = g.createRadialGradient(ox, oy, 2, ox, oy, 88); gr.addColorStop(0, 'rgba(255,236,190,.9)'); gr.addColorStop(0.15, 'rgba(200,190,220,.35)'); gr.addColorStop(1, 'rgba(90,110,170,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(ox, oy, 88, 0, 2 * Math.PI); g.fill();
    g.fillStyle = 'rgba(190,205,255,.55)';
    for (var arm = 0; arm < 4; arm++) for (var k = 0; k < 90; k++) {      // schematic spiral arms
      var th = k * 0.055, r = 3.2 * Math.exp(0.22 * th * 1.6), a = th * 1.6 + arm * Math.PI / 2;
      if (r > 15) break; g.fillRect(ox + r * sc * Math.cos(a), oy + r * sc * Math.sin(a), 1.4, 1.4);
    }
    var R = 8.178 * sc, sx = ox, sy = oy + R;
    g.strokeStyle = 'rgba(126,226,168,.7)'; g.setLineDash([3, 3]); g.beginPath(); g.arc(ox, oy, R, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ffd866'; g.beginPath(); g.arc(sx, sy, 3, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = '#7ee2a8'; g.fillStyle = '#7ee2a8'; g.beginPath(); g.moveTo(sx - 5, sy); g.lineTo(sx - 26, sy); g.stroke();
    g.beginPath(); g.moveTo(sx - 31, sy); g.lineTo(sx - 24, sy - 3.5); g.lineTo(sx - 24, sy + 3.5); g.fill();
    g.fillStyle = '#d7deea'; g.font = '10px "Segoe UI",Arial'; g.textAlign = 'center';
    g.fillText('Sun', sx + 14, sy + 4);
    var travelled = Math.abs(T.t - startJd) * GAL.speed * 86400 / AU;
    g.fillText('Milky Way from above (schematic)', W / 2, 11);
    g.fillText(GAL.R0ly.toLocaleString('en-US') + ' ly from centre · ' + sig(GAL.speed, 3) + ' km/s', W / 2, H - 28);
    g.fillText('one lap ≈ ' + GAL.periodMyr + ' million years', W / 2, H - 16);
    g.fillText('travelled since start: ' + sig(travelled, 4) + ' AU', W / 2, H - 4);
  }

  // ---------------------------------------------------------------- view helpers
  function fit(radiusAU) {
    var panelW = $('side').classList.contains('hidden') ? 0 : PANEL_W;
    cam.scale = Math.max(240, Math.min(VW - panelW, VH - 150)) / 2 / radiusAU;
    lastFit = radiusAU;
  }
  function setFrameOrigin(v) {
    frame.origin = (v === 'bary' || v === 'gal') ? v : +v;
    cam.off = [0, 0, 0]; cam.follow = -1;
    if (frame.origin === 'gal') { frame.tGal = T.t; cam.follow = sunSlot() >= 0 ? 0 : T.head.primary; }
    $('frameOrigin').value = String(frame.origin);
    $('galRow').style.display = frame.origin === 'gal' ? '' : 'none';
    updateTrailIntervals(); clearTrails();
  }
  function setRate(v) { rate = v; $('speed').value = String(v); if ($('speed').selectedIndex < 0) $('speed').selectedIndex = 4; }
  function setPlaying(p) { playing = p; $('btnPlay').textContent = p ? '⏸ Pause' : '▶ Play'; $('btnPlay').classList.toggle('on', p); }
  function slotOf(key) { for (var i = 0; i < meta.length; i++) if (meta[i].key === key) return i; return -1; }

  // ---------------------------------------------------------------- accuracy self-test
  function selfTest() {
    var ep = DATA.epochs, i = 0; while (i + 2 < ep.length && ep[i + 1] <= T.t) i++;
    var out = $('selfTest'), s = P.loadEpoch(DATA, i, { gr: $('optGR').checked }), target = ep[i + 1], t0 = performance.now(), start = s.t;
    $('btnSelfTest').disabled = true;
    (function chunk() {
      P.integrateTo(s, Math.min(target, s.t + 200), capDt, ETA);
      out.textContent = 'Simulating ' + fmtDate(start) + ' → ' + fmtDate(target) + ' … ' + Math.round((s.t - start) / (target - start) * 100) + '%';
      if (s.t < target) return setTimeout(chunk, 0);
      var h = 'Started from NASA JPL (DE441) data on ' + fmtDate(start) + ', simulated 5 years with a ' + capDt + ' d step in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s, then compared with JPL on ' + fmtDate(target) + ':<table><tr><th>Body</th><th>position error</th><th>angle error</th></tr>';
      DATA.bodies.forEach(function (B, b) {
        var r = DATA.states[B.key][i + 1], c = DATA.states[B.key === 'moon' ? 'earth' : 'sun'][i + 1];
        var err = Math.hypot(s.x[3 * b] - r[0], s.x[3 * b + 1] - r[1], s.x[3 * b + 2] - r[2]) * AU;
        var dd = Math.hypot(r[0] - c[0], r[1] - c[1], r[2] - c[2]) * AU;
        h += '<tr><td>' + B.name + '</td><td class="mono">' + fmtKm(err) + '</td><td class="mono">' + (b ? (err / dd * 206265).toFixed(3) + '″' : '—') + '</td></tr>';
      });
      out.innerHTML = h + '</table>Angle = error as seen from the Sun (from Earth for the Moon). 3600″ = 1°.';
      $('btnSelfTest').disabled = false;
    })();
  }

  // ---------------------------------------------------------------- input wiring
  function wire() {
    var drag = null, hand = false, mv = null;
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('pointerdown', function (e) {
      cv.setPointerCapture(e.pointerId);
      if (hand && e.button === 0 && !e.shiftKey) {                    // move-by-hand: grab a body
        var grab = pick(e.clientX, e.clientY);
        if (grab >= 0) { selected = grab; setPlaying(false); computeParents(); mv = { i: grab, group: [grab].concat(satellitesOf(grab)), x: e.clientX, y: e.clientY, started: false }; updateUi(); return; }
      }
      cv.classList.add('drag');
      drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, pan: e.button === 2 || e.shiftKey, moved: false };
    });
    cv.addEventListener('pointermove', function (e) {
      if (mv) {
        var mx = e.clientX - mv.x, my = e.clientY - mv.y; if (!mx && !my) return; mv.x = e.clientX; mv.y = e.clientY;
        if (!mv.started) { mv.started = true; modify(meta[mv.i].name + ' moved by hand', function () {}); }
        var a = mx / cam.scale, b = -my / cam.scale, det = R3[0] * U3[1] - R3[1] * U3[0], fx, fy, fz = 0;
        if (Math.abs(det) > 0.08) { fx = (a * U3[1] - b * R3[1]) / det; fy = (b * R3[0] - a * U3[0]) / det; }   // slide it level with the orbit plane
        else { fx = a * R3[0] + b * U3[0]; fy = a * R3[1] + b * U3[1]; fz = a * R3[2] + b * U3[2]; }                // edge-on view: move in the screen plane
        var wx = F.c * fx - F.s * fy, wy = F.s * fx + F.c * fy, hs = T.head;
        mv.group.forEach(function (j) { hs.x[3 * j] += wx; hs.x[3 * j + 1] += wy; hs.x[3 * j + 2] += fz; });
        T.snap(); T.updateDisplay(); return;
      }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 4) drag.moved = true;
      if (drag.pan) { for (var k = 0; k < 3; k++) cam.off[k] += (-dx * R3[k] + dy * U3[k]) / cam.scale; }
      else { cam.yaw -= dx * 0.006; cam.el = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, cam.el + dy * 0.006)); }
    });
    cv.addEventListener('pointerup', function (e) {
      if (mv) {
        if (mv.started) { P.accel(T.head); T.snap(); T.updateDisplay(); afterStateChange(false); reschedule(); mv.group.forEach(function (j) { trails[j].len = 0; trails[j].nextT = T.t; }); }
        mv = null; updateUi(); return;
      }
      cv.classList.remove('drag');
      if (drag && !drag.moved) { var hit = pick(e.clientX, e.clientY); if (hit >= 0) { selected = hit; updateUi(); } }
      drag = null;
    });
    cv.addEventListener('dblclick', function (e) { var hit = pick(e.clientX, e.clientY); if (hit >= 0) { selected = hit; cam.follow = hit; cam.off = [0, 0, 0]; } });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var old = cam.scale, ns = Math.max(1e-3, Math.min(5e8, old * Math.exp(-e.deltaY * 0.0015)));
      var mx = e.clientX - cx, my = e.clientY - cy, f = 1 / old - 1 / ns;
      for (var k = 0; k < 3; k++) cam.off[k] += f * (mx * R3[k] - my * U3[k]);
      cam.scale = ns;
    }, { passive: false });
    function pick(x, y) {
      var best = -1, bd = 1e9;
      T.head.active.forEach(function (i) { var S = scr[i]; if (!S) return; var d = Math.hypot(S[0] - x, S[1] - y) - S[2]; if (d < 9 && d < bd) { bd = d; best = i; } });
      return best;
    }
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space' && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) { e.preventDefault(); setPlaying(!playing); }
      if (e.key === 'Escape') { $('help').style.display = 'none'; $('jump').classList.remove('open'); }
    });

    $('btnPlay').onclick = function () { setPlaying(!playing); };
    $('btnRev').onclick = function () { dirSign = -dirSign; $('btnRev').classList.toggle('on', dirSign < 0); };
    $('btnStepF').onclick = function () { setPlaying(false); advanceBlocking(T.t + Math.abs(parseFloat($('stepDays').value) || 1)); updateUi(); };
    $('btnStepB').onclick = function () { setPlaying(false); advanceBlocking(T.t - Math.abs(parseFloat($('stepDays').value) || 1)); updateUi(); };
    $('speed').onchange = function () { rate = parseFloat($('speed').value); };
    $('btnGo').onclick = function () {
      var v = $('dateInput').value.split('-').map(Number); if (v.length !== 3 || !v[0]) return toast('Pick a date first.');
      if (v[0] < 1750 || v[0] > 2250) return toast('Please choose a year between 1750 and 2250.');
      if (modified && !confirm('This returns to the real Solar System and discards your changes. Continue?')) return;
      toast('Computing…', 800); setTimeout(function () { jumpTo(P.dateToJd(v[0], v[1], v[2])); updateUi(); }, 30);
    };
    $('btnNow').onclick = function () {
      if (modified && !confirm('This returns to the real Solar System and discards your changes. Continue?')) return;
      jumpTo(Date.now() / 86400000 + 2440587.5 + 69.184 / 86400); updateUi();
    };
    $('btnHelp').onclick = function () { $('help').style.display = 'flex'; };
    $('helpClose').onclick = function () { $('help').style.display = 'none'; };
    $('help').addEventListener('click', function (e) { if (e.target === $('help')) $('help').style.display = 'none'; });
    function panelShown(on) { $('side').classList.toggle('hidden', !on); document.body.classList.toggle('nopanel', !on); $('btnPanel').classList.toggle('on', on); }
    $('btnPanel').onclick = function () { panelShown($('side').classList.contains('hidden')); };
    // the tools panel shows one tab at a time
    showTab = function (name) {
      [].forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.classList.toggle('on', b.dataset.tab === name); });
      [].forEach.call(document.querySelectorAll('#sideBody .tab'), function (t) { t.classList.toggle('show', t.dataset.tab === name); });
      $('sideBody').scrollTop = 0; panelShown(true);
    };
    [].forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.onclick = function () { showTab(b.dataset.tab); }; });
    $('btnPanel').classList.add('on');
    // the date in the time bar opens a small "jump to a date" box
    $('clock').onclick = function (e) { e.stopPropagation(); $('jump').classList.toggle('open'); };
    $('jump').addEventListener('click', function (e) { e.stopPropagation(); if (e.target.id === 'btnGo' || e.target.id === 'btnNow') $('jump').classList.remove('open'); });
    document.addEventListener('click', function () { $('jump').classList.remove('open'); });

    $('frameOrigin').onchange = function () { setFrameOrigin($('frameOrigin').value); };
    $('frameCorot').onchange = function () { frame.corot = +$('frameCorot').value; updateTrailIntervals(); clearTrails(); };
    $('galScale').oninput = function () {
      var p = +$('galScale').value; frame.galScale = p / 100; frame.tGal = T.t; clearTrails();
      $('galScaleLbl').textContent = p + '%' + (p === 100 ? ' (true)' : ' (not true scale)');
    };
    $('vTop').onclick = function () { cam.el = Math.PI / 2; cam.yaw = 0; };
    $('vTilt').onclick = function () { cam.el = 35 * DEG; };
    $('vSide').onclick = function () { cam.el = 0; };
    $('zInner').onclick = function () { cam.off = [0, 0, 0]; fit(1.9); };
    $('zOuter').onclick = function () { cam.off = [0, 0, 0]; fit(11); };
    $('zAll').onclick = function () { cam.off = [0, 0, 0]; fit(50); };
    $('zMoon').onclick = function () { var e = slotOf('earth'); if (e >= 0 && T.head.alive[e]) { cam.follow = e; cam.off = [0, 0, 0]; selected = e; fit(0.0036); } };
    [['optTrails', 'trails'], ['optOrbits', 'orbits'], ['optLabels', 'labels'], ['optGrid', 'grid'], ['optCompass', 'compass'], ['optGalaxy', 'galaxy'], ['optGhost', 'ghost']].forEach(function (p) {
      $(p[0]).onchange = function () {
        opt[p[1]] = $(p[0]).checked;
        if (p[1] === 'galaxy') { $('galaxy').style.display = opt.galaxy ? 'block' : 'none'; if (opt.galaxy) drawGalaxy(); }
        if (p[1] === 'trails') clearTrails();
        if (p[1] === 'ghost' && !opt.ghost) ref = null;
      };
    });
    $('trailLen').onchange = function () { trailCap = +$('trailLen').value; clearTrails(); };
    $('btnClearTrails').onclick = clearTrails;

    var num = function (id) { var v = parseFloat($(id).value); return isFinite(v) ? v : NaN; };
    $('btnMass').onclick = function () { var f = num('edMass'); if (!(f >= 0)) return toast('Enter a factor of 0 or more.'); if (selected >= 0) editMass(selected, f); };
    $('btnDist').onclick = function () { var f = num('edDist'); if (!(f > 0)) return toast('Enter a factor above 0.'); if (selected >= 0) editDistance(selected, f); };
    $('btnSpeed').onclick = function () { var f = num('edSpeed'); if (!isFinite(f)) return toast('Enter a number.'); if (selected >= 0) editSpeed(selected, f); };
    $('btnRemove').onclick = function () { if (selected >= 0) { if (T.head.active.length < 2) return toast('At least one body must remain.'); removeBody(selected); } };
    $('btnCentre').onclick = function () { if (selected >= 0) { cam.follow = selected; cam.off = [0, 0, 0]; } };
    $('btnFollowOff').onclick = function () { cam.follow = -1; cam.off = [0, 0, 0]; };
    $('btnAddBody').onclick = addBody;
    $('btnHand').onclick = function () {
      hand = !hand; $('btnHand').classList.toggle('on', hand); cv.style.cursor = hand ? 'move' : '';
      toast(hand ? 'Move by hand is ON. Drag any body to a new place. It keeps its velocity; time is paused while you drag.' : 'Move by hand is off.', 5000);
    };
    $('btnCirc').onclick = function () { if (selected >= 0) setOrbitVelocity(selected, 'circle'); };
    $('btnStop').onclick = function () { if (selected >= 0) setOrbitVelocity(selected, 'stop'); };
    $('btnEnc').onclick = function () { encSetup(); };
    var SC = window.JUPITER_SCENARIOS;
    if (SC && SC.cases) {
      var kms = SC.cases.map(function (c) { return c.passKm; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (x, y) { return x - y; });
      fillSelect($('scDist'), kms.map(function (k) {
        return [k, k >= 1e6 ? k / 1e6 + ' million km' : k.toLocaleString('en-US') + ' km' + (k === 384400 ? ' (the Moon’s distance)' : k === kms[0] ? ' (edge of break-up)' : '')];
      }), 1000000);
      $('btnScenario').onclick = function () {
        var c = SC.cases.filter(function (x) { return x.scenario === $('scFate').value && x.passKm === +$('scDist').value; })[0];
        if (c) encScenario(c);
      };
    } else $('scBox').style.display = 'none';
    $('encVAll').onclick = function () { encView('all'); }; $('encVTarget').onclick = function () { encView('target'); }; $('encVSun').onclick = function () { encView('sun'); };
    $('btnEncCmp').onclick = encCompare;
    $('encBatchClose').onclick = function () { batch = null; $('encBatch').style.display = 'none'; };
    ['encMover', 'encTarget', 'encStart', 'encD', 'encV', 'encB'].forEach(function (id) { $(id).addEventListener('input', encHint); $(id).addEventListener('change', encHint); });
    $('btnReset').onclick = function () { jumpTo(T.t); updateUi(); toast('Back to the real Solar System at ' + fmtDate(T.t)); logEvent('Reset to the real Solar System'); };
    $('optGR').onchange = function () { var on = $('optGR').checked; modify('General relativity ' + (on ? 'on' : 'off'), function (s) { s.gr = on; }); };
    $('optCollide').onchange = function () { T.head.collide = $('optCollide').checked; };
    $('precision').onchange = function () { capDt = parseFloat($('precision').value); };
    $('btnSelfTest').onclick = selfTest;

    $('btnAddLink').onclick = function () {
      if (linkSel.length < 2) return toast('Click at least two bodies above to connect them.');
      var iv = num('linkEvery'); if (!(iv > 0)) return toast('Interval must be above 0 days.');
      addLink(linkSel, iv, $('linkColor').value, $('linkClosed').checked);
    };
    $('mKind').onchange = function () { $('mC').style.display = $('mKind').value === 'angle' ? '' : 'none'; };
    $('btnAddMeasure').onclick = function () {
      var a = +$('mA').value, b = +$('mB').value, c = +$('mC').value, kind = $('mKind').value;
      if (a === b) return toast('Pick two different bodies.');
      if (kind === 'angle' && (c === a || c === b)) return toast('The viewpoint must be a third body.');
      addMeasure(kind, a, b, c);
    };
    $('logEvery').onchange = function () { var v = Math.max(0.001, num('logEvery') || 1); measures.forEach(function (m) { m.interval = v; m.nextT = gridNext(m, T.dir); }); };

    function topView(origin, radius) { $('frameCorot').value = '-1'; frame.corot = -1; setFrameOrigin(origin); cam.el = Math.PI / 2; cam.yaw = 0; fit(radius); setPlaying(true); }
    $('preVenus').onclick = function () {
      topView(0, 1.25); addLink([slotOf('earth'), slotOf('venus')], 4, '#ff7ad9', false); setRate(100);
      toast('Earth–Venus lines every 4 days. Let it run 8 years to complete the five-petal rose.', 7000);
    };
    $('preGeo').onclick = function () {
      $('trailLen').value = '8000'; trailCap = 8000; topView(slotOf('earth'), 1.9); setRate(100);
      toast("Centred on Earth: watch Venus's trail draw five loops in 8 years.", 7000);
    };
    $('preJS').onclick = function () {
      topView(0, 11); addLink([slotOf('jupiter'), slotOf('saturn')], 60, '#ffd866', false); setRate(1826.25);
      toast('Jupiter–Saturn lines every 60 days. Run about 60 years.', 7000);
    };
  }

  // ---------------------------------------------------------------- main loop
  var lastTs = 0, lastUi = 0;
  function loop(ts) {
    var dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
    if (playing && dt > 0) advanceSim(T.t + dirSign * encRate() * dt);
    render();
    if (ts - lastUi > 250) { lastUi = ts; updateUi(); }
    requestAnimationFrame(loop);
  }

  // Small hook for automated checks and console experiments.
  window.SolarLab = {
    get track() { return T; }, get ref() { return ref; }, get links() { return links; }, get measures() { return measures; },
    get meta() { return meta; }, get trails() { return trails; }, cam: cam, frame: frame, stats: stats,
    jumpTo: jumpTo, advance: advanceBlocking, addLink: addLink, addMeasure: addMeasure, setPlaying: setPlaying,
    editDistance: editDistance, editMass: editMass, editSpeed: editSpeed, removeBody: removeBody, setFrameOrigin: setFrameOrigin, slotOf: slotOf,
    showTab: function (n) { showTab(n); }, encSetup: encSetup, encCompare: encCompare, encScenario: encScenario, encView: encView, setOrbitVelocity: setOrbitVelocity, get enc() { return enc; }, get batch() { return batch; }
  };

  resize();
  var nowJd = Date.now() / 86400000 + 2440587.5 + 69.184 / 86400;
  defaultMeta();
  jumpTo(nowJd);
  fit(6.2); wire();
  var d0 = P.jdToDate(nowJd);
  $('dateInput').value = d0.year + '-' + (d0.month < 10 ? '0' : '') + d0.month + '-' + (d0.day < 10 ? '0' : '') + d0.day;
  stats.lastT = performance.now();
  updateUi();
  requestAnimationFrame(loop);
})();
