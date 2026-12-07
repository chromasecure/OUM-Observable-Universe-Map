/* Encounter lab — sending one body towards another and measuring what happens. Pure physics helpers.
 * Needs js/physics.js (global `Physics`). Works in the browser (global `Encounter`) and in Node. No dependencies.
 *
 * Nothing here is scripted: a body is only given a starting position and velocity. After that every body,
 * including the one that was sent, moves under gravity alone, computed by the same engine as the simulator.
 */
(function (root) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var P = NODE ? require('./physics.js') : root.Physics;
  var KMS = P.AU_KM / 86400;                           // 1 AU/day in km/s
  var MS2 = P.AU_KM * 1000 / (86400 * 86400);          // 1 AU/day² in m/s²
  var ETA = 0.012;

  function sub(a, i, j, o) { o[0] = a[3 * i] - a[3 * j]; o[1] = a[3 * i + 1] - a[3 * j + 1]; o[2] = a[3 * i + 2] - a[3 * j + 2]; return o; }
  function len(v) { return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); }
  function dist(s, i, j) { return len(sub(s.x, i, j, [0, 0, 0])); }
  function orbitAbout(s, i, c) {
    var r = sub(s.x, i, c, [0, 0, 0]), v = sub(s.v, i, c, [0, 0, 0]);
    return P.elements(r[0], r[1], r[2], v[0], v[1], v[2], s.gm[i] + s.gm[c]);
  }
  // Radius inside which body i, not the central body c, controls a small companion
  function hillRadius(s, i, c) { return dist(s, i, c) * Math.cbrt(s.gm[i] / (3 * s.gm[c])); }
  function satellites(s, i, sun) {
    var out = []; if (sun < 0 || i === sun || !s.alive[sun]) return out;
    var hill = hillRadius(s, i, sun);
    s.active.forEach(function (j) { if (j !== i && j !== sun && s.gm[j] < s.gm[i] && dist(s, i, j) < hill && orbitAbout(s, j, i).bound) out.push(j); });
    return out;
  }
  // Directions around the target: away from the Sun, forward along its orbit, and north of its orbit
  function axes(s, it, sun) {
    if (sun < 0 || !s.alive[sun]) return { out: [1, 0, 0], ahead: [0, 1, 0], up: [0, 0, 1] };
    var r = sub(s.x, it, sun, [0, 0, 0]), v = sub(s.v, it, sun, [0, 0, 0]);
    var n = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]], rl = len(r), nl = len(n);
    if (!(nl > 0)) return { out: [1, 0, 0], ahead: [0, 1, 0], up: [0, 0, 1] };
    var o = [r[0] / rl, r[1] / rl, r[2] / rl], u = [n[0] / nl, n[1] / nl, n[2] / nl];
    return { out: o, up: u, ahead: [u[1] * o[2] - u[2] * o[1], u[2] * o[0] - u[0] * o[2], u[0] * o[1] - u[1] * o[0]] };
  }
  function side(ax, name) {
    var m = { out: [ax.out, 1], sun: [ax.out, -1], ahead: [ax.ahead, 1], behind: [ax.ahead, -1], above: [ax.up, 1], below: [ax.up, -1] }[name] || [ax.out, 1];
    return [m[0][0] * m[1], m[0][1] * m[1], m[0][2] * m[1]];
  }
  function solve3(J, b) {                                // J·x = b by Cramer's rule
    var d = J[0][0] * (J[1][1] * J[2][2] - J[1][2] * J[2][1]) - J[0][1] * (J[1][0] * J[2][2] - J[1][2] * J[2][0]) + J[0][2] * (J[1][0] * J[2][1] - J[1][1] * J[2][0]);
    if (!(Math.abs(d) > 1e-300)) return null;
    var x = [0, 0, 0];
    for (var c = 0; c < 3; c++) {
      var M = [J[0].slice(), J[1].slice(), J[2].slice()]; for (var r = 0; r < 3; r++) M[r][c] = b[r];
      x[c] = (M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])) / d;
    }
    return x;
  }

  /* Work out the push that sends `mover` to pass `target`.
   *   o = { mover, target, start: 'now' | 'placed', startDist (AU), startSide, speedKms, passKm, passSide, cap }
   * The mover is made to pass the target at exactly `passKm`, on the chosen side, after T = distance / speed days.
   * "Exactly" means: at that moment it is `passKm` away AND moving at right angles to the line between the two,
   * which is the definition of the closest point of a fly-by.
   * Its starting velocity is found by trial runs of the whole system (Newton's method), so the Sun's pull on the
   * mover and the pull of the two bodies on each other along the way are already taken into account.            */
  function plan(base, o) {
    var fail = function (msg) { return { ok: false, msg: msg }; };
    var im = o.mover, it = o.target, cap = o.cap || 0.04, k;
    if (im === it) return fail('Pick two different bodies.');
    if (!base.alive[im] || !base.alive[it]) return fail('One of the two bodies no longer exists.');
    if (!(o.speedKms > 0)) return fail('The approach speed must be above 0 km/s.');
    var s0 = base.clone(); s0.collide = false; s0.tdynMin = Infinity;
    var sun = s0.primary; if (sun === it || sun === im) sun = -1;
    var kids = satellites(s0, im, sun), dX = [0, 0, 0], vOld = [s0.v[3 * im], s0.v[3 * im + 1], s0.v[3 * im + 2]];
    if (o.start === 'placed') {
      if (!(o.startDist > 0)) return fail('The starting distance must be above 0 AU.');
      var sd = side(axes(s0, it, sun), o.startSide);
      for (k = 0; k < 3; k++) dX[k] = s0.x[3 * it + k] + o.startDist * sd[k] - s0.x[3 * im + k];
      [im].concat(kids).forEach(function (j) { for (var q = 0; q < 3; q++) s0.x[3 * j + q] += dX[q]; });
    }
    var D0 = dist(s0, im, it), T = D0 * P.AU_KM / (o.speedKms * 86400);
    if (T < 0.02) return fail('That is too fast for this distance: it would arrive in under half an hour.');
    if (T > 800) return fail('At ' + o.speedKms + ' km/s the trip takes ' + Math.round(T) + ' days. Choose a higher speed or a nearer start (the limit is 800 days).');
    // where the target will be at arrival if left alone
    var f = base.clone(); f.collide = false; f.tdynMin = Infinity; P.integrateTo(f, f.t + T, cap, ETA);
    var rsum = s0.radius[im] + s0.radius[it], b = Math.max(0, o.passKm || 0) / P.AU_KM, hit = b < rsum;
    if (hit) b = 0.5 * rsum;                              // a direct hit: aim half-way inside
    var axF = axes(f, it, sun), v = [0, 0, 0], sideUsed = o.passSide || 'behind';
    for (k = 0; k < 3; k++) v[k] = (f.x[3 * it + k] - s0.x[3 * im + k]) / T;         // first guess: a straight line
    // the passing side must lie across the direction of approach; if it does not, use the side that does
    var g0 = [v[0] - f.v[3 * it], v[1] - f.v[3 * it + 1], v[2] - f.v[3 * it + 2]], gl = len(g0) || 1;
    var uNow = [g0[0] / gl, g0[1] / gl, g0[2] / gl];                               // direction of approach (updated by every trial run)
    var across = function (name) { var d = side(axF, name), c = d[0] * uNow[0] + d[1] * uNow[1] + d[2] * uNow[2]; return Math.sqrt(Math.max(0, 1 - c * c)); };
    var pickSide = function () {
      if (across(sideUsed) >= 0.35) return false;
      var better = function (list, from) { return list.reduce(function (bst, n) { return across(n) > across(bst) + 0.05 ? n : bst; }, from); };
      var best = better(['behind', 'ahead', 'out', 'sun'], sideUsed);                // stay in the orbit plane if that works
      if (across(best) < 0.6) best = better(['above', 'below'], best);
      if (best === sideUsed) return false; sideUsed = best; return true;
    };
    pickSide();
    var wd = side(axF, sideUsed), w = [0, 0, 0];
    for (k = 0; k < 3; k++) v[k] += b * wd[k] / T;                                 // aim beside the target, never through its centre
    function setVel(c, vel) {
      var d = [vel[0] - c.v[3 * im], vel[1] - c.v[3 * im + 1], vel[2] - c.v[3 * im + 2]];
      [im].concat(kids).forEach(function (j) { for (var q = 0; q < 3; q++) c.v[3 * j + q] += d[q]; });
    }
    // A lighter copy for working out slopes only: moons merged into their planets, so longer steps can be taken
    var sJ = s0.clone(); sJ.collide = false;
    if (sun >= 0) s0.active.slice().forEach(function (i) {
      if (i === sun || !sJ.alive[i]) return;
      satellites(sJ, i, sun).forEach(function (j) { if (j !== im && j !== it && kids.indexOf(j) < 0 && sJ.alive[j]) P.merge(sJ, i, j); });
    });
    var lastU = uNow;
    function miss(vel, capUse, out, model) {              // where the mover ends up relative to the aim point
      var c = (model || s0).clone(); c.collide = false; c.tdynMin = Infinity; setVel(c, vel);
      P.integrateTo(c, c.t + T, capUse, ETA);
      var u = sub(c.v, im, it, [0, 0, 0]), ul = len(u) || 1, dot = (wd[0] * u[0] + wd[1] * u[1] + wd[2] * u[2]) / ul, q;
      for (q = 0; q < 3; q++) w[q] = wd[q] - dot * u[q] / ul;                      // chosen side, made square to the motion
      var wl = len(w) || 1;
      for (q = 0; q < 3; q++) { w[q] *= b / wl; out[q] = c.x[3 * im + q] - c.x[3 * it + q] - w[q]; }
      lastU = [u[0] / ul, u[1] / ul, u[2] / ul];
      return len(out);
    }
    var Fv = [0, 0, 0], err = miss(v, cap, Fv), iters = 0, capJ = Math.max(cap, 0.25), tol = Math.max(2e-9, 1e-5 * b), h = 1e-6, switches = 0;
    uNow = lastU;
    var trace = [Math.round(err * P.AU_KM)];
    while (err > tol && iters < 25) {
      iters++;
      if (switches < 3 && pickSide()) { switches++; wd = side(axF, sideUsed); err = miss(v, cap, Fv); uNow = lastU; }   // the approach turned out to come from that side
      var F0 = [0, 0, 0], Fk = [0, 0, 0], J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      miss(v, capJ, F0, sJ);
      for (k = 0; k < 3; k++) { var vp = v.slice(); vp[k] += h; miss(vp, capJ, Fk, sJ); for (var r = 0; r < 3; r++) J[r][k] = (Fk[r] - F0[r]) / h; }
      var dv = solve3(J, Fv); if (!dv) break;
      var alpha = 1, better = false, Ft = [0, 0, 0];
      for (var ls = 0; ls < 9; ls++) {
        var vt = [v[0] - alpha * dv[0], v[1] - alpha * dv[1], v[2] - alpha * dv[2]], et = miss(vt, cap, Ft);
        if (et < err) { v = vt; Fv = Ft.slice(); err = et; uNow = lastU; better = true; trace.push(Math.round(err * P.AU_KM) + '@' + alpha); break; }
        alpha *= 0.5;
      }
      if (!better) break;
    }
    if (o.debug && err > Math.max(2e-6, 0.02 * b)) { var ff = fail('no path'); ff.trace = trace; return ff; }
    if (err > Math.max(2e-6, 0.02 * b)) return fail('Could not find a path that meets these conditions (missed by ' + Math.round(err * P.AU_KM).toLocaleString('en-US') + ' km). Try a higher speed or a nearer start.');
    var ck = s0.clone(); ck.collide = true; ck.tdynMin = Infinity; setVel(ck, v);
    var tStop = ck.t + T, nm = function (j) { return o.names && o.names[j] ? o.names[j] : 'body ' + j; };
    while (ck.t < tStop) {
      var dtc = P.chooseDt(ck, cap, ETA), lastC = ck.t + dtc >= tStop, evc = P.step(ck, lastC ? tStop - ck.t : dtc); if (lastC) ck.t = tStop;
      if (evc && !(hit && (evc.absorbed === im || evc.absorber === im) && (evc.absorbed === it || evc.absorber === it)))
        return fail('On the path found, ' + nm(evc.absorbed) + ' would run into ' + nm(evc.absorber) + ' on the way. Try a different speed, start or passing side.');
    }
    var vs = sun >= 0 ? [s0.v[3 * sun], s0.v[3 * sun + 1], s0.v[3 * sun + 2]] : [0, 0, 0];
    return { ok: true, mover: im, target: it, sun: sun, kids: kids, dX: dX, v: v, vOld: vOld, T: T, t0: base.t, tAim: base.t + T, D0: D0, b: b, hit: hit,
      placed: o.start === 'placed', err: err, iters: iters, speedKms: o.speedKms, passSide: sideUsed, sideChanged: sideUsed !== (o.passSide || 'behind'),
      launchKms: len([v[0] - vs[0], v[1] - vs[1], v[2] - vs[2]]) * KMS, changeKms: len([v[0] - vOld[0], v[1] - vOld[1], v[2] - vOld[2]]) * KMS };
  }
  // Give the mover (and any moons it carries) the planned start
  function applyPlan(s, pl) {
    var im = pl.mover, d = [pl.v[0] - s.v[3 * im], pl.v[1] - s.v[3 * im + 1], pl.v[2] - s.v[3 * im + 2]];
    [im].concat(pl.kids).forEach(function (j) { for (var q = 0; q < 3; q++) { s.x[3 * j + q] += pl.dX[q]; s.v[3 * j + q] += d[q]; } });
    s.tdynMin = Infinity;
  }

  /* Watches one pair of bodies while the system runs. Call update(sys) after every step. */
  var LIGHT_THR = [0.01, 3.4e-5, 2.5e-6];   // share of full sunlight: a dull overcast day, end of civil twilight, a full Moon
  function Monitor(s, mover, target, opt) {
    this.im = mover; this.it = target; this.sun = (s.primary === mover || s.primary === target) ? -1 : s.primary;
    this.geoAlb = opt && opt.geoAlbedo > 0 ? opt.geoAlbedo : 0.3;       // how well the mover reflects sunlight back
    this.passes = []; this.peri = []; this.vrel = 0; this.tNow = s.t; this.rdot = 0; this.ds = Infinity; this.vs = 0;
    var bc = P.barycenter(s); this.vb = [bc[3], bc[4], bc[5]]; this.sunV0 = -1; this.sunVmax = 0; this.tSunV = s.t;
    this.lightMax = 0; this.tLight = s.t; this.lightAng = 0; this.lightLit = 0; this.lightElong = 0; this.lightDays = [0, 0, 0]; this.lastL = -1; this.lightNow = 0;
    this.t0 = s.t; this.dMin = Infinity; this.tMin = s.t; this.vMin = 0; this.pullMax = 0; this.sunPullAtMax = 0;
    this.imp = [0, 0, 0]; this.impAlong = 0; this.prev = null; this.hT = []; this.hD = []; this.skip = 1; this.cnt = 0; this.ended = false;
    this.d = 0; this.closing = 0; this.pull = 0; this.sunPull = 0;
    this.passOver = false; this.passImp = [0, 0, 0]; this.passAlong = 0; this.tPassEnd = 0;
    this.update(s);
  }
  Monitor.prototype.update = function (s) {
    var im = this.im, it = this.it, sun = this.sun;
    if (!s.alive[im] || !s.alive[it]) { this.ended = true; return; }
    if (this.prev && s.t <= this.prev.t) return;          // only while time runs forwards
    var r = sub(s.x, im, it, [0, 0, 0]), w = sub(s.v, im, it, [0, 0, 0]), d = len(r), gmM = s.gm[im];
    var pD = this.d, pClosing = this.closing, pV = this.vrel, pT = this.tNow, had = !!this.prev;
    this.d = d; this.closing = -(r[0] * w[0] + r[1] * w[1] + r[2] * w[2]) / d; this.vrel = len(w); this.tNow = s.t;
    if (had && pClosing > 0 && this.closing <= 0 && this.passes.length < 400)        // every time the two stop closing in: one pass
      this.passes.push(pD <= d ? { t: pT, d: pD, v: pV } : { t: s.t, d: d, v: this.vrel });
    if (d < this.dMin) { this.dMin = d; this.tMin = s.t; this.vMin = len(w); this.passOver = false; }
    var k = gmM / (d * d * d), a = [k * r[0], k * r[1], k * r[2]], u = [s.v[3 * it], s.v[3 * it + 1], s.v[3 * it + 2]];
    this.pull = gmM / (d * d); this.sunPull = 0;
    if (sun >= 0 && s.alive[sun]) {
      var rs = sub(s.x, im, sun, [0, 0, 0]), ds = len(rs), ks = gmM / (ds * ds * ds), ts = dist(s, it, sun);
      a[0] -= ks * rs[0]; a[1] -= ks * rs[1]; a[2] -= ks * rs[2];      // the mover also pulls the Sun: what counts is the difference
      sub(s.v, it, sun, u); this.sunPull = s.gm[sun] / (ts * ts);
      // closest points of the mover to the Sun
      var wsr = sub(s.v, im, sun, [0, 0, 0]), rdot = (rs[0] * wsr[0] + rs[1] * wsr[1] + rs[2] * wsr[2]) / ds, pRdot = this.rdot, pDs = this.ds, pVs = this.vs;
      this.rdot = rdot; this.ds = ds; this.vs = len(wsr);
      if (had && pRdot < 0 && rdot >= 0 && this.peri.length < 400) this.peri.push(pDs <= ds ? { t: pT, q: pDs, v: pVs } : { t: s.t, q: ds, v: this.vs });
      // how fast the Sun itself is made to move (against the centre of mass of the whole system)
      var sv = Math.sqrt(Math.pow(s.v[3 * sun] - this.vb[0], 2) + Math.pow(s.v[3 * sun + 1] - this.vb[1], 2) + Math.pow(s.v[3 * sun + 2] - this.vb[2], 2));
      if (this.sunV0 < 0) this.sunV0 = sv; if (sv > this.sunVmax) { this.sunVmax = sv; this.tSunV = s.t; }
      // sunlight reflected by the mover onto the target (a smooth, evenly reflecting ball), as a share of full sunlight at 1 AU
      var cosA = Math.max(-1, Math.min(1, (rs[0] * r[0] + rs[1] * r[1] + rs[2] * r[2]) / (ds * d))), al = Math.acos(cosA);
      var Rm = s.radius[im], L = this.geoAlb * Math.pow(Math.min(1, Rm / d), 2) * (Math.sin(al) + (Math.PI - al) * cosA) / Math.PI / (ds * ds);
      // Only counted while the mover stands well away from the Sun in the target's sky (30° or more); next to the Sun it is lost in the glare.
      var tv = sub(s.x, it, sun, [0, 0, 0]), elong = Math.acos(Math.max(-1, Math.min(1, -(tv[0] * r[0] + tv[1] * r[1] + tv[2] * r[2]) / (ts * d))));
      if (elong < Math.PI / 6) L = 0;
      if (L > this.lightMax) { this.lightMax = L; this.tLight = s.t; this.lightAng = 2 * Math.asin(Math.min(1, Rm / d)); this.lightLit = (1 + cosA) / 2; this.lightElong = elong; }
      if (had && this.lastL >= 0) for (var q = 0; q < 3; q++) if (L >= LIGHT_THR[q] && this.lastL >= LIGHT_THR[q]) this.lightDays[q] += s.t - pT;
      this.lastL = L; this.lightNow = L;
    }
    if (this.pull > this.pullMax) { this.pullMax = this.pull; this.sunPullAtMax = this.sunPull; }
    var ul = len(u) || 1, along = (a[0] * u[0] + a[1] * u[1] + a[2] * u[2]) / ul, p = this.prev;
    if (p) {
      var h = 0.5 * (s.t - p.t);
      this.imp[0] += h * (a[0] + p.a[0]); this.imp[1] += h * (a[1] + p.a[1]); this.imp[2] += h * (a[2] + p.a[2]); this.impAlong += h * (along + p.along);
    }
    this.prev = { t: s.t, a: a, along: along };
    // The pass is over once the mover has drawn away and its pull has fallen to 2% of the strongest value.
    // The push is read off at that moment, so later, unrelated tugging is not counted.
    if (!this.passOver && s.t > this.tMin && this.closing < 0 && this.pull < 0.02 * this.pullMax) {
      this.passOver = true; this.passImp = this.imp.slice(); this.passAlong = this.impAlong; this.tPassEnd = s.t;
    }
    if (this.cnt++ % this.skip === 0) {
      this.hT.push(s.t); this.hD.push(d);
      if (this.hT.length > 300000) { this.hT = this.hT.filter(function (x, i) { return !(i & 1); }); this.hD = this.hD.filter(function (x, i) { return !(i & 1); }); this.skip *= 2; }
    }
  };
  // days during which the mover's pull on the target was more than half of its strongest value
  Monitor.prototype.halfDays = function () {
    var lim = Math.SQRT2 * this.dMin, t = 0, T = this.hT, D = this.hD;
    for (var i = 1; i < T.length; i++) if (D[i] < lim && D[i - 1] < lim) t += T[i] - T[i - 1];
    return t;
  };

  function describeOrbit(s, i, sun) {
    if (sun < 0 || !s.alive[sun] || !s.alive[i] || i === sun) return null;
    var el = orbitAbout(s, i, sun);
    return { bound: el.bound, a: el.a, e: el.e, period: el.period, peri: el.peri, apo: el.apo, inc: el.inc, r: el.r,
      speedKms: el.speed * KMS, meanKms: el.bound ? Math.sqrt((s.gm[i] + s.gm[sun]) / el.a) * KMS : NaN };
  }
  // What has become of body i: gone, circling one of `hosts`, circling the Sun, or leaving
  function fateOf(s, i, sun, hosts) {
    if (!s.alive[i]) return { code: 'gone' };
    for (var k = 0; k < hosts.length; k++) {
      var c = hosts[k]; if (c === i || !s.alive[c] || s.gm[c] <= s.gm[i]) continue;
      var el = orbitAbout(s, i, c), inside = sun < 0 || !s.alive[sun] || c === sun || el.r < hillRadius(s, c, sun);
      if (el.bound && inside) return { code: 'orbits', around: c, period: el.period, a: el.a, e: el.e };
    }
    if (sun >= 0 && s.alive[sun] && i !== sun) {
      var es = orbitAbout(s, i, sun);
      if (es.bound) return { code: 'sun', period: es.period, a: es.a, e: es.e, peri: es.peri, apo: es.apo };
      return { code: 'escape', vInfKms: Math.sqrt(Math.max(0, es.speed * es.speed - 2 * (s.gm[i] + s.gm[sun]) / es.r)) * KMS };
    }
    return { code: 'free' };
  }
  /* Everything measured about one encounter. `base` = the system just before the mover was sent. */
  function summarize(base, s, mon, pl, events) {
    var im = pl.mover, it = pl.target, sunB = pl.sun, sun = sunB >= 0 && s.alive[sunB] ? sunB : -1;
    var kidsT = satellites(base, it, sunB);
    var out = {
      T: pl.T, tMin: mon.tMin, daysToClosest: mon.tMin - pl.t0, dMinKm: mon.dMin * P.AU_KM, vMinKms: mon.vMin * KMS,
      pullMax: mon.pullMax * MS2, pullVsSun: mon.sunPullAtMax > 0 ? mon.pullMax / mon.sunPullAtMax : NaN, halfDays: mon.halfDays(),
      passOver: mon.passOver, pushKms: len(mon.passOver ? mon.passImp : mon.imp) * KMS, pushAlongKms: (mon.passOver ? mon.passAlong : mon.impAlong) * KMS,
      before: describeOrbit(base, it, sunB), after: describeOrbit(s, it, sun), fate: fateOf(s, it, sun, [im]),
      moverBefore: describeOrbit(base, im, sunB), moverFate: fateOf(s, im, sun, []),
      moons: kidsT.map(function (j) { return { slot: j, before: orbitAbout(base, j, it).period, fate: fateOf(s, j, sun, [it, im]) }; }),
      events: events || [], tEnd: s.t
    };
    // tide raised on the target at the closest point (height from low to high water if the sea had time to follow), and the break-up distance
    var gmM = base.gm[im], gmT = base.gm[it], Rt = base.radius[it], Rm = base.radius[im], heavy = gmM >= gmT;
    out.tideM = Rt > 0 && gmT > 0 ? 1.5 * (gmM / gmT) * Math.pow(Rt / mon.dMin, 3) * Rt * P.AU_KM * 1000 : NaN;
    out.tideAcc = Rt > 0 ? 2 * gmM * Rt / Math.pow(mon.dMin, 3) * MS2 : NaN;                              // stretch across the target, m/s² at its surface
    out.rocheKm = (heavy ? Rt * Math.cbrt(gmM / gmT) : Rm * Math.cbrt(gmT / gmM)) * 2.44 * P.AU_KM;      // fluid body
    out.insideRoche = out.dMinKm < out.rocheKm; out.touchKm = (Rt + Rm) * P.AU_KM;
    out.light = { max: mon.lightMax, t: mon.tLight, angDeg: mon.lightAng * 180 / Math.PI, litPct: 100 * mon.lightLit, elongDeg: mon.lightElong * 180 / Math.PI,
      daysDay: mon.lightDays[0], daysTwilight: mon.lightDays[1], daysMoon: mon.lightDays[2], now: mon.lightNow };
    out.passes = mon.passes.map(function (x) { return { t: x.t, km: x.d * P.AU_KM, kms: x.v * KMS }; });
    out.perihelia = mon.peri.map(function (x) { return { t: x.t, au: x.q, kms: x.v * KMS }; });
    out.sun = { v0: Math.max(0, mon.sunV0) * KMS * 1000, vMax: mon.sunVmax * KMS * 1000, tMax: mon.tSunV,
      massGainPct: sunB >= 0 && base.gm[sunB] > 0 ? 100 * (s.gm[sunB] / base.gm[sunB] - 1) : 0, radiusAU: sunB >= 0 ? base.radius[sunB] : 0 };
    return out;
  }

  /* Runs one planned encounter on its own copy of the system (used for the speed comparison). */
  function Runner(base, pl, afterDays, cap, opt) {
    this.base = base; this.pl = pl; this.cap = cap || 0.04; this.s = base.clone(); this.s.collide = base.collide;
    applyPlan(this.s, pl); P.accel(this.s);
    this.mon = new Monitor(this.s, pl.mover, pl.target, opt); this.tEnd = base.t + pl.T + afterDays; this.events = []; this.done = false;
  }
  Runner.prototype.advance = function (budgetMs) {
    var s = this.s, t0 = Date.now(), n = 0;
    while (s.t < this.tEnd) {
      var dt = P.chooseDt(s, this.cap, ETA), last = s.t + dt >= this.tEnd; if (last) dt = this.tEnd - s.t;
      var ev = P.step(s, dt); if (last) s.t = this.tEnd;
      if (ev) this.events.push(ev);
      this.mon.update(s);
      if ((++n & 63) === 0 && Date.now() - t0 > budgetMs) return false;
    }
    this.done = true; return true;
  };
  Runner.prototype.progress = function () { return (this.s.t - this.base.t) / (this.tEnd - this.base.t); };
  Runner.prototype.result = function () { return summarize(this.base, this.s, this.mon, this.pl, this.events); };

  var api = { KMS: KMS, MS2: MS2, LIGHT_THR: LIGHT_THR, plan: plan, applyPlan: applyPlan, Monitor: Monitor, Runner: Runner, summarize: summarize,
    describeOrbit: describeOrbit, fateOf: fateOf, satellites: satellites, orbitAbout: orbitAbout, hillRadius: hillRadius, axes: axes, side: side, dist: dist };
  if (NODE) module.exports = api; else root.Encounter = api;
})(typeof window !== 'undefined' ? window : this);
