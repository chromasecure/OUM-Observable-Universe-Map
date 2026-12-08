/* Solar System Lab — sky and universe maths shared by the Universe map, its data build and its checks.
   Plain script: global `Cosmo` in the browser, `require` in Node. Angles in degrees unless a name says otherwise.
   Space frame used everywhere: equatorial J2000 — x to RA 0h, y to RA 6h, z to the north celestial pole. */
(function (root) {
  'use strict';
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;

  var C = {
    D2R: D2R, R2D: R2D,
    LY_PER_PC: 3.2615637769,          // light-years in one parsec
    AU_PER_LY: 63241.077084,          // astronomical units in one light-year
    KM_PER_LY: 9.4607304725808e12,    // kilometres in one light-year (exact by definition)
    KM_PER_AU: 149597870.7,
    C_KMS: 299792.458,
    OBLIQUITY: 23.4392911,            // tilt of Earth's axis to its orbit, J2000

    // ---- cosmology: flat Lambda-CDM with the Planck 2018 numbers
    H0: 67.4, OM: 0.315, OR: 9.2e-5
  };
  C.OL = 1 - C.OM - C.OR;
  C.HUBBLE_GLY = C.C_KMS / C.H0 * 1e6 * C.LY_PER_PC / 1e9;      // c/H0 in billions of light-years
  C.HUBBLE_GYR = C.HUBBLE_GLY;                                    // 1/H0 in billions of years (same number, c = 1 ly/yr)

  // Simpson integral of f(s) from a to b
  function simpson(f, a, b, n) {
    var h = (b - a) / n, s = f(a) + f(b), i;
    for (i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
    return s * h / 3;
  }
  // both integrals use a = s² (a = 1/(1+z)) so they stay smooth right down to the Big Bang
  function root4(s) { var a = s * s; return Math.sqrt(C.OR + C.OM * a + C.OL * a * a * a * a); }

  /** Distance to the object today ("comoving" distance), in billions of light-years. */
  C.comovingGly = function (z) {
    if (!(z > 0)) return 0;
    var s0 = Math.sqrt(1 / (1 + z));
    return C.HUBBLE_GLY * simpson(function (s) { return 2 * s / root4(s); }, s0, 1, 4000);
  };
  /** How long the light has travelled, in billions of years. */
  C.lookbackGyr = function (z) {
    if (!(z > 0)) return 0;
    var s0 = Math.sqrt(1 / (1 + z));
    return C.HUBBLE_GYR * simpson(function (s) { return 2 * s * s * s / root4(s); }, s0, 1, 4000);
  };
  /** Age of the universe, in billions of years. */
  C.ageGyr = function () { return C.HUBBLE_GYR * simpson(function (s) { return 2 * s * s * s / root4(s); }, 0, 1, 8000); };
  /** Radius of the observable universe today, in billions of light-years. */
  C.horizonGly = function () { return C.HUBBLE_GLY * simpson(function (s) { return 2 * s / root4(s); }, 0, 1, 8000); };

  // ---- directions
  /** Unit vector for a right ascension and declination. */
  C.unit = function (ra, dec) {
    var a = ra * D2R, d = dec * D2R, c = Math.cos(d);
    return [c * Math.cos(a), c * Math.sin(a), Math.sin(d)];
  };
  C.radec = function (v) {
    var r = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    var ra = Math.atan2(v[1], v[0]) * R2D; if (ra < 0) ra += 360;
    return [ra, Math.asin(Math.max(-1, Math.min(1, v[2] / r))) * R2D, r];
  };
  /** Angle between two directions on the sky, in degrees. */
  C.sep = function (ra1, dec1, ra2, dec2) {
    var a = C.unit(ra1, dec1), b = C.unit(ra2, dec2);
    var cx = a[1] * b[2] - a[2] * b[1], cy = a[2] * b[0] - a[0] * b[2], cz = a[0] * b[1] - a[1] * b[0];
    return Math.atan2(Math.sqrt(cx * cx + cy * cy + cz * cz), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * R2D;
  };

  // Galactic axes written in equatorial J2000 (the Hipparcos matrix): rows are "towards the galactic centre",
  // "towards the direction the Sun moves round the galaxy" and "towards the galactic north pole".
  C.GAL = [
    [-0.0548755604, -0.8734370902, -0.4838350155],
    [ 0.4941094279, -0.4448296300,  0.7469822445],
    [-0.8676661490, -0.1980763734,  0.4559837762]
  ];
  C.galToEq = function (g) {
    var G = C.GAL;
    return [G[0][0] * g[0] + G[1][0] * g[1] + G[2][0] * g[2], G[0][1] * g[0] + G[1][1] * g[1] + G[2][1] * g[2], G[0][2] * g[0] + G[1][2] * g[1] + G[2][2] * g[2]];
  };
  C.eqToGal = function (e) {
    var G = C.GAL;
    return [G[0][0] * e[0] + G[0][1] * e[1] + G[0][2] * e[2], G[1][0] * e[0] + G[1][1] * e[1] + G[1][2] * e[2], G[2][0] * e[0] + G[2][1] * e[1] + G[2][2] * e[2]];
  };
  /** Galactic longitude and latitude of a right ascension and declination. */
  C.lb = function (ra, dec) {
    var g = C.eqToGal(C.unit(ra, dec)), l = Math.atan2(g[1], g[0]) * R2D; if (l < 0) l += 360;
    return [l, Math.asin(Math.max(-1, Math.min(1, g[2]))) * R2D];
  };
  /** Ecliptic (Earth-orbit) coordinates → equatorial. */
  C.eclToEq = function (v) {
    var e = C.OBLIQUITY * D2R, c = Math.cos(e), s = Math.sin(e);
    return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]];
  };

  /** Speed away from us measured against the cosmic background (km/s), from the speed measured from the Sun.
      The Sun moves at 369.82 km/s towards galactic l = 264.021°, b = 48.253° (Planck 2018). */
  C.vCmb = function (vHelio, ra, dec) {
    var g = C.lb(ra, dec), l = g[0] * D2R, b = g[1] * D2R, l0 = 264.021 * D2R, b0 = 48.253 * D2R;
    return vHelio + 369.82 * (Math.sin(b) * Math.sin(b0) + Math.cos(b) * Math.cos(b0) * Math.cos(l - l0));
  };

  // ---- Solar System: JPL "Keplerian elements for approximate positions of the major planets" (valid 1800–2050).
  // a (AU), e, tilt I, mean longitude L, longitude of perihelion, longitude of the node — and their change per century.
  C.PLANETS = [
    { name: 'Mercury', el: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081], col: '#b8b0a4', rKm: 2439.7, days: 87.969 },
    { name: 'Venus',   el: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], rate: [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418], col: '#e8cf9a', rKm: 6051.8, days: 224.701 },
    { name: 'Earth',   el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0], rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0], col: '#6fa8ff', rKm: 6371.0, days: 365.256 },
    { name: 'Mars',    el: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343], col: '#e0775a', rKm: 3389.5, days: 686.980 },
    { name: 'Jupiter', el: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106], col: '#e3c9a3', rKm: 69911, days: 4332.59 },
    { name: 'Saturn',  el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], rate: [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794], col: '#ecdca6', rKm: 58232, days: 10759.22 },
    { name: 'Uranus',  el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503], rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589], col: '#a6e3e6', rKm: 25362, days: 30688.5 },
    { name: 'Neptune', el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664], col: '#6f8ff5', rKm: 24622, days: 60182 }
  ];
  /** Position of a planet round the Sun (AU, equatorial J2000) on a Julian date. Earth's entry is the Earth–Moon centre. */
  C.planetPos = function (p, jd) {
    var T = (jd - 2451545.0) / 36525, e = p.el, r = p.rate;
    var a = e[0] + r[0] * T, ec = e[1] + r[1] * T, I = (e[2] + r[2] * T) * D2R, L = e[3] + r[3] * T, w = e[4] + r[4] * T, O = (e[5] + r[5] * T) * D2R;
    var argp = w * D2R - O, M = ((L - w) % 360 + 540) % 360 - 180, E = M * D2R, i;
    for (i = 0; i < 12; i++) E = E - (E - ec * Math.sin(E) - M * D2R) / (1 - ec * Math.cos(E));
    var xp = a * (Math.cos(E) - ec), yp = a * Math.sqrt(1 - ec * ec) * Math.sin(E);
    var cw = Math.cos(argp), sw = Math.sin(argp), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
    return C.eclToEq([
      (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      sw * sI * xp + cw * sI * yp
    ]);
  };
  /** Points round a planet's whole orbit (AU, equatorial), for drawing. */
  C.planetOrbit = function (p, jd, n) {
    var out = [], k, q = { el: p.el.slice(), rate: [0, 0, 0, 0, 0, 0] }, T = (jd - 2451545.0) / 36525, i;
    for (i = 0; i < 6; i++) q.el[i] = p.el[i] + p.rate[i] * T;
    for (k = 0; k <= n; k++) { q.el[3] = p.el[3] + 360 * k / n; out.push(C.planetPos(q, 2451545.0)); }
    return out;
  };

  /** Star colour (r, g, b 0–255) from its B−V colour index: blue-white for hot stars, orange-red for cool ones. */
  C.starRGB = function (ci) {
    if (ci !== ci || ci == null) ci = 0.6;
    var t = Math.max(-0.4, Math.min(2.0, ci)), r, g, b;
    if (t < 0.0) { r = 0.61 + 0.11 * t + 0.1 * t * t; }
    else if (t < 0.4) { r = 0.83 + 0.17 * (t / 0.4); }
    else { r = 1; }
    if (t < 0.0) { g = 0.70 + 0.07 * t + 0.1 * t * t; }
    else if (t < 0.4) { g = 0.87 + 0.11 * (t / 0.4); }
    else if (t < 1.6) { g = 0.98 - 0.16 * (t - 0.4) / 1.2; }
    else { g = 0.82 - 0.5 * (t - 1.6) * (t - 1.6); }
    if (t < 0.4) { b = 1; }
    else if (t < 1.5) { b = 1 - 0.47 * (t - 0.4) / 1.1; }
    else { b = 0.63 - 0.6 * (t - 1.5) / 0.44; if (b < 0.25) b = 0.25; }
    return [Math.round(255 * Math.min(1, r)), Math.round(255 * Math.min(1, Math.max(0, g))), Math.round(255 * Math.min(1, Math.max(0, b)))];
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.Cosmo = C;
})(this);
