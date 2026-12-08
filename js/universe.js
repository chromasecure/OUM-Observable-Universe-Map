/* Solar System Lab — Universe map.
   One map from the planets out to the edge of the observable universe, built from real catalogues:
   stars (HYG), planets round other stars (NASA Exoplanet Archive), galaxies, nebulae and clusters (OpenNGC and distance tables).
   Two ways to look: "Space" (fly outside and look at where things really are) and "Sky" (stand somewhere and look around).
   Everything is kept in light-years in the equatorial J2000 frame, with the Sun at 0,0,0.
   Plain script; needs cosmo.js, uni-shapes.js, uni-landmarks.js and the three uni-*.js data files. */
(function () {
  'use strict';
  var C = Cosmo, D2R = C.D2R, R2D = C.R2D, TAU = Math.PI * 2, LYPC = C.LY_PER_PC, AU_LY = 1 / C.AU_PER_LY;
  function $(id) { return document.getElementById(id); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var cv = $('view'), ctx = cv.getContext('2d'), W = 0, H = 0, dpr = 1, img = null, buf = null, cx = 0, cy = 0;
  var glowC = document.createElement('canvas'), glowX = glowC.getContext('2d'), gw = 0, gh = 0, gAcc = null, gImg = null, GCELL = 8;
  var BG = 0xff0d0705;                           // page background (#05070d) as it sits in the pixel buffer
  var PANEL = 384;

  // ------------------------------------------------------------------ state
  var V = { mode: 'space', focus: [0, 0, 0], R: 160000, yaw: 2.25, pitch: 0.82, ra: 83.8, dec: -1.2, fov: 70, origin: [0, 0, 0], originRef: null, focusRef: null, mx: 0, my: 0, mz: 1 };   // mx, my, mz: centre and zoom of the flat Map view
  var opt = { stars: true, names: true, gal: true, neb: true, clu: true, planets: true, land: true, mw: true, grid: false, cons: true, boost: 0 };
  var sel = null, hover = null, kept = [], mA = null, mB = null, pickFor = null;
  var JD0 = Date.now() / 86400000 + 2440587.5, simT = 0, xpT = 0, sunSpeed = 0, xpSpeed = 10, lastTick = 0, sunShown = false, xpShown = false;   // simT: days added to today's date for the Sun's planets; xpT: clock for other planet systems
  var dirty = true, fly = null;

  // ------------------------------------------------------------------ data
  var S = {}, D = [], Hh = [], L = [], G2 = { n: 0, nvis: 0 }, starHost = {}, CONS = [];
  var CON_NAME = { And: 'Andromeda', Ant: 'Antlia', Aps: 'Apus', Aqr: 'Aquarius', Aql: 'Aquila', Ara: 'Ara', Ari: 'Aries', Aur: 'Auriga', Boo: 'Boötes', Cae: 'Caelum', Cam: 'Camelopardalis', Cnc: 'Cancer', CVn: 'Canes Venatici', CMa: 'Canis Major', CMi: 'Canis Minor', Cap: 'Capricornus', Car: 'Carina', Cas: 'Cassiopeia', Cen: 'Centaurus', Cep: 'Cepheus', Cet: 'Cetus', Cha: 'Chamaeleon', Cir: 'Circinus', Col: 'Columba', Com: 'Coma Berenices', CrA: 'Corona Australis', CrB: 'Corona Borealis', Crv: 'Corvus', Crt: 'Crater', Cru: 'Crux', Cyg: 'Cygnus', Del: 'Delphinus', Dor: 'Dorado', Dra: 'Draco', Equ: 'Equuleus', Eri: 'Eridanus', For: 'Fornax', Gem: 'Gemini', Gru: 'Grus', Her: 'Hercules', Hor: 'Horologium', Hya: 'Hydra', Hyi: 'Hydrus', Ind: 'Indus', Lac: 'Lacerta', Leo: 'Leo', LMi: 'Leo Minor', Lep: 'Lepus', Lib: 'Libra', Lup: 'Lupus', Lyn: 'Lynx', Lyr: 'Lyra', Men: 'Mensa', Mic: 'Microscopium', Mon: 'Monoceros', Mus: 'Musca', Nor: 'Norma', Oct: 'Octans', Oph: 'Ophiuchus', Ori: 'Orion', Pav: 'Pavo', Peg: 'Pegasus', Per: 'Perseus', Phe: 'Phoenix', Pic: 'Pictor', Psc: 'Pisces', PsA: 'Piscis Austrinus', Pup: 'Puppis', Pyx: 'Pyxis', Ret: 'Reticulum', Sge: 'Sagitta', Sgr: 'Sagittarius', Sco: 'Scorpius', Scl: 'Sculptor', Sct: 'Scutum', Ser: 'Serpens', Sex: 'Sextans', Tau: 'Taurus', Tel: 'Telescopium', Tri: 'Triangulum', TrA: 'Triangulum Australe', Tuc: 'Tucana', UMa: 'Ursa Major', UMi: 'Ursa Minor', Vel: 'Vela', Vir: 'Virgo', Vol: 'Volans', Vul: 'Vulpecula' };
  var KIND = { G: 'Galaxy', GG: 'Group of galaxies', PN: 'Planetary nebula', EN: 'Glowing gas cloud', RN: 'Reflection nebula', CN: 'Star cluster with glowing gas', SNR: 'Supernova remnant', OC: 'Open star cluster', GC: 'Globular star cluster', AS: 'Star cloud', DN: 'Dark nebula', NV: 'Nova' };
  var KIND_HELP = { PN: 'A shell of gas thrown off by a dying star like the Sun.', EN: 'Hydrogen gas made to glow red by hot young stars inside it. New stars are born here.', RN: 'Dust that shines blue because it reflects the light of nearby stars.', CN: 'Young stars still wrapped in the gas they formed from.', SNR: 'The expanding wreck of a star that exploded.', OC: 'A loose family of stars born together, slowly drifting apart.', GC: 'A tight ball of hundreds of thousands of very old stars, circling the Milky Way.', AS: 'A rich patch of the Milky Way or a loose group of young stars.', DN: 'A cloud of dust so thick that it hides the stars behind it.', GG: 'Galaxies close enough to pull on each other.' };
  var GROUP = { G: 'gal', GG: 'gal', PN: 'neb', EN: 'neb', RN: 'neb', CN: 'neb', SNR: 'neb', DN: 'neb', NV: 'neb', OC: 'clu', GC: 'clu', AS: 'clu' };
  var TCOL = { G: '255,236,205', GG: '255,236,205', GC: '255,240,200', OC: '190,210,255', AS: '190,210,255', PN: '90,220,200', EN: '255,90,120', CN: '255,90,120', RN: '120,160,255', SNR: '255,110,110', DN: '120,105,105', NV: '255,255,255' };
  var LCOL = { gal: '#ffdcae', neb: '#ffb3c6', clu: '#e9e3b4' };
  var SRC_TEXT = ['', 'measured directly (Karachentsev 2013)', 'Harris globular cluster catalogue', 'measured from its stars by Gaia (Cantat-Gaudin 2020)', 'Gaia parallax', 'worked out from its redshift — can be off by about 25%',
    'the distance of the {h}, which it belongs to', 'the distance of {h}, the galaxy it sits in', 'published value (papers differ by 5–20%)'];

  // ---- the flat whole-sky map: the Hammer projection in galactic coordinates (the Milky Way runs along the middle).
  // It keeps areas true, like the equal-area maps of the whole Earth. Longitude grows to the left, as on sky maps.
  var SQ2 = Math.SQRT2, hOut = [0, 0];
  function hammer(u, out) {
    var G = C.GAL, gx = G[0][0] * u[0] + G[0][1] * u[1] + G[0][2] * u[2], gy = G[1][0] * u[0] + G[1][1] * u[1] + G[1][2] * u[2], gz = G[2][0] * u[0] + G[2][1] * u[1] + G[2][2] * u[2];
    var l = Math.atan2(gy, gx), cb = Math.sqrt(gz < 1 && gz > -1 ? 1 - gz * gz : 0), z = Math.sqrt(1 + cb * Math.cos(l / 2));
    out[0] = -2 * SQ2 * cb * Math.sin(l / 2) / z; out[1] = SQ2 * gz / z;
  }
  function unhammer(hx, hy) {                        // a point of the map back to a direction in space (null outside the oval)
    var X = -hx, z2 = 1 - X * X / 16 - hy * hy / 4; if (z2 < 0.5) return null;
    var z = Math.sqrt(z2), l = 2 * Math.atan2(z * X, 2 * (2 * z2 - 1)), b = Math.asin(clamp(z * hy, -1, 1)), cb = Math.cos(b);
    return C.galToEq([cb * Math.cos(l), cb * Math.sin(l), Math.sin(b)]);
  }
  function mapFit() { var panel = document.body.classList.contains('nopanel') || W < 900 * dpr ? 0 : PANEL * dpr; return Math.max(20, Math.min((W - panel) / 6.0, (H - 150 * dpr) / 3.05)); }
  // galaxy colours on the Map view: farther = redder (the distance is also written in each galaxy's card)
  var RAMP = ['255,243,196', '255,216,102', '255,179,71', '255,138,60', '240,96,58', '200,55,90', '150,160,180'], RAMP_RGB = RAMP.map(function (c) { return c.split(',').map(Number); });
  function distBin(ly) { var m = ly / 1e6; return !(m > 0) ? 6 : m < 100 ? 0 : m < 200 ? 1 : m < 300 ? 2 : m < 450 ? 3 : m < 650 ? 4 : 5; }

  function loadGalaxies() {                          // the 2MASS Redshift Survey galaxies that are not in the main catalogue
    var U = UNI_GALAXIES, n = U.n, rec = U.rec, bin = atob(U.b64), bytes = new Uint8Array(bin.length), dv, i, o, ra, dec, d, u;
    for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    dv = new DataView(bytes.buffer); U.b64 = null;
    G2.n = n; G2.hubs = U.hubs; G2.ra = new Float32Array(n); G2.dec = new Float32Array(n);
    G2.x = new Float32Array(n); G2.y = new Float32Array(n); G2.z = new Float32Array(n); G2.ux = new Float32Array(n); G2.uy = new Float32Array(n); G2.uz = new Float32Array(n);
    G2.hx = new Float32Array(n); G2.hy = new Float32Array(n); G2.dist = new Float32Array(n); G2.k = new Float32Array(n); G2.maj = new Float32Array(n); G2.q = new Float32Array(n);
    G2.hub = new Uint8Array(n); G2.bin = new Uint8Array(n); G2.px = new Float32Array(n); G2.py = new Float32Array(n); G2.vis = new Int32Array(n);
    for (i = 0; i < n; i++) {
      o = i * rec; ra = (bytes[o] | bytes[o + 1] << 8 | bytes[o + 2] << 16) / 16777216 * 360; dec = (bytes[o + 3] | bytes[o + 4] << 8 | bytes[o + 5] << 16) / 16777215 * 180 - 90;
      d = dv.getFloat32(o + 6, true) * 1e6; u = C.unit(ra, dec); hammer(u, hOut);
      G2.ra[i] = ra; G2.dec[i] = dec; G2.ux[i] = u[0]; G2.uy[i] = u[1]; G2.uz[i] = u[2]; G2.x[i] = u[0] * d; G2.y[i] = u[1] * d; G2.z[i] = u[2] * d; G2.hx[i] = hOut[0]; G2.hy[i] = hOut[1];
      G2.dist[i] = d; G2.k[i] = bytes[o + 10] / 20; G2.maj[i] = bytes[o + 11] / 20; G2.q[i] = bytes[o + 12] / 255; G2.hub[i] = bytes[o + 13]; G2.bin[i] = distBin(d);
    }
  }
  function posName(ra, dec) { var h = ra / 15, hh = Math.floor(h), m = (h - hh) * 60, mm = Math.floor(m), ss = Math.floor((m - mm) * 60), a = Math.abs(dec), dd = Math.floor(a), dm = Math.floor((a - dd) * 60); return 'J' + ('0' + hh).slice(-2) + ('0' + mm).slice(-2) + ('0' + ss).slice(-2) + (dec < 0 ? '−' : '+') + ('0' + dd).slice(-2) + ('0' + dm).slice(-2); }
  /** Star colours as a camera records them: the same hue, but stronger, so blue stars look blue and cool stars orange. */
  function vivid(rgb) {
    var m = (rgb[0] + rgb[1] + rgb[2]) / 3, r = m + (rgb[0] - m) * 1.75, g = m + (rgb[1] - m) * 1.75, b = m + (rgb[2] - m) * 1.75, k = 255 / Math.max(r, g, b, 1);
    return [clamp(Math.round(r * k), 0, 255), clamp(Math.round(g * k), 0, 255), clamp(Math.round(b * k), 0, 255)];
  }
  // bright stars get a soft halo, and the brightest also the four thin rays that telescope photographs show
  var starPics = {}, bright = [];
  function starPic(bin, rays) {
    var key = bin + (rays ? 'r' : ''), c = starPics[key]; if (c) return c;
    var n = 160, h = n / 2, x, g, col = vivid(C.starRGB(-0.4 + bin * 2.4 / 11)).join(','), k, len, a;
    c = document.createElement('canvas'); c.width = c.height = n; x = c.getContext('2d'); x.globalCompositeOperation = 'lighter';
    g = x.createRadialGradient(h, h, 0, h, h, h); g.addColorStop(0, 'rgba(' + col + ',.95)'); g.addColorStop(0.06, 'rgba(' + col + ',.55)'); g.addColorStop(0.18, 'rgba(' + col + ',.22)'); g.addColorStop(0.45, 'rgba(' + col + ',.06)'); g.addColorStop(1, 'rgba(' + col + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, n, n);
    g = x.createRadialGradient(h, h, 0, h, h, h * 0.2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(' + col + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, n, n);
    if (rays) for (k = 0; k < 8; k++) {
      a = k * Math.PI / 4; len = k % 2 ? h * 0.42 : h * 0.98;
      g = x.createLinearGradient(h, h, h + Math.cos(a) * len, h + Math.sin(a) * len); g.addColorStop(0, 'rgba(' + col + ',' + (k % 2 ? 0.35 : 0.85) + ')'); g.addColorStop(0.3, 'rgba(' + col + ',' + (k % 2 ? 0.12 : 0.3) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      x.strokeStyle = g; x.lineWidth = k % 2 ? 1 : 1.6; x.beginPath(); x.moveTo(h, h); x.lineTo(h + Math.cos(a) * len, h + Math.sin(a) * len); x.stroke();
    }
    return (starPics[key] = c);
  }
  function starAt(i, x, y, I, rad) {
    var c = i * 3; splat(x, y, S.col[c], S.col[c + 1], S.col[c + 2], I, rad);
    if (rad >= 1.7 * dpr && bright.length < 4000) bright.push(x, y, rad, S.cbin[i], I);
  }
  function drawBrightStars() {
    var k, x, y, rad, R, rays;
    ctx.globalCompositeOperation = 'lighter';
    for (k = 0; k < bright.length; k += 5) {
      x = bright[k]; y = bright[k + 1]; rad = bright[k + 2]; rays = rad >= 2.7 * dpr; R = rad * (rays ? 14 : 8);
      ctx.globalAlpha = clamp(0.4 + 0.16 * rad / dpr, 0.4, 1) * Math.min(1, bright[k + 4]);
      ctx.drawImage(starPic(bright[k + 3], rays), x - R, y - R, 2 * R, 2 * R);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function loadStars() {
    var U = UNI_STARS, n = U.n, rec = U.rec, bin = atob(U.b64), bytes = new Uint8Array(bin.length), i, o, dv, ra, dec, d, u, ci, rgb, m;
    for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    dv = new DataView(bytes.buffer); U.b64 = null; CONS = U.cons;
    S.n = n; S.x = new Float32Array(n); S.y = new Float32Array(n); S.z = new Float32Array(n);
    S.ux = new Float32Array(n); S.uy = new Float32Array(n); S.uz = new Float32Array(n);
    S.mag = new Float32Array(n); S.abs = new Float32Array(n); S.dist = new Float32Array(n); S.ci = new Float32Array(n);
    S.col = new Uint8Array(n * 3); S.cbin = new Uint8Array(n); S.con = new Uint8Array(n); S.hip = new Uint32Array(n); S.hd = new Uint32Array(n);
    for (i = 0; i < n; i++) {
      o = i * rec;
      ra = (bytes[o] | bytes[o + 1] << 8 | bytes[o + 2] << 16) / 16777216 * 360;
      dec = (bytes[o + 3] | bytes[o + 4] << 8 | bytes[o + 5] << 16) / 16777215 * 180 - 90;
      d = dv.getFloat32(o + 6, true) * LYPC; m = dv.getInt16(o + 10, true) / 100; ci = dv.getInt8(o + 12);
      u = C.unit(ra, dec);
      S.ux[i] = u[0]; S.uy[i] = u[1]; S.uz[i] = u[2]; S.x[i] = u[0] * d; S.y[i] = u[1] * d; S.z[i] = u[2] * d;
      S.dist[i] = d; S.mag[i] = m; S.abs[i] = d > 0 ? m - 5 * Math.log10(d / LYPC / 10) : NaN;
      S.ci[i] = ci === 127 ? NaN : ci / 50; rgb = vivid(C.starRGB(S.ci[i])); S.col[i * 3] = rgb[0]; S.col[i * 3 + 1] = rgb[1]; S.col[i * 3 + 2] = rgb[2];
      S.cbin[i] = S.ci[i] === S.ci[i] ? clamp(Math.round((S.ci[i] + 0.4) / 2.4 * 11), 0, 11) : 5;
      S.con[i] = bytes[o + 13]; S.hip[i] = bytes[o + 14] | bytes[o + 15] << 8 | bytes[o + 16] << 16; S.hd[i] = bytes[o + 17] | bytes[o + 18] << 8 | bytes[o + 19] << 16;
    }
    function sparse(a) { var m = {}, k; for (k = 0; k < a.length; k += 2) m[a[k]] = a[k + 1]; return m; }
    S.name = sparse(U.names); S.bayer = sparse(U.bayer); S.flam = sparse(U.flam); S.gl = sparse(U.gl); S.spect = sparse(U.spect);
    S.px = new Float32Array(n); S.py = new Float32Array(n); S.vis = new Int32Array(n); S.nvis = 0;
    S.hx = new Float32Array(n); S.hy = new Float32Array(n); for (i = 0; i < n; i++) { hammer([S.ux[i], S.uy[i], S.uz[i]], hOut); S.hx[i] = hOut[0]; S.hy[i] = hOut[1]; }
    // middle of each constellation, for its name in the sky view
    var sums = {}, k; S.conPos = [];
    for (i = 0; i < n && S.mag[i] < 4.6; i++) { k = S.con[i]; if (k === 255) continue; if (!sums[k]) sums[k] = [0, 0, 0]; sums[k][0] += S.ux[i]; sums[k][1] += S.uy[i]; sums[k][2] += S.uz[i]; }
    Object.keys(sums).forEach(function (k) { var v = sums[k], r = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); S.conPos.push({ name: CON_NAME[CONS[k]] || CONS[k], u: [v[0] / r, v[1] / r, v[2] / r] }); });
  }
  function starLabel(i) { return S.name[i] || S.bayer[i] || S.flam[i] || S.gl[i] || (S.hip[i] ? 'HIP ' + S.hip[i] : S.hd[i] ? 'HD ' + S.hd[i] : 'Star'); }

  function loadDeep() {
    var T = UNI_DEEP.types;
    D = UNI_DEEP.o.map(function (r, i) {
      var d = { i: i, name: r[0], t: T[r[1]], ra: r[2], dec: r[3], maj: r[4] || 0, min: r[5] || 0, pa: r[6], mag: r[7], hub: r[8] || '', dist: r[9] || 0, src: r[10] || 0, m: r[11] || 0, common: r[12] || '', host: r[13] || '' };
      d.u = C.unit(d.ra, d.dec); d.h = UniShapes.hash(d.name);
      d.p = d.dist ? [d.u[0] * d.dist, d.u[1] * d.dist, d.u[2] * d.dist] : null;
      if (!d.maj) d.maj = d.t === 'G' ? 0.6 : 3;
      d.q = d.min && d.maj ? clamp(d.min / d.maj, 0.12, 1) : (d.t === 'G' ? 0.75 : 1);
      if (d.pa == null) d.pa = d.h % 180;
      d.shape = UniShapes.choose(d.t, d.hub, d.name, d.mag, d.maj);
      d.dim = d.mag == null && !d.m && !d.common && d.g === 'neb' ? 0.4 : 1;          // brightness not catalogued: draw it faint
      d.label = d.m ? 'M ' + d.m : (d.common ? d.common.split(',')[0] : d.name);
      d.g = GROUP[d.t]; d.vm = d.mag != null ? d.mag : (d.t === 'G' ? 15 : 11);
      // tangent directions at the object: east and north on the sky
      var a = d.ra * D2R, e = d.dec * D2R, E = [-Math.sin(a), Math.cos(a), 0], N = [-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e)], pa = d.pa * D2R, sp = Math.sin(pa), cp = Math.cos(pa);
      d.ax = [sp * E[0] + cp * N[0], sp * E[1] + cp * N[1], sp * E[2] + cp * N[2]];            // long axis
      var mn = [cp * E[0] - sp * N[0], cp * E[1] - sp * N[1], cp * E[2] - sp * N[2]];          // short axis on the sky
      var si = Math.sqrt(1 - d.q * d.q) * (d.h & 1 ? 1 : -1);                                    // which side tips towards us is not known; fixed per object
      d.bx = d.shape.flat ? [d.q * mn[0] + si * d.u[0], d.q * mn[1] + si * d.u[1], d.q * mn[2] + si * d.u[2]] : mn;
      return d;
    });
    UNI_DEEP.o = null;
  }
  function loadPlanets() {
    Hh = UNI_PLANETS.hosts.map(function (r, i) {
      var h = { i: i, name: r[0], ra: r[1], dec: r[2], dist: (r[3] || 0) * LYPC, vmag: r[4], teff: r[5], rad: r[6], mass: r[7], spt: r[9] || '', star: r[10], nstar: r[11] || 1 };
      h.lum = r[8] != null ? Math.pow(10, r[8]) : (h.rad && h.teff ? h.rad * h.rad * Math.pow(h.teff / 5772, 4) : null);
      h.u = C.unit(h.ra, h.dec); h.p = h.dist ? [h.u[0] * h.dist, h.u[1] * h.dist, h.u[2] * h.dist] : null;
      var a = h.ra * D2R; h.e2 = [-Math.sin(a), Math.cos(a), 0];
      h.pl = r[12].map(function (q) {
        var p = { l: q[0], method: q[1], year: q[2], per: q[3], a: q[4], re: q[5], me: q[6], ecc: q[7] || 0, teq: q[8], insol: q[9] }, hh = UniShapes.hash(h.name + p.l);
        if (!p.a && p.per && h.mass) { p.a = Math.cbrt(h.mass * Math.pow(p.per / 365.25, 2)); p.aCalc = true; }
        if (!p.per && p.a && h.mass) p.per = 365.25 * Math.sqrt(p.a * p.a * p.a / h.mass);
        p.ph = (hh % 1000) / 1000; p.w = ((hh >>> 10) % 628) / 100; if (p.ecc > 0.95) p.ecc = 0.95;
        return p;
      });
      h.aMax = h.pl.reduce(function (m, p) { return Math.max(m, p.a || 0); }, 0);
      if (h.star != null) starHost[h.star] = i;
      return h;
    });
    UNI_PLANETS.hosts = null;
  }
  function loadLandmarks() {
    L = UNI_LANDMARKS.map(function (r, i) {
      var l = { i: i, name: r.name, kind: r.kind, ra: r.ra, dec: r.dec, z: r.z, size: r.size || 0, note: r.note || '', approx: !!r.approx };
      l.dist = r.ly || (r.au ? r.au * AU_LY : C.comovingGly(r.z) * 1e9); l.au = r.au;
      if (r.z) l.back = C.lookbackGyr(r.z);
      l.u = C.unit(l.ra, l.dec); l.p = [l.u[0] * l.dist, l.u[1] * l.dist, l.u[2] * l.dist];
      return l;
    });
  }

  // ---- the Milky Way: the standard four-arm picture with a central bar. We sit inside it, so its exact shape is not known.
  var MWDIR = C.unit(266.405, -28.936);
  var MW = {}, GC = [0, 0, 0], RMW = 52000, mwSprite = null, mwLabels = [], MWU, MWV;
  function buildMilkyWay() {
    var R = UniShapes.rng(20261208), KPC = 3261.5637769, R0 = 8.178, tp = Math.tan(12.5 * D2R), xs = [], i, k, r, th, s, a, b;
    function gauss() { var u = 1 - R(), v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); }
    var arms = [3.5, 4.96, 7.0, 9.9];                          // each arm's distance from the centre (kpc) where it crosses the Sun's side
    for (k = 0; k < 4; k++) for (i = 0; i < 6400; i++) {
      r = 3.2 * Math.pow(15.5 / 3.2, R()); if (r > 9 && R() > Math.exp(-(r - 9) / 3.4)) continue;
      th = Math.PI + Math.log(r / arms[k]) / tp; s = 0.2 + 0.03 * r;
      xs.push(r * Math.cos(th) + s * gauss(), r * Math.sin(th) + s * gauss(), 0.11 * gauss(), R() < 0.06 ? 1 : 0);
    }
    for (i = 0; i < 500; i++) { th = Math.PI + (R() - 0.5) * 0.9; r = 8.35 * Math.exp((th - Math.PI) * Math.tan(12 * D2R)); xs.push(r * Math.cos(th) + 0.2 * gauss(), r * Math.sin(th) + 0.2 * gauss(), 0.1 * gauss(), 0); }   // the Orion Spur, our own small arm
    for (i = 0; i < 16000; i++) { r = -2.8 * (Math.log(1 - R()) + Math.log(1 - R())); if (r > 15.5) continue; th = R() * TAU; xs.push(r * Math.cos(th), r * Math.sin(th), 0.3 * gauss(), 2); }
    var phi = 153 * D2R;                                       // the bar: its near end points 27° away from the line to the Sun
    for (i = 0; i < 6000; i++) { a = 1.7 * gauss(); b = 0.6 * gauss(); xs.push(a * Math.cos(phi) - b * Math.sin(phi), a * Math.sin(phi) + b * Math.cos(phi), 0.45 * gauss(), 3); }
    var n = xs.length / 4, e;
    MW.n = n; MW.x = new Float32Array(n); MW.y = new Float32Array(n); MW.z = new Float32Array(n); MW.c = new Uint8Array(n);
    for (i = 0; i < n; i++) { e = C.galToEq([(xs[i * 4] + R0) * KPC, xs[i * 4 + 1] * KPC, xs[i * 4 + 2] * KPC]); MW.x[i] = e[0]; MW.y[i] = e[1]; MW.z[i] = e[2]; MW.c[i] = xs[i * 4 + 3]; }
    GC = C.galToEq([R0 * KPC, 0, 0]);
    MW.hx = new Float32Array(n); MW.hy = new Float32Array(n); MW.w = new Float32Array(n);      // each point's place on the flat map and its brightness seen from Earth
    for (i = 0; i < n; i++) { var dd = MW.x[i] * MW.x[i] + MW.y[i] * MW.y[i] + MW.z[i] * MW.z[i], dl = Math.sqrt(dd); hammer([MW.x[i] / dl, MW.y[i] / dl, MW.z[i] / dl], hOut); MW.hx[i] = hOut[0]; MW.hy[i] = hOut[1]; MW.w[i] = dd < 9e6 ? 0 : 1 / Math.max(dd, 3.6e7); }
    MWU = C.galToEq([RMW, 0, 0]); MWV = C.galToEq([0, RMW, 0]);
    function armPt(rpi, dth) { var t = Math.PI + dth, rr = rpi * Math.exp(dth * tp); return C.galToEq([(rr * Math.cos(t) + R0) * KPC, rr * Math.sin(t) * KPC, 0]); }
    mwLabels = [['Perseus Arm', armPt(9.9, 0.3)], ['Sagittarius Arm', armPt(7.0, -0.5)], ['Scutum–Centaurus Arm', armPt(4.96, 0.75)], ['Norma Arm', armPt(3.5, -0.9)], ['Outer Arm', armPt(3.5, TAU + 0.2)], ['Central bar', GC]];
    // the same model seen from straight above, used when the galaxy is small on the screen
    var N = 256, c = document.createElement('canvas'), x, h = N / 2, kk = h / UniShapes.M / (RMW / KPC), COLS = ['185,203,255', '255,110,150', '255,238,214', '255,232,180'], dots = [], g;
    c.width = c.height = N; x = c.getContext('2d'); x.globalCompositeOperation = 'lighter';
    for (k = 0; k < 4; k++) { dots[k] = document.createElement('canvas'); dots[k].width = dots[k].height = 16; g = dots[k].getContext('2d'); var gr = g.createRadialGradient(8, 8, 0, 8, 8, 8); gr.addColorStop(0, 'rgba(' + COLS[k] + ',1)'); gr.addColorStop(1, 'rgba(' + COLS[k] + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); }
    for (i = 0; i < n; i++) { k = xs[i * 4 + 3]; s = k === 3 ? 5 : k === 2 ? 5 : 3.2; x.globalAlpha = k === 1 ? 0.5 : k === 3 ? 0.07 : 0.085; x.drawImage(dots[k], h + xs[i * 4] * kk - s, h + xs[i * 4 + 1] * kk - s, 2 * s, 2 * s); }
    mwSprite = c;
  }

  // ------------------------------------------------------------------ names of things
  function refEq(a, b) { return !!a && !!b && a.k === b.k && a.i === b.i && a.j === b.j; }
  function planetLy(i, today) { var p = C.planetPos(C.PLANETS[i], JD0 + (today ? 0 : simT)); return [p[0] * AU_LY, p[1] * AU_LY, p[2] * AU_LY]; }
  function xpLocal(h, p, t) {                     // a planet's place round its star at time t (days), in light-years
    if (!p.a) return [0, 0, 0];
    var per = p.per || 365.25, Mn = TAU * ((t / per + p.ph) % 1), E = Mn, e = p.ecc, i;
    for (i = 0; i < 8; i++) E = E - (E - e * Math.sin(E) - Mn) / (1 - e * Math.cos(E));
    var xo = p.a * (Math.cos(E) - e), yo = p.a * Math.sqrt(1 - e * e) * Math.sin(E), cw = Math.cos(p.w), sw = Math.sin(p.w);
    var a = (xo * cw - yo * sw) * AU_LY, b = (xo * sw + yo * cw) * AU_LY;
    return [h.u[0] * a + h.e2[0] * b, h.u[1] * a + h.e2[1] * b, h.u[2] * a + h.e2[2] * b];
  }
  function refPos(r) {
    if (!r) return null;
    switch (r.k) {
      case 'sun': return [0, 0, 0];
      case 'star': return S.dist[r.i] > 0 ? [S.x[r.i], S.y[r.i], S.z[r.i]] : null;
      case 'deep': return D[r.i].p;
      case 'host': return Hh[r.i].p;
      case 'land': return L[r.i].p;
      case 'planet': return planetLy(r.i);
      case 'mw': return GC;
      case 'g2': return G2.dist[r.i] > 0 ? [G2.x[r.i], G2.y[r.i], G2.z[r.i]] : null;
      case 'xp': var h = Hh[r.i], q; if (!h.p) return null; q = xpLocal(h, h.pl[r.j], xpT); return [h.p[0] + q[0], h.p[1] + q[1], h.p[2] + q[2]];
    }
    return null;
  }
  function refDir(r) {                            // direction in Earth's sky
    switch (r.k) {
      case 'star': return [S.ux[r.i], S.uy[r.i], S.uz[r.i]];
      case 'deep': return D[r.i].u;
      case 'host': case 'xp': return Hh[r.i].u;
      case 'land': return L[r.i].u;
      case 'g2': return [G2.ux[r.i], G2.uy[r.i], G2.uz[r.i]];
      case 'mw': return MWDIR;
    }
    var p = r.k === 'planet' ? planetLy(r.i, true) : refPos(r), e = planetLy(2, true), v, d; if (!p) return null;
    v = [p[0] - e[0], p[1] - e[1], p[2] - e[2]]; d = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / d, v[1] / d, v[2] / d];
  }
  function refName(r) {
    if (!r) return '';
    switch (r.k) {
      case 'sun': return 'Sun';
      case 'star': return starLabel(r.i);
      case 'deep': var d = D[r.i]; return d.m ? 'M ' + d.m + (d.common ? ' · ' + d.common.split(',')[0] : '') : d.label;
      case 'host': return Hh[r.i].name;
      case 'land': return L[r.i].name;
      case 'planet': return C.PLANETS[r.i].name;
      case 'mw': return 'Milky Way';
      case 'g2': return '2MRS ' + posName(G2.ra[r.i], G2.dec[r.i]);
      case 'xp': return Hh[r.i].name + ' ' + Hh[r.i].pl[r.j].l;
    }
    return '';
  }

  // ------------------------------------------------------------------ numbers into words
  function nice(x) { var a = Math.abs(x); return a >= 100 ? Math.round(x).toLocaleString('en-US') : a >= 10 ? x.toFixed(1) : a >= 1 ? x.toFixed(2) : x.toPrecision(2); }
  function fmtDist(ly) {
    if (!(ly > 0)) return '0';
    var km = ly * C.KM_PER_LY, au = ly * C.AU_PER_LY;
    if (km < 3e6) return Math.round(km).toLocaleString('en-US') + ' km';
    if (au < 0.1) return nice(km / 1e6) + ' million km';
    if (ly < 0.05) return nice(au) + ' AU';
    if (ly < 1e4) return nice(ly) + ' light-years';
    if (ly < 1e6) return Math.round(ly / 100) * 100 >= 1e6 ? '1.00 million light-years' : (Math.round(ly / 100) * 100).toLocaleString('en-US') + ' light-years';
    if (ly < 1e9) return nice(ly / 1e6) + ' million light-years';
    return nice(ly / 1e9) + ' billion light-years';
  }
  function fmtTime(yr) {
    var h = yr * 8766;
    if (h < 1 / 60) return nice(h * 3600) + ' seconds';
    if (h < 1) return nice(h * 60) + ' minutes';
    if (h < 48) return nice(h) + ' hours';
    if (yr < 1) return nice(yr * 365.25) + ' days';
    if (yr < 1e4) return nice(yr) + ' years';
    if (yr < 1e6) return Math.round(yr / 100) * 100 >= 1e6 ? '1.00 million years' : (Math.round(yr / 100) * 100).toLocaleString('en-US') + ' years';
    if (yr < 1e9) return nice(yr / 1e6) + ' million years';
    if (yr < 1e12) return nice(yr / 1e9) + ' billion years';
    return nice(yr / 1e12) + ' trillion years';
  }
  function fmtRA(ra) { var h = ra / 15, hh = Math.floor(h), m = (h - hh) * 60, mm = Math.floor(m); return hh + 'h ' + ('0' + mm).slice(-2) + 'm ' + ('0' + Math.round((m - mm) * 60) % 60).slice(-2) + 's'; }
  function fmtDec(d) { var s = d < 0 ? '−' : '+', a = Math.abs(d), dd = Math.floor(a); return s + dd + '° ' + ('0' + Math.round((a - dd) * 60) % 60).slice(-2) + '′'; }
  function dateText(days) { var d = new Date(Date.now() + days * 86400000); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtAngle(deg) { return deg >= 1 ? nice(deg) + '°' : deg * 60 >= 1 ? nice(deg * 60) + ' arcminutes' : nice(deg * 3600) + ' arcseconds'; }

  // ------------------------------------------------------------------ camera
  var cam = { p: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1], F: 1, S: 1, sky: false, map: false, fov: 50, k0: 1 }, ZERO = [0, 0, 0];
  var o = { x: 0, y: 0, k: 0, d: 0 }, hU = [0, 0, 0];   // o: result of project()
  function setupCam() {
    var panel = document.body.classList.contains('nopanel') ? 0 : PANEL * dpr;
    cx = (W - panel) / 2; if (W < 900 * dpr) cx = W / 2; cy = H / 2 - 22 * dpr;
    if (V.mode === 'space') {
      var cp = Math.cos(V.pitch), sp = Math.sin(V.pitch), cyw = Math.cos(V.yaw), syw = Math.sin(V.yaw);
      var b = C.galToEq([cp * cyw, cp * syw, sp]);
      cam.r = C.galToEq([-syw, cyw, 0]); cam.u = C.galToEq([-sp * cyw, -sp * syw, cp]); cam.f = [-b[0], -b[1], -b[2]];
      cam.p = [V.focus[0] + V.R * b[0], V.focus[1] + V.R * b[1], V.focus[2] + V.R * b[2]];
      cam.F = (H / 2) / Math.tan(25 * D2R); cam.sky = false; cam.map = false; cam.fov = 50; cam.k0 = cam.F / V.R;
    } else if (V.mode === 'map') {
      cam.S = mapFit() * V.mz; cam.sky = true; cam.map = true; cam.k0 = cam.S; cam.p = ZERO; cam.fov = clamp(H / cam.S * R2D, 0.02, 180);
    } else {
      var a = V.ra * D2R, d = V.dec * D2R;
      cam.f = C.unit(V.ra, V.dec); cam.r = [Math.sin(a), -Math.cos(a), 0]; cam.u = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)];
      cam.p = V.origin; cam.S = (H / 2) / (2 * Math.tan(V.fov * D2R / 4)); cam.sky = true; cam.map = false; cam.fov = V.fov; cam.k0 = cam.S;
    }
  }
  /** Where a point in space lands on the screen. Fills o.x, o.y, o.k (pixels per light-year there) and o.d (distance from the eye). */
  function project(p) {
    var vx = p[0] - cam.p[0], vy = p[1] - cam.p[1], vz = p[2] - cam.p[2], zc, d, kk;
    if (cam.map) {
      d = Math.sqrt(vx * vx + vy * vy + vz * vz); if (!(d > 0)) return false;
      hU[0] = vx / d; hU[1] = vy / d; hU[2] = vz / d; hammer(hU, hOut);
      o.x = cx + (hOut[0] - V.mx) * cam.S; o.y = cy - (hOut[1] - V.my) * cam.S; o.k = cam.S / d; o.d = d; return true;
    }
    if (cam.sky) {
      d = Math.sqrt(vx * vx + vy * vy + vz * vz); if (!(d > 0)) return false;
      zc = (vx * cam.f[0] + vy * cam.f[1] + vz * cam.f[2]) / d; if (zc < -0.3) return false;
      kk = cam.S * 2 / (1 + zc);
      o.x = cx + kk * (vx * cam.r[0] + vy * cam.r[1] + vz * cam.r[2]) / d; o.y = cy - kk * (vx * cam.u[0] + vy * cam.u[1] + vz * cam.u[2]) / d; o.k = kk / d; o.d = d; return true;
    }
    zc = vx * cam.f[0] + vy * cam.f[1] + vz * cam.f[2]; if (zc < V.R * 1e-5) return false;
    kk = cam.F / zc;
    o.x = cx + kk * (vx * cam.r[0] + vy * cam.r[1] + vz * cam.r[2]); o.y = cy - kk * (vx * cam.u[0] + vy * cam.u[1] + vz * cam.u[2]); o.k = kk; o.d = zc; return true;
  }
  /** A direction in the sky (unit vector) on the screen; o.k is then pixels per radian. Sky view only. */
  function projectDir(u) {
    if (cam.map) { hammer(u, hOut); o.x = cx + (hOut[0] - V.mx) * cam.S; o.y = cy - (hOut[1] - V.my) * cam.S; o.k = cam.S; o.d = 1; return true; }
    var zc = u[0] * cam.f[0] + u[1] * cam.f[1] + u[2] * cam.f[2]; if (zc < -0.3) return false;
    var kk = cam.S * 2 / (1 + zc);
    o.x = cx + kk * (u[0] * cam.r[0] + u[1] * cam.r[1] + u[2] * cam.r[2]); o.y = cy - kk * (u[0] * cam.u[0] + u[1] * cam.u[1] + u[2] * cam.u[2]); o.k = kk; o.d = 1; return true;
  }
  /** Is this place part of the scene being looked at (within `far` view-sizes of the centre)? Space view only. */
  function inScene(p, far) { var a = p[0] - V.focus[0], b = p[1] - V.focus[1], c = p[2] - V.focus[2], r = far * V.R; return a * a + b * b + c * c < r * r; }
  function fromEarth() { return V.mode === 'map' || (V.mode === 'sky' && !V.originRef); }
  function onScreen(m) { return o.x > -m && o.x < W + m && o.y > -m && o.y < H + m; }

  // ------------------------------------------------------------------ pixels
  function addPix(ix, r, g, b, a) {
    var c = buf[ix], R = (c & 255) + r * a, G = ((c >> 8) & 255) + g * a, B = ((c >> 16) & 255) + b * a;
    buf[ix] = 0xff000000 | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R);
  }
  var EXPT = new Float32Array(260); (function () { for (var i = 0; i < 260; i++) EXPT[i] = Math.exp(-i / 58); })();
  /** One star: a single pixel when faint, a small soft disc when bright. */
  function splat(x, y, r, g, b, I, rad) {
    var xi = x | 0, yi = y | 0, ix, e, c;
    if (rad < 0.9) { if (xi >= 0 && yi >= 0 && xi < W && yi < H) addPix(yi * W + xi, r, g, b, I > 1 ? 1 : I); return; }
    if (rad < 1.75) {                                   // 3 × 3 pixels with fixed weights: no per-pixel maths
      if (xi < 1 || yi < 1 || xi >= W - 1 || yi >= H - 1) return;
      if (I > 1) I = 1; e = I * 0.55 * (rad - 0.72); c = e * e / I; ix = yi * W + xi;
      addPix(ix, r, g, b, I); addPix(ix - 1, r, g, b, e); addPix(ix + 1, r, g, b, e); addPix(ix - W, r, g, b, e); addPix(ix + W, r, g, b, e);
      if (c > 0.012) { addPix(ix - W - 1, r, g, b, c); addPix(ix - W + 1, r, g, b, c); addPix(ix + W - 1, r, g, b, c); addPix(ix + W + 1, r, g, b, c); }
      return;
    }
    var k = 58 / (rad * rad * 0.55), n = Math.ceil(rad * 2.1), x0 = Math.round(x), y0 = Math.round(y), dx, dy, a, px, py, t;
    for (dy = -n; dy <= n; dy++) {
      py = y0 + dy; if (py < 0 || py >= H) continue;
      for (dx = -n; dx <= n; dx++) {
        px = x0 + dx; if (px < 0 || px >= W) continue;
        t = ((px - x) * (px - x) + (py - y) * (py - y)) * k; if (t > 258) continue;
        a = I * EXPT[t | 0]; if (a < 0.012) continue;
        addPix(py * W + px, r, g, b, a > 1 ? 1 : a);
      }
    }
  }
  // labels are collected while drawing and placed at the end, most important first, never on top of each other
  var labels = [], picks = [];
  function label(x, y, text, pri, col, off) { labels.push({ x: x, y: y, t: text, p: pri, c: col, o: off || 8 }); }
  function pickable(x, y, r, ref, pri) { picks.push({ x: x, y: y, r: r, ref: ref, p: pri || 0 }); }
  function placeLabels() {
    var done = [], i, j, l, w, hgt = 14 * dpr, x0, y0, ok, max = 110;
    var rightEdge = W - 4 - (document.body.classList.contains('nopanel') || W < 900 * dpr ? 0 : PANEL * dpr);
    labels.sort(function (a, b) { return b.p - a.p; });
    ctx.font = (12 * dpr) + 'px "Segoe UI",system-ui,sans-serif'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (i = 0; i < labels.length && done.length < max; i++) {
      l = labels[i]; w = l.t.length * 6.3 * dpr + 6; x0 = l.x + l.o * dpr; y0 = l.y - hgt / 2;
      if (x0 + w > rightEdge) x0 = l.x - l.o * dpr - w;
      if (x0 < 0 || y0 < 0 || y0 > H) continue;
      ok = true;
      for (j = 0; j < done.length; j++) if (x0 < done[j][0] + done[j][2] && x0 + w > done[j][0] && y0 < done[j][1] + hgt && y0 + hgt > done[j][1]) { ok = false; break; }
      if (!ok) continue;
      done.push([x0, y0, w]);
      ctx.strokeStyle = 'rgba(5,7,13,.85)'; ctx.lineWidth = 3 * dpr; ctx.strokeText(l.t, x0, l.y); ctx.fillStyle = l.c; ctx.fillText(l.t, x0, l.y);
    }
  }

  // ------------------------------------------------------------------ stars
  function drawStars() {
    var n = S.n, i, nv = 0, b, I, rad, x, y, zc, kk, vx, vy, vz, d2, mlim, fx = cam.f[0], fy = cam.f[1], fz = cam.f[2], rx = cam.r[0], ry = cam.r[1], rz = cam.r[2], ux = cam.u[0], uy = cam.u[1], uz = cam.u[2];
    var names = opt.names, ci3;
    if (cam.map) {
      var Sc = cam.S, mx = V.mx, my = V.my, lab, bay;
      mlim = 7.2 + opt.boost + 4 * Math.log10(60 / cam.fov); if (mlim > 14) mlim = 14; lab = mlim - 4.4; bay = mlim - 6.8;
      for (i = 0; i < n; i++) {
        if (S.mag[i] > mlim) break;
        x = cx + (S.hx[i] - mx) * Sc; if (x < -8 || x > W + 8) continue;
        y = cy - (S.hy[i] - my) * Sc; if (y < -8 || y > H + 8) continue;
        b = mlim - S.mag[i]; I = 0.34 + 0.3 * b; rad = dpr * (0.7 + (b > 2 ? (b - 2) * 0.55 : 0)); if (rad > 8 * dpr) rad = 8 * dpr;
        starAt(i, x, y, I, rad);
        S.px[i] = x; S.py[i] = y; S.vis[nv++] = i;
        if (names && S.mag[i] < lab && S.name[i]) label(x, y, S.name[i], 30 - S.mag[i], '#cfe0ff', 6 + rad / dpr);
        else if (names && S.mag[i] < bay && S.bayer[i]) label(x, y, S.bayer[i], 12 - S.mag[i], '#8fa6c9', 6 + rad / dpr);
      }
    } else if (fromEarth()) {
      mlim = 6.0 + opt.boost + 4 * Math.log10(60 / cam.fov); if (mlim > 14) mlim = 14;
      var labLim = mlim - 4.2, bayLim = mlim - 6.5;
      for (i = 0; i < n; i++) {
        if (S.mag[i] > mlim) break;
        zc = S.ux[i] * fx + S.uy[i] * fy + S.uz[i] * fz; if (zc < -0.3) continue;
        kk = cam.S * 2 / (1 + zc);
        x = cx + kk * (S.ux[i] * rx + S.uy[i] * ry + S.uz[i] * rz); if (x < -8 || x > W + 8) continue;
        y = cy - kk * (S.ux[i] * ux + S.uy[i] * uy + S.uz[i] * uz); if (y < -8 || y > H + 8) continue;
        b = mlim - S.mag[i]; I = 0.34 + 0.3 * b; rad = dpr * (0.7 + (b > 2 ? (b - 2) * 0.55 : 0)); if (rad > 8 * dpr) rad = 8 * dpr;
        starAt(i, x, y, I, rad);
        S.px[i] = x; S.py[i] = y; S.vis[nv++] = i;
        if (names && S.mag[i] < labLim && S.name[i]) label(x, y, S.name[i], 30 - S.mag[i], '#cfe0ff', 6 + rad / dpr);
        else if (names && S.mag[i] < bayLim && S.bayer[i]) label(x, y, S.bayer[i], 12 - S.mag[i], '#8fa6c9', 6 + rad / dpr);
      }
    } else {
      var px = cam.p[0], py = cam.p[1], pz = cam.p[2], sky = cam.sky, F = cam.F, Sk = cam.S, near = V.R * 1e-5, d, zl;
      var b0, lgR, floor = 0, fade = 1, nameAll = false, fX = V.focus[0], fY = V.focus[1], fZ = V.focus[2], vol2 = 9 * V.R * V.R, inVol, ex, ey, ez, nameB = sky ? 2.2 : 4.5, gro = sky ? 0.42 : 0.42 - 0.2 * clamp(Math.log10(V.R / 100), 0, 1), rmax = (sky || V.R < 300 ? 7 : 4) * dpr, volB = sky ? 2.2 : 2.2 + clamp(Math.log10(V.R / 60), 0, 1.4);
      if (sky) { b0 = 6.0 + opt.boost + 4 * Math.log10(60 / cam.fov); }
      else {
        fade = clamp((cam.k0 * 1000 / dpr - 6) / 30, 0, 1); if (fade <= 0) { S.nvis = 0; return; }
        lgR = Math.log10(V.R / 12); b0 = 6 - clamp(lgR, 0, 2) + opt.boost + 5 * Math.log10(V.R); floor = clamp(1.3 - Math.log10(V.R / 20), 0, 1) * 0.6; nameAll = V.R < 90;
      }
      for (i = 0; i < n; i++) {
        if (!(S.dist[i] > 0)) continue;
        vx = S.x[i] - px; vy = S.y[i] - py; vz = S.z[i] - pz;
        if (sky) {
          d2 = vx * vx + vy * vy + vz * vz; d = Math.sqrt(d2); zc = (vx * fx + vy * fy + vz * fz) / d; if (zc < -0.3) continue;
          kk = Sk * 2 / (1 + zc) / d;
          b = b0 - (S.abs[i] - 7.5665 + 2.5 * Math.log10(d2));             // 7.5665 = 5 + 5·log10(3.2616): magnitude from distance in light-years
        } else {
          zl = vx * fx + vy * fy + vz * fz; if (zl < near) continue;
          kk = F / zl; d2 = vx * vx + vy * vy + vz * vz;
          b = b0 - S.abs[i] - 2.5 * Math.log10(d2);
        }
        x = cx + kk * (vx * rx + vy * ry + vz * rz); if (x < -8 || x > W + 8) continue;
        y = cy - kk * (vx * ux + vy * uy + vz * uz); if (y < -8 || y > H + 8) continue;
        inVol = false; if (floor > 0) { ex = S.x[i] - fX; ey = S.y[i] - fY; ez = S.z[i] - fZ; inVol = ex * ex + ey * ey + ez * ez < vol2; }
        if (b < 0) { if (!inVol) continue; I = floor; rad = dpr * (0.6 + floor * 0.5); }
        else { I = 0.34 + 0.3 * b; rad = dpr * (0.7 + (b > 2 ? (b - 2) * gro : 0)); if (rad > rmax) rad = rmax; if (inVol) { if (I < floor) I = floor; if (rad < dpr * (0.6 + floor * 0.5)) rad = dpr * (0.6 + floor * 0.5); } }
        starAt(i, x, y, I * fade, rad);
        S.px[i] = x; S.py[i] = y; S.vis[nv++] = i;
        if (names && fade > 0.5) {
          if (S.name[i] && (b > (inVol ? volB : nameB) || (nameAll && inVol))) label(x, y, S.name[i], (inVol ? 26 : 16) + b, '#cfe0ff', 6 + rad / dpr);
          else if (nameAll && inVol && V.R < 40 && (S.gl[i] || S.bayer[i])) label(x, y, S.bayer[i] || S.gl[i], 6 + b, '#8fa6c9', 6);
        }
      }
    }
    S.nvis = nv;
  }

  // ------------------------------------------------------------------ the Milky Way's glow
  function drawMilkyWay() {
    var pxMW = cam.sky ? 1e9 : cam.k0 * 2 * RMW / dpr, n = MW.n, i, x, y, w, d2, ix, c, a, vx, vy, vz, zc, kk, d;
    if (!cam.sky && pxMW < 150) return 'sprite';
    var px = cam.p[0], py = cam.p[1], pz = cam.p[2], fx = cam.f[0], fy = cam.f[1], fz = cam.f[2], rx = cam.r[0], ry = cam.r[1], rz = cam.r[2], ux = cam.u[0], uy = cam.u[1], uz = cam.u[2];
    var pts = !cam.sky && pxMW < 9000 ? clamp(pxMW * pxMW / 1100000, 0.05, 0.9) * clamp((9000 - pxMW) / 6500, 0, 1) : 0, dmin2 = Math.max(3.6e7, cam.sky ? 0 : V.R * V.R * 4e-4), gx, gy, tx, ty, wr, wg, wb, gmax = (gw - 1), hmax = (gh - 1);
    var COL = [[185, 203, 255], [255, 110, 150], [255, 238, 214], [255, 232, 180]], WGT = [1, 1.6, 0.8, 1.5];
    gAcc.fill(0);
    for (i = 0; i < n; i++) {
      if (cam.map) { w = MW.w[i]; if (!w) continue; x = cx + (MW.hx[i] - V.mx) * cam.S; y = cy - (MW.hy[i] - V.my) * cam.S; if (x < 0 || y < 0 || x >= W || y >= H) continue; c = MW.c[i]; w *= WGT[c]; }
      else {
      vx = MW.x[i] - px; vy = MW.y[i] - py; vz = MW.z[i] - pz; d2 = vx * vx + vy * vy + vz * vz;
      if (cam.sky) { if (d2 < 9e6) continue; d = Math.sqrt(d2); zc = (vx * fx + vy * fy + vz * fz) / d; if (zc < -0.3) continue; kk = cam.S * 2 / (1 + zc) / d; }
      else { if (d2 < 9e6) continue; zc = vx * fx + vy * fy + vz * fz; if (zc < V.R * 1e-4) continue; kk = cam.F / zc; }
      x = cx + kk * (vx * rx + vy * ry + vz * rz); y = cy - kk * (vx * ux + vy * uy + vz * uz);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      c = MW.c[i]; w = WGT[c] / (d2 > dmin2 ? d2 : dmin2);
      }
      gx = x / GCELL - 0.5; gy = y / GCELL - 0.5; if (gx < 0) gx = 0; if (gy < 0) gy = 0; tx = gx | 0; ty = gy | 0; if (tx >= gmax) tx = gmax - 1; if (ty >= hmax) ty = hmax - 1; gx -= tx; gy -= ty;
      wr = w * COL[c][0]; wg = w * COL[c][1]; wb = w * COL[c][2]; ix = (ty * gw + tx) * 3;
      a = (1 - gx) * (1 - gy); gAcc[ix] += wr * a; gAcc[ix + 1] += wg * a; gAcc[ix + 2] += wb * a;
      a = gx * (1 - gy); gAcc[ix + 3] += wr * a; gAcc[ix + 4] += wg * a; gAcc[ix + 5] += wb * a;
      ix += gw * 3; a = (1 - gx) * gy; gAcc[ix] += wr * a; gAcc[ix + 1] += wg * a; gAcc[ix + 2] += wb * a;
      a = gx * gy; gAcc[ix + 3] += wr * a; gAcc[ix + 4] += wg * a; gAcc[ix + 5] += wb * a;
      if (pts > 0) { a = c === 1 ? pts * 1.2 : pts; addPix((y | 0) * W + (x | 0), COL[c][0], COL[c][1], COL[c][2], a > 1 ? 1 : a); if (pxMW > 1400) splat(x, y, COL[c][0], COL[c][1], COL[c][2], a * 0.5, dpr); }
    }
    return 'glow';
  }
  function soften(src, dst) {                         // each cell becomes the average of itself and its 8 neighbours
    var x, y, i, j, v, r, g, b, k;
    for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) {
      r = g = b = 0; k = 0;
      for (j = -1; j <= 1; j++) { if (y + j < 0 || y + j >= gh) continue; for (i = -1; i <= 1; i++) { if (x + i < 0 || x + i >= gw) continue; v = ((y + j) * gw + x + i) * 3; r += src[v]; g += src[v + 1]; b += src[v + 2]; k++; } }
      v = (y * gw + x) * 3; dst[v] = r / k; dst[v + 1] = g / k; dst[v + 2] = b / k;
    }
  }
  // Brightness is physical, not auto-adjusted: light per patch of sky. Inside the galaxy the band towards the centre is bright
  // and the rest faint; seen from far outside, the exposure is raised (as a camera would) so the whole disc shows.
  function paintGlow() {
    var n = gw * gh, i, j, k, v, d = gImg.data, tmp = paintGlow.tmp, kpx = cam.sky ? cam.S : cam.F;
    var dg = Math.sqrt(Math.pow(cam.p[0] - GC[0], 2) + Math.pow(cam.p[1] - GC[1], 2) + Math.pow(cam.p[2] - GC[2], 2)), t = clamp((dg - 30000) / 70000, 0, 1);
    var E = Math.exp(Math.log(40) + (Math.log(690) - Math.log(40)) * t) * (kpx / GCELL) * (kpx / GCELL), top = 255 * (0.42 + 0.48 * t);
    if (!tmp || tmp.length !== n * 3) tmp = paintGlow.tmp = new Float32Array(n * 3);
    soften(gAcc, tmp); if (t < 0.5) for (i = 0; i < 4; i++) { soften(tmp, gAcc); soften(gAcc, tmp); }     // inside the galaxy the glow is a wide soft band: smooth it well
    for (i = 0; i < n; i++) {
      j = i * 3; k = i * 4; v = tmp[j + 1];
      if (v <= 0) { d[k] = d[k + 1] = d[k + 2] = 0; d[k + 3] = 255; continue; }
      d[k] = top * (1 - Math.exp(-E * tmp[j])); d[k + 1] = top * (1 - Math.exp(-E * v)); d[k + 2] = top * (1 - Math.exp(-E * tmp[j + 2])); d[k + 3] = 255;
    }
    glowX.putImageData(gImg, 0, 0);
    ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(glowC, 0, 0, gw, gh, 0, 0, gw * GCELL, gh * GCELL); ctx.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------------ pictures of galaxies, nebulae and clusters
  var softDots = {}, spritesThisFrame = 0;
  function softDot(col) {
    if (softDots[col]) return softDots[col];
    var c = document.createElement('canvas'), x, g; c.width = c.height = 32; x = c.getContext('2d'); g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(' + col + ',1)'); g.addColorStop(0.4, 'rgba(' + col + ',.4)'); g.addColorStop(1, 'rgba(' + col + ',0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    return (softDots[col] = c);
  }
  /** Draw a picture with its centre at (x, y) and its long and short half-axes given as screen vectors. */
  function drawSprite(c, x, y, Ux, Uy, Vx, Vy, alpha, dark) {
    var s = UniShapes.M / (c.width / 2);
    ctx.setTransform(Ux * s, Uy * s, Vx * s, Vy * s, x - UniShapes.M * (Ux + Vx), y - UniShapes.M * (Uy + Vy));
    ctx.globalCompositeOperation = dark ? 'source-over' : 'lighter'; ctx.globalAlpha = alpha; ctx.drawImage(c, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  var tmpP = [0, 0, 0], smudges = 0;
  /** A small galaxy: a soft oval with its own flattening and angle. */
  function smudge(x, y, rp, q, pa, col, alpha) {
    var sp = Math.sin(pa), cp = Math.cos(pa), R = rp * 1.9, s = R / 16, qq = q < 0.3 ? 0.3 : q;
    ctx.setTransform(-sp * s, -cp * s, -cp * s * qq, sp * s * qq, x + (sp + cp * qq) * R, y + (cp - sp * qq) * R);
    ctx.globalAlpha = alpha; ctx.drawImage(softDot(col), 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function drawDeep() {
    var i, d, x, y, k, rp, rad, dist, p, earth = fromEarth(), sky = cam.sky, show, deepLim, pxMW = cam.k0 * 2 * RMW / dpr, col, ux, uy, vx, vy, len, a, cur = '', lim = 2.4 * dpr;
    if (sky) deepLim = 9.2 + opt.boost + 4.2 * Math.log10(60 / cam.fov);
    spritesThisFrame = 0; smudges = 0;
    for (i = 0; i < D.length; i++) {
      d = D[i]; if (!opt[d.g]) continue;
      if (d.p) { p = d.p; dist = d.dist; }
      else { if (!earth) continue; dist = 1e12; tmpP[0] = d.u[0] * dist; tmpP[1] = d.u[1] * dist; tmpP[2] = d.u[2] * dist; p = tmpP; }
      if (!project(p)) continue;
      x = o.x; y = o.y; k = o.k; rad = dist * d.maj / 2 / 60 * D2R; rp = rad * k;
      if (x < -rp - 20 || x > W + rp + 20 || y < -rp - 20 || y > H + rp + 20) continue;
      var back = !sky && !inScene(p, 40);                       // far behind the scene: keep it only if it looks big
      if (sky) show = d.vm < deepLim || rp > 7 * dpr || (d.m && cam.fov < 100) || (cam.map && d.g === 'gal');
      else if (back) show = rp > 3 * dpr;
      else if (d.g === 'gal') show = true;
      else show = pxMW > 420 || (pxMW > 70 && (d.t === 'GC' || d.m)) || rp > 3 * dpr;
      if (!show && !(sel && sel.k === 'deep' && sel.i === i)) continue;
      col = cam.map && d.g === 'gal' ? RAMP[distBin(d.dist)] : TCOL[d.t];
      if (rp < lim) {
        if (cur !== col) { cur = col; ctx.fillStyle = 'rgba(' + col + ',' + (d.g === 'gal' ? 0.8 : 0.9) + ')'; }
        a = d.g === 'gal' ? clamp(1.5 - (d.vm - 9) * 0.09, 0.9, 1.8) * dpr : 1.7 * dpr;
        if (d.t === 'DN') continue;
        if (d.g === 'gal' && rp > 0.7 * dpr && smudges < 3000) { smudges++; ctx.globalCompositeOperation = 'lighter'; smudge(x, y, Math.max(rp, 1.25 * dpr), d.q, d.pa * D2R, col, 0.95); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
        else ctx.fillRect(x - a / 2, y - a / 2, a, a);
      } else if (rp < 5.5 * dpr || spritesThisFrame > 500) {
        if (d.t !== 'DN') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85; ctx.drawImage(softDot(col), x - rp * 1.6, y - rp * 1.6, rp * 3.2, rp * 3.2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      } else {
        // screen directions of the object's long and short axis
        var px0 = p[0], py0 = p[1], pz0 = p[2]; tmpP[0] = px0 + d.ax[0] * rad; tmpP[1] = py0 + d.ax[1] * rad; tmpP[2] = pz0 + d.ax[2] * rad;
        if (!project(tmpP)) continue; ux = o.x - x; uy = o.y - y;
        if (d.shape.flat) { tmpP[0] = px0 + d.bx[0] * rad; tmpP[1] = py0 + d.bx[1] * rad; tmpP[2] = pz0 + d.bx[2] * rad; if (!project(tmpP)) continue; vx = o.x - x; vy = o.y - y; }
        else { len = Math.sqrt(ux * ux + uy * uy) || 1; ux = ux / len * rp; uy = uy / len * rp; vx = -uy * d.q; vy = ux * d.q; }
        drawSprite(UniShapes.canvas(d.shape.id), x, y, ux, uy, vx, vy, clamp((rp / dpr - 3) / 6, 0.35, 1) * d.dim, UniShapes.isDark(d.shape.id));
        spritesThisFrame++;
      }
      pickable(x, y, Math.max(rp, 5 * dpr), { k: 'deep', i: i }, 2);
      if (opt.names && (back ? rp > 16 * dpr && (d.m || d.common) : rp > (d.m || d.common ? 10 : 30) * dpr || (d.m && (sky ? cam.fov < 75 : (d.g === 'gal' ? cam.k0 * d.dist > 30 : pxMW > 500))) || (d.common && rp > 3.5 * dpr)))
        label(x, y, d.label, (d.m ? 10 : d.common ? 7 : 3) + Math.min(8, rp / dpr / 12) - d.vm / 4, LCOL[d.g], 6 + Math.min(rp / dpr * 0.7, 40));
    }
  }

  // ---- the 2MASS survey galaxies: one dot each (drawn straight into the pixels, like the stars); the few that look large get a picture
  var farSprites = [], farSmudges = [];
  function drawFarGalaxies() {
    var n = G2.n, i, nv = 0, x, y, rp, earth = fromEarth(), map = cam.map, a, c, ix, lim, Sc = cam.S, big = 5.5 * dpr;
    G2.nvis = 0; farSprites.length = 0; farSmudges.length = 0; if (!opt.gal || !n) return;
    lim = cam.sky ? 9.2 + opt.boost + 4.2 * Math.log10(60 / cam.fov) : 0;
    for (i = 0; i < n; i++) {
      if (map) { x = cx + (G2.hx[i] - V.mx) * Sc; if (x < 1 || x >= W - 1) continue; y = cy - (G2.hy[i] - V.my) * Sc; if (y < 1 || y >= H - 1) continue; rp = G2.maj[i] / 120 * D2R * Sc; }
      else if (earth) {
        if (G2.k[i] + 3 > lim) break;                    // stored brightest first
        hU[0] = G2.ux[i]; hU[1] = G2.uy[i]; hU[2] = G2.uz[i]; if (!projectDir(hU)) continue; x = o.x; y = o.y; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; rp = G2.maj[i] / 120 * D2R * o.k;
      } else {
        if (!(G2.dist[i] > 0)) continue; tmpP[0] = G2.x[i]; tmpP[1] = G2.y[i]; tmpP[2] = G2.z[i];
        if (!cam.sky && !inScene(tmpP, 40)) continue; if (!project(tmpP)) continue;
        x = o.x; y = o.y; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; rp = G2.dist[i] * G2.maj[i] / 120 * D2R * o.k;
      }
      if (rp >= big && farSprites.length < 1200) farSprites.push(i, x, y, rp);
      else if (rp >= 1.3 * dpr && farSmudges.length < 9000) farSmudges.push(i, x, y, rp);
      else {
        c = map ? RAMP_RGB[G2.bin[i]] : RAMP_RGB[0]; a = map ? 0.9 : clamp(1.3 - (G2.k[i] - 8) * 0.13, 0.5, 1); ix = (y | 0) * W + (x | 0);
        addPix(ix, c[0], c[1], c[2], a); if (dpr > 1 || (map && V.mz > 1.6) || rp > 1.2 * dpr) { addPix(ix + 1, c[0], c[1], c[2], a * 0.5); addPix(ix + W, c[0], c[1], c[2], a * 0.5); addPix(ix + W + 1, c[0], c[1], c[2], a * 0.25); }
      }
      G2.px[i] = x; G2.py[i] = y; G2.vis[nv++] = i;
    }
    G2.nvis = nv;
  }
  function drawFarSprites() {
    var k, i, x, y, rp, pa, q, sh;
    ctx.globalCompositeOperation = 'lighter';
    for (k = 0; k < farSmudges.length; k += 4) { i = farSmudges[k]; smudge(farSmudges[k + 1], farSmudges[k + 2], farSmudges[k + 3], G2.q[i], (i * 2654435761 % 628) / 100, cam.map ? RAMP[G2.bin[i]] : RAMP[0], 0.95); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (k = 0; k < farSprites.length; k += 4) {
      i = farSprites[k]; x = farSprites[k + 1]; y = farSprites[k + 2]; rp = farSprites[k + 3]; pa = (i * 2654435761 % 628) / 100; q = G2.q[i];
      if (k / 4 > 260) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(softDot(RAMP[0]), x - rp * 1.5, y - rp * 1.5, rp * 3, rp * 3); ctx.globalCompositeOperation = 'source-over'; continue; }
      sh = UniShapes.choose('G', G2.hubs[G2.hub[i]], 'g' + i);
      drawSprite(UniShapes.canvas(sh.id), x, y, Math.cos(pa) * rp, Math.sin(pa) * rp, -Math.sin(pa) * rp * q, Math.cos(pa) * rp * q, clamp((rp / dpr - 3) / 6, 0.35, 1), false);
    }
  }
  // ---- the frame of the flat map: its oval edge and the lines of galactic longitude and latitude
  function mapLB(l, b) {                              // galactic longitude (-180…180) and latitude in degrees → screen
    var lr = l * D2R, br = b * D2R, cb = Math.cos(br), z = Math.sqrt(1 + cb * Math.cos(lr / 2));
    o.x = cx + (-2 * SQ2 * cb * Math.sin(lr / 2) / z - V.mx) * cam.S; o.y = cy - (SQ2 * Math.sin(br) / z - V.my) * cam.S;
  }
  function drawMapFrame() {
    var l, b, first;
    ctx.lineWidth = dpr; ctx.strokeStyle = 'rgba(150,180,230,' + (opt.grid ? 0.26 : 0.11) + ')';
    for (l = -150; l <= 150; l += 30) { ctx.beginPath(); first = true; for (b = -90; b <= 90; b += 3) { mapLB(l, b); if (first) { ctx.moveTo(o.x, o.y); first = false; } else ctx.lineTo(o.x, o.y); } ctx.stroke(); }
    for (b = -60; b <= 60; b += 30) { ctx.beginPath(); first = true; for (l = -180; l <= 180; l += 3) { mapLB(l, b); if (first) { ctx.moveTo(o.x, o.y); first = false; } else ctx.lineTo(o.x, o.y); } ctx.stroke(); }
    ctx.strokeStyle = 'rgba(150,180,230,.5)'; ctx.lineWidth = 1.3 * dpr; ctx.beginPath(); first = true;
    for (b = -90; b <= 90; b += 2) { mapLB(180, b); if (first) { ctx.moveTo(o.x, o.y); first = false; } else ctx.lineTo(o.x, o.y); }
    for (b = 90; b >= -90; b -= 2) { mapLB(-180, b); ctx.lineTo(o.x, o.y); }
    ctx.closePath(); ctx.stroke();
    if (!opt.names) return;
    ctx.font = (10.5 * dpr) + 'px "Cascadia Mono",Consolas,monospace'; ctx.fillStyle = 'rgba(141,154,176,.75)'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    for (l = -150; l <= 150; l += 30) { if (!l) continue; mapLB(l, 0); if (onScreen(0)) ctx.fillText((l < 0 ? l + 360 : l) + '°', o.x, o.y + 9 * dpr); }
    for (b = -60; b <= 60; b += 30) { if (!b) continue; mapLB(0, b); if (onScreen(0)) ctx.fillText((b > 0 ? '+' : '−') + Math.abs(b) + '°', o.x + 16 * dpr, o.y - 8 * dpr); }
    ctx.font = (11 * dpr) + 'px "Segoe UI",system-ui,sans-serif';
    mapLB(0, 90); if (onScreen(0)) ctx.fillText('north pole of the Milky Way', o.x, o.y - 12 * dpr);
    mapLB(0, -90); if (onScreen(0)) ctx.fillText('south pole of the Milky Way', o.x, o.y + 12 * dpr);
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------------ planet systems
  function planetColor(re) { return re == null ? '#aab4c6' : re < 1.6 ? '#c9a27e' : re < 4 ? '#7fd6c8' : re < 8 ? '#6f9df5' : '#e3c9a3'; }
  function planetClass(re) { return re == null ? 'size not measured' : re < 0.8 ? 'smaller than Earth, rocky' : re < 1.6 ? 'Earth-sized, probably rocky' : re < 4 ? 'between Earth and Neptune in size' : re < 8 ? 'Neptune-sized' : 'gas giant like Jupiter'; }
  function ring(c, e1, e2, rLy, n) {             // a circle in space → list of screen points (or null if it leaves the view)
    var pts = [], i, a, ca, sa;
    for (i = 0; i <= n; i++) { a = TAU * i / n; ca = Math.cos(a) * rLy; sa = Math.sin(a) * rLy; tmpP[0] = c[0] + e1[0] * ca + e2[0] * sa; tmpP[1] = c[1] + e1[1] * ca + e2[1] * sa; tmpP[2] = c[2] + e1[2] * ca + e2[2] * sa; if (!project(tmpP)) return null; pts.push(o.x, o.y); }
    return pts;
  }
  function path(pts) { var i; ctx.beginPath(); for (i = 0; i < pts.length; i += 2) { if (i) ctx.lineTo(pts[i], pts[i + 1]); else ctx.moveTo(pts[i], pts[i + 1]); } }
  function starDisc(x, y, col, r) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(softDot(col), x - r * 3, y - r * 3, r * 6, r * 6); ctx.drawImage(softDot('255,255,255'), x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; }
  var ECL1 = C.eclToEq([1, 0, 0]), ECL2 = C.eclToEq([0, 1, 0]);
  function drawSolarSystem() {
    if (!project([0, 0, 0])) return false;
    var x0 = o.x, y0 = o.y, kAU = o.k * AU_LY, i, p, pts, pos, any = false, jd = JD0 + simT;
    if (kAU * 30 < 10 * dpr) return false;                 // Neptune's orbit under 10 pixels: too small to draw
    ctx.lineWidth = dpr;
    [[30, 50, 'Kuiper belt'], [2000, 100000, 'Oort cloud (approximate)']].forEach(function (z, zi) {
      var a = ring([0, 0, 0], ECL1, ECL2, z[0] * AU_LY, 72), b = ring([0, 0, 0], ECL1, ECL2, z[1] * AU_LY, 72);
      if (a && b && kAU * z[1] > 30 * dpr && kAU * z[0] < W * 3) { path(a); ctx.closePath(); var j; for (j = 0; j < b.length; j += 2) { if (j) ctx.lineTo(b[j], b[j + 1]); else ctx.moveTo(b[j], b[j + 1]); } ctx.closePath(); ctx.fillStyle = zi ? 'rgba(150,180,230,.05)' : 'rgba(150,180,230,.08)'; ctx.fill('evenodd'); label(b[0], b[1], z[2], 4, '#8d9ab0', 6); }
    });
    pts = ring([0, 0, 0], ECL1, ECL2, 120 * AU_LY, 72);
    if (pts && kAU * 120 > 40 * dpr && kAU * 120 < W * 2) { ctx.setLineDash([4 * dpr, 5 * dpr]); ctx.strokeStyle = 'rgba(150,180,230,.35)'; path(pts); ctx.stroke(); ctx.setLineDash([]); label(pts[36], pts[37], 'Edge of the Sun\'s bubble (heliopause, ~120 AU)', 4, '#8d9ab0', 6); }
    for (i = 0; i < C.PLANETS.length; i++) {
      p = C.PLANETS[i]; if (kAU * p.el[0] < 5 * dpr) continue;
      pts = []; C.planetOrbit(p, jd, 96).forEach(function (q) { if (project([q[0] * AU_LY, q[1] * AU_LY, q[2] * AU_LY])) pts.push(o.x, o.y); });
      ctx.strokeStyle = 'rgba(150,180,230,.32)'; path(pts); ctx.stroke();
      pos = planetLy(i); if (!project(pos)) continue;
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(o.x, o.y, clamp(2.2 + Math.log10(p.rKm / 2400) * 2.2, 2.5, 6.5) * dpr, 0, TAU); ctx.fill();
      label(o.x, o.y, p.name, 40, '#e6ecf7', 8); pickable(o.x, o.y, 9 * dpr, { k: 'planet', i: i }, 6); any = true;
    }
    starDisc(x0, y0, '255,216,102', clamp(kAU * 0.00465, 5 * dpr, 60 * dpr));
    return any;
  }
  function drawSystem(h) {
    if (!h.p || !h.aMax || !project(h.p)) return false;
    var x0 = o.x, y0 = o.y, kAU = o.k * AU_LY, i, j, p, pts, q, a, cw, sw, e, xo, yo, any = false;
    if (kAU * h.aMax < 7 * dpr) return false;
    ctx.lineWidth = dpr;
    if (h.lum) {                                   // the zone where a planet could keep liquid water (Kopparapu 2013, simple brightness scaling)
      var ri = 0.99 * Math.sqrt(h.lum) * AU_LY, ro = 1.70 * Math.sqrt(h.lum) * AU_LY, A = ring(h.p, h.u, h.e2, ri, 72), B = ring(h.p, h.u, h.e2, ro, 72);
      if (A && B && kAU * 1.7 * Math.sqrt(h.lum) > 8 * dpr) { path(A); ctx.closePath(); for (j = 0; j < B.length; j += 2) { if (j) ctx.lineTo(B[j], B[j + 1]); else ctx.moveTo(B[j], B[j + 1]); } ctx.closePath(); ctx.fillStyle = 'rgba(126,226,168,.10)'; ctx.fill('evenodd'); label(B[18], B[19], 'zone where water could be liquid', 5, '#7ee2a8', 6); }
    }
    for (i = 0; i < h.pl.length; i++) {
      p = h.pl[i]; if (!p.a) continue;
      pts = []; e = p.ecc; cw = Math.cos(p.w); sw = Math.sin(p.w);
      for (j = 0; j <= 96; j++) {
        a = TAU * j / 96; xo = p.a * (Math.cos(a) - e) * AU_LY; yo = p.a * Math.sqrt(1 - e * e) * Math.sin(a) * AU_LY;
        tmpP[0] = h.p[0] + h.u[0] * (xo * cw - yo * sw) + h.e2[0] * (xo * sw + yo * cw); tmpP[1] = h.p[1] + h.u[1] * (xo * cw - yo * sw) + h.e2[1] * (xo * sw + yo * cw); tmpP[2] = h.p[2] + h.u[2] * (xo * cw - yo * sw) + h.e2[2] * (xo * sw + yo * cw);
        if (project(tmpP)) pts.push(o.x, o.y);
      }
      ctx.strokeStyle = 'rgba(150,180,230,.32)'; path(pts); ctx.stroke();
      q = xpLocal(h, p, xpT); tmpP[0] = h.p[0] + q[0]; tmpP[1] = h.p[1] + q[1]; tmpP[2] = h.p[2] + q[2]; if (!project(tmpP)) continue;
      ctx.fillStyle = planetColor(p.re); ctx.beginPath(); ctx.arc(o.x, o.y, clamp(2.4 + Math.log10((p.re || 2) / 0.4) * 2.4, 2.5, 7) * dpr, 0, TAU); ctx.fill();
      label(o.x, o.y, h.name + ' ' + p.l, 40, '#e6ecf7', 8); pickable(o.x, o.y, 9 * dpr, { k: 'xp', i: h.i, j: i }, 6); any = true;
    }
    var rgb = h.teff ? C.starRGB(clamp((7090 / h.teff - 0.71) * 1.0, -0.3, 2)) : [255, 235, 200];      // rough colour from the star's temperature
    starDisc(x0, y0, rgb.join(','), 7 * dpr);
    return any;
  }
  function drawHosts() {
    var i, h, n = 0, crowd = !cam.sky && cam.k0 * 1000 / dpr < 60, r = 3.2 * dpr, earth = fromEarth(), lim = cam.sky ? 6.8 + opt.boost + 4.5 * Math.log10(60 / cam.fov) : 99, small = !cam.sky && V.R > 260;
    if (crowd) return;
    ctx.strokeStyle = 'rgba(126,226,200,.85)'; ctx.fillStyle = 'rgba(126,226,200,.8)'; ctx.lineWidth = 1.2 * dpr;
    for (i = 0; i < Hh.length; i++) {
      h = Hh[i];
      if (h.p) { if (!cam.sky && !inScene(h.p, 2.5)) continue; if (!project(h.p)) continue; } else { if (!earth || !projectDir(h.u)) continue; }
      if (!onScreen(10)) continue;
      if (cam.sky && (h.vmag == null ? 14 : h.vmag) > lim && !(sel && (sel.k === 'host' || sel.k === 'xp') && sel.i === i)) continue;
      if (++n > 2500) break;
      if (small) ctx.fillRect(o.x - dpr, o.y - dpr, 2 * dpr, 2 * dpr); else { ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.stroke(); }
      pickable(o.x, o.y, 7 * dpr, { k: 'host', i: i }, 4);
      if (opt.names && (cam.sky ? cam.fov < 25 : V.R < 60 && inScene(h.p, 1.6))) label(o.x, o.y, h.name, 5 + h.pl.length - (h.vmag || 12) / 6, '#8ee6d2', 7);
    }
  }

  // ------------------------------------------------------------------ landmarks, grid, lines
  var HORIZON = C.horizonGly() * 1e9;
  function drawLandmarks() {
    var i, l, rp, show, pxMW = cam.k0 * 2 * RMW / dpr, col = '#b9a8ff';
    ctx.lineWidth = 1.2 * dpr;
    for (i = 0; i < L.length; i++) {
      l = L[i];
      if (!cam.sky && !inScene(l.p, 12) && !(sel && sel.k === 'land' && sel.i === i)) continue;
      if (!project(l.p) || !onScreen(60)) continue;
      rp = l.size / 2 * o.k;
      if (cam.sky) show = l.au ? cam.fov < 200 : (l.dist < 1e6 ? cam.fov < 90 : true);
      else show = l.au ? o.k * l.dist > 14 * dpr : l.dist < 2e5 ? (pxMW > 380 || o.k * l.dist > 20 * dpr && pxMW > 100) : o.k * l.dist > 16 * dpr;
      if (!show && !(sel && sel.k === 'land' && sel.i === i)) continue;
      ctx.strokeStyle = 'rgba(185,168,255,.75)';
      if (l.size && rp > 7 * dpr && rp < H * 0.45 && !(cam.map && rp > 60 * dpr)) { if (l.kind === 'void') ctx.setLineDash([3 * dpr, 5 * dpr]); else ctx.setLineDash([8 * dpr, 4 * dpr]); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(o.x, o.y, rp, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
      ctx.beginPath(); ctx.moveTo(o.x, o.y - 4 * dpr); ctx.lineTo(o.x + 4 * dpr, o.y); ctx.lineTo(o.x, o.y + 4 * dpr); ctx.lineTo(o.x - 4 * dpr, o.y); ctx.closePath(); ctx.stroke();
      pickable(o.x, o.y, 8 * dpr, { k: 'land', i: i }, 3);
      if (opt.names) label(o.x, o.y, l.name, 9 + (l.size ? 2 : 0) + (l.z > 5 ? 3 : 0), col, 8);
    }
    if (!cam.sky && project([0, 0, 0])) {                 // the edge of what light has had time to show us
      var d = Math.sqrt(cam.p[0] * cam.p[0] + cam.p[1] * cam.p[1] + cam.p[2] * cam.p[2]), r;
      if (d > HORIZON * 1.02) {
        r = cam.F * HORIZON / Math.sqrt(d * d - HORIZON * HORIZON);
        if (r > 30 * dpr && r < W * 4) { ctx.strokeStyle = 'rgba(255,180,84,.7)'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.stroke(); if (opt.names) label(o.x + r * 0.71, o.y - r * 0.71, 'Edge of the observable universe · 46 billion light-years', 50, '#ffb454', 6); }
      }
      if (opt.names && cam.k0 * 2.5e6 > 90 * dpr && cam.k0 * 2.5e6 < 2500 * dpr && project([D_M31[0] / 2, D_M31[1] / 2, D_M31[2] / 2])) label(o.x, o.y, 'Local Group', 8, col, 0);
    }
  }
  var D_M31 = [0, 0, 0];
  function drawSun() {
    if (cam.sky && !V.originRef) return;
    if (!project([0, 0, 0]) || !onScreen(20)) return;
    var far = cam.sky || cam.k0 * AU_LY * 30 < 10 * dpr;
    if (far) {
      var pxMW = cam.k0 * 2 * RMW / dpr;
      if (!cam.sky && cam.k0 * 2.5e6 < 40 * dpr) return;                           // from far outside, the Milky Way's own marker is enough
      starDisc(o.x, o.y, '255,216,102', 3.2 * dpr);
      if (opt.names) label(o.x, o.y, !cam.sky && pxMW < 6000 ? 'Sun · you are here' : 'Sun', 60, '#ffd866', 8);
      pickable(o.x, o.y, 9 * dpr, { k: 'sun' }, 7);
    } else pickable(o.x, o.y, 10 * dpr, { k: 'sun' }, 5);
  }
  function drawMWSprite() {
    if (!project(GC)) return;
    var x = o.x, y = o.y, rp = RMW * o.k, ux, uy, vx, vy;
    if (rp < 1.2 * dpr) { ctx.fillStyle = 'rgba(255,236,205,.95)'; ctx.fillRect(x - dpr, y - dpr, 2 * dpr, 2 * dpr); }
    else {
      if (!project([GC[0] + MWU[0], GC[1] + MWU[1], GC[2] + MWU[2]])) return; ux = o.x - x; uy = o.y - y;
      if (!project([GC[0] + MWV[0], GC[1] + MWV[1], GC[2] + MWV[2]])) return; vx = o.x - x; vy = o.y - y;
      drawSprite(mwSprite, x, y, ux, uy, vx, vy, 1, false);
    }
    pickable(x, y, Math.max(rp, 7 * dpr), { k: 'mw' }, 3);
    if (opt.names) label(x, y, 'Milky Way · you are here', 70, '#ffd866', 6 + Math.min(40, rp / dpr * 0.6));
  }
  function drawSkyBodies() {                              // Sun and planets as seen from Earth today
    var e = planetLy(2, true), i, p, v, d;
    v = [-e[0], -e[1], -e[2]]; d = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    if (projectDir([v[0] / d, v[1] / d, v[2] / d]) && onScreen(30)) { starDisc(o.x, o.y, '255,216,102', Math.max(5 * dpr, o.k * 0.00465)); label(o.x, o.y, 'Sun', 60, '#ffd866', 10); pickable(o.x, o.y, 10 * dpr, { k: 'sun' }, 6); }
    for (i = 0; i < C.PLANETS.length; i++) {
      if (i === 2) continue; p = planetLy(i, true); v = [p[0] - e[0], p[1] - e[1], p[2] - e[2]]; d = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
      if (!projectDir([v[0] / d, v[1] / d, v[2] / d]) || !onScreen(20)) continue;
      ctx.fillStyle = C.PLANETS[i].col; ctx.beginPath(); ctx.arc(o.x, o.y, 3.2 * dpr, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = dpr; ctx.stroke();
      label(o.x, o.y, C.PLANETS[i].name, 45, '#e6ecf7', 8); pickable(o.x, o.y, 9 * dpr, { k: 'planet', i: i }, 6);
    }
  }
  function drawGrid() {
    var step = V.fov > 90 ? 30 : V.fov > 40 ? 15 : V.fov > 12 ? 5 : V.fov > 4 ? 2 : V.fov > 1 ? 0.5 : 0.1, a, d, first, n;
    var d0 = Math.max(-90 + step, Math.floor((V.dec - V.fov) / step) * step), d1 = Math.min(90 - step, Math.ceil((V.dec + V.fov) / step) * step);
    ctx.strokeStyle = 'rgba(108,182,255,.16)'; ctx.lineWidth = dpr; ctx.font = (10.5 * dpr) + 'px "Cascadia Mono",Consolas,monospace'; ctx.fillStyle = 'rgba(108,182,255,.6)'; ctx.textBaseline = 'middle';
    var wide = V.fov > 60 || Math.abs(V.dec) + V.fov > 85, a0 = wide ? 0 : Math.floor((V.ra - V.fov / Math.cos(V.dec * D2R)) / step) * step, a1 = wide ? 360 : a0 + Math.ceil(2 * V.fov / Math.cos(V.dec * D2R) / step) * step + step, rs = wide ? Math.max(step, 15) : step;
    for (d = d0; d <= d1 + 1e-9; d += step) {
      ctx.beginPath(); first = true; n = 0;
      for (a = a0; a <= a1 + 1e-9; a += Math.max(rs / 8, 0.02)) { if (projectDir(C.unit(a, d))) { if (first) { ctx.moveTo(o.x, o.y); first = false; } else ctx.lineTo(o.x, o.y); n++; } else first = true; }
      ctx.stroke();
      if (projectDir(C.unit(V.ra, d)) && onScreen(0)) ctx.fillText((d > 0 ? '+' : '') + (Math.round(d * 10) / 10) + '°', o.x + 4 * dpr, o.y - 7 * dpr);
    }
    for (a = a0; a < a1 - 1e-9; a += rs) {
      ctx.beginPath(); first = true;
      for (d = Math.max(-90, d0 - step); d <= Math.min(90, d1 + step) + 1e-9; d += step / 8) { if (projectDir(C.unit(a, d))) { if (first) { ctx.moveTo(o.x, o.y); first = false; } else ctx.lineTo(o.x, o.y); } else first = true; }
      ctx.stroke();
      if (projectDir(C.unit(a, clamp(V.dec, -80, 80))) && onScreen(0)) { var hr = ((a % 360) + 360) % 360 / 15; ctx.fillText(step >= 15 ? Math.round(hr) + 'h' : Math.floor(hr) + 'h' + ('0' + Math.round((hr % 1) * 60)).slice(-2), o.x + 4 * dpr, o.y + 8 * dpr); }
    }
  }
  function drawLine(a, b, live) {
    var pa = refPos(a), pb = refPos(b), xa, ya, xb, yb, earth = fromEarth(), ok;
    if (earth) { var da = refDir(a), db = refDir(b); if (!da || !db) return; ok = projectDir(da); xa = o.x; ya = o.y; ok = ok && projectDir(db); xb = o.x; yb = o.y; }
    else { if (!pa || !pb) return; ok = project(pa); xa = o.x; ya = o.y; ok = ok && project(pb); xb = o.x; yb = o.y; }
    if (!ok) return;
    ctx.strokeStyle = live ? '#6cb6ff' : 'rgba(126,226,168,.9)'; ctx.lineWidth = 1.6 * dpr; ctx.setLineDash([7 * dpr, 4 * dpr]); ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ctx.strokeStyle; [[xa, ya], [xb, yb]].forEach(function (q) { ctx.beginPath(); ctx.arc(q[0], q[1], 3 * dpr, 0, TAU); ctx.fill(); });
    var m = measure(a, b); label((xa + xb) / 2, (ya + yb) / 2, m.ly != null ? fmtDist(m.ly) : fmtAngle(m.angle), 90, live ? '#9fd0ff' : '#7ee2a8', 8);
  }
  function drawMarker(ref, col, grow) {
    var p = refPos(ref), ok, r = 11 * dpr, d, byDir = fromEarth();
    if (ref.k === 'mw') p = GC;
    if (byDir) { d = refDir(ref); ok = d && projectDir(d); } else ok = p && project(p);
    if (!ok) return;
    if (ref.k === 'deep') { d = D[ref.i]; r = Math.max(r, d.maj / 120 * D2R * (byDir ? 1 : d.dist) * o.k * 1.15); }
    if (ref.k === 'mw' && !byDir) r = Math.max(r, RMW * o.k * 1.1);
    if (ref.k === 'g2') r = Math.max(r, G2.maj[ref.i] / 120 * D2R * (byDir ? 1 : G2.dist[ref.i]) * o.k * 1.15);
    if (r > Math.max(W, H)) return;
    ctx.strokeStyle = col; ctx.lineWidth = 1.5 * dpr; var g = r + (grow || 0) * dpr, a;
    for (a = 0; a < 4; a++) { ctx.beginPath(); ctx.arc(o.x, o.y, g, a * Math.PI / 2 + 0.35, a * Math.PI / 2 + Math.PI / 2 - 0.35); ctx.stroke(); }
  }

  // ------------------------------------------------------------------ one frame
  function render() {
    dirty = false; setupCam();
    buf.fill(BG); labels.length = 0; picks.length = 0; bright.length = 0;
    var mw = opt.mw ? drawMilkyWay() : (cam.sky || cam.k0 * 2 * RMW / dpr >= 150 ? '' : 'sprite');
    if (opt.stars) drawStars(); else S.nvis = 0;
    drawFarGalaxies();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.putImageData(img, 0, 0);
    if (mw === 'glow') paintGlow();
    drawBrightStars();
    if (cam.map) drawMapFrame(); else if (cam.sky && opt.grid) drawGrid();
    if (mw === 'sprite') drawMWSprite();
    drawDeep(); drawFarSprites();
    if (opt.land) drawLandmarks();
    sunShown = xpShown = false;
    if (!cam.sky) {
      if (drawSolarSystem()) sunShown = true;
      var hr = V.focusRef && (V.focusRef.k === 'host' || V.focusRef.k === 'xp') ? Hh[V.focusRef.i] : sel && (sel.k === 'host' || sel.k === 'xp') ? Hh[sel.i] : null;
      if (hr && drawSystem(hr)) xpShown = true;
    } else if (!V.originRef) drawSkyBodies();
    if (opt.planets) drawHosts();
    drawSun();
    if (!cam.sky && opt.names && opt.mw) { var pm = cam.k0 * 2 * RMW / dpr; if (pm > 320 && pm < 7000) mwLabels.forEach(function (m) { if (project(m[1]) && onScreen(0)) label(o.x, o.y, m[0], 6, '#9aa7bd', 0); }); }
    if (fromEarth() && opt.cons && cam.fov > 22 && cam.fov < 125) { ctx.font = (11 * dpr) + 'px "Segoe UI",system-ui,sans-serif'; ctx.fillStyle = 'rgba(141,154,176,.55)'; ctx.textAlign = 'center'; S.conPos.forEach(function (c) { if (projectDir(c.u) && onScreen(0)) ctx.fillText(c.name.toUpperCase().split('').join(' '), o.x, o.y); }); ctx.textAlign = 'left'; }
    kept.forEach(function (m) { drawLine(m.a, m.b, false); });
    if (mA && mB) drawLine(mA, mB, true);
    if (hover && !refEq(hover, sel)) drawMarker(hover, 'rgba(255,255,255,.55)', 0);
    if (sel) drawMarker(sel, '#6cb6ff', 3);
    placeLabels();
    updateReadout();
  }
  function tick(t) {
    var dt = lastTick ? Math.min(0.1, (t - lastTick) / 1000) : 0; lastTick = t;
    if (fly) stepFly(t);
    if (sunShown && sunSpeed) { simT += dt * sunSpeed; dirty = true; }
    if (xpShown && xpSpeed) { xpT += dt * xpSpeed; dirty = true; }
    if (dirty) render();
    requestAnimationFrame(tick);
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(2, Math.round(cv.clientWidth * dpr)); H = Math.max(2, Math.round(cv.clientHeight * dpr));
    cv.width = W; cv.height = H; img = ctx.createImageData(W, H); buf = new Uint32Array(img.data.buffer);
    gw = Math.ceil(W / GCELL); gh = Math.ceil(H / GCELL); glowC.width = gw; glowC.height = gh; gAcc = new Float32Array(gw * gh * 3); gImg = glowX.createImageData(gw, gh);
    dirty = true;
  }

  // ------------------------------------------------------------------ moving the view
  var LADDER = [
    { name: 'Solar System', R: 95 * AU_LY, focus: function () { return [0, 0, 0]; }, ref: { k: 'sun' }, pitch: 0.95 },
    { name: 'Near stars', R: 26, focus: function () { return [0, 0, 0]; }, pitch: 0.5 },
    { name: 'Star field', R: 1700, focus: function () { return [0, 0, 0]; }, pitch: 0.45 },
    { name: 'Milky Way', R: 165000, focus: function () { return GC; }, pitch: 0.82 },
    { name: 'Local Group', R: 5.5e6, focus: function () { return [D_M31[0] / 2, D_M31[1] / 2, D_M31[2] / 2]; }, pitch: 0.6 },
    { name: 'Clusters', R: 3.3e8, focus: function () { return [0, 0, 0]; }, pitch: 0.5 },
    { name: 'Cosmic web', R: 1.5e9, focus: function () { return [0, 0, 0]; }, pitch: 0.35 },
    { name: 'Universe', R: 1.45e11, focus: function () { return [0, 0, 0]; }, pitch: 0.5 }
  ];
  function ease(s) { return s * s * (3 - 2 * s); }
  function flyTo(tg) {                                // tg: { focus, R, pitch?, ref? } in space; { dir, fov } in sky
    fly = { t0: performance.now(), dur: tg.flat ? 650 : 1500, tg: tg };
    if (V.mode === 'map') { fly.m0 = [V.mx, V.my]; fly.z0 = Math.log(V.mz); fly.z1 = Math.log(tg.mz); }
    else if (V.mode === 'space') {
      var d = Math.sqrt(Math.pow(tg.focus[0] - V.focus[0], 2) + Math.pow(tg.focus[1] - V.focus[1], 2) + Math.pow(tg.focus[2] - V.focus[2], 2));
      fly.f0 = V.focus.slice(); fly.l0 = Math.log(V.R); fly.l1 = Math.log(tg.R); fly.lm = tg.flat ? Math.max(fly.l0, fly.l1) : Math.log(Math.max(V.R, tg.R, d * 1.1)); fly.p0 = V.pitch;
      if (!tg.flat) fly.dur = 1200 + 260 * Math.min(8, Math.abs(fly.l1 - fly.l0) / 2.3 + (fly.lm - Math.max(fly.l0, fly.l1)) / 2.3);
      V.focusRef = tg.ref || null;
    } else { fly.u0 = C.unit(V.ra, V.dec); fly.v0 = Math.log(V.fov); fly.v1 = Math.log(tg.fov); }
  }
  function stepFly(t) {
    var s = clamp((t - fly.t0) / fly.dur, 0, 1), e = ease(s), tg = fly.tg, i;
    if (V.mode === 'map') { V.mx = fly.m0[0] + (tg.mx - fly.m0[0]) * e; V.my = fly.m0[1] + (tg.my - fly.m0[1]) * e; V.mz = Math.exp(fly.z0 + (fly.z1 - fly.z0) * e); }
    else if (V.mode === 'space') {
      var em = ease(clamp((s - 0.15) / 0.7, 0, 1));
      for (i = 0; i < 3; i++) V.focus[i] = fly.f0[i] + (tg.focus[i] - fly.f0[i]) * em;
      V.R = Math.exp((1 - e) * (1 - e) * fly.l0 + 2 * e * (1 - e) * fly.lm + e * e * fly.l1);
      if (tg.pitch != null) V.pitch = fly.p0 + (tg.pitch - fly.p0) * e;
    } else {
      var u = [fly.u0[0] + (tg.dir[0] - fly.u0[0]) * e, fly.u0[1] + (tg.dir[1] - fly.u0[1]) * e, fly.u0[2] + (tg.dir[2] - fly.u0[2]) * e], rd = C.radec(u);
      V.ra = rd[0]; V.dec = rd[1]; V.fov = Math.exp(fly.v0 + (fly.v1 - fly.v0) * e);
    }
    dirty = true; if (s >= 1) fly = null;
  }
  function goLadder(i) {
    var l = LADDER[i]; if (V.mode !== 'space') setMode('space', true);
    flyTo({ focus: l.focus(), R: l.R, pitch: l.pitch, ref: l.ref });
  }
  function fitR(ref) {
    switch (ref.k) {
      case 'sun': return 95 * AU_LY;
      case 'planet': return Math.max(3, C.PLANETS[ref.i].el[0] * 3.2) * AU_LY;
      case 'host': case 'xp': return Math.max(Hh[ref.i].aMax * 3.4, 0.02) * AU_LY;
      case 'star': return starHost[ref.i] != null ? fitR({ k: 'host', i: starHost[ref.i] }) : Math.max(6, S.dist[ref.i] * 0.35);
      case 'deep': var d = D[ref.i]; return Math.max(d.dist * d.maj / 120 * D2R * 5.5, d.g === 'gal' ? 30000 : 4);
      case 'land': var l = L[ref.i]; return l.au ? l.dist * 2.6 : l.size ? l.size * 2.2 : Math.max(l.dist * 0.5, 40);
      case 'mw': return 165000;
      case 'g2': return Math.max(G2.dist[ref.i] * G2.maj[ref.i] / 120 * D2R * 5.5, 30000);
    }
    return 100;
  }
  function lookDir(ref) {                             // where to look to see it, from wherever the eye is
    var p = ref.k === 'mw' ? GC : refPos(ref), v, l;
    if (V.mode === 'sky' && V.originRef) { if (!p) return null; v = [p[0] - V.origin[0], p[1] - V.origin[1], p[2] - V.origin[2]]; l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
    return refDir(ref);
  }
  function focusRefOf(ref) { return ref.k === 'star' && starHost[ref.i] != null ? { k: 'host', i: starHost[ref.i] } : ref.k === 'planet' ? { k: 'sun' } : ref; }
  function goTo(ref) {
    var p = ref.k === 'mw' ? GC : refPos(ref), d, fov;
    if (V.mode === 'space' && !p) { setMode('sky', true); toast('This object has no measured distance, so it is shown in the sky view.'); }
    if (V.mode === 'space') { flyTo({ focus: ref.k === 'planet' ? [0, 0, 0] : ref.k === 'xp' ? Hh[ref.i].p.slice() : p.slice(), R: fitR(ref), ref: focusRefOf(ref) }); return; }
    d = lookDir(ref); if (!d) return;
    fov = ref.k === 'deep' ? clamp(D[ref.i].maj / 60 * 5, 0.25, 40) : ref.k === 'g2' ? clamp(G2.maj[ref.i] / 60 * 6, 0.2, 40) : ref.k === 'land' || ref.k === 'mw' ? 25 : 18;
    if (V.mode === 'map') { hammer(d, hOut); flyTo({ mx: hOut[0], my: hOut[1], mz: clamp(H / (Math.min(fov, 60) * D2R) / mapFit(), 1, 8000) }); }
    else flyTo({ dir: d, fov: fov });
  }
  /** A single click: bring the thing to the middle of the screen. The zoom stays, unless the thing is far behind the scene. */
  function centreOn(ref) {
    if (ref.k === 'planet' || ref.k === 'xp') return;
    var p = ref.k === 'mw' ? GC : refPos(ref), d;
    if (V.mode === 'space') { if (!p) return; if (!inScene(p, 40)) { goTo(ref); return; } flyTo({ focus: p.slice(), R: V.R, ref: focusRefOf(ref), flat: true }); return; }
    d = lookDir(ref); if (!d) return;
    if (V.mode === 'map') { hammer(d, hOut); flyTo({ mx: hOut[0], my: hOut[1], mz: V.mz, flat: true }); }
    else flyTo({ dir: d, fov: V.fov, flat: true });
  }
  function setMode(m, quiet, originRef) {
    var p, e, rd;
    if (m === 'map') {
      if (V.mode === 'sky' && !V.originRef && !quiet) { hammer(C.unit(V.ra, V.dec), hOut); V.mx = hOut[0]; V.my = hOut[1]; V.mz = clamp(H / (V.fov * D2R) / mapFit(), 1, 8000); }
      V.origin = [0, 0, 0]; V.originRef = null;
    }
    if (m === 'sky' && V.mode === 'map' && !originRef && !quiet && V.mz > 1.3 && (e = unhammer(V.mx, V.my))) { rd = C.radec(e); V.ra = rd[0]; V.dec = rd[1]; V.fov = clamp(H / (mapFit() * V.mz) * R2D, 0.03, 150); }
    if (m === 'sky') {
      if (originRef && (p = refPos(originRef))) { V.origin = p.slice(); V.originRef = originRef; var d = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]); if (d > 0) { var rd = C.radec([-p[0], -p[1], -p[2]]); V.ra = rd[0]; V.dec = rd[1]; } V.fov = 80; }
      else {
        V.origin = [0, 0, 0]; V.originRef = null;
        if (V.mode === 'space' && !quiet) { var f = V.focus, l = Math.sqrt(f[0] * f[0] + f[1] * f[1] + f[2] * f[2]); if (l > 1e-3) { var q = C.radec(f); V.ra = q[0]; V.dec = q[1]; } }
      }
    }
    V.mode = m; fly = null; dirty = true;
    $('mSpace').classList.toggle('on', m === 'space'); $('mSky').classList.toggle('on', m === 'sky'); $('mMap').classList.toggle('on', m === 'map');
    $('ladder').style.display = m === 'space' ? '' : 'none'; $('skyBox').style.display = m === 'space' ? 'none' : '';
    $('btnHome').style.display = V.originRef ? '' : 'none'; $('btnWhole').style.display = m === 'map' ? '' : 'none'; $('mapLegend').style.display = m === 'map' ? '' : 'none';
    $('skyFrom').textContent = m === 'map' ? 'The whole sky on one flat map' : V.originRef ? 'Sky seen from ' + refName(V.originRef) : 'Sky seen from Earth';
  }
  function zoom(f, mx, my) {
    fly = null;
    if (V.mode === 'map') {                              // zoom about the mouse, like a web map
      var S0 = mapFit() * V.mz, S1, ax, ay; if (mx == null) { mx = cx; my = cy; }
      ax = V.mx + (mx - cx) / S0; ay = V.my - (my - cy) / S0; V.mz = clamp(V.mz / f, 0.8, 8000); S1 = mapFit() * V.mz;
      V.mx = clamp(ax - (mx - cx) / S1, -2.95, 2.95); V.my = clamp(ay + (my - cy) / S1, -1.5, 1.5);
    }
    else if (V.mode === 'space') V.R = clamp(V.R * f, 2e-7, 4e11);
    else V.fov = clamp(V.fov * f, 0.03, 150);
    dirty = true;
  }
  function updateReadout() {
    var t, i, best = 0, bd = 1e9, d;
    if (V.mode === 'space') {
      t = 'Screen is about ' + fmtDist(2 * V.R * Math.tan(25 * D2R) * (W - (document.body.classList.contains('nopanel') ? 0 : PANEL * dpr)) / H) + ' wide' + (sunShown ? '  ·  planets shown for ' + (simT ? dateText(simT) : 'today, ' + dateText(0)) : '');
      for (i = 0; i < LADDER.length; i++) { d = Math.abs(Math.log(V.R / LADDER[i].R)); if (d < bd) { bd = d; best = i; } }
      [].forEach.call($('ladder').children, function (b, k) { b.classList.toggle('on', k === best && bd < 1.2); });
    } else if (V.mode === 'map') t = 'Whole-sky map  ·  ' + (V.mz < 1.15 ? 'all 360° of sky' : 'view is ' + fmtAngle(Math.min(360, W / cam.S * R2D)) + ' wide') + '  ·  planets shown for today, ' + dateText(0);
    else t = 'View is ' + fmtAngle(V.fov * (W / H)) + ' wide' + (V.originRef ? '' : '  ·  planets shown for today, ' + dateText(0));
    if ($('readout').textContent !== t) $('readout').textContent = t;
  }

  // ------------------------------------------------------------------ picking
  function pick(mx, my) {
    var best = null, bs = 13 * dpr, i, p, dx, dy, s, k;
    for (i = 0; i < picks.length; i++) {
      p = picks[i]; dx = p.x - mx; dy = p.y - my; s = Math.sqrt(dx * dx + dy * dy);
      s = s < p.r * 0.6 ? Math.min(s * 0.3, 6 * dpr) + (p.r > 40 * dpr ? 5 * dpr : 0) - p.p * 0.5 * dpr : s - p.r * 0.6 + 4 * dpr - p.p * 0.5 * dpr;
      if (s < bs) { bs = s; best = p.ref; }
    }
    for (k = 0; k < G2.nvis; k++) {
      i = G2.vis[k]; dx = G2.px[i] - mx; dy = G2.py[i] - my; s = Math.sqrt(dx * dx + dy * dy) + 3.5 * dpr;
      if (s < bs) { bs = s; best = { k: 'g2', i: i }; }
    }
    for (k = 0; k < S.nvis; k++) {
      i = S.vis[k]; dx = S.px[i] - mx; dy = S.py[i] - my; s = Math.sqrt(dx * dx + dy * dy) + 2 * dpr + Math.max(0, S.mag[i] - 2) * 0.25 * dpr;
      if (s < bs) { bs = s; best = starHost[i] != null && opt.planets ? { k: 'host', i: starHost[i] } : { k: 'star', i: i }; }
    }
    return best;
  }

  // ------------------------------------------------------------------ measuring
  function measure(a, b) {
    var pa = refPos(a), pb = refPos(b), da = refDir(a), db = refDir(b), r = { ly: null, angle: null };
    if (a.k === 'mw') pa = GC; if (b.k === 'mw') pb = GC;
    if (pa && pb) r.ly = Math.sqrt(Math.pow(pa[0] - pb[0], 2) + Math.pow(pa[1] - pb[1], 2) + Math.pow(pa[2] - pb[2], 2));
    if (a.k === 'mw') da = C.unit(266.405, -28.936); if (b.k === 'mw') db = C.unit(266.405, -28.936);
    if (da && db) { var cxp = [da[1] * db[2] - da[2] * db[1], da[2] * db[0] - da[0] * db[2], da[0] * db[1] - da[1] * db[0]]; r.angle = Math.atan2(Math.sqrt(cxp[0] * cxp[0] + cxp[1] * cxp[1] + cxp[2] * cxp[2]), da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) * R2D; }
    return r;
  }
  function measureHtml(a, b) {
    var m = measure(a, b), h = '<div class="kv">';
    if (m.ly != null) {
      h += '<span>Real distance</span><span>' + fmtDist(m.ly) + '</span>';
      if (m.ly > 0.05) h += '<span>In parsecs</span><span>' + (m.ly / LYPC >= 1e6 ? nice(m.ly / LYPC / 1e6) + ' Mpc' : m.ly / LYPC >= 1000 ? nice(m.ly / LYPC / 1000) + ' kpc' : nice(m.ly / LYPC) + ' pc') + '</span>';
      else h += '<span>In kilometres</span><span>' + (m.ly * C.KM_PER_LY).toExponential(3).replace('e+', ' × 10^') + ' km</span>';
      h += '<span>Light takes</span><span>' + fmtTime(m.ly) + '</span>';
      h += '<span>Voyager 1 (17 km/s) would take</span><span>' + fmtTime(m.ly * C.C_KMS / 17) + '</span>';
      h += '<span>Fastest probe (192 km/s) would take</span><span>' + fmtTime(m.ly * C.C_KMS / 192) + '</span>';
    } else h += '<span>Real distance</span><span>not known</span>';
    if (m.angle != null && a.k !== 'sun' && b.k !== 'sun' && !(a.k === 'planet' && a.i === 2) && !(b.k === 'planet' && b.i === 2)) h += '<span>Apart in Earth\'s sky</span><span>' + fmtAngle(m.angle) + '</span>';
    h += '</div>';
    if (m.ly == null) h += '<p class="hint">One of the two has no measured distance in these catalogues, so only the angle in the sky can be given.</p>';
    return h;
  }
  function refreshMeasure() {
    $('mAname').textContent = mA ? refName(mA) : 'not chosen'; $('mBname').textContent = mB ? refName(mB) : 'not chosen';
    $('mA').classList.toggle('on', pickFor === 'A'); $('mB').classList.toggle('on', pickFor === 'B');
    $('mResult').innerHTML = mA && mB ? measureHtml(mA, mB) : '';
    $('mKeep').disabled = !(mA && mB);
    $('measureList').innerHTML = kept.map(function (m, i) { var r = measure(m.a, m.b); return '<div class="item"><div class="row"><b>' + esc(refName(m.a)) + '</b> → <b>' + esc(refName(m.b)) + '</b></div><div class="row"><span class="mono">' + (r.ly != null ? fmtDist(r.ly) : fmtAngle(r.angle)) + '</span><span class="grow"></span><button data-del="' + i + '">Remove</button></div></div>'; }).join('');
    dirty = true;
  }
  function setMeasure(which, ref) { if (which === 'A') mA = ref; else mB = ref; pickFor = which === 'A' && !mB ? 'B' : null; refreshMeasure(); }

  // ------------------------------------------------------------------ the information card
  function kv(rows) { return '<div class="kv">' + rows.filter(Boolean).map(function (r) { return '<span>' + r[0] + '</span><span>' + r[1] + '</span>'; }).join('') + '</div>'; }
  function eyeText(m) { return m == null ? '' : m <= 6 ? 'visible without a telescope' : m <= 9.5 ? 'needs binoculars' : m <= 13 ? 'needs a small telescope' : 'needs a large telescope'; }
  function lightLeft(ly) { var y = new Date().getFullYear(); return ly < 1 ? fmtTime(ly) + ' ago' : ly < 1800 ? 'around the year ' + Math.round(y - ly) : fmtTime(ly) + ' ago'; }
  function colourWord(ci) { return ci !== ci ? '' : ci < 0 ? 'blue' : ci < 0.3 ? 'blue-white' : ci < 0.58 ? 'white' : ci < 0.81 ? 'yellow' : ci < 1.4 ? 'orange' : 'red'; }
  function hubText(h) {
    if (!h) return ''; var m;
    if (/^dSph/.test(h)) return 'dwarf spheroidal: a small, faint ball of old stars'; if (/^dE/.test(h)) return 'dwarf elliptical'; if (/^dTr/.test(h)) return 'dwarf, between irregular and spheroidal';
    if (/^E-S0/.test(h)) return 'between elliptical and lens-shaped'; if (/^S0/.test(h)) return 'lens-shaped: a disc with no spiral arms';
    if (/^E/.test(h)) return 'elliptical: a smooth ball of old stars';
    if (/^I/.test(h)) return 'irregular: no clear shape';
    if ((m = /^S(AB|B)?([abcdm]{1,2})?/.exec(h))) return (m[1] === 'B' ? 'barred spiral' : m[1] === 'AB' ? 'spiral with a weak bar' : 'spiral') + (m[2] ? ', ' + ({ a: 'tightly wound arms and a big centre', ab: 'tightly wound arms', b: 'medium-wound arms', bc: 'medium-wound arms', c: 'open arms and a small centre', cd: 'loose, open arms', d: 'very loose arms', dm: 'loose and patchy', m: 'patchy, almost irregular' }[m[2]] || '') : '');
    return h;
  }
  function planetRows(h) {
    return '<table class="ptab"><tr><th>Planet</th><th>Size (Earths)</th><th>Year (days)</th><th>From star (AU)</th></tr>' + h.pl.map(function (p, j) {
      return '<tr data-xp="' + h.i + ',' + j + '"><td><span class="dot" style="color:' + planetColor(p.re) + ';background:' + planetColor(p.re) + '"></span>' + esc(p.l) + '</td><td>' + (p.re != null ? nice(p.re) : '—') + '</td><td>' + (p.per != null ? nice(p.per) : '—') + '</td><td>' + (p.a ? nice(p.a) : '—') + '</td></tr>';
    }).join('') + '</table>';
  }
  function buttons(ref) {
    var p = ref.k === 'mw' ? GC : refPos(ref), d = ref.k === 'mw' ? null : refDir(ref), b = '<div class="row acts">';
    b += '<button class="primary" data-act="go">' + (V.mode === 'space' && p ? 'Fly there' : 'Zoom to it') + '</button>';
    if (d && ref.k !== 'sun') b += '<button data-act="sky">See it from Earth</button>';
    if (p && ref.k !== 'planet' && ref.k !== 'mw') b += '<button data-act="stand" title="Look at the sky from this place">Stand here</button>';
    b += '<button data-act="measure">Measure from here</button>';
    if (d && ref.k !== 'planet' && ref.k !== 'sun' && ref.k !== 'land') { var rd = C.radec(d), f = ref.k === 'deep' ? clamp(D[ref.i].maj / 60 * 3, 0.1, 20) : 0.5; b += '<a class="btn" target="_blank" rel="noopener" href="https://aladin.cds.unistra.fr/AladinLite/?target=' + encodeURIComponent(rd[0].toFixed(5) + ' ' + rd[1].toFixed(5)) + '&fov=' + f.toFixed(2) + '&survey=CDS%2FP%2FDSS2%2Fcolor" title="Opens a real sky photograph of this spot (needs internet)">Real photo ↗</a>'; }
    return b + '</div>';
  }
  function speedRow(sun) {
    var cur = sun ? sunSpeed : xpSpeed;
    return '<div class="row"><label>Planets move <select id="simSpeed" data-sun="' + (sun ? 1 : 0) + '">' + [[0, sun ? 'stopped (where they are today)' : 'stopped'], [1, '1 day per second'], [10, '10 days per second'], [100, '100 days per second'], [1000, '1,000 days per second']].map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === cur ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></label>' + (sun ? '<button data-act="today">Back to today</button>' : '') + '</div>';
  }
  function infoHtml(ref) {
    var h = '', i = ref.i, d, rows, p, hs, L0, T, pos = refPos(ref), dl;
    function head(title, sub) { return '<div class="ihead"><h2>' + esc(title) + '</h2><div class="isub">' + sub + '</div></div>'; }
    if (ref.k === 'star') {
      d = S.dist[i]; L0 = Math.pow(10, 0.4 * (4.83 - S.abs[i])); T = S.ci[i] === S.ci[i] ? 4600 * (1 / (0.92 * S.ci[i] + 1.7) + 1 / (0.92 * S.ci[i] + 0.62)) : null;
      var other = [S.bayer[i], S.flam[i], S.hip[i] ? 'HIP ' + S.hip[i] : '', S.hd[i] ? 'HD ' + S.hd[i] : '', S.gl[i]].filter(function (x) { return x && x !== starLabel(i); }), rd = C.radec([S.ux[i], S.uy[i], S.uz[i]]);
      h = head(starLabel(i), 'Star' + (S.con[i] !== 255 ? ' in ' + (CON_NAME[CONS[S.con[i]]] || CONS[S.con[i]]) : '')) + buttons(ref) + kv([
        ['Distance', d > 0 ? fmtDist(d) + '<br><i>' + nice(d / LYPC) + ' parsecs</i>' : 'not measured well enough'],
        ['Brightness from Earth', 'magnitude ' + S.mag[i].toFixed(2).replace('-', '−') + '<br><i>' + eyeText(S.mag[i]) + '</i>'],
        d > 0 ? ['Real brightness', (L0 >= 100 ? Math.round(L0).toLocaleString('en-US') : L0.toPrecision(2)) + ' × the Sun'] : null,
        T ? ['Colour', colourWord(S.ci[i]) + ', about ' + (Math.round(T / 100) * 100).toLocaleString('en-US') + ' K'] : null,
        S.spect[i] ? ['Spectral type', esc(S.spect[i])] : null,
        d > 0 ? ['The light you see left', lightLeft(d)] : null,
        ['Position', 'RA ' + fmtRA(rd[0]) + '<br>Dec ' + fmtDec(rd[1])],
        other.length ? ['Other names', esc(other.join(' · '))] : null]);
      if (d <= 0) h += '<p class="hint">This star\'s distance is too uncertain to place it in space, so it appears in the sky view only.</p>';
    } else if (ref.k === 'deep') {
      d = D[i]; var size = d.dist ? d.dist * d.maj / 60 * D2R : 0;
      h = head(d.m ? 'M ' + d.m + (d.common ? ' · ' + d.common.split(',')[0] : '') : d.label, KIND[d.t] + (d.name !== d.label || d.m ? ' · ' + esc(d.name) : '')) + buttons(ref);
      if (KIND_HELP[d.t]) h += '<p class="hint">' + KIND_HELP[d.t] + '</p>';
      h += kv([
        d.common ? ['Also called', esc(d.common)] : null,
        d.hub ? ['Shape', hubText(d.hub) + ' <i>(class ' + esc(d.hub) + ')</i>'] : null,
        ['Distance', d.dist ? fmtDist(d.dist) : 'not measured'],
        d.dist ? ['How we know', SRC_TEXT[d.src].replace('{h}', esc(d.host))] : null,
        d.dist ? ['Real size', fmtDist(size) + ' across'] : null,
        ['Size in our sky', fmtAngle(d.maj / 60) + (d.min && d.min !== d.maj ? ' × ' + fmtAngle(d.min / 60) : '') + (d.maj > 31 ? '<br><i>wider than the full Moon</i>' : '')],
        d.mag != null ? ['Brightness from Earth', 'magnitude ' + d.mag.toFixed(1) + '<br><i>' + eyeText(d.mag + 1) + '</i>'] : null,
        d.dist ? ['The light you see left', lightLeft(d.dist)] : null,
        ['Position', 'RA ' + fmtRA(d.ra) + '<br>Dec ' + fmtDec(d.dec)]]);
      if (!d.dist) h += '<p class="hint">No measured distance in these catalogues, so it appears in the sky view only.</p>';
      h += '<p class="hint">The picture on the map is drawn by the program from this object\'s kind, size, tilt and angle. Use “Real photo” to see a photograph.</p>';
    } else if (ref.k === 'host' || ref.k === 'xp') {
      hs = Hh[i];
      if (ref.k === 'xp') {
        p = hs.pl[ref.j]; var S0 = p.insol != null ? p.insol : (hs.lum && p.a ? hs.lum / (p.a * p.a) : null), hz = S0 != null && S0 >= 0.36 && S0 <= 1.11;
        h = head(hs.name + ' ' + p.l, 'Planet of the star ' + esc(hs.name)) + buttons(ref) + kv([
          ['Kind', planetClass(p.re)],
          p.re != null ? ['Size', nice(p.re) + ' × Earth across'] : null,
          p.me != null ? ['Mass', p.me >= 100 ? nice(p.me / 317.8) + ' × Jupiter' : nice(p.me) + ' × Earth'] : null,
          p.per != null ? ['Its year', fmtTime(p.per / 365.25)] : null,
          p.a ? ['Distance from its star', nice(p.a) + ' AU' + (p.aCalc ? ' <i>(worked out from its year)</i>' : '') + '<br><i>' + fmtDist(p.a * AU_LY) + '</i>'] : null,
          p.ecc ? ['Orbit shape', p.ecc < 0.05 ? 'nearly a circle' : p.ecc < 0.3 ? 'a little stretched (e = ' + p.ecc + ')' : 'strongly stretched (e = ' + p.ecc + ')'] : null,
          S0 != null ? ['Starlight it gets', nice(S0) + ' × what Earth gets'] : null,
          p.teq != null ? ['Temperature (no air)', Math.round(p.teq) + ' K = ' + Math.round(p.teq - 273.15) + ' °C'] : null,
          S0 != null ? ['Could water be liquid?', hz ? '<span class="ok">Possibly — it is in the right zone</span>' : S0 > 1.11 ? 'Too hot' : 'Too cold'] : null,
          ['Found', (p.year || '?') + ', by ' + UNI_PLANETS.methods[p.method].toLowerCase()],
          ['Distance from us', hs.dist ? fmtDist(hs.dist) : 'not measured']]) + speedRow();
        h += '<p class="hint">Sizes of orbits and lengths of years are measured. Where the planet is on its orbit right now, and how the orbit is tilted in space, are not known and are drawn as a guess.</p>';
        h += '<h3 class="sub">All planets of ' + esc(hs.name) + '</h3>' + planetRows(hs);
      } else {
        h = head(hs.name, 'Star with ' + hs.pl.length + ' known planet' + (hs.pl.length > 1 ? 's' : '') + (hs.nstar > 1 ? ' · ' + hs.nstar + ' stars in the system' : '')) + buttons(ref) + kv([
          ['Distance', hs.dist ? fmtDist(hs.dist) : 'not measured'],
          hs.vmag != null ? ['Brightness from Earth', 'magnitude ' + hs.vmag.toFixed(1) + '<br><i>' + eyeText(hs.vmag) + '</i>'] : null,
          hs.teff ? ['Star temperature', Math.round(hs.teff).toLocaleString('en-US') + ' K <i>(Sun: 5,772 K)</i>'] : null,
          hs.rad ? ['Star size', nice(hs.rad) + ' × the Sun'] : null, hs.mass ? ['Star mass', nice(hs.mass) + ' × the Sun'] : null,
          hs.lum ? ['Star brightness', (hs.lum >= 100 ? Math.round(hs.lum) : hs.lum.toPrecision(2)) + ' × the Sun'] : null,
          hs.spt ? ['Spectral type', esc(hs.spt)] : null,
          hs.dist ? ['The light you see left', lightLeft(hs.dist)] : null,
          ['Position', 'RA ' + fmtRA(hs.ra) + '<br>Dec ' + fmtDec(hs.dec)]]) + speedRow() + '<h3 class="sub">Planets — click one</h3>' + planetRows(hs);
        if (!hs.dist) h += '<p class="hint">This star\'s distance is not measured, so it appears in the sky view only.</p>';
      }
    } else if (ref.k === 'land') {
      d = L[i];
      h = head(d.name, d.kind.charAt(0).toUpperCase() + d.kind.slice(1) + (d.approx ? ' · position approximate' : '')) + buttons(ref) + (d.note ? '<p class="hint">' + esc(d.note) + '</p>' : '') + kv([
        ['Distance now', fmtDist(d.dist)],
        d.z ? ['Its light travelled for', fmtTime(d.back * 1e9)] : null,
        d.z ? ['Redshift', 'z = ' + d.z + '<br><i>light stretched ' + nice(1 + d.z) + ' times</i>'] : null,
        d.z && d.z > 0.1 ? ['Universe\'s age when the light left', fmtTime((AGE - d.back) * 1e9)] : null,
        d.size ? ['Size', 'about ' + fmtDist(d.size) + ' across'] : null,
        ['Position', 'RA ' + fmtRA(d.ra) + '<br>Dec ' + fmtDec(d.dec)]]);
      if (d.z > 0.1) h += '<p class="hint">Space has stretched while the light was on its way. That is why the distance now is larger than the time the light travelled.</p>';
    } else if (ref.k === 'sun') {
      h = head('Sun', 'Our star · a yellow dwarf of type G2V') + buttons(ref) + kv([['Distance from Earth', '1 AU = 149.6 million km'], ['Light takes', '8 minutes 19 seconds'], ['Size', '1.39 million km across = 109 Earths'], ['Temperature', '5,772 K at the surface'], ['Age', '4.6 billion years'], ['Place in the galaxy', fmtDist(26700) + ' from the centre, in the Orion Spur'], ['One trip round the galaxy', 'about 230 million years']]) + speedRow(true) +
        '<h3 class="sub">Planets — click one</h3><table class="ptab"><tr><th>Planet</th><th>From Sun (AU)</th><th>Year</th></tr>' + C.PLANETS.map(function (p, j) { return '<tr data-pl="' + j + '"><td><span class="dot" style="color:' + p.col + ';background:' + p.col + '"></span>' + p.name + '</td><td>' + nice(p.el[0]) + '</td><td>' + fmtTime(p.days / 365.25) + '</td></tr>'; }).join('') + '</table><p class="hint">For exact planet motion and experiments, open the <a href="index.html">Simulator</a>. To see these orbits as waves and hear the frequency of each planet, open <a href="waves.html">Planet waves</a>.</p>';
    } else if (ref.k === 'planet') {
      p = C.PLANETS[i]; var e = planetLy(2); dl = pos ? Math.sqrt(Math.pow(pos[0] - e[0], 2) + Math.pow(pos[1] - e[1], 2) + Math.pow(pos[2] - e[2], 2)) : 0;
      h = head(p.name, 'Planet of the Sun') + buttons(ref) + kv([['Distance from the Sun', nice(Math.sqrt(pos[0] * pos[0] + pos[1] * pos[1] + pos[2] * pos[2]) * C.AU_PER_LY) + ' AU today'], i !== 2 ? ['Distance from Earth today', nice(dl * C.AU_PER_LY) + ' AU<br><i>light takes ' + fmtTime(dl) + '</i>'] : null, ['Its year', fmtTime(p.days / 365.25)], ['Size', Math.round(p.rKm * 2).toLocaleString('en-US') + ' km across']]) + speedRow(true) +
        '<p class="hint">Place worked out from NASA JPL\'s orbit elements (good to a small fraction of a degree between 1800 and 2050). For exact motion, open the <a href="index.html">Simulator</a>.</p>';
    } else if (ref.k === 'g2') {
      d = G2.dist[i]; var gm = G2.maj[i], gh = G2.hubs[G2.hub[i]], cl = Math.abs(d - 53.816e6) < 2e3 ? 'Virgo Cluster' : Math.abs(d - 65.231e6) < 2e3 ? 'Fornax Cluster' : '';
      h = head(refName(ref), 'Galaxy · 2MASS Redshift Survey') + buttons(ref) + kv([
        gh ? ['Shape', hubText(gh) + ' <i>(class ' + esc(gh) + ')</i>'] : null,
        ['Distance', d > 0 ? fmtDist(d) : 'not measured'],
        d > 0 ? ['How we know', cl ? 'the distance of the ' + cl + ', which it belongs to' : SRC_TEXT[5]] : null,
        d > 0 ? ['Real size', fmtDist(d * gm / 60 * D2R) + ' across <i>(in infrared light)</i>'] : null,
        ['Size in our sky', fmtAngle(gm / 60)],
        ['Brightness from Earth', 'infrared magnitude ' + G2.k[i].toFixed(1) + '<br><i>needs a telescope</i>'],
        d > 0 ? ['The light you see left', lightLeft(d)] : null,
        ['Position', 'RA ' + fmtRA(G2.ra[i]) + '<br>Dec ' + fmtDec(G2.dec[i])]]) +
        '<p class="hint">One of ' + G2.n.toLocaleString('en-US') + ' galaxies added from the 2MASS Redshift Survey, which measured the redshift of every galaxy brighter than a set limit over 91% of the sky. Its name here is made from its position.</p>';
    } else if (ref.k === 'mw') {
      h = head('Milky Way', 'Our galaxy · a barred spiral') + buttons(ref) + kv([['Stars', '100 to 400 billion'], ['Size', 'about ' + fmtDist(100000) + ' across'], ['Sun\'s distance from the centre', fmtDist(26700)], ['Thickness of the disc', 'about ' + fmtDist(1000)], ['Age', 'about 13.6 billion years']]) +
        '<p class="hint">We live inside the Milky Way, so nobody has seen it from outside. The picture is the standard model: four main arms, wound at about 12°, and a central bar. Star clusters and nebulae on the map are in their real measured places.</p>';
    }
    return h;
  }
  var AGE = C.ageGyr();
  function select(ref, quiet) {
    sel = ref; dirty = true;
    $('info').innerHTML = ref ? infoHtml(ref) : ''; $('infoNone').style.display = ref ? 'none' : '';
    if (ref && !quiet) showTab('object');
    if (ref) try { history.replaceState(null, '', '#' + encodeURIComponent(refName(ref).split(' · ')[0])); } catch (e) { }
  }

  // ------------------------------------------------------------------ search
  var index = [], LATIN = { 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'ζ': 'zeta', 'η': 'eta', 'θ': 'theta', 'ι': 'iota', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'ο': 'omicron', 'π': 'pi', 'ρ': 'rho', 'σ': 'sigma', 'τ': 'tau', 'υ': 'upsilon', 'φ': 'phi', 'χ': 'chi', 'ψ': 'psi', 'ω': 'omega' };
  function norm(s) { return s.toLowerCase().replace(/[\s\-_]+/g, ' ').replace(/[’'.]/g, '').trim(); }
  function buildIndex() {
    function add(s, label, ref, pri, kind) { index.push({ s: norm(s), label: label, ref: ref, p: pri, kind: kind }); }
    add('Sun', 'Sun', { k: 'sun' }, 10, 'our star'); add('Milky Way', 'Milky Way', { k: 'mw' }, 10, 'our galaxy');
    C.PLANETS.forEach(function (p, i) { add(p.name, p.name, { k: 'planet', i: i }, 10, 'planet of the Sun'); });
    var k;
    for (k in S.name) add(S.name[k], S.name[k], { k: 'star', i: +k }, 9, 'star');
    for (k in S.bayer) { var b = S.bayer[k], lat = b.replace(/^([α-ω])([⁰¹²³⁴⁵⁶⁷⁸⁹]?)/, function (m, g, n) { return LATIN[g] + (n ? ' ' + '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(n) : ''); }); add(lat, b + (S.name[k] ? ' (' + S.name[k] + ')' : ''), { k: 'star', i: +k }, 5, 'star'); if (/\d/.test(lat)) add(lat.replace(/ \d/, ''), b + (S.name[k] ? ' (' + S.name[k] + ')' : ''), { k: 'star', i: +k }, 4, 'star'); }
    for (k in S.flam) add(S.flam[k], S.flam[k], { k: 'star', i: +k }, 3, 'star');
    for (k in S.gl) add(S.gl[k], S.gl[k], { k: 'star', i: +k }, 3, 'nearby star');
    D.forEach(function (d, i) {
      var r = { k: 'deep', i: i }, kind = KIND[d.t].toLowerCase(), lab = (d.m ? 'M ' + d.m + ' · ' : '') + (d.common ? d.common.split(',')[0] + ' · ' : '') + d.name;
      if (d.m) { add('m' + d.m, lab, r, 9, kind); add('m ' + d.m, lab, r, 9, kind); add('messier ' + d.m, lab, r, 9, kind); }
      add(d.name, lab, r, d.m ? 7 : d.common ? 6 : 3, kind); add(d.name.replace(' ', ''), lab, r, 2, kind);
      if (d.common) d.common.split(',').forEach(function (c) { add(c, lab, r, 8, kind); });
    });
    Hh.forEach(function (h, i) { add(h.name, h.name, { k: 'host', i: i }, 5, 'star with ' + h.pl.length + ' planet' + (h.pl.length > 1 ? 's' : '')); });
    L.forEach(function (l, i) { add(l.name, l.name, { k: 'land', i: i }, 8, l.kind); });
  }
  function search(q) {
    q = norm(q); if (!q) return [];
    var out = [], m, i, e, seen = {}, key;
    if ((m = /^(hip|hd)\s*(\d+)$/.exec(q))) { var arr = m[1] === 'hip' ? S.hip : S.hd, n = +m[2]; for (i = 0; i < S.n; i++) if (arr[i] === n) { out.push({ label: m[1].toUpperCase() + ' ' + n + (S.name[i] ? ' (' + S.name[i] + ')' : ''), ref: { k: 'star', i: i }, kind: 'star', sc: 100 }); break; } }
    if ((m = /^(.+) ([b-j])$/.exec(q))) Hh.forEach(function (h, hi) { if (norm(h.name) === m[1]) h.pl.forEach(function (p, j) { if (p.l === m[2]) out.push({ label: h.name + ' ' + p.l, ref: { k: 'xp', i: hi, j: j }, kind: 'planet', sc: 99 }); }); });
    for (i = 0; i < index.length; i++) {
      e = index[i]; var at = e.s.indexOf(q); if (at < 0) continue;
      var sc = (e.s === q ? 50 : at === 0 ? 20 : e.s.charAt(at - 1) === ' ' ? 8 : 0) + e.p - e.s.length * 0.05;
      if (sc < 4 && q.length < 3) continue;
      out.push({ label: e.label, ref: e.ref, kind: e.kind, sc: sc });
    }
    out.sort(function (a, b) { return b.sc - a.sc; });
    return out.filter(function (r) { key = r.ref.k + ':' + r.ref.i + ':' + (r.ref.j || ''); if (seen[key]) return false; seen[key] = 1; return true; }).slice(0, 12);
  }
  function find(name) { var r = search(name); return r.length ? r[0].ref : null; }
  function choose(ref) {
    if (pickFor) { setMeasure(pickFor, ref); showTab('measure'); return; }
    select(ref); goTo(ref);
  }

  // ------------------------------------------------------------------ panel, buttons, mouse
  function showTab(name) {
    [].forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    [].forEach.call(document.querySelectorAll('#sideBody .tab'), function (t) { t.classList.toggle('show', t.dataset.tab === name); });
    $('sideBody').scrollTop = 0; if (document.body.classList.contains('nopanel')) { document.body.classList.remove('nopanel'); $('side').classList.remove('hidden'); dirty = true; }
  }
  var toastT = 0;
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(function () { t.style.display = 'none'; }, 4200); }

  function wire() {
    [].forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.onclick = function () { showTab(b.dataset.tab); }; });
    $('btnPanel').onclick = function () { var h = document.body.classList.toggle('nopanel'); $('side').classList.toggle('hidden', h); dirty = true; };
    $('mSpace').onclick = function () { setMode('space'); }; $('mSky').onclick = function () { setMode('sky'); }; $('mMap').onclick = function () { setMode('map'); };
    $('btnWhole').onclick = function () { flyTo({ mx: 0, my: 0, mz: 1 }); };
    $('btnHome').onclick = function () { setMode('sky', true); };
    $('zIn').onclick = function () { zoom(1 / 1.6); }; $('zOut').onclick = function () { zoom(1.6); };
    LADDER.forEach(function (l, i) { var b = document.createElement('button'); b.textContent = l.name; b.onclick = function () { goLadder(i); }; $('ladder').appendChild(b); });
    // layers
    var LAYERS = [['stars', 'Stars'], ['names', 'Names'], ['gal', 'Galaxies'], ['neb', 'Nebulae'], ['clu', 'Star clusters'], ['planets', 'Planet systems'], ['land', 'Landmarks'], ['mw', 'Milky Way glow'], ['cons', 'Constellation names'], ['grid', 'Sky grid']];
    LAYERS.forEach(function (l) { var c = document.createElement('span'); c.className = 'chip' + (opt[l[0]] ? ' on' : ''); c.textContent = l[1]; c.tabIndex = 0; c.onclick = function () { opt[l[0]] = !opt[l[0]]; c.classList.toggle('on', opt[l[0]]); dirty = true; }; $('layers').appendChild(c); });
    $('boost').oninput = function () { opt.boost = +this.value; dirty = true; };
    // famous places
    ['Sirius', 'Alpha Centauri', 'Betelgeuse', 'TRAPPIST-1', 'Pleiades', 'Orion Nebula', 'Ring Nebula', 'Crab Nebula', 'Omega Centauri', 'Sagittarius A*', 'Large Magellanic Cloud', 'Andromeda Galaxy', 'Whirlpool Galaxy', 'Sombrero', 'Virgo Cluster', 'Coma Cluster', '3C 273', 'JADES-GS-z14-0'].forEach(function (n) {
      var c = document.createElement('span'); c.className = 'chip'; c.textContent = n; c.tabIndex = 0; c.onclick = function () { var r = find(n === 'Alpha Centauri' ? 'Rigil Kentaurus' : n); if (r) choose(r); }; $('places').appendChild(c);
    });
    // search
    var q = $('q'), res = $('results'), found = [];
    function show() { found = search(q.value); res.innerHTML = found.map(function (r, i) { return '<div class="res" data-i="' + i + '"><b>' + esc(r.label) + '</b><span>' + esc(r.kind) + '</span></div>'; }).join('') || (q.value.trim() ? '<div class="hint">Nothing found. Try a name such as Vega, M 42, NGC 253, HIP 70890 or Kepler-452.</div>' : ''); }
    q.oninput = show; q.onkeydown = function (e) { if (e.key === 'Enter' && found.length) { choose(found[0].ref); q.blur(); } };
    res.onclick = function (e) { var t = e.target.closest('.res'); if (t) choose(found[+t.dataset.i].ref); };
    // information card buttons
    $('info').onclick = function (e) {
      var t = e.target.closest('[data-act]'), row;
      if (t && sel) {
        if (t.dataset.act === 'today') { simT = 0; sunSpeed = 0; }
        else if (t.dataset.act === 'go') goTo(sel);
        else if (t.dataset.act === 'sky') { setMode('sky', true); goTo(sel); }
        else if (t.dataset.act === 'stand') { setMode('sky', true, sel.k === 'xp' ? { k: 'host', i: sel.i } : sel); toast('You are now looking at the sky from ' + refName(V.originRef) + '. The constellations change shape as you move between the stars.'); }
        else if (t.dataset.act === 'measure') { mA = sel; mB = null; pickFor = 'B'; refreshMeasure(); showTab('measure'); toast('Now click the second object on the map.'); }
        select(sel, true); return;
      }
      if ((row = e.target.closest('[data-xp]'))) { var a = row.dataset.xp.split(','); select({ k: 'xp', i: +a[0], j: +a[1] }); }
      if ((row = e.target.closest('[data-pl]'))) select({ k: 'planet', i: +row.dataset.pl });
    };
    $('info').onchange = function (e) { if (e.target.id === 'simSpeed') { if (e.target.dataset.sun === '1') sunSpeed = +e.target.value; else xpSpeed = +e.target.value; dirty = true; } };
    // measuring
    $('mA').onclick = function () { pickFor = pickFor === 'A' ? null : 'A'; refreshMeasure(); }; $('mB').onclick = function () { pickFor = pickFor === 'B' ? null : 'B'; refreshMeasure(); };
    $('mSwap').onclick = function () { var t = mA; mA = mB; mB = t; refreshMeasure(); };
    $('mKeep').onclick = function () { if (mA && mB) { kept.push({ a: mA, b: mB }); if (kept.length > 8) kept.shift(); mA = mB = null; refreshMeasure(); } };
    $('mClear').onclick = function () { kept = []; mA = mB = null; pickFor = null; refreshMeasure(); };
    $('measureList').onclick = function (e) { var b = e.target.closest('[data-del]'); if (b) { kept.splice(+b.dataset.del, 1); refreshMeasure(); } };

    // mouse and touch
    var ptr = {}, drag = null, moved = 0, pinch = 0, tip = $('tip');
    function local(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; }
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); ptr[e.pointerId] = [e.clientX, e.clientY]; drag = [e.clientX, e.clientY]; moved = 0; pinch = 0; cv.classList.add('drag'); fly = null; tip.style.display = 'none'; });
    cv.addEventListener('pointermove', function (e) {
      var ids = Object.keys(ptr), dx, dy;
      if (ptr[e.pointerId]) {
        if (ids.length === 2) {
          ptr[e.pointerId] = [e.clientX, e.clientY]; var a = ptr[ids[0]], b = ptr[ids[1]], dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (pinch) zoom(pinch / dd); pinch = dd; moved = 99; return;
        }
        dx = e.clientX - drag[0]; dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; ptr[e.pointerId] = drag; moved += Math.abs(dx) + Math.abs(dy);
        if (V.mode === 'space') { V.yaw -= dx * 0.0055; V.pitch = clamp(V.pitch + dy * 0.0055, -1.5533, 1.5533); }
        else if (V.mode === 'map') { V.mx = clamp(V.mx - dx * dpr / cam.S, -2.95, 2.95); V.my = clamp(V.my + dy * dpr / cam.S, -1.5, 1.5); }
        else { var s = cam.S / dpr; V.dec = clamp(V.dec + dy / s * R2D, -89.9, 89.9); V.ra = ((V.ra + dx / s * R2D / Math.max(0.05, Math.cos(V.dec * D2R))) % 360 + 360) % 360; }
        dirty = true; return;
      }
      var m = local(e), h = pick(m[0], m[1]);
      if (!refEq(h, hover)) { hover = h; dirty = true; }
      if (h) { tip.textContent = refName(h); tip.style.display = 'block'; tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 12) + 'px'; } else tip.style.display = 'none';
      cv.style.cursor = h ? 'pointer' : '';
    });
    function up(e) {
      var was = ptr[e.pointerId]; delete ptr[e.pointerId]; cv.classList.remove('drag'); pinch = 0;
      if (was && moved < 5) { var m = local(e), r = pick(m[0], m[1]); if (pickFor && r) { setMeasure(pickFor, r); showTab('measure'); } else if (r) { select(r); centreOn(r); } else if (!pickFor) select(null, true); }
    }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', function () { tip.style.display = 'none'; if (hover) { hover = null; dirty = true; } });
    cv.addEventListener('dblclick', function (e) { var m = local(e), r = pick(m[0], m[1]); if (r) { select(r); goTo(r); } });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); var m = local(e); zoom(Math.exp(clamp(e.deltaY, -300, 300) * 0.0016), m[0], m[1]); }, { passive: false });
    window.addEventListener('keydown', function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { if (e.key === 'Escape') e.target.blur(); return; }
      if (e.key === '+' || e.key === '=') zoom(1 / 1.4); else if (e.key === '-' || e.key === '_') zoom(1.4);
      else if (e.key === '/') { e.preventDefault(); showTab('explore'); q.focus(); }
      else if (e.key === 'Escape') { pickFor = null; refreshMeasure(); select(null, true); }
      else if (e.key.indexOf('Arrow') === 0) { var dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (V.mode === 'space') { V.yaw += dx * 0.08; V.pitch = clamp(V.pitch - dy * 0.08, -1.5533, 1.5533); } else if (V.mode === 'map') { V.mx = clamp(V.mx + dx * 0.25 / V.mz, -2.95, 2.95); V.my = clamp(V.my - dy * 0.25 / V.mz, -1.5, 1.5); } else { V.ra = (V.ra - dx * V.fov * 0.08 + 360) % 360; V.dec = clamp(V.dec - dy * V.fov * 0.08, -89.9, 89.9); } fly = null; dirty = true; e.preventDefault(); }
    });
    window.addEventListener('resize', resize);
  }

  // ------------------------------------------------------------------ start
  function start() {
    loadStars(); loadDeep(); loadGalaxies(); loadPlanets(); loadLandmarks(); buildMilkyWay(); buildIndex();
    var m31 = find('m31'); if (m31) D_M31 = D[m31.i].p;
    V.focus = GC.slice();
    var nd = D.filter(function (d) { return d.dist; }).length, np = Hh.reduce(function (s, h) { return s + h.pl.length; }, 0), ng = D.filter(function (d) { return d.g === 'gal'; }).length;
    $('counts').innerHTML = kv([['Stars', S.n.toLocaleString('en-US')], ['… with a measured distance', Array.prototype.filter.call(S.dist, function (d) { return d > 0; }).length.toLocaleString('en-US')], ['Planets round other stars', np.toLocaleString('en-US') + ' in ' + Hh.length.toLocaleString('en-US') + ' systems'], ['Galaxies', (ng + G2.n).toLocaleString('en-US')], ['Nebulae and star clusters', (D.length - ng).toLocaleString('en-US')], ['… deep-sky objects with a distance', nd.toLocaleString('en-US') + ' of ' + D.length.toLocaleString('en-US')], ['Landmarks', L.length], ['Age of the universe used', AGE.toFixed(2) + ' billion years'], ['Edge of the observable universe', (HORIZON / 1e9).toFixed(1) + ' billion light-years']]);
    wire(); resize(); setMode('space', true); refreshMeasure(); select(null, true);
    var hsh = decodeURIComponent((location.hash || '').slice(1)); if (hsh) { var r = find(hsh); if (r) { select(r, true); goTo(r); } }
    requestAnimationFrame(tick);
    window.Universe = { V: V, opt: opt, find: find, search: search, select: select, goTo: goTo, setMode: setMode, measure: measure, refName: refName, refPos: refPos, goLadder: goLadder, zoom: zoom, redraw: function () { dirty = true; },
      centreOn: centreOn, data: { S: S, D: D, H: Hh, L: L, MW: MW, G2: G2 }, bench: function (n) { var t = performance.now(), i; for (i = 0; i < n; i++) render(); return (performance.now() - t) / n; }, stats: function () { return { stars: S.nvis, galaxies: G2.nvis, picks: picks.length, labels: labels.length, sprites: spritesThisFrame, W: W, H: H }; }, setTime: function (t) { simT = t; dirty = true; }, times: function () { return [simT, xpT]; } };
  }
  start();
})();
