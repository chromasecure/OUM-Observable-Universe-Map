/* Checks the Universe map's data and maths against published values.

   node tools/validate_universe.js

   Every line prints what the map holds, what the reference value is, and PASS or FAIL.
   Reference values are the usual published ones (SIMBAD positions, Gaia and Hipparcos distances, Planck 2018,
   NASA Exoplanet Archive) and, for the Sun's planets, the NASA JPL Horizons vectors already stored in js/data.js. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var C = require('../js/cosmo.js'), SOLAR = require('../js/data.js');
var JS = path.join(__dirname, '..', 'js');
function load(file, name) { var box = {}; vm.runInNewContext(fs.readFileSync(path.join(JS, file), 'utf8') + '\n;this.__out = ' + name + ';', box); return box.__out; }
var STARS = load('uni-stars.js', 'UNI_STARS'), DEEP = load('uni-deep.js', 'UNI_DEEP'), PL = load('uni-planets.js', 'UNI_PLANETS'), LAND = load('uni-landmarks.js', 'UNI_LANDMARKS');

var pass = 0, fail = 0;
function check(label, got, want, tol, unit) {
  var ok = Math.abs(got - want) <= tol;
  if (ok) pass++; else fail++;
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + ': ' + (+got.toPrecision(7)) + (unit || '') + '   (reference ' + want + (unit || '') + ', allowed ±' + tol + ')');
}
function truth(label, ok, text) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + label + ': ' + text); }

// ---------------------------------------------------------------- unpack the stars exactly as the page does
var buf = Buffer.from(STARS.b64, 'base64'), n = STARS.n, rec = STARS.rec, star = {}, i, k;
function starAt(i) {
  var o = i * rec;
  return { ra: buf.readUIntLE(o, 3) / 16777216 * 360, dec: buf.readUIntLE(o + 3, 3) / 16777215 * 180 - 90, ly: buf.readFloatLE(o + 6) * C.LY_PER_PC, mag: buf.readInt16LE(o + 10) / 100, hip: buf.readUIntLE(o + 14, 3) };
}
for (k = 0; k < STARS.names.length; k += 2) star[STARS.names[k + 1]] = starAt(STARS.names[k]);
function sep(a, b) { return C.sep(star[a].ra, star[a].dec, star[b].ra, star[b].dec); }
function dist3(a, b) { var u = C.unit(a.ra, a.dec), v = C.unit(b.ra, b.dec); return Math.sqrt(Math.pow(u[0] * a.ly - v[0] * b.ly, 2) + Math.pow(u[1] * a.ly - v[1] * b.ly, 2) + Math.pow(u[2] * a.ly - v[2] * b.ly, 2)); }

console.log('\nSTARS (' + n.toLocaleString('en-US') + ' in the file)');
truth('file size matches the star count', buf.length === n * rec, buf.length + ' bytes = ' + n + ' × ' + rec);
var sorted = true, withDist = 0; for (i = 0; i < n; i++) { var s = starAt(i); if (i && s.mag < starAt(i - 1).mag - 1e-9) sorted = false; if (s.ly > 0) withDist++; }
truth('stars are stored brightest first', sorted, 'needed for fast drawing');
truth('stars with a measured distance', withDist > 100000, withDist.toLocaleString('en-US'));
check('Sirius right ascension', star.Sirius.ra, 101.2872, 0.002, '°'); check('Sirius declination', star.Sirius.dec, -16.7161, 0.002, '°');
check('Sirius distance', star.Sirius.ly, 8.60, 0.05, ' ly'); check('Sirius brightness', star.Sirius.mag, -1.46, 0.03, ' mag');
check('Vega distance', star.Vega.ly, 25.04, 0.15, ' ly'); check('Vega right ascension', star.Vega.ra, 279.2347, 0.002, '°');
check('Proxima Centauri distance', star['Proxima Centauri'].ly, 4.2465, 0.03, ' ly');
check('Alpha Centauri A distance', star['Rigil Kentaurus'].ly, 4.344, 0.03, ' ly');
check("Barnard's Star distance", star["Barnard's Star"].ly, 5.96, 0.04, ' ly');
check('Polaris declination', star.Polaris.dec, 89.2641, 0.002, '°'); check('Polaris distance', star.Polaris.ly, 433, 15, ' ly');
check('Betelgeuse right ascension', star.Betelgeuse.ra, 88.7929, 0.002, '°');
check('angle Sirius – Betelgeuse', sep('Sirius', 'Betelgeuse'), 27.10, 0.03, '°');
check('angle Dubhe – Merak (the Pointers)', sep('Dubhe', 'Merak'), 5.374, 0.01, '°');
check('angle Castor – Pollux', sep('Castor', 'Pollux'), 4.506, 0.01, '°');
check('real distance Sirius – Procyon', dist3(star.Sirius, star.Procyon), 5.24, 0.08, ' ly');

// ---------------------------------------------------------------- galaxies, nebulae, clusters
var T = DEEP.types, SRC = DEEP.sources, obj = {}, byM = {}, nDist = 0;
DEEP.o.forEach(function (r) { var d = { name: r[0], t: T[r[1]], ra: r[2], dec: r[3], maj: r[4], mag: r[7], hub: r[8], ly: r[9] || 0, src: SRC[r[10] || 0], m: r[11], common: r[12] }; obj[d.name] = d; if (d.common) obj[d.common.split(',')[0]] = d; if (d.m) byM[d.m] = d; if (d.ly) nDist++; });
console.log('\nGALAXIES, NEBULAE AND CLUSTERS (' + DEEP.o.length.toLocaleString('en-US') + ' in the file, ' + nDist.toLocaleString('en-US') + ' with a distance)');
var nm = Object.keys(byM).length;
truth('Messier objects present', nm === 108, nm + ' of 110 (M 40 is a double star and M 73 four unrelated stars; neither is a real deep-sky object)');
truth('every Messier object has a distance', Object.keys(byM).every(function (k) { return byM[k].ly > 0; }), 'checked ' + nm);
check('M 31 Andromeda Galaxy distance', byM[31].ly / 1e6, 2.54, 0.11, ' Mly'); check('M 31 position (RA)', byM[31].ra, 10.6847, 0.01, '°'); check('M 31 size on the sky', byM[31].maj, 178, 15, ' arcmin');
check('M 33 Triangulum Galaxy distance', byM[33].ly / 1e6, 2.73, 0.15, ' Mly');
check('Large Magellanic Cloud distance', obj['Large Magellanic Cloud'].ly, 162000, 5000, ' ly');
check('M 81 distance', byM[81].ly / 1e6, 11.8, 0.6, ' Mly'); check('M 51 Whirlpool distance', byM[51].ly / 1e6, 27.4, 3, ' Mly');
check('M 87 distance (Virgo Cluster)', byM[87].ly / 1e6, 53.5, 2, ' Mly');
check('NGC 4889 distance (Coma Cluster, from redshift)', obj['NGC 4889'].ly / 1e6, 320, 35, ' Mly');
check('NGC 1275 distance (Perseus Cluster, from redshift)', obj['NGC 1275'].ly / 1e6, 237, 25, ' Mly');
check('M 13 globular cluster distance', byM[13].ly, 23150, 300, ' ly'); check('47 Tucanae distance', obj['NGC 104'].ly, 14700, 300, ' ly');
check('M 45 Pleiades distance', byM[45].ly, 444, 6, ' ly'); check('M 44 Beehive distance', byM[44].ly, 600, 25, ' ly');
check('M 42 Orion Nebula distance', byM[42].ly, 1344, 30, ' ly'); check('M 57 Ring Nebula distance', byM[57].ly, 2570, 120, ' ly');
check('M 27 Dumbbell Nebula distance', byM[27].ly, 1270, 60, ' ly'); check('M 1 Crab Nebula distance', byM[1].ly, 6500, 300, ' ly');
check('angle M 31 – M 33', C.sep(byM[31].ra, byM[31].dec, byM[33].ra, byM[33].dec), 14.78, 0.05, '°');
truth('M 31 is a spiral, M 87 an elliptical, M 104 a spiral', /^S/.test(byM[31].hub) && /^E/.test(byM[87].hub) && /^S/.test(byM[104].hub), byM[31].hub + ', ' + byM[87].hub + ', ' + byM[104].hub);

// ---------------------------------------------------------------- the 2MASS Redshift Survey galaxies
(function () {
  var G = load('uni-galaxies.js', 'UNI_GALAXIES'), b = Buffer.from(G.b64, 'base64'), n = G.n, i, o, order = true, far = 0, withD = 0, dup = 0, virgo = 0, lastK = -1, grid = {}, k;
  console.log('\nGALAXIES OF THE 2MASS REDSHIFT SURVEY (' + n.toLocaleString('en-US') + ' in the file)');
  truth('file size matches the galaxy count', b.length === n * G.rec, b.length + ' bytes = ' + n + ' × ' + G.rec);
  DEEP.o.forEach(function (r) { if (T[r[1]] === 'G' || T[r[1]] === 'GG') grid[Math.round(r[2] * 50) + ':' + Math.round(r[3] * 50)] = 1; });
  for (i = 0; i < n; i++) {
    o = i * G.rec; var ra = b.readUIntLE(o, 3) / 16777216 * 360, dec = b.readUIntLE(o + 3, 3) / 16777215 * 180 - 90, mly = b.readFloatLE(o + 6), km = b.readUInt8(o + 10);
    if (km < lastK) order = false; lastK = km; if (mly > 0) withD++; if (mly > far) far = mly;
    if (grid[Math.round(ra * 50) + ':' + Math.round(dec * 50)]) dup++;
    if (Math.abs(mly - 53.816) < 0.01) virgo++;
  }
  truth('galaxies are stored brightest first', order, 'needed for fast drawing');
  truth('galaxies with a distance', withD > 0.95 * n, withD.toLocaleString('en-US') + ' of ' + n.toLocaleString('en-US'));
  truth('no galaxy farther than the survey can reach (3,000 million light-years)', far < 3000, 'farthest is ' + Math.round(far) + ' million light-years');
  truth('galaxies already in the main catalogue were left out', dup < n * 0.002, dup + ' share a 0.02° patch of sky with a catalogue galaxy (close pairs are real)');
  truth('total galaxies on the map', true, (n + DEEP.o.filter(function (r) { return T[r[1]] === 'G' || T[r[1]] === 'GG'; }).length).toLocaleString('en-US'));
})();

// ---------------------------------------------------------------- planets round other stars
var host = {}, np = 0; PL.hosts.forEach(function (h) { host[h[0]] = h; np += h[12].length; });
console.log('\nPLANETS ROUND OTHER STARS (' + np.toLocaleString('en-US') + ' planets, ' + PL.hosts.length.toLocaleString('en-US') + ' stars)');
function planet(h, l) { return host[h][12].filter(function (p) { return p[0] === l; })[0]; }
truth('TRAPPIST-1 has 7 planets', host['TRAPPIST-1'][12].length === 7, host['TRAPPIST-1'][12].map(function (p) { return p[0]; }).join(' '));
check('TRAPPIST-1 distance', host['TRAPPIST-1'][3] * C.LY_PER_PC, 40.66, 0.4, ' ly');
check('TRAPPIST-1 e year', planet('TRAPPIST-1', 'e')[3], 6.101, 0.005, ' days');
check('51 Pegasi b year', planet('51 Peg', 'b')[3], 4.2308, 0.001, ' days');
check('Proxima Centauri b orbit size', planet('Proxima Cen', 'b')[4], 0.0485, 0.001, ' AU');
check('Kepler-452 b year', planet('Kepler-452', 'b')[3], 384.84, 0.1, ' days');
check('Proxima Centauri (planet list) vs Proxima Centauri (star list)', host['Proxima Cen'][3] * C.LY_PER_PC, star['Proxima Centauri'].ly, 0.03, ' ly');

// ---------------------------------------------------------------- directions in the galaxy
console.log('\nTHE MILKY WAY FRAME');
var gc = C.radec(C.galToEq([1, 0, 0])), ngp = C.radec(C.galToEq([0, 0, 1])), sgr = C.lb(266.41683, -29.00781);
check('galactic centre direction (RA)', gc[0], 266.405, 0.001, '°'); check('galactic centre direction (Dec)', gc[1], -28.936, 0.001, '°');
check('galactic north pole (RA)', ngp[0], 192.8595, 0.001, '°'); check('galactic north pole (Dec)', ngp[1], 27.1283, 0.001, '°');
check('Sagittarius A* galactic longitude (measured from 360°)', sgr[0] - 360, -0.0558, 0.002, '°'); check('Sagittarius A* galactic latitude', sgr[1], -0.0462, 0.002, '°');

// ---------------------------------------------------------------- the universe as a whole (Planck 2018)
console.log('\nTHE UNIVERSE (Planck 2018: H0 = ' + C.H0 + ', matter = ' + C.OM + ')');
check('age of the universe', C.ageGyr(), 13.787, 0.03, ' billion years');
check('edge of the observable universe', C.horizonGly(), 46.3, 0.4, ' billion ly');
check('distance now at redshift 1', C.comovingGly(1), 11.09, 0.06, ' billion ly'); check('light travel time at redshift 1', C.lookbackGyr(1), 7.94, 0.05, ' billion years');
check('light travel time for GN-z11 (z = 10.6)', C.lookbackGyr(10.6), 13.36, 0.05, ' billion years');
check('distance now of the cosmic background (z = 1089)', C.comovingGly(1089), 45.3, 0.4, ' billion ly');
truth('all landmarks have a position and a distance', LAND.every(function (l) { return l.ra >= 0 && l.ra < 360 && Math.abs(l.dec) <= 90 && (l.ly > 0 || l.z > 0 || l.au > 0); }), LAND.length + ' landmarks');

// ---------------------------------------------------------------- the Sun's planets against NASA JPL Horizons (js/data.js)
console.log('\nTHE SUN\'S PLANETS: orbit elements against NASA JPL Horizons');
[2451545, 2460676.25, 2469807.5].forEach(function (jd) {
  var ix = SOLAR.epochs.indexOf(jd), sun = SOLAR.states.sun[ix], worst = 0, worstName = '', worstAU = 0;
  C.PLANETS.forEach(function (p) {
    var st = SOLAR.states[p.name.toLowerCase()][ix], h = C.eclToEq([st[0] - sun[0], st[1] - sun[1], st[2] - sun[2]]), mine = C.planetPos(p, jd);
    var a = C.radec(h), b = C.radec(mine), ang = C.sep(a[0], a[1], b[0], b[1]), dr = Math.sqrt(Math.pow(h[0] - mine[0], 2) + Math.pow(h[1] - mine[1], 2) + Math.pow(h[2] - mine[2], 2));
    if (ang > worst) { worst = ang; worstName = p.name; worstAU = dr; }
  });
  check('largest error of any planet on JD ' + jd + ' (' + worstName + ', ' + worstAU.toFixed(4) + ' AU)', worst, 0, 0.2, '° seen from the Sun');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
