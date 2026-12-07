// Solar System N-body engine.
//  - Newtonian point-mass gravity between every pair of bodies
//  - optional general-relativity correction (1st post-Newtonian, Schwarzschild term of the Sun)
//  - 4th-order symplectic integrator (Yoshida 1990), double precision
// Units: AU, days, GM in AU^3/day^2. Frame: barycentric, ecliptic of J2000.
(function (root) {
  'use strict';

  var AU_KM = 149597870.7;
  var DAY_S = 86400;
  var C_KMS = 299792.458;
  var C_AUD = C_KMS * DAY_S / AU_KM;                 // speed of light, AU/day
  var GM_SCALE = DAY_S * DAY_S / (AU_KM * AU_KM * AU_KM); // km^3/s^2 -> AU^3/day^2
  var G_SI = 6.6743e-11;                             // m^3 kg^-1 s^-2 (CODATA 2018)

  var CBRT2 = Math.cbrt(2);
  var W1 = 1 / (2 - CBRT2), W0 = -CBRT2 * W1;
  var YC1 = W1 / 2, YC2 = (W0 + W1) / 2, YD1 = W1, YD2 = W0;

  function System(capacity) {
    var c = capacity || 32;
    this.cap = c;
    this.n = 0;                      // slots in use (slots are never reused)
    this.t = 0;                      // Julian date (TDB)
    this.x = new Float64Array(3 * c);
    this.v = new Float64Array(3 * c);
    this.a = new Float64Array(3 * c);
    this.v0 = new Float64Array(3 * c);   // scratch for the implicit relativity kick
    this.vm = new Float64Array(3 * c);
    this.g = new Float64Array(3 * c);
    this.gm = new Float64Array(c);
    this.radius = new Float64Array(c);   // AU, used for collision detection
    this.alive = new Uint8Array(c);
    this.active = [];                // indices of alive bodies
    this.gr = true;                  // relativity correction on/off
    this.primary = 0;                // index of the body whose GR field is modelled
    this.collide = true;             // merge bodies that touch
    this.tdynMin = Infinity;         // shortest pair dynamical time, days
    this.hit = null;                 // [i, j] if a pair overlapped during the last step
  }

  System.prototype.grow = function () {
    var c = this.cap * 2, self = this;
    ['x', 'v', 'a', 'v0', 'vm', 'g'].forEach(function (k) { var n = new Float64Array(3 * c); n.set(self[k]); self[k] = n; });
    ['gm', 'radius'].forEach(function (k) { var n = new Float64Array(c); n.set(self[k]); self[k] = n; });
    var al = new Uint8Array(c); al.set(this.alive); this.alive = al;
    this.cap = c;
  };

  System.prototype.add = function (gm, radiusAU, s) {
    if (this.n >= this.cap) this.grow();
    var i = this.n++;
    this.gm[i] = gm; this.radius[i] = radiusAU || 0; this.alive[i] = 1;
    for (var k = 0; k < 3; k++) { this.x[3 * i + k] = s[k]; this.v[3 * i + k] = s[3 + k]; }
    this.refresh();
    return i;
  };

  System.prototype.refresh = function () {
    this.active.length = 0;
    for (var i = 0; i < this.n; i++) if (this.alive[i]) this.active.push(i);
    // GR source = most massive body
    var best = -1, bg = -1;
    for (var k = 0; k < this.active.length; k++) { var j = this.active[k]; if (this.gm[j] > bg) { bg = this.gm[j]; best = j; } }
    this.primary = best;
  };

  System.prototype.remove = function (i) { this.alive[i] = 0; this.refresh(); };

  System.prototype.clone = function () {
    var s = new System(this.cap);
    s.n = this.n; s.t = this.t; s.gr = this.gr; s.collide = this.collide;
    s.x.set(this.x); s.v.set(this.v); s.gm.set(this.gm); s.radius.set(this.radius); s.alive.set(this.alive);
    s.refresh();
    s.tdynMin = this.tdynMin;
    return s;
  };

  System.prototype.copyStateFrom = function (o) {
    if (this.cap < o.cap) { while (this.cap < o.cap) this.grow(); }
    this.n = o.n; this.t = o.t; this.gr = o.gr; this.collide = o.collide;
    this.x.set(o.x); this.v.set(o.v); this.gm.set(o.gm); this.radius.set(o.radius); this.alive.set(o.alive);
    this.refresh();
    this.tdynMin = o.tdynMin;
  };

  // Accelerations of all active bodies. Also tracks the tightest pair (for step control).
  function accel(s) {
    var x = s.x, v = s.v, a = s.a, gm = s.gm, act = s.active, m = act.length;
    var ii, jj, i, j, i3, j3, dx, dy, dz, r2, r, inv3, q, minQ = Infinity;
    for (ii = 0; ii < m; ii++) { i3 = 3 * act[ii]; a[i3] = 0; a[i3 + 1] = 0; a[i3 + 2] = 0; }
    for (ii = 0; ii < m; ii++) {
      i = act[ii]; i3 = 3 * i;
      var xi = x[i3], yi = x[i3 + 1], zi = x[i3 + 2], gi = gm[i], axi = 0, ayi = 0, azi = 0;
      for (jj = ii + 1; jj < m; jj++) {
        j = act[jj]; j3 = 3 * j;
        dx = x[j3] - xi; dy = x[j3 + 1] - yi; dz = x[j3 + 2] - zi;
        r2 = dx * dx + dy * dy + dz * dz;
        r = Math.sqrt(r2);
        inv3 = 1 / (r2 * r);
        var gj = gm[j], fi = gj * inv3, fj = gi * inv3;
        axi += fi * dx; ayi += fi * dy; azi += fi * dz;
        a[j3] -= fj * dx; a[j3 + 1] -= fj * dy; a[j3 + 2] -= fj * dz;
        if (gi + gj > 0) {
          q = r2 * r / (gi + gj);                      // (free-fall time)² of this pair
          // A fast fly-by is over in the crossing time 2r/w, which can be far shorter than the free-fall time.
          // Use it when the pair moves faster than a bound pair ever does and the pull still bends the path.
          var wx = v[j3] - v[i3], wy = v[j3 + 1] - v[i3 + 1], wz = v[j3 + 2] - v[i3 + 2], w2 = wx * wx + wy * wy + wz * wz;
          if (w2 * q > 4 * r2 && gi + gj > 1e-7 * r * w2) q = 4 * r2 / w2;
          if (q < minQ) minQ = q;
        }
        if (r < s.radius[i] + s.radius[j]) s.hit = [i, j];
      }
      a[i3] += axi; a[i3 + 1] += ayi; a[i3 + 2] += azi;
    }
    s.tdynMin = Math.sqrt(minQ);
  }

  // General relativity: Schwarzschild 1PN acceleration due to the primary (the Sun).
  //   a = GM/(c^2 r^3) * [ (4GM/r - v^2) r + 4 (r.v) v ]      (r, v relative to the primary)
  // Velocities are passed in explicitly so the kick can be made time-symmetric.
  function grAccel(s, vel, out) {
    var x = s.x, gm = s.gm, act = s.active, m = act.length, ii, i, i3;
    var p = s.primary, p3 = 3 * p, gp = gm[p], c2 = C_AUD * C_AUD;
    for (ii = 0; ii < m; ii++) { i3 = 3 * act[ii]; out[i3] = 0; out[i3 + 1] = 0; out[i3 + 2] = 0; }
    for (ii = 0; ii < m; ii++) {
      i = act[ii]; if (i === p) continue; i3 = 3 * i;
      var rx = x[i3] - x[p3], ry = x[i3 + 1] - x[p3 + 1], rz = x[i3 + 2] - x[p3 + 2];
      var ux = vel[i3] - vel[p3], uy = vel[i3 + 1] - vel[p3 + 1], uz = vel[i3 + 2] - vel[p3 + 2];
      var r2 = rx * rx + ry * ry + rz * rz, r = Math.sqrt(r2);
      var v2 = ux * ux + uy * uy + uz * uz, rv = rx * ux + ry * uy + rz * uz;
      var k = gp / (c2 * r2 * r), A = 4 * gp / r - v2, B = 4 * rv;
      var gx = k * (A * rx + B * ux), gy = k * (A * ry + B * uy), gz = k * (A * rz + B * uz);
      out[i3] += gx; out[i3 + 1] += gy; out[i3 + 2] += gz;
      var back = gm[i] / gp;                         // keep total momentum conserved
      out[p3] -= gx * back; out[p3 + 1] -= gy * back; out[p3 + 2] -= gz * back;
    }
  }

  function drift(s, h) {
    var x = s.x, v = s.v, act = s.active, k, i3;
    for (k = 0; k < act.length; k++) { i3 = 3 * act[k]; x[i3] += h * v[i3]; x[i3 + 1] += h * v[i3 + 1]; x[i3 + 2] += h * v[i3 + 2]; }
  }
  function kick(s, h) {
    accel(s);
    var a = s.a, v = s.v, act = s.active, n = act.length, k, i3, q;
    if (!(s.gr && s.primary >= 0 && s.gm[s.primary] > 0)) {
      for (k = 0; k < n; k++) { i3 = 3 * act[k]; v[i3] += h * a[i3]; v[i3 + 1] += h * a[i3 + 1]; v[i3 + 2] += h * a[i3 + 2]; }
      return;
    }
    // Relativity depends on velocity, so solve the kick implicitly at the midpoint velocity
    // (two fixed-point passes converge to round-off). This keeps the scheme time-symmetric,
    // which is what stops Mercury's orbit from slowly gaining or losing energy.
    var v0 = s.v0, vm = s.vm, g = s.g;
    for (k = 0; k < n; k++) { i3 = 3 * act[k]; for (q = 0; q < 3; q++) { v0[i3 + q] = v[i3 + q]; vm[i3 + q] = v[i3 + q]; } }
    for (var pass = 0; pass < 2; pass++) {
      grAccel(s, vm, g);
      for (k = 0; k < n; k++) {
        i3 = 3 * act[k];
        for (q = 0; q < 3; q++) { v[i3 + q] = v0[i3 + q] + h * (a[i3 + q] + g[i3 + q]); vm[i3 + q] = 0.5 * (v0[i3 + q] + v[i3 + q]); }
      }
    }
  }

  // One 4th-order Yoshida step. dt may be negative (run time backwards).
  // Returns a collision event {absorber, absorbed} if two bodies merged, else null.
  function step(s, dt) {
    s.hit = null;
    drift(s, YC1 * dt); kick(s, YD1 * dt);
    drift(s, YC2 * dt); kick(s, YD2 * dt);
    drift(s, YC2 * dt); kick(s, YD1 * dt);
    drift(s, YC1 * dt);
    s.t += dt;
    if (s.hit && s.collide) return merge(s, s.hit[0], s.hit[1]);
    return null;
  }

  // Perfectly inelastic merge: conserves mass and momentum.
  function merge(s, i, j) {
    if (!s.alive[i] || !s.alive[j]) return null;
    var big = s.gm[i] >= s.gm[j] ? i : j, small = big === i ? j : i;
    var mb = s.gm[big], ms = s.gm[small], mt = mb + ms;
    if (mt > 0) {
      for (var k = 0; k < 3; k++) {
        s.x[3 * big + k] = (mb * s.x[3 * big + k] + ms * s.x[3 * small + k]) / mt;
        s.v[3 * big + k] = (mb * s.v[3 * big + k] + ms * s.v[3 * small + k]) / mt;
      }
    }
    s.gm[big] = mt;
    s.radius[big] = Math.cbrt(Math.pow(s.radius[big], 3) + Math.pow(s.radius[small], 3));
    s.alive[small] = 0;
    s.refresh();
    return { absorber: big, absorbed: small, t: s.t };
  }

  // Step size: fixed cap, shortened automatically during close encounters.
  function chooseDt(s, cap, eta) {
    var d = eta * s.tdynMin;
    if (!(d > 0) || d > cap) d = cap;
    if (d < 1e-7) d = 1e-7;
    return d;
  }

  // Plain integration to an exact time with (near-)uniform steps. No events.
  function integrateTo(s, tTarget, cap, eta) {
    cap = cap || 0.04; eta = eta || 0.012;
    var guard = 0;
    if (!isFinite(s.tdynMin)) accel(s);
    while (s.t !== tTarget && guard++ < 5e8) {
      var rem = tTarget - s.t, d = chooseDt(s, cap, eta);
      var nLeft = Math.ceil(Math.abs(rem) / d);
      if (nLeft <= 1) { step(s, rem); s.t = tTarget; break; }
      step(s, rem / nLeft);
    }
  }

  // Cubic Hermite interpolation between two saved states (error ~1e-5 km for the Moon at 0.04 d steps).
  function interp(tA, xA, vA, tB, xB, vB, t, i, out) {
    var h = tB - tA, i3 = 3 * i, k;
    if (h === 0) { for (k = 0; k < 3; k++) { out[k] = xB[i3 + k]; out[3 + k] = vB[i3 + k]; } return out; }
    var u = (t - tA) / h, u2 = u * u, u3 = u2 * u;
    var h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    var d00 = 6 * u2 - 6 * u, d10 = 3 * u2 - 4 * u + 1, d01 = -d00, d11 = 3 * u2 - 2 * u;
    for (k = 0; k < 3; k++) {
      var pa = xA[i3 + k], pb = xB[i3 + k], va = vA[i3 + k] * h, vb = vB[i3 + k] * h;
      out[k] = h00 * pa + h10 * va + h01 * pb + h11 * vb;
      out[3 + k] = (d00 * pa + d10 * va + d01 * pb + d11 * vb) / h;
    }
    return out;
  }

  // Total energy and angular momentum (divided by G). Constant in an isolated Newtonian system.
  function energy(s) {
    var act = s.active, ke = 0, pe = 0, ii, jj, i, j, i3, j3;
    for (ii = 0; ii < act.length; ii++) {
      i = act[ii]; i3 = 3 * i;
      ke += 0.5 * s.gm[i] * (s.v[i3] * s.v[i3] + s.v[i3 + 1] * s.v[i3 + 1] + s.v[i3 + 2] * s.v[i3 + 2]);
      for (jj = ii + 1; jj < act.length; jj++) {
        j = act[jj]; j3 = 3 * j;
        var dx = s.x[j3] - s.x[i3], dy = s.x[j3 + 1] - s.x[i3 + 1], dz = s.x[j3 + 2] - s.x[i3 + 2];
        pe -= s.gm[i] * s.gm[j] / Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
    }
    return ke + pe;
  }
  function angularMomentum(s) {
    var act = s.active, L = [0, 0, 0];
    for (var ii = 0; ii < act.length; ii++) {
      var i = act[ii], i3 = 3 * i, m = s.gm[i];
      L[0] += m * (s.x[i3 + 1] * s.v[i3 + 2] - s.x[i3 + 2] * s.v[i3 + 1]);
      L[1] += m * (s.x[i3 + 2] * s.v[i3] - s.x[i3] * s.v[i3 + 2]);
      L[2] += m * (s.x[i3] * s.v[i3 + 1] - s.x[i3 + 1] * s.v[i3]);
    }
    return L;
  }
  function barycenter(s) {
    var act = s.active, M = 0, o = [0, 0, 0, 0, 0, 0];
    for (var ii = 0; ii < act.length; ii++) {
      var i = act[ii], i3 = 3 * i, m = s.gm[i]; M += m;
      for (var k = 0; k < 3; k++) { o[k] += m * s.x[i3 + k]; o[3 + k] += m * s.v[i3 + k]; }
    }
    if (M > 0) for (var q = 0; q < 6; q++) o[q] /= M;
    return o;
  }

  // Osculating (instantaneous) Kepler orbit from a relative position/velocity and mu = G(M+m).
  function elements(rx, ry, rz, vx, vy, vz, mu) {
    var r = Math.sqrt(rx * rx + ry * ry + rz * rz), v2 = vx * vx + vy * vy + vz * vz;
    var hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx;
    var h = Math.sqrt(hx * hx + hy * hy + hz * hz);
    var ex = (vy * hz - vz * hy) / mu - rx / r, ey = (vz * hx - vx * hz) / mu - ry / r, ez = (vx * hy - vy * hx) / mu - rz / r;
    var e = Math.sqrt(ex * ex + ey * ey + ez * ez);
    var eps = v2 / 2 - mu / r;
    var a = -mu / (2 * eps);
    var inc = Math.acos(Math.max(-1, Math.min(1, hz / h)));
    var nx = -hy, ny = hx, nn = Math.sqrt(nx * nx + ny * ny);
    var node = nn > 1e-14 ? Math.atan2(ny, nx) : 0;
    var argp;
    if (nn > 1e-14 && e > 1e-12) {
      argp = Math.acos(Math.max(-1, Math.min(1, (nx * ex + ny * ey) / (nn * e))));
      if (ez < 0) argp = 2 * Math.PI - argp;
    } else argp = Math.atan2(ey, ex);
    var bound = eps < 0;
    return {
      a: a, e: e, inc: inc, node: node, argp: argp, bound: bound, r: r, speed: Math.sqrt(v2),
      period: bound ? 2 * Math.PI * Math.sqrt(a * a * a / mu) : Infinity,
      peri: bound ? a * (1 - e) : (h * h / mu) / (1 + e),
      apo: bound ? a * (1 + e) : Infinity,
      h: [hx, hy, hz], evec: [ex, ey, ez]
    };
  }

  // Points of the osculating ellipse (relative to the parent), for drawing.
  function ellipsePoints(el, n) {
    if (!el.bound || !(el.e < 1)) return null;
    var a = el.a, e = el.e, b = a * Math.sqrt(1 - e * e);
    var cO = Math.cos(el.node), sO = Math.sin(el.node), ci = Math.cos(el.inc), si = Math.sin(el.inc);
    var cw = Math.cos(el.argp), sw = Math.sin(el.argp);
    // perifocal basis P (towards perihelion) and Q
    var Px = cO * cw - sO * sw * ci, Py = sO * cw + cO * sw * ci, Pz = sw * si;
    var Qx = -cO * sw - sO * cw * ci, Qy = -sO * sw + cO * cw * ci, Qz = cw * si;
    var pts = new Float64Array(3 * (n + 1));
    for (var k = 0; k <= n; k++) {
      var E = 2 * Math.PI * k / n, xp = a * (Math.cos(E) - e), yp = b * Math.sin(E);
      pts[3 * k] = xp * Px + yp * Qx; pts[3 * k + 1] = xp * Py + yp * Qy; pts[3 * k + 2] = xp * Pz + yp * Qz;
    }
    return pts;
  }

  // Calendar <-> Julian date (Gregorian after 1582-10-15, Julian calendar before; Meeus ch. 7).
  function jdToDate(jd) {
    var Z = Math.floor(jd + 0.5), F = jd + 0.5 - Z, A = Z;
    if (Z >= 2299161) { var al = Math.floor((Z - 1867216.25) / 36524.25); A = Z + 1 + al - Math.floor(al / 4); }
    var B = A + 1524, C = Math.floor((B - 122.1) / 365.25), D = Math.floor(365.25 * C), E = Math.floor((B - D) / 30.6001);
    var day = B - D - Math.floor(30.6001 * E), month = E < 14 ? E - 1 : E - 13, year = month > 2 ? C - 4716 : C - 4715;
    var secs = Math.round(F * 86400); if (secs >= 86400) secs = 86399;
    return { year: year, month: month, day: day, hour: Math.floor(secs / 3600), minute: Math.floor((secs % 3600) / 60), second: secs % 60 };
  }
  function dateToJd(y, m, d, hh, mm, ss) {
    var dayf = d + ((hh || 0) + ((mm || 0) + (ss || 0) / 60) / 60) / 24;
    var greg = (y > 1582) || (y === 1582 && (m > 10 || (m === 10 && d >= 15)));
    if (m <= 2) { y -= 1; m += 12; }
    var B = 0;
    if (greg) { var A = Math.floor(y / 100); B = 2 - A + Math.floor(A / 4); }
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + dayf + B - 1524.5;
  }
  function pad(n, w) { var s = String(Math.abs(n)); while (s.length < (w || 2)) s = '0' + s; return (n < 0 ? '-' : '') + s; }
  function formatJd(jd, withTime) {
    var d = jdToDate(jd), s = pad(d.year, 4) + '-' + pad(d.month) + '-' + pad(d.day);
    if (withTime) s += ' ' + pad(d.hour) + ':' + pad(d.minute);
    return s;
  }

  // Build the real Solar System at any Julian date: start from the nearest JPL epoch
  // (never more than 2.5 years away inside 1800-2200) and integrate to the requested date.
  function loadReal(DATA, jd, opts) {
    opts = opts || {};
    var ep = DATA.epochs, best = 0, bd = Infinity;
    for (var i = 0; i < ep.length; i++) { var d = Math.abs(ep[i] - jd); if (d < bd) { bd = d; best = i; } }
    var s = loadEpoch(DATA, best, opts);
    if (s.t !== jd) integrateTo(s, jd, opts.cap || 0.04, opts.eta || 0.012);
    return s;
  }
  function loadEpoch(DATA, idx, opts) {
    opts = opts || {};
    var s = new System(32);
    s.gr = opts.gr !== false;
    for (var b = 0; b < DATA.bodies.length; b++) {
      var B = DATA.bodies[b];
      s.add(B.gm * GM_SCALE, B.radius / AU_KM, DATA.states[B.key][idx]);
    }
    s.t = DATA.epochs[idx];
    accel(s);
    return s;
  }

  // Sun's motion through the Milky Way, in ecliptic J2000 coordinates.
  // Velocity relative to the Galactic centre: U (towards centre), V (direction of rotation), W (north), km/s.
  // U, W: Schoenrich et al. 2010. V: Sgr A* proper motion (Reid & Brunthaler 2020) x R0 (GRAVITY 2019).
  var GAL = (function () {
    var M = [[-0.0548755604162154, 0.4941094278755837, -0.8676661490190047],
             [-0.8734370902348850, -0.4448296299600112, -0.1980763734312015],
             [-0.4838350155487132, 0.7469822444972189, 0.4559837761750669]];   // galactic -> equatorial J2000
    var eps = 23.4392911 * Math.PI / 180, ce = Math.cos(eps), se = Math.sin(eps);
    function toEcl(g) {
      var e = [0, 1, 2].map(function (r) { return M[r][0] * g[0] + M[r][1] * g[1] + M[r][2] * g[2]; });
      return [e[0], ce * e[1] + se * e[2], -se * e[1] + ce * e[2]];
    }
    var UVW = [11.1, 248.5, 7.25], v = toEcl(UVW), speed = Math.hypot(UVW[0], UVW[1], UVW[2]);
    return {
      vAud: v.map(function (c) { return c * DAY_S / AU_KM; }), speed: speed,
      auPerDay: speed * DAY_S / AU_KM, auPerYear: speed * DAY_S * 365.25 / AU_KM,
      dirMotion: v.map(function (c) { return c / speed; }), dirCentre: toEcl([1, 0, 0]), dirNorth: toEcl([0, 0, 1]),
      R0ly: 26670, R0au: 8178 * 206264.806247, periodMyr: 213
    };
  })();

  var API = {
    GAL: GAL, MILE_KM: 1.609344, AU_KM: AU_KM, DAY_S: DAY_S, C_KMS: C_KMS, C_AUD: C_AUD, GM_SCALE: GM_SCALE, G_SI: G_SI,
    System: System, accel: accel, grAccel: grAccel, step: step, merge: merge, chooseDt: chooseDt, integrateTo: integrateTo,
    interp: interp, energy: energy, angularMomentum: angularMomentum, barycenter: barycenter,
    elements: elements, ellipsePoints: ellipsePoints,
    jdToDate: jdToDate, dateToJd: dateToJd, formatJd: formatJd,
    loadReal: loadReal, loadEpoch: loadEpoch
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Physics = API;
})(typeof self !== 'undefined' ? self : this);
