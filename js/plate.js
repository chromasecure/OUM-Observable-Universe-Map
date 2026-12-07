/* Sand Pattern Lab — vibration of a thin flat plate with free edges (Kirchhoff–Love plate theory).
 *
 * Round plate : exact solution. Each natural shape is [J_m(k r) + C·I_m(k r)]·cos(m·angle); k comes from the
 *               free-edge conditions (zero bending moment and zero edge force).
 * Square plate: Rayleigh–Ritz method with products of Legendre polynomials (the method Walther Ritz invented
 *               in 1909 for exactly this problem), solved separately for each of the four mirror classes.
 *
 * Everything is dimensionless here:  frequency in Hz = W · sqrt(D / (rho·h)) / (2·pi·L²)
 *   L = radius (round) or side (square), D = E·h³ / (12·(1 − nu²)), W = "frequency number" of the mode.
 * Works in the browser (global `Plate`) and in Node (module.exports). No dependencies.
 */
(function (root) {
  'use strict';

  // ------------------------------------------------------------------ Bessel functions (Miller's backward recurrence)
  // out[k] = J_k(x) for k = 0 … nmax+1
  function besselJ(nmax, x, out) {
    var n = nmax + 2, k, i;
    out = out || new Float64Array(n);
    for (i = 0; i < n; i++) out[i] = 0;
    if (x < 1e-12) { out[0] = 1; return out; }
    var big = Math.max(nmax + 1, x), M = 2 * Math.ceil((big + 24 + Math.sqrt(48 * big)) / 2);
    var jp = 0, j = 1e-30, jm, sum = 0;
    for (k = M; k >= 1; k--) {
      jm = 2 * k / x * j - jp; jp = j; j = jm;                      // j is now J_{k-1} (not yet scaled)
      if (k - 1 < n) out[k - 1] = j;
      if (((k - 1) & 1) === 0) sum += (k - 1 === 0 ? 1 : 2) * j;      // J0 + 2·(J2 + J4 + …) = 1
      if (Math.abs(j) > 1e200) { j *= 1e-200; jp *= 1e-200; sum *= 1e-200; for (i = 0; i < n; i++) out[i] *= 1e-200; }
    }
    for (i = 0; i < n; i++) out[i] /= sum;
    return out;
  }
  // out[k] = exp(-x)·I_k(x) for k = 0 … nmax+1   (scaled, so it never overflows)
  function besselIs(nmax, x, out) {
    var n = nmax + 2, k, i;
    out = out || new Float64Array(n);
    for (i = 0; i < n; i++) out[i] = 0;
    if (x < 1e-12) { out[0] = 1; return out; }
    var big = Math.max(nmax + 1, x), M = Math.ceil(big + 24 + Math.sqrt(48 * big));
    var ip = 0, v = 1e-30, im, sum = 0;
    for (k = M; k >= 1; k--) {
      im = 2 * k / x * v + ip; ip = v; v = im;                      // v is now I_{k-1}
      if (k - 1 < n) out[k - 1] = v;
      sum += (k - 1 === 0 ? 1 : 2) * v;                              // I0 + 2·(I1 + I2 + …) = exp(x)
      if (Math.abs(v) > 1e200) { v *= 1e-200; ip *= 1e-200; sum *= 1e-200; for (i = 0; i < n; i++) out[i] *= 1e-200; }
    }
    for (i = 0; i < n; i++) out[i] /= sum;
    return out;
  }

  // ------------------------------------------------------------------ round plate, free edge
  var bj = new Float64Array(80), bi = new Float64Array(80);
  // Free-edge conditions at the rim (radius 1) for one angular number m. Returns the determinant and the pieces.
  function rimTerms(m, lam, nu, o) {
    besselJ(m + 1, lam, bj); besselIs(m + 1, lam, bi);
    var J = bj[m], Jp = m ? 0.5 * (bj[m - 1] - bj[m + 1]) : -bj[1];
    var I = bi[m], Ip = m ? 0.5 * (bi[m - 1] + bi[m + 1]) : bi[1];
    var m2 = m * m, l2 = lam * lam;
    var Jpp = -Jp / lam - (1 - m2 / l2) * J, Ipp = -Ip / lam + (1 + m2 / l2) * I;
    o.b1J = l2 * Jpp + nu * (lam * Jp - m2 * J);                    // bending moment at the rim
    o.b1I = l2 * Ipp + nu * (lam * Ip - m2 * I);
    o.b2J = -l2 * lam * Jp - (1 - nu) * m2 * (lam * Jp - J);        // edge (Kirchhoff) force at the rim
    o.b2I = l2 * lam * Ip - (1 - nu) * m2 * (lam * Ip - I);
    o.det = o.b1J * o.b2I - o.b1I * o.b2J;
    return o;
  }
  function circleRoots(m, nu, lamMax) {
    var o = {}, roots = [], h = 0.02, a = 0.3, fa = rimTerms(m, a, nu, o).det;
    for (var b = a + h; b <= lamMax + h; b += h) {
      var fb = rimTerms(m, b, nu, o).det;
      if (fa === 0 || (fa < 0) !== (fb < 0)) {
        var lo = a, hi = b, flo = fa;
        for (var it = 0; it < 70; it++) {
          var mid = 0.5 * (lo + hi), fm = rimTerms(m, mid, nu, o).det;
          if ((fm < 0) === (flo < 0)) { lo = mid; flo = fm; } else hi = mid;
        }
        var r = 0.5 * (lo + hi); if (r <= lamMax) roots.push(r);
      }
      a = b; fa = fb;
    }
    return roots;
  }
  /* All natural shapes of a free round plate with frequency number W = lam² up to wMax.
   * Each mode: { m: lines through the centre, n: rings, lam, W, R: Float32Array(NR+1) radial profile }.
   * R is scaled so that R(r)·cos(m·angle) has unit mean-square "mass" over the unit disc. */
  function circleModes(nu, wMax, NR) {
    NR = NR || 400;
    var lamMax = Math.sqrt(wMax), modes = [], o = {}, i, m;
    function finish(mode, raw) {
      var s = 0;                                                    // Simpson: integral of R² r dr
      for (i = 0; i <= NR; i++) { var r = i / NR; s += (i === 0 || i === NR ? 1 : (i & 1) ? 4 : 2) * raw[i] * raw[i] * r; }
      s *= (1 / NR) / 3; s *= (mode.m === 0 ? 2 : 1) * Math.PI;
      var k = 1 / Math.sqrt(s); mode.R = new Float32Array(NR + 1);
      for (i = 0; i <= NR; i++) mode.R[i] = raw[i] * k;
      modes.push(mode);
    }
    var raw = new Float64Array(NR + 1);
    for (i = 0; i <= NR; i++) raw[i] = 1;      finish({ m: 0, n: 0, lam: 0, W: 0, rigid: true }, raw);   // whole plate moves up and down
    for (i = 0; i <= NR; i++) raw[i] = i / NR; finish({ m: 1, n: 0, lam: 0, W: 0, rigid: true }, raw);   // whole plate tilts
    for (m = 0; m < 70; m++) {
      var roots = circleRoots(m, nu, lamMax);
      if (!roots.length && m > 2) break;
      for (var q = 0; q < roots.length; q++) {
        var lam = roots[q]; rimTerms(m, lam, nu, o);
        var Cs = -o.b1J / o.b1I;                                    // weight of the I part (scaled form)
        for (i = 0; i <= NR; i++) {
          var r = i / NR, x = lam * r;
          besselJ(m, x, bj); besselIs(m, x, bi);
          raw[i] = bj[m] + Cs * Math.exp(-lam * (1 - r)) * bi[m];
        }
        finish({ m: m, n: q + (m < 2 ? 1 : 0), lam: lam, W: lam * lam, Cs: Cs }, raw);
      }
    }
    modes.sort(function (a, b) { return a.W - b.W; });
    return modes;
  }

  // ------------------------------------------------------------------ Legendre polynomials and Gauss quadrature
  // p[k], d1[k], d2[k] = orthonormal Legendre polynomial of degree k on [-1,1] and its first two derivatives at x
  function legendre(N, x, p, d1, d2) {
    var P0 = 1, P1 = x, D0 = 0, D1 = 1, S0 = 0, S1 = 0, k, c;
    for (k = 0; k < N; k++) {
      c = Math.sqrt((2 * k + 1) / 2);
      p[k] = c * P0; if (d1) d1[k] = c * D0; if (d2) d2[k] = c * S0;
      var P2 = ((2 * k + 3) * x * P1 - (k + 1) * P0) / (k + 2);   // P_{k+2} from P_{k+1}, P_k
      var D2 = D0 + (2 * k + 3) * P1, S2 = S0 + (2 * k + 3) * D1;
      P0 = P1; P1 = P2; D0 = D1; D1 = D2; S0 = S1; S1 = S2;
    }
  }
  function gaussLegendre(n) {
    var x = new Float64Array(n), w = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      var z = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), pp = 1;
      for (var it = 0; it < 100; it++) {
        var p0 = 1, p1 = z;
        for (var k = 2; k <= n; k++) { var p2 = ((2 * k - 1) * z * p1 - (k - 1) * p0) / k; p0 = p1; p1 = p2; }
        pp = n * (z * p1 - p0) / (z * z - 1);
        var dz = p1 / pp; z -= dz; if (Math.abs(dz) < 1e-15) break;
      }
      x[i] = z; w[i] = 2 / ((1 - z * z) * pp * pp);
    }
    return { x: x, w: w };
  }

  // ------------------------------------------------------------------ symmetric eigen-solver
  // Householder reduction to tridiagonal form, then the implicit QL method (the classic EISPACK tred2 / tql2 pair).
  // A: n×n symmetric, row-major (overwritten). Returns { val: Float64Array(n), vec: A } — column k of vec belongs to val[k].
  function symEig(V, n) {
    var d = new Float64Array(n), e = new Float64Array(n), i, j, k, l, m, f, g, h, hh, scale;
    for (j = 0; j < n; j++) d[j] = V[(n - 1) * n + j];
    for (i = n - 1; i > 0; i--) {
      scale = 0; h = 0;
      for (k = 0; k < i; k++) scale += Math.abs(d[k]);
      if (scale === 0) {
        e[i] = d[i - 1];
        for (j = 0; j < i; j++) { d[j] = V[(i - 1) * n + j]; V[i * n + j] = 0; V[j * n + i] = 0; }
      } else {
        for (k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
        f = d[i - 1]; g = Math.sqrt(h); if (f > 0) g = -g;
        e[i] = scale * g; h -= f * g; d[i - 1] = f - g;
        for (j = 0; j < i; j++) e[j] = 0;
        for (j = 0; j < i; j++) {
          f = d[j]; V[j * n + i] = f; g = e[j] + V[j * n + j] * f;
          for (k = j + 1; k <= i - 1; k++) { g += V[k * n + j] * d[k]; e[k] += V[k * n + j] * f; }
          e[j] = g;
        }
        f = 0;
        for (j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
        hh = f / (h + h);
        for (j = 0; j < i; j++) e[j] -= hh * d[j];
        for (j = 0; j < i; j++) {
          f = d[j]; g = e[j];
          for (k = j; k <= i - 1; k++) V[k * n + j] -= f * e[k] + g * d[k];
          d[j] = V[(i - 1) * n + j]; V[i * n + j] = 0;
        }
      }
      d[i] = h;
    }
    for (i = 0; i < n - 1; i++) {
      V[(n - 1) * n + i] = V[i * n + i]; V[i * n + i] = 1; h = d[i + 1];
      if (h !== 0) {
        for (k = 0; k <= i; k++) d[k] = V[k * n + i + 1] / h;
        for (j = 0; j <= i; j++) {
          g = 0;
          for (k = 0; k <= i; k++) g += V[k * n + i + 1] * V[k * n + j];
          for (k = 0; k <= i; k++) V[k * n + j] -= g * d[k];
        }
      }
      for (k = 0; k <= i; k++) V[k * n + i + 1] = 0;
    }
    for (j = 0; j < n; j++) { d[j] = V[(n - 1) * n + j]; V[(n - 1) * n + j] = 0; }
    V[(n - 1) * n + n - 1] = 1; e[0] = 0;

    for (i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    var tst1 = 0, eps = 2.220446049250313e-16, p, r, c, c2, c3, s, s2, dl1, el1, iter;
    f = 0;
    for (l = 0; l < n; l++) {
      tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
      m = l; while (m < n) { if (Math.abs(e[m]) <= eps * tst1) break; m++; }
      if (m > l) {
        iter = 0;
        do {
          iter++;
          g = d[l]; p = (d[l + 1] - g) / (2 * e[l]); r = Math.sqrt(p * p + 1); if (p < 0) r = -r;
          d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r);
          dl1 = d[l + 1]; h = g - d[l];
          for (i = l + 2; i < n; i++) d[i] -= h;
          f += h;
          p = d[m]; c = 1; c2 = c; c3 = c; el1 = e[l + 1]; s = 0; s2 = 0;
          for (i = m - 1; i >= l; i--) {
            c3 = c2; c2 = c; s2 = s;
            g = c * e[i]; h = c * p; r = Math.sqrt(p * p + e[i] * e[i]);
            e[i + 1] = s * r; s = e[i] / r; c = p / r;
            p = c * d[i] - s * g;
            d[i + 1] = h + s * (c * g + s * d[i]);
            for (k = 0; k < n; k++) {
              h = V[k * n + i + 1];
              V[k * n + i + 1] = s * V[k * n + i] + c * h;
              V[k * n + i] = c * V[k * n + i] - s * h;
            }
          }
          p = -s * s2 * c3 * el1 * e[l] / dl1;
          e[l] = s * p; d[l] = c * p;
        } while (Math.abs(e[l]) > eps * tst1 && iter < 200);
      }
      d[l] += f; e[l] = 0;
    }
    return { val: d, vec: V };
  }

  // ------------------------------------------------------------------ square plate, free edges (Rayleigh–Ritz)
  /* Natural shapes of a free square plate on [-1,1]².  N = number of polynomials per direction (even).
   * Each mode: { W, px, py (0 = mirror-same, 1 = mirror-opposite, across the vertical / horizontal centre line),
   *              c: Float64Array(n2*n2) coefficients, n2 }.  W = omega · side² · sqrt(rho·h / D).
   * The shape is  sum_ab c[a*n2+b] · p_{px+2a}(x) · p_{py+2b}(y),  with unit mean-square "mass" over the square. */
  function squareModes(nu, N, wMax) {
    N = N || 24; if (N & 1) N++;
    var gl = gaussLegendre(Math.max(32, N + 8)), nq = gl.x.length, n2 = N / 2;
    var A = new Float64Array(N * N), C = new Float64Array(N * N), E = new Float64Array(N * N);
    var p = new Float64Array(N), d1 = new Float64Array(N), d2 = new Float64Array(N), i, k, g;
    for (g = 0; g < nq; g++) {
      legendre(N, gl.x[g], p, d1, d2);
      for (i = 0; i < N; i++) for (k = 0; k < N; k++) {
        A[i * N + k] += gl.w[g] * d2[i] * d2[k];      // ∫ p_i'' p_k''
        C[i * N + k] += gl.w[g] * d2[i] * p[k];       // ∫ p_i'' p_k
        E[i * N + k] += gl.w[g] * d1[i] * d1[k];      // ∫ p_i'  p_k'
      }
    }
    var modes = [];
    for (var px = 0; px < 2; px++) for (var py = 0; py < 2; py++) {
      var n = n2 * n2, K = new Float64Array(n * n);
      for (var a = 0; a < n2; a++) for (var b = 0; b < n2; b++) for (var c = 0; c < n2; c++) for (var d = 0; d < n2; d++) {
        var I = px + 2 * a, J = py + 2 * b, Kk = px + 2 * c, L = py + 2 * d;
        var v = (J === L ? A[I * N + Kk] : 0) + (I === Kk ? A[J * N + L] : 0)
              + nu * (C[I * N + Kk] * C[L * N + J] + C[Kk * N + I] * C[J * N + L])
              + 2 * (1 - nu) * E[I * N + Kk] * E[J * N + L];
        K[(a * n2 + b) * n + (c * n2 + d)] = v;
      }
      var eg = symEig(K, n);
      for (k = 0; k < n; k++) {
        var mu = eg.val[k], W = 4 * Math.sqrt(Math.max(0, mu));
        if (W < 1) W = 0;                                          // the three rigid motions (up-down and two tilts)
        if (wMax && W > wMax) continue;
        var cf = new Float64Array(n); for (i = 0; i < n; i++) cf[i] = eg.vec[i * n + k];
        modes.push({ W: W, px: px, py: py, c: cf, n2: n2, rigid: W === 0 });
      }
    }
    modes.sort(function (x, y) { return x.W - y.W; });
    return modes;
  }
  // value of one square-plate mode at a point (x, y) in [-1,1]²
  var sp = new Float64Array(64), sq = new Float64Array(64);
  function squareModeAt(mode, x, y) {
    var n2 = mode.n2, N = 2 * n2, s = 0;
    legendre(N, x, sp); legendre(N, y, sq);
    for (var a = 0; a < n2; a++) { var t = 0; for (var b = 0; b < n2; b++) t += mode.c[a * n2 + b] * sq[mode.py + 2 * b]; s += t * sp[mode.px + 2 * a]; }
    return s;
  }
  // one quadrant (x ≥ 0, y ≥ 0) of a square-plate mode on a (Q × Q) grid; the rest follows from the mirror classes
  function squareModeQuadrant(mode, Q) {
    var n2 = mode.n2, N = 2 * n2, out = new Float32Array(Q * Q), tab = new Float64Array(Q * N), T = new Float64Array(n2 * Q), a, b, g, h;
    for (g = 0; g < Q; g++) { legendre(N, g / (Q - 1), sp); for (a = 0; a < N; a++) tab[g * N + a] = sp[a]; }
    for (a = 0; a < n2; a++) for (h = 0; h < Q; h++) { var t = 0; for (b = 0; b < n2; b++) t += mode.c[a * n2 + b] * tab[h * N + mode.py + 2 * b]; T[a * Q + h] = t; }
    for (g = 0; g < Q; g++) for (h = 0; h < Q; h++) { var s = 0; for (a = 0; a < n2; a++) s += tab[g * N + mode.px + 2 * a] * T[a * Q + h]; out[h * Q + g] = s; }   // row = y, column = x
    return out;
  }

  // ------------------------------------------------------------------ materials and units
  var MATERIALS = {
    aluminium: { name: 'Aluminium', E: 69e9, rho: 2700, nu: 0.33 },
    steel:     { name: 'Steel',     E: 200e9, rho: 7850, nu: 0.30 },
    brass:     { name: 'Brass',     E: 100e9, rho: 8500, nu: 0.34 },
    glass:     { name: 'Glass',     E: 70e9,  rho: 2500, nu: 0.22 }
  };
  // Hz per unit of frequency number W.  L in metres (radius or side), h = thickness in metres.
  function hzPerW(mat, L, h) {
    var D = mat.E * h * h * h / (12 * (1 - mat.nu * mat.nu));
    return Math.sqrt(D / (mat.rho * h)) / (2 * Math.PI * L * L);
  }

  var api = { besselJ: besselJ, besselIs: besselIs, rimTerms: rimTerms, circleRoots: circleRoots, circleModes: circleModes,
    legendre: legendre, gaussLegendre: gaussLegendre, symEig: symEig, squareModes: squareModes, squareModeAt: squareModeAt,
    squareModeQuadrant: squareModeQuadrant, MATERIALS: MATERIALS, hzPerW: hzPerW };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Plate = api;
})(typeof window !== 'undefined' ? window : this);
