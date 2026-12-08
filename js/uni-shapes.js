/* Solar System Lab — Universe map: pictures of galaxies, nebulae and star clusters.
   The pictures are DRAWN by this code from what the catalogues say about each object: its kind, its galaxy class
   (how tightly the arms are wound, whether it has a bar), and for the best known objects the features seen in
   photographs (the Sombrero's dust lane, the Ring Nebula's ring, the three dark lanes of the Trifid …).
   They are not photographs. The map sets each picture's real size, tilt and angle on the sky.
   Plain script, global `UniShapes`. */
(function (root) {
  'use strict';
  var M = 1.3;                       // a picture covers ±1.3 "radii" so the glow can fade out past the edge
  var D2R = Math.PI / 180, TAU = Math.PI * 2;
  var cache = {}, dots = {};

  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function hash(str) { var h = 2166136261, i; for (i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
  function mk(n) { var c = document.createElement('canvas'); c.width = c.height = n; return c; }
  function dot(col) {
    if (dots[col]) return dots[col];
    var c = mk(32), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(' + col + ',1)'); g.addColorStop(0.35, 'rgba(' + col + ',.42)'); g.addColorStop(1, 'rgba(' + col + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32); return (dots[col] = c);
  }
  // a small paint kit; all positions and sizes are in "radii" (the catalogue half-size of the object = 1)
  function painter(n) {
    var c = mk(n), x = c.getContext('2d'), h = n / 2, k = h / M;
    x.globalCompositeOperation = 'lighter';
    return {
      c: c, x: x, h: h, k: k,
      dot: function (col, ux, uy, ur, a) { var r = ur * k; x.globalAlpha = Math.min(1, a); x.drawImage(dot(col), h + ux * k - r, h + uy * k - r, 2 * r, 2 * r); },
      glow: function (stops, ux, uy, ur, sx, sy, rot, a) {
        x.save(); x.translate(h + ux * k, h + uy * k); x.rotate(rot || 0); x.scale(sx || 1, sy || 1);
        var g = x.createRadialGradient(0, 0, 0, 0, 0, ur * k), i;
        for (i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], 'rgba(' + stops[i][1] + ',' + stops[i][2] + ')');
        x.globalAlpha = a == null ? 1 : a; x.fillStyle = g; x.beginPath(); x.arc(0, 0, ur * k, 0, TAU); x.fill(); x.restore();
      },
      erase: function (ux, uy, ur, a) {              // a dark patch: dust in front of the light
        var r = ur * k; x.globalCompositeOperation = 'destination-out'; x.globalAlpha = a;
        x.drawImage(dot('0,0,0'), h + ux * k - r, h + uy * k - r, 2 * r, 2 * r); x.globalCompositeOperation = 'lighter';
      },
      stroke: function (col, pts, w, a) {
        var i; x.globalAlpha = a; x.strokeStyle = 'rgb(' + col + ')'; x.lineWidth = w * k; x.lineCap = 'round'; x.beginPath();
        for (i = 0; i < pts.length; i++) { if (i) x.lineTo(h + pts[i][0] * k, h + pts[i][1] * k); else x.moveTo(h + pts[i][0] * k, h + pts[i][1] * k); }
        x.stroke();
      }
    };
  }
  var STAR_COLS = ['200,215,255', '235,240,255', '255,250,235', '255,232,190', '255,205,150'];
  function sprinkle(p, R, n, rad, bright) {
    var i, a, r;
    for (i = 0; i < n; i++) { a = R() * TAU; r = rad * Math.sqrt(R()); p.dot(STAR_COLS[(R() * 5) | 0], r * Math.cos(a), r * Math.sin(a), 0.012 + 0.02 * R() * R(), bright * (0.35 + 0.65 * R())); }
  }

  // ------------------------------------------------------------------ galaxies
  /** A soft glow round everything already painted, as a long-exposure photograph has. */
  function bloom(p, amount) {
    var n = p.c.width, t = mk(n), m = n * 0.03; t.getContext('2d').drawImage(p.c, 0, 0);
    p.x.globalAlpha = amount; p.x.drawImage(t, -m, -m, n + 2 * m, n + 2 * m); p.x.drawImage(t, -2.4 * m, -2.4 * m, n + 4.8 * m, n + 4.8 * m); p.x.globalAlpha = 1;
  }
  function bell(R) { return (R() + R() + R() - 1.5) / 1.5; }      // roughly bell-shaped scatter, −1 … 1
  function spiral(o) {
    var p = painter(o.n || 192), R = rng(o.seed), tp = Math.tan(o.pitch * D2R), arms = o.arms || 2, i, a, th, r, t, ang, s, j, clump, ca, sa, rd;
    // the old yellow stars of the whole disc, fading to a faint blue edge
    p.glow([[0, '255,232,196', 0.55], [0.35, '250,226,200', 0.2], [0.75, '205,214,245', 0.07], [1, '180,200,255', 0]], 0, 0, 1.08, 1, 1, 0, 1);
    var r0 = Math.max(0.09, o.bar * 0.34), thMax = Math.log(0.97 / r0) / tp, steps = Math.round(260 + 420 * Math.min(1, thMax / 7)), rot = R() * TAU;
    for (a = 0; a < arms; a++) {
      clump = 1;
      for (i = 0; i < steps; i++) {
        t = i / steps; th = t * thMax; r = r0 * Math.exp(th * tp); ang = rot + a * TAU / arms + th; s = r * (0.04 + 0.13 * o.floc) + 0.01; ca = Math.cos(ang); sa = Math.sin(ang);
        if (i % 9 === 0) clump = 0.5 + 0.95 * R();                   // some stretches of an arm are brighter than others
        for (j = 0; j < 4; j++) p.dot(j ? '168,194,255' : '222,232,255', r * ca + s * bell(R), r * sa + s * bell(R), 0.02 + 0.05 * R(), (o.strong ? 0.125 : 0.1) * clump * (1 - 0.5 * t));
        if (R() < 0.09) p.dot('255,96,140', r * ca + s * bell(R) * 0.7, r * sa + s * bell(R) * 0.7, 0.011 + 0.014 * R(), 0.8);     // glowing gas where stars are being born
        if (R() < 0.17) p.dot('205,225,255', r * ca + s * bell(R), r * sa + s * bell(R), 0.008 + 0.008 * R(), 0.9);               // young blue star clusters
        if (i % 2 === 0 && t > 0.04) { rd = r - 0.028 - 0.022 * r; p.erase(rd * Math.cos(ang - 0.06), rd * Math.sin(ang - 0.06), 0.02 + 0.026 * r, o.dust ? 0.2 : 0.11); }   // dust on the inner edge of the arm
      }
    }
    if (o.floc > 0.3) for (i = 0; i < 30 * o.floc; i++) {            // broken arm pieces of a "woolly" spiral
      r = 0.2 + 0.75 * R(); ang = R() * TAU;
      for (j = 0; j < 14; j++) { th = j * 0.035; p.dot('180,202,255', r * Math.exp(th * tp) * Math.cos(ang + th) + 0.03 * bell(R), r * Math.exp(th * tp) * Math.sin(ang + th) + 0.03 * bell(R), 0.025 + 0.03 * R(), 0.09); }
      if (R() < 0.5) p.dot('255,100,145', r * Math.cos(ang), r * Math.sin(ang), 0.016, 0.7);
    }
    if (o.bar > 0) p.glow([[0, '255,240,205', 0.85 * o.bar], [0.6, '255,222,175', 0.3 * o.bar], [1, '255,215,165', 0]], 0, 0, r0 * 1.3, 1, 0.3, rot, 1);
    p.glow([[0, '255,252,238', 1], [0.18, '255,236,198', 0.8], [0.55, '255,214,160', 0.24], [1, '255,205,150', 0]], 0, 0, 0.1 + 0.42 * o.bulge, 1, 1, 0, 1);
    bloom(p, 0.26);
    return p.c;
  }
  function elliptical(o) {
    var p = painter(o.n || 128), R = rng(87), i, a, r;
    p.glow([[0, '255,250,236', 1], [0.06, '255,240,210', 0.9], [0.18, '255,226,186', 0.5], [0.45, '250,212,170', 0.16], [0.8, '240,205,170', 0.04], [1, '235,200,170', 0]], 0, 0, 1.28, 1, 1, 0, 1);
    for (i = 0; i < 30; i++) { a = R() * TAU; r = 0.25 + 0.85 * R(); p.dot('255,238,205', r * Math.cos(a), r * Math.sin(a), 0.011, 0.3); }      // its swarm of globular clusters
    return p.c;
  }
  function lenticular(o) {
    var p = painter(o.n || 128);
    p.glow([[0, '255,238,210', 0.45], [0.5, '246,226,196', 0.17], [0.85, '225,218,215', 0.04], [1, '220,215,215', 0]], 0, 0, 1.12, 1, 1, 0, 1);
    p.glow([[0, '255,250,236', 1], [0.16, '255,238,205', 0.75], [0.6, '255,220,175', 0.18], [1, '255,214,165', 0]], 0, 0, 0.52, 1, 1, 0, 1);
    return p.c;
  }
  function irregular(o) {
    var p = painter(o.n || 160), R = rng(o.seed), i, x, y, a, r;
    p.glow([[0, '215,225,255', 0.32], [0.6, '205,215,255', 0.1], [1, '200,210,255', 0]], 0.05, 0, 1.0, 1, 0.8, R() * 3, 1);
    if (o.bar) p.glow([[0, '255,240,215', 0.8], [0.6, '255,228,195', 0.3], [1, '255,222,185', 0]], -0.05, 0.02, 0.58, 1, 0.28, 0.25, 1);
    for (i = 0; i < 60; i++) {
      a = R() * TAU; r = 0.85 * Math.sqrt(R()); x = r * Math.cos(a); y = r * Math.sin(a) * 0.8;
      p.dot('190,208,255', x, y, 0.06 + 0.13 * R(), 0.13); if (R() < 0.3) p.dot('255,105,145', x + 0.05 * (R() - 0.5), y + 0.05 * (R() - 0.5), 0.022, 0.75);
      if (R() < 0.5) p.dot('210,228,255', x + 0.08 * bell(R), y + 0.08 * bell(R), 0.012, 0.9);
    }
    if (o.knot) { p.dot('255,110,150', o.knot[0], o.knot[1], 0.12, 0.9); p.dot('255,215,228', o.knot[0], o.knot[1], 0.04, 1); }
    sprinkle(p, R, 80, 0.9, 0.3);
    bloom(p, 0.22);
    return p.c;
  }
  function dwarf(o) {
    var p = painter(o.n || 64), R = rng(o.seed);
    p.glow([[0, '245,232,210', 0.3], [0.5, '240,228,210', 0.12], [1, '235,225,215', 0]], 0, 0, 1.2, 1, 1, 0, 1);
    sprinkle(p, R, 40, 0.9, 0.22);
    return p.c;
  }
  function group(o) {
    var p = painter(o.n || 64), R = rng(o.seed), i, a;
    for (i = 0; i < 3; i++) { a = R() * TAU; p.glow([[0, '255,245,225', 0.9], [0.3, '255,232,200', 0.35], [1, '240,220,200', 0]], 0.5 * Math.cos(a) * R(), 0.5 * Math.sin(a) * R(), 0.3 + 0.3 * R(), 1, 0.5 + 0.5 * R(), R() * 3, 1); }
    return p.c;
  }
  // edge-on views that only make sense "as seen from Earth"
  function sombrero() {
    var p = painter(256), i;
    p.glow([[0, '255,252,240', 1], [0.1, '255,242,214', 0.85], [0.35, '255,230,195', 0.3], [1, '245,220,190', 0]], 0, -0.06, 0.95, 1, 0.75, 0, 1);
    p.glow([[0, '255,240,215', 0.55], [1, '240,225,205', 0]], 0, 0.03, 1.05, 1, 0.1, 0, 1);
    for (i = -100; i <= 100; i++) p.erase(i / 100 * 0.98, 0.045 + 0.035 * (i / 100) * (i / 100) * -1 + 0.04, 0.045, 0.5);
    return p.c;
  }
  function cigar() {
    var p = painter(192), R = rng(82), i, x;
    p.glow([[0, '235,238,255', 0.9], [0.5, '215,222,250', 0.4], [1, '200,210,245', 0]], 0, 0, 1.05, 1, 0.24, 0, 1);
    for (i = 0; i < 46; i++) { x = (R() - 0.5) * 0.7; p.stroke('255,70,70', [[x * 0.4, 0], [x + 0.2 * (R() - 0.5), (R() < 0.5 ? -1 : 1) * (0.25 + 0.5 * R())]], 0.02, 0.2); }
    for (i = 0; i < 30; i++) p.erase((R() - 0.5) * 1.4, (R() - 0.5) * 0.12, 0.05 + 0.05 * R(), 0.4);
    return p.c;
  }
  function centaurusA() {
    var p = painter(192), R = rng(5128), i, t;
    p.glow([[0, '255,250,236', 1], [0.1, '255,240,212', 0.8], [0.35, '255,228,190', 0.3], [1, '240,215,190', 0]], 0, 0, 1.2, 1, 1, 0, 1);
    for (i = 0; i <= 120; i++) { t = i / 120 * 2 - 1; p.erase(t * 0.9, 0.1 * Math.sin(t * 2.6) + 0.02 * (R() - 0.5), 0.06 + 0.035 * R(), 0.5); }
    for (i = 0; i < 12; i++) p.dot('255,120,150', (R() - 0.5) * 1.3, 0.1 * (R() - 0.5), 0.02, 0.6);
    return p.c;
  }
  function m87() {
    var p = painter(128);
    p.glow([[0, '255,250,236', 1], [0.08, '255,240,212', 0.85], [0.25, '255,228,190', 0.4], [0.6, '250,220,185', 0.1], [1, '240,215,190', 0]], 0, 0, 1.25, 1, 1, 0, 1);
    p.stroke('170,200,255', [[0.03, -0.01], [0.3, -0.12]], 0.025, 0.9);
    return p.c;
  }

  // ------------------------------------------------------------------ star clusters
  function globular(o) {
    var p = painter(o.n || 128), R = rng(o.seed), i, a, r, n = o.rich ? 1500 : 800;
    p.glow([[0, '255,246,225', 0.95], [0.15, '255,238,208', 0.5], [0.5, '250,230,200', 0.13], [1, '240,225,205', 0]], 0, 0, 1.0, 1, 1, 0, 1);
    for (i = 0; i < n; i++) {
      a = R() * TAU; r = 1.05 * Math.pow(R(), 2.3) + 0.02 * R();
      p.dot(R() < 0.12 ? '255,190,130' : R() < 0.1 ? '200,215,255' : '255,244,222', r * Math.cos(a), r * Math.sin(a), 0.012 + 0.018 * R() * R(), 0.25 + 0.6 * R());
    }
    return p.c;
  }
  function openCluster(o) {
    var p = painter(o.n || 128), R = rng(o.seed), i, a, r, n = 36 + ((R() * 60) | 0);
    for (i = 0; i < n; i++) {
      a = R() * TAU; r = 0.95 * Math.pow(R(), 0.8);
      p.dot(R() < 0.08 ? '255,185,120' : R() < 0.5 ? '195,212,255' : '240,244,255', r * Math.cos(a), r * Math.sin(a), 0.022 + 0.05 * R() * R() * R(), 0.45 + 0.55 * R());
    }
    return p.c;
  }
  function association(o) { var p = painter(o.n || 96), R = rng(o.seed); sprinkle(p, R, 70, 1.0, 0.8); return p.c; }
  // The Pleiades: only the blue dust glow is painted. Its bright stars are real catalogue stars and the map draws them itself.
  function pleiades() {
    var p = painter(256), R = rng(45), i;
    var st = [[-0.05, 0.02, 1], [0.22, -0.05, 0.9], [0.3, 0.12, 0.85], [0.16, 0.2, 0.8], [-0.28, 0.05, 0.9], [-0.33, -0.08, 0.6]];
    for (i = 0; i < 30; i++) p.dot('120,160,255', (R() - 0.5) * 0.9, (R() - 0.5) * 0.7, 0.18 + 0.22 * R(), 0.07);
    for (i = 0; i < st.length; i++) p.dot('125,165,255', st[i][0] * 0.8, st[i][1] * 0.8, 0.2 * st[i][2], 0.16);
    return p.c;
  }
  // A cluster so near and bright that its main stars are in the star catalogue: only a light dusting of its faint members is painted.
  function nearCluster(o) { var p = painter(o.n || 128), R = rng(o.seed); sprinkle(p, R, 45, 0.9, 0.3); return p.c; }

  // ------------------------------------------------------------------ nebulae
  function cloud(p, R, col, n, spread, size, a) {
    var i, x = 0, y = 0;
    for (i = 0; i < n; i++) {
      if (i % 9 === 0) { x = (R() - 0.5) * spread; y = (R() - 0.5) * spread; }
      x += (R() - 0.5) * 0.22; y += (R() - 0.5) * 0.22;
      if (x * x + y * y > 0.9) { x *= 0.6; y *= 0.6; }
      p.dot(col, x, y, size * (0.5 + R()), a);
    }
  }
  function lanes(p, R, n, a) {
    var i, j, x, y, dir;
    for (i = 0; i < n; i++) {
      x = (R() - 0.5) * 1.2; y = (R() - 0.5) * 1.2; dir = R() * TAU;
      for (j = 0; j < 26; j++) { dir += (R() - 0.5) * 0.7; x += 0.045 * Math.cos(dir); y += 0.045 * Math.sin(dir); p.erase(x, y, 0.05 + 0.05 * R(), a); }
    }
  }
  function emission(o) {
    var p = painter(o.n || 128), R = rng(o.seed);
    cloud(p, R, '255,70,105', 150, 1.3, 0.28, 0.07);
    cloud(p, R, '255,120,150', 60, 0.8, 0.16, 0.1);
    p.dot('255,205,215', (R() - 0.5) * 0.3, (R() - 0.5) * 0.3, 0.22, 0.5);
    lanes(p, R, 5, 0.22);
    sprinkle(p, R, 26, 0.8, 0.8);
    return p.c;
  }
  function reflection(o) {
    var p = painter(o.n || 128), R = rng(o.seed);
    cloud(p, R, '95,140,255', 110, 1.1, 0.26, 0.07);
    cloud(p, R, '160,195,255', 30, 0.5, 0.14, 0.12);
    lanes(p, R, 3, 0.2);
    sprinkle(p, R, 8, 0.4, 1);
    return p.c;
  }
  function clusterNebula(o) {
    var p = painter(o.n || 128), R = rng(o.seed);
    cloud(p, R, '255,70,105', 120, 1.2, 0.28, 0.07);
    cloud(p, R, '255,125,155', 40, 0.6, 0.16, 0.1);
    lanes(p, R, 4, 0.22);
    sprinkle(p, R, 55, 0.6, 0.95);
    return p.c;
  }
  function darkNebula(o) {
    var p = painter(o.n || 96), R = rng(o.seed), i;
    p.x.globalCompositeOperation = 'source-over';
    for (i = 0; i < 40; i++) p.dot('6,5,7', (R() - 0.5) * 1.2, (R() - 0.5) * 1.2, 0.3 + 0.3 * R(), 0.5);
    return p.c;
  }
  function horsehead() {
    var p = painter(192), R = rng(33), i, t;
    for (i = 0; i < 60; i++) p.dot('255,60,95', (R() - 0.5) * 2.2, -0.2 - 0.9 * R(), 0.3 + 0.2 * R(), 0.11);           // the red curtain behind
    for (i = 0; i < 26; i++) p.stroke('255,110,140', [[(R() - 0.5) * 2.2, -0.1], [(R() - 0.5) * 2.2 + 0.1, -1.1]], 0.02, 0.1);
    p.x.globalCompositeOperation = 'source-over';
    for (i = 0; i < 80; i++) p.dot('7,5,7', (R() - 0.5) * 2.4, 0.25 + 0.9 * R(), 0.3, 0.6);                               // the dark cloud below
    for (i = 0; i <= 30; i++) { t = i / 30; p.dot('7,5,7', 0.02 + 0.1 * t, 0.2 - 0.55 * t, 0.2 - 0.07 * t, 0.9); }          // the neck
    for (i = 0; i <= 14; i++) { t = i / 14; p.dot('7,5,7', 0.12 - 0.3 * t, -0.36 + 0.07 * t, 0.12 - 0.03 * t, 0.9); }       // the head and nose
    p.x.globalCompositeOperation = 'lighter';
    return p.c;
  }
  function orion() {
    var p = painter(256), R = rng(42), i, a, r;
    for (i = 0; i < 130; i++) { a = -2.5 + 2.2 * R() + (R() < 0.5 ? 0 : 2.6); r = 0.15 + 0.85 * R(); p.dot('255,75,110', r * Math.cos(a) * 0.95, r * Math.sin(a) * 0.8 + 0.15, 0.16 + 0.16 * R(), 0.085); }   // the two wings
    for (i = 0; i < 60; i++) { a = R() * TAU; r = 0.95 * Math.sqrt(R()); p.dot('150,120,235', r * Math.cos(a), r * Math.sin(a), 0.25, 0.04); }                                                     // violet outer haze
    for (i = 0; i < 40; i++) p.dot('255,150,160', (R() - 0.5) * 0.5, (R() - 0.5) * 0.4, 0.12 + 0.1 * R(), 0.16);
    p.dot('225,255,235', 0, 0, 0.26, 0.75); p.dot('255,255,255', 0, 0, 0.1, 1);                                                                                                                  // the bright greenish-white heart
    for (i = 0; i <= 22; i++) p.erase(0.06 + 0.02 * i, -0.1 - 0.035 * i + 0.03 * Math.sin(i), 0.07 + 0.004 * i, 0.55);                                                                            // the dark bay ("fish mouth")
    lanes(p, R, 3, 0.16);
    [[-0.02, -0.01], [0.02, 0.0], [0.0, 0.025], [0.03, 0.03]].forEach(function (s) { p.dot('235,242,255', s[0], s[1], 0.022, 1); });                                                              // the Trapezium stars
    sprinkle(p, R, 30, 0.9, 0.7);
    return p.c;
  }
  function trifid() {
    var p = painter(192), R = rng(20), i, k, t, a;
    for (i = 0; i < 70; i++) { a = R() * TAU; t = 0.5 * Math.sqrt(R()); p.dot('255,70,105', t * Math.cos(a) - 0.1, t * Math.sin(a) + 0.15, 0.2, 0.1); }
    p.dot('255,170,185', -0.1, 0.15, 0.25, 0.4);
    for (i = 0; i < 60; i++) { a = R() * TAU; t = 0.45 * Math.sqrt(R()); p.dot('95,140,255', t * Math.cos(a) + 0.15, t * Math.sin(a) - 0.5, 0.2, 0.09); }            // the blue part beside it
    for (k = 0; k < 3; k++) for (i = 0; i <= 16; i++) { t = i / 16; a = k * TAU / 3 + 0.5 + 0.35 * t; p.erase(-0.1 + 0.5 * t * Math.cos(a), 0.15 + 0.5 * t * Math.sin(a), 0.045, 0.7); }   // three dark lanes meeting in the middle
    p.dot('240,245,255', -0.1, 0.15, 0.03, 1);
    sprinkle(p, R, 30, 0.9, 0.7);
    return p.c;
  }
  function lagoon() {
    var p = painter(192), R = rng(8), i, t;
    cloud(p, R, '255,70,105', 170, 1.2, 0.28, 0.075);
    p.dot('255,190,200', -0.25, 0.0, 0.28, 0.55); p.dot('255,235,235', -0.25, 0.0, 0.08, 0.9);
    for (i = 0; i <= 40; i++) { t = i / 40; p.erase(-0.6 + 1.2 * t, 0.35 - 0.6 * t + 0.07 * Math.sin(t * 9), 0.07, 0.5); }      // the dark "lagoon" across it
    for (i = 0; i < 22; i++) p.dot('215,228,255', 0.35 + 0.3 * (R() - 0.5), -0.1 + 0.3 * (R() - 0.5), 0.022, 0.95);                 // the star cluster NGC 6530
    sprinkle(p, R, 30, 0.9, 0.7);
    return p.c;
  }
  function eagle() {
    var p = painter(192), R = rng(16), i, k, t;
    cloud(p, R, '255,70,105', 170, 1.2, 0.28, 0.075);
    p.dot('255,180,195', 0.05, -0.15, 0.4, 0.35);
    for (k = 0; k < 3; k++) for (i = 0; i <= 14; i++) { t = i / 14; p.erase(-0.12 + 0.12 * k + 0.03 * Math.sin(t * 5 + k), 0.45 - (0.5 - 0.1 * k) * t, 0.06 - 0.025 * t, 0.75); }   // the three "pillars"
    sprinkle(p, R, 50, 0.7, 0.9);
    return p.c;
  }
  function rosette() {
    var p = painter(192), R = rng(2237), i, a, r;
    for (i = 0; i < 200; i++) { a = R() * TAU; r = 0.35 + 0.6 * R(); p.dot('255,70,105', r * Math.cos(a), r * Math.sin(a), 0.14 + 0.1 * R(), 0.085); }
    for (i = 0; i < 16; i++) { a = R() * TAU; p.erase(0.12 * Math.cos(a), 0.12 * Math.sin(a), 0.2, 0.3); }                         // the hole blown out by the young stars
    lanes(p, R, 5, 0.2);
    for (i = 0; i < 14; i++) p.dot('215,228,255', (R() - 0.5) * 0.3, (R() - 0.5) * 0.3, 0.025, 1);
    return p.c;
  }
  function carina() {
    var p = painter(192), R = rng(3372), i, t;
    cloud(p, R, '255,70,105', 210, 1.4, 0.28, 0.075);
    for (i = 0; i <= 30; i++) { t = i / 30; p.erase(-0.5 * t, -0.1 + 0.6 * t, 0.08, 0.5); p.erase(0.5 * t, -0.1 + 0.6 * t, 0.08, 0.5); }     // the dark "V"
    p.dot('255,200,150', -0.12, -0.2, 0.09, 1); p.dot('255,245,230', -0.12, -0.2, 0.035, 1);                                              // Eta Carinae
    sprinkle(p, R, 50, 0.9, 0.8);
    return p.c;
  }
  function tarantula() {
    var p = painter(192), R = rng(2070), i, j, a, x, y;
    cloud(p, R, '255,75,110', 90, 0.8, 0.26, 0.08);
    for (i = 0; i < 14; i++) { a = R() * TAU; x = 0; y = 0; for (j = 0; j < 20; j++) { a += (R() - 0.5) * 0.5; x += 0.045 * Math.cos(a); y += 0.045 * Math.sin(a); p.dot('255,110,140', x, y, 0.05, 0.3); } }   // the spider "legs"
    p.dot('230,240,255', 0, 0, 0.14, 0.8); sprinkle(p, R, 30, 0.15, 1);                                                                 // the star cluster R136
    return p.c;
  }
  function planetary(o) {
    var p = painter(o.n || 96), v = o.variant;
    if (v === 'bipolar') {           // an hourglass seen from the side, like the Dumbbell
      p.glow([[0, '60,200,190', 0.5], [0.6, '70,190,180', 0.35], [0.85, '255,90,90', 0.4], [1, '255,70,70', 0]], 0, 0, 0.98, 1, 1, 0, 1);
      p.glow([[0, '120,235,215', 0.9], [1, '80,200,190', 0]], 0, -0.45, 0.5, 1.1, 0.8, 0, 1);
      p.glow([[0, '120,235,215', 0.9], [1, '80,200,190', 0]], 0, 0.45, 0.5, 1.1, 0.8, 0, 1);
      p.erase(-0.85, 0, 0.42, 0.75); p.erase(0.85, 0, 0.42, 0.75);
    } else if (v === 'helix') {      // a wide double ring with a dim blue-green middle
      p.glow([[0, '70,170,200', 0.3], [0.42, '80,190,200', 0.35], [0.6, '255,150,90', 0.75], [0.8, '255,70,70', 0.55], [1, '255,60,60', 0]], 0, 0, 1.05, 1, 0.9, 0, 1);
      p.glow([[0.55, '255,90,80', 0], [0.75, '255,90,80', 0.35], [1, '255,70,70', 0]], 0.08, 0.05, 1.2, 1, 0.9, 0.5, 1);
    } else if (v === 'eye') {        // shells inside shells, like the Cat's Eye
      p.glow([[0, '120,235,220', 0.9], [0.35, '70,200,190', 0.7], [0.5, '255,120,90', 0.5], [0.62, '70,190,190', 0.3], [1, '70,180,190', 0]], 0, 0, 1.0, 1, 0.8, 0.6, 1);
      p.glow([[0, '150,245,230', 0.8], [1, '90,210,200', 0]], 0, 0, 0.5, 0.6, 1, 0.6, 1);
    } else {                         // a ring, like the Ring Nebula: blue-green inside, red on the outside
      p.glow([[0, '70,150,190', 0.35], [0.4, '80,200,190', 0.5], [0.6, '170,230,130', 0.85], [0.75, '255,150,70', 0.8], [0.9, '255,70,70', 0.45], [1, '255,60,60', 0]], 0, 0, 1.0, 1, 1, 0, 1);
    }
    p.dot('255,255,255', 0, 0, 0.05, 1);
    return p.c;
  }
  function remnant(o) {
    var p = painter(o.n || 128), R = rng(o.seed), i, j, a, r, x, y, d;
    if (o.variant === 'crab') {      // a filled oval of blue glow wrapped in orange-red threads
      p.glow([[0, '190,215,255', 0.75], [0.6, '150,185,255', 0.35], [1, '130,170,255', 0]], 0, 0, 0.95, 1, 0.72, 0.5, 1);
      for (i = 0; i < 70; i++) {
        a = R() * TAU; r = 0.3 + 0.6 * R(); x = r * Math.cos(a); y = r * Math.sin(a) * 0.72; d = a + 1.2 + R();
        var pts = [[x, y]]; for (j = 0; j < 6; j++) { d += (R() - 0.5) * 1.3; x += 0.07 * Math.cos(d); y += 0.07 * Math.sin(d); pts.push([x, y]); }
        p.stroke(R() < 0.7 ? '255,110,60' : '120,230,180', pts, 0.016, 0.5);
      }
      p.dot('255,255,255', 0, 0, 0.03, 1);
      return p.c;
    }
    var from = o.variant === 'arc' ? -0.9 : 0, to = o.variant === 'arc' ? 0.9 : TAU;     // 'arc' = one side of a shell, like one piece of the Veil
    for (i = 0; i < 150; i++) {
      a = from + (to - from) * R(); r = 0.82 + 0.14 * R(); x = r * Math.cos(a); y = r * Math.sin(a); d = a + Math.PI / 2 + (R() - 0.5) * 0.6;
      var q = [[x, y]]; for (j = 0; j < 5; j++) { d += (R() - 0.5) * 0.5; x += 0.06 * Math.cos(d); y += 0.06 * Math.sin(d); q.push([x, y]); }
      p.stroke(R() < 0.55 ? '255,80,90' : '90,210,220', q, 0.014, 0.45);
    }
    return p.c;
  }

  // ------------------------------------------------------------------ which picture for which object
  var SPECIAL = {
    'NGC 224': ['m31', 1], 'NGC 598': ['m33', 1], 'NGC 5194': ['m51', 1], 'NGC 5457': ['m101', 1], 'NGC 3031': ['m81', 1], 'NGC 4594': ['sombrero', 0], 'NGC 3034': ['cigar', 0],
    'NGC 5128': ['cena', 0], 'NGC 4486': ['m87', 0], 'ESO 56-115': ['lmc', 1], 'NGC 292': ['smc', 1], 'NGC 1976': ['orion', 0], 'NGC 6523': ['lagoon', 0], 'NGC 6514': ['trifid', 0],
    'NGC 6611': ['eagle', 0], 'IC 4703': ['eagle', 0], 'NGC 6720': ['pn-ring', 0], 'NGC 6853': ['pn-bipolar', 0], 'NGC 650': ['pn-bipolar', 0], 'NGC 7293': ['pn-helix', 0], 'NGC 6543': ['pn-eye', 0],
    'NGC 1952': ['crab', 0], 'NGC 6960': ['veil', 0], 'NGC 6992': ['veil', 0], 'NGC 6995': ['veil', 0], 'NGC 2237': ['rosette', 0], 'NGC 2238': ['rosette', 0], 'NGC 2239': ['rosette', 0], 'NGC 2246': ['rosette', 0],
    'Melotte 22': ['pleiades', 0], 'Barnard 33': ['horsehead', 0], 'NGC 3372': ['carina', 0], 'NGC 2070': ['tarantula', 0], 'NGC 5139': ['gc-rich', 0], 'NGC 104': ['gc-rich', 0], 'NGC 6205': ['gc-rich', 0]
  };
  var BUILD = {
    m31: function () { return spiral({ pitch: 8, bar: 0, bulge: 0.62, floc: 0.2, dust: 1, seed: 31, n: 320 }); },
    m33: function () { return spiral({ pitch: 25, bar: 0, bulge: 0.08, floc: 0.9, seed: 33, n: 320 }); },
    m51: function () { return spiral({ pitch: 19, bar: 0, bulge: 0.25, floc: 0.04, strong: 1, dust: 1, seed: 51, n: 320 }); },
    m101: function () { return spiral({ pitch: 24, bar: 0, bulge: 0.1, floc: 0.5, arms: 3, seed: 101, n: 320 }); },
    m81: function () { return spiral({ pitch: 12, bar: 0, bulge: 0.48, floc: 0.08, strong: 1, seed: 81, n: 320 }); },
    milkyway: function () { return spiral({ pitch: 12.5, bar: 1, bulge: 0.3, floc: 0.15, arms: 4, seed: 7, n: 256 }); },
    sombrero: sombrero, cigar: cigar, cena: centaurusA, m87: m87,
    lmc: function () { return irregular({ bar: 1, knot: [0.42, -0.3], seed: 56, n: 256 }); },
    smc: function () { return irregular({ bar: 1, seed: 292, n: 192 }); },
    orion: orion, lagoon: lagoon, trifid: trifid, eagle: eagle, rosette: rosette, carina: carina, tarantula: tarantula, pleiades: pleiades, horsehead: horsehead,
    'pn-ring': function () { return planetary({ variant: 'ring', n: 128 }); }, 'pn-bipolar': function () { return planetary({ variant: 'bipolar', n: 128 }); },
    'pn-helix': function () { return planetary({ variant: 'helix', n: 160 }); }, 'pn-eye': function () { return planetary({ variant: 'eye', n: 128 }); },
    crab: function () { return remnant({ variant: 'crab', seed: 1054, n: 192 }); }, veil: function () { return remnant({ variant: 'arc', seed: 6960, n: 192 }); },
    'gc-rich': function () { return globular({ rich: 1, seed: 13, n: 192 }); }
  };
  var STAGE = { a: [9, 0.55, 0.05], ab: [11, 0.48, 0.08], b: [13, 0.4, 0.12], bc: [16, 0.32, 0.2], c: [19, 0.24, 0.3], cd: [23, 0.17, 0.5], d: [27, 0.11, 0.7], dm: [30, 0.07, 0.85], m: [32, 0.05, 1] };

  /** Which picture fits this catalogue object. `t` is its kind, `hub` its galaxy class, `name` its catalogue name.
      Returns { id, flat } — flat = a thin disc that can be seen at any tilt (spiral, lenticular and irregular galaxies). */
  function choose(t, hub, name, mag, maj) {
    var sp = SPECIAL[name]; if (sp) return { id: sp[0], flat: !!sp[1] };
    var v = hash(name || '') % 3, m;
    if (t === 'G') {
      hub = hub || '';
      if (/^d(Sph|E|Tr)/.test(hub)) return { id: 'dwarf-' + v, flat: false };
      if (/^E-S0|^S0/.test(hub)) return { id: 'lenticular', flat: true };
      if (/^E/.test(hub)) return { id: 'elliptical', flat: false };
      if (/^I/.test(hub)) return { id: 'irregular-' + (/^IB/.test(hub) ? 'b' : 'n') + v, flat: true };
      m = /^S(AB|B)?([abcdm]{1,2})/.exec(hub);
      if (m || /^S/.test(hub)) return { id: 'spiral-' + (m ? m[2] : 'b') + '-' + (m && m[1] === 'B' ? 2 : m && m[1] === 'AB' ? 1 : 0) + '-' + v, flat: true };
      return { id: 'elliptical', flat: false };
    }
    if (t === 'GG') return { id: 'group-' + v, flat: false };
    if (t === 'GC') return { id: 'globular-' + v, flat: false };
    if (t === 'OC') return { id: (mag != null && mag <= 4.6) || maj >= 70 ? 'near-' + v : 'open-' + (hash(name || '') % 6), flat: false };
    if (t === 'AS') return { id: maj >= 70 ? 'near-' + v : 'assoc-' + v, flat: false };
    if (t === 'PN') return { id: 'pn-' + ['ring', 'eye', 'bipolar'][v], flat: false };
    if (t === 'EN') return { id: 'emission-' + (hash(name || '') % 6), flat: false };
    if (t === 'CN') return { id: 'clneb-' + (hash(name || '') % 4), flat: false };
    if (t === 'RN') return { id: 'reflection-' + v, flat: false };
    if (t === 'SNR') return { id: 'snr-' + v, flat: false };
    if (t === 'DN') return { id: 'dark-' + v, flat: false };
    return { id: 'elliptical', flat: false };
  }
  /** The picture itself (a canvas), built the first time it is asked for. */
  function canvas(id) {
    if (cache[id]) return cache[id];
    var c, p = id.split('-'), seed = hash(id), st;
    if (BUILD[id]) c = BUILD[id]();
    else if (p[0] === 'spiral') { st = STAGE[p[1]] || STAGE.b; c = spiral({ pitch: st[0], bulge: st[1], floc: st[2], bar: +p[2] / 2, seed: seed }); }
    else if (p[0] === 'elliptical') c = elliptical({});
    else if (p[0] === 'lenticular') c = lenticular({});
    else if (p[0] === 'irregular') c = irregular({ bar: p[1][0] === 'b', seed: seed });
    else if (p[0] === 'dwarf') c = dwarf({ seed: seed });
    else if (p[0] === 'group') c = group({ seed: seed });
    else if (p[0] === 'globular') c = globular({ seed: seed });
    else if (p[0] === 'near') c = nearCluster({ seed: seed });
    else if (p[0] === 'open') c = openCluster({ seed: seed });
    else if (p[0] === 'assoc') c = association({ seed: seed });
    else if (p[0] === 'pn') c = planetary({ variant: p[1] });
    else if (p[0] === 'emission') c = emission({ seed: seed });
    else if (p[0] === 'clneb') c = clusterNebula({ seed: seed });
    else if (p[0] === 'reflection') c = reflection({ seed: seed });
    else if (p[0] === 'snr') c = remnant({ variant: 'shell', seed: seed });
    else if (p[0] === 'dark') c = darkNebula({ seed: seed });
    else c = elliptical({});
    return (cache[id] = c);
  }

  root.UniShapes = { M: M, choose: choose, canvas: canvas, hash: hash, rng: rng, isDark: function (id) { return id === 'horsehead' || id.slice(0, 4) === 'dark'; } };
})(this);
