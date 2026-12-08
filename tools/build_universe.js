/* Builds the data files of the Universe map from public catalogues.

   node tools/build_universe.js <folder>

   <folder> must hold these files (they are not kept in this project because they are large):
     hyg.csv       HYG star database v4.1          https://github.com/astronexus/HYG-Database  (hyg/CURRENT/hygdata_v41.csv)
     ngc.csv       OpenNGC                         https://github.com/mattiaverga/OpenNGC      (database_files/NGC.csv)
     addendum.csv  OpenNGC addendum                same place                                 (database_files/addendum.csv)
     planets.csv   NASA Exoplanet Archive, table "pscomppars" (Planetary Systems Composite Parameters), CSV from its TAP service with
                   pl_name,hostname,pl_letter,sy_snum,sy_pnum,discoverymethod,disc_year,pl_orbper,pl_orbsmax,pl_rade,pl_bmasse,pl_orbeccen,
                   pl_eqt,pl_insol,st_spectype,st_teff,st_rad,st_mass,st_lum,ra,dec,sy_dist,sy_vmag,hip_name,hd_name
     harris.dat    Harris (1996, 2010 edition) Milky Way globular clusters   https://physics.mcmaster.ca/~harris/mwgc.dat
     ungc.tsv      Karachentsev+ 2013 Updated Nearby Galaxy Catalog, VizieR J/AJ/145/101/catalog (tab separated)
     ocl.tsv       Cantat-Gaudin+ 2020 open clusters from Gaia, VizieR J/A+A/640/A1/table1 (tab separated)
     2mrs.tsv      Huchra+ 2012, the 2MASS Redshift Survey, VizieR J/ApJS/199/26/table3 (tab separated) with
                   ID, RAJ2000, DEJ2000, Ktmag, Riso, b/a, type, cz

   Writes js/uni-stars.js, js/uni-deep.js, js/uni-galaxies.js and js/uni-planets.js. */
'use strict';
var fs = require('fs'), path = require('path');
var Cosmo = require('../js/cosmo.js');
var SRC = process.argv[2];
if (!SRC) { console.error('usage: node tools/build_universe.js <folder with the catalogue files>'); process.exit(1); }
var OUT = path.join(__dirname, '..', 'js');
var LY = Cosmo.LY_PER_PC;

function read(name) { return fs.readFileSync(path.join(SRC, name), 'utf8'); }
function csv(line, sep) {
  var out = [], cur = '', q = false, i, ch;
  for (i = 0; i < line.length; i++) {
    ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur); return out;
}
function num(s) { if (s == null) return NaN; s = String(s).trim(); return s === '' ? NaN : +s; }
function sexa(s) {                       // "hh:mm:ss.s" or "dd mm ss" → number
  s = String(s).trim(); var neg = s[0] === '-', p = s.replace(/^[+-]/, '').split(/[:\s]+/).map(Number);
  var v = (p[0] || 0) + (p[1] || 0) / 60 + (p[2] || 0) / 3600; return neg ? -v : v;
}
function sig(x, n) { return x === x && x != null ? +(+x).toPrecision(n) : null; }
function fix(x, n) { return x === x && x != null ? +(+x).toFixed(n) : null; }
function js(o) { return JSON.stringify(o).replace(/null/g, ''); }   // holes instead of null: [1,,2] is valid script and shorter

// ================================================================ stars
var GREEK = { Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω' };
var SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
var stars = [], cons = {}, hipIx = {}, hdIx = {};
(function () {
  var lines = read('hyg.csv').split(/\r?\n/), H = csv(lines[0], ','), ix = {}, i, c;
  H.forEach(function (h, k) { ix[h] = k; });
  for (i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    c = csv(lines[i], ',');
    if (c[ix.id] === '0') continue;                           // the Sun is drawn by the page itself
    var d = num(c[ix.dist]), con = c[ix.con] || '';
    if (con) cons[con] = 1;
    var bay = c[ix.bayer] || '', lab = '';
    if (bay) { var m = bay.split('-'); lab = (GREEK[m[0]] || m[0]) + (m[1] ? SUP[+m[1]] : '') + ' ' + con; }
    stars.push({
      ra: num(c[ix.ra]) * 15, dec: num(c[ix.dec]), dist: d >= 100000 || !(d > 0) ? 0 : d, mag: num(c[ix.mag]), ci: num(c[ix.ci]), con: con,
      hip: num(c[ix.hip]) || 0, hd: num(c[ix.hd]) || 0, proper: c[ix.proper] || '', bayer: lab, flam: c[ix.flam] ? c[ix.flam] + ' ' + con : '',
      gl: (c[ix.gl] || '').replace(/^(Gl|GJ|NN|Wo)\s*/, function (a, b) { return b + ' '; }), spect: (c[ix.spect] || '').replace(/\.+$/, '')
    });
  }
})();
stars.sort(function (a, b) { return a.mag - b.mag; });
var CONS = Object.keys(cons).sort();
(function () {
  var REC = 20, n = stars.length, buf = Buffer.alloc(n * REC), names = [], bayer = [], flam = [], gl = [], spect = [], i, s, o;
  for (i = 0; i < n; i++) {
    s = stars[i]; o = i * REC;
    buf.writeUIntLE(Math.round(s.ra / 360 * 16777216) % 16777216, o, 3);
    buf.writeUIntLE(Math.round((s.dec + 90) / 180 * 16777215), o + 3, 3);
    buf.writeFloatLE(s.dist, o + 6);
    buf.writeInt16LE(Math.max(-32000, Math.min(32000, Math.round(s.mag * 100))), o + 10);
    buf.writeInt8(s.ci === s.ci ? Math.max(-126, Math.min(126, Math.round(s.ci * 50))) : 127, o + 12);
    buf.writeUInt8(s.con ? CONS.indexOf(s.con) : 255, o + 13);
    buf.writeUIntLE(s.hip, o + 14, 3); buf.writeUIntLE(s.hd, o + 17, 3);
    if (s.hip) hipIx[s.hip] = i; if (s.hd) hdIx[s.hd] = i;
    if (s.proper) names.push(i, s.proper);
    if (s.bayer) bayer.push(i, s.bayer);
    if (s.flam) flam.push(i, s.flam);
    if (s.gl) gl.push(i, s.gl);
    if (s.spect && (s.mag <= 6.5 || s.proper || s.gl)) spect.push(i, s.spect);
  }
  var txt = '// GENERATED by tools/build_universe.js - do not edit by hand.\n' +
    '// Stars: HYG database v4.1 by David Nash (astronexus), which joins the Hipparcos, Yale Bright Star and Gliese catalogues.\n' +
    '// Licence of this data file: CC BY-SA 4.0, the licence of the HYG database. https://github.com/astronexus/HYG-Database\n' +
    '// Each star is 20 bytes, brightest first: RA (3 bytes), Dec (3), distance in parsecs as float32 (0 = not known), magnitude x100 (int16),\n' +
    '// colour index B-V x50 (int8, 127 = not known), constellation number, Hipparcos number (3), Henry Draper number (3).\n' +
    'var UNI_STARS = {n:' + n + ',rec:' + REC + ',cons:' + js(CONS) + ',\nnames:' + js(names) + ',\nbayer:' + js(bayer) + ',\nflam:' + js(flam) + ',\ngl:' + js(gl) + ',\nspect:' + js(spect) + ',\nb64:"' + buf.toString('base64') + '"};\n';
  fs.writeFileSync(path.join(OUT, 'uni-stars.js'), txt);
  console.log('stars', n, 'with distance', stars.filter(function (s) { return s.dist > 0; }).length, 'named', names.length / 2, 'bayer', bayer.length / 2, '->', (txt.length / 1e6).toFixed(2), 'MB');
})();

// ================================================================ galaxies, nebulae and clusters
var TYPE = { G: 'G', GPair: 'GG', GTrpl: 'GG', GGroup: 'GG', PN: 'PN', HII: 'EN', EmN: 'EN', Neb: 'EN', RfN: 'RN', 'Cl+N': 'CN', SNR: 'SNR', OCl: 'OC', GCl: 'GC', '*Ass': 'AS', DrkN: 'DN', Nova: 'NV' };
var TYPES = ['G', 'GG', 'PN', 'EN', 'RN', 'CN', 'SNR', 'OC', 'GC', 'AS', 'DN', 'NV'];
// where a distance comes from (index is stored with each object)
var SOURCES = ['none', 'UNGC', 'Harris', 'Gaia-cluster', 'parallax', 'redshift', 'cluster', 'host', 'published'];
var deep = [];
function pretty(n) {
  var m = /^(NGC|IC)(\d{4})(.*)$/.exec(n); if (m) return m[1] + ' ' + (+m[2]) + (m[3] ? (/^\s/.test(m[3]) ? m[3] : ' ' + m[3]).replace(/^ ([A-Z])$/, '$1') : '');
  m = /^(Mel|C|B|H|Cl|HCG|MWSC|PGC|UGC|ESO|M)(\d.*)$/.exec(n);
  if (m) { var full = { Mel: 'Melotte', C: 'Caldwell', B: 'Barnard', H: 'Harvard', Cl: 'Collinder', M: 'M' }[m[1]] || m[1]; return full + ' ' + m[2].replace(/^0+(?=\d)/, ''); }
  return n;
}
(function () {
  ['ngc.csv', 'addendum.csv'].forEach(function (f) {
    var lines = read(f).split(/\r?\n/), H = lines[0].split(';'), ix = {}, i, c;
    H.forEach(function (h, k) { ix[h] = k; });
    for (i = 1; i < lines.length; i++) {
      c = lines[i].split(';'); if (!c[0] || !c[ix.RA]) continue;
      var t = TYPE[c[ix.Type]]; if (!t) continue;
      var maj = num(c[ix.MajAx]), min = num(c[ix.MinAx]), mag = num(c[ix['V-Mag']]); if (mag !== mag) mag = num(c[ix['B-Mag']]);
      deep.push({
        id: c[0], name: pretty(c[0]), t: t, ra: sexa(c[ix.RA]) * 15, dec: sexa(c[ix.Dec]), maj: maj, min: min, pa: num(c[ix.PosAng]), mag: mag,
        hub: c[ix.Hubble] || '', pax: num(c[ix.Pax]), v: num(c[ix.RadVel]), z: num(c[ix.Redshift]), m: c[ix.M] ? +c[ix.M] : 0,
        common: (c[ix['Common names']] || '').split(',').slice(0, 2).join(', '), dist: 0, src: 0
      });
    }
  });
  var o;
  o = deep.filter(function (d) { return d.id === 'NGC5866'; })[0]; if (o && !o.m) o.m = 102;       // the usual choice for M 102
  ['NGC1435', 'IC4604', 'NGC1432'].forEach(function (id) { o = deep.filter(function (d) { return d.id === id; })[0]; if (o) o.t = 'RN'; });
})();
function byId(id) { for (var i = 0; i < deep.length; i++) if (deep[i].id === id) return deep[i]; return null; }
function nearest(ra, dec, types, lim) {       // nearest catalogue object of the given kinds; lim(obj) = allowed distance in degrees
  var best = null, bd = 1e9, i, d, s;
  for (i = 0; i < deep.length; i++) {
    d = deep[i]; if (types.indexOf(d.t) < 0) continue;
    if (Math.abs(d.dec - dec) > 6) continue;
    s = Cosmo.sep(ra, dec, d.ra, d.dec);
    if (s < lim(d) && s < bd) { bd = s; best = d; }
  }
  return best;
}

// ---- nearby galaxies with measured distances (Karachentsev 2013)
var extra = { ungc: 0, harris: 0, ocl: 0 };
(function () {
  var rows = read('ungc.tsv').split(/\r?\n/).filter(function (l) { return l && l[0] !== '#'; }).slice(3), hit = 0, list = [];
  rows.forEach(function (l) {
    var c = l.split('\t'); if (c.length < 8) return;
    var u = { name: c[0].trim(), ra: sexa(c[1]) * 15, dec: sexa(c[2]), a26: num(c[3]), bm: num(c[4]), tt: num(c[5]), mcl: c[6].trim(), dist: num(c[7]), inc: num(c[9]) };
    if (u.dist > 0) list.push(u);
  });
  // first by name, so that a dwarf lying in front of or behind a big galaxy can never take the big galaxy's place
  list.forEach(function (u) {
    var nm = /^(NGC|IC)(\d+)(.*)$/.exec(u.name), mm = /^MESSIER(\d+)$/.exec(u.name), g = null;
    if (nm) g = byId(nm[1] + ('0000' + nm[2]).slice(-4) + nm[3]);
    if (mm) g = deep.filter(function (d) { return d.m === +mm[1]; })[0] || null;
    if (g && Cosmo.sep(u.ra, u.dec, g.ra, g.dec) > 0.2) g = null;
    if (g && !g.src) { g.dist = u.dist * 1e6 * LY; g.src = 1; u.done = 1; hit++; }
  });
  // then by position
  list.forEach(function (u) {
    if (u.done) return;
    var ly = u.dist * 1e6 * LY;
    var g = nearest(u.ra, u.dec, ['G', 'GG'], function (d) { return d.src ? 0 : Math.max(1.5, Math.min(4, 0.25 * (d.maj || 0))) / 60; });
    if (g) { g.dist = ly; g.src = 1; hit++; return; }
    var tt = u.tt, mcl = u.mcl;
    var hub = /Sph|dE|dS0/.test(mcl) ? (mcl === 'Sph' ? 'dSph' : 'dE') : /Ir|Im|BCD|HIcld/.test(mcl) ? 'I' : mcl === 'Tr' ? 'dTr' :
      tt <= -3 ? 'E' : tt <= -1 ? 'S0' : tt === 0 ? 'S0-a' : tt === 1 ? 'Sa' : tt === 2 ? 'Sab' : tt === 3 ? 'Sb' : tt === 4 ? 'Sbc' : tt === 5 ? 'Sc' : tt === 6 ? 'Scd' : tt === 7 ? 'Sd' : tt === 8 ? 'Sdm' : tt === 9 ? 'Sm' : 'I';
    var q = u.inc === u.inc ? Math.max(0.2, Math.cos(u.inc * Math.PI / 180)) : 1;
    deep.push({ id: u.name, name: u.name.replace(/^(UGCA|UGC|ESO|PGC|AGC|KKH|KKR|KKSG|KKs|KK|DDO|LEDA|HIPASS|NGC|IC|MESSIER)\s*0*(?=\d)/, '$1 ').replace(/^MESSIER/, 'M'),
      t: 'G', ra: u.ra, dec: u.dec, maj: u.a26, min: u.a26 === u.a26 ? u.a26 * q : NaN, pa: NaN, mag: u.bm, hub: hub, pax: NaN, v: NaN, z: NaN, m: 0, common: '', dist: ly, src: 1 });
    extra.ungc++;
  });
  console.log('UNGC rows', list.length, 'matched to OpenNGC', hit, 'added', extra.ungc);
})();

// ---- Milky Way globular clusters (Harris)
(function () {
  var L = read('harris.dat').split(/\r?\n/), p1 = {}, part = 0, i, l, hit = 0;
  for (i = 0; i < L.length; i++) {
    l = L[i];
    if (/Part I:/.test(l)) part = 1; else if (/Part II:/.test(l)) part = 2; else if (/Part III:/.test(l)) part = 3;
    if (!part || l.length < 30 || l[0] !== ' ' || /^\s+ID\s/.test(l)) continue;
    var id = l.slice(1, 11).trim(); if (!id || /^\(|^Key|^[a-z]/.test(id)) continue;
    if (part === 1) {
      var m = /(\d\d \d\d [\d.]+)\s+([+-]\d\d \d\d [\d.]*)\s+([\d.]+)\s+(-?[\d.]+)\s+([\d.]+)/.exec(l.slice(24)); if (!m) continue;
      p1[id] = { id: id, alt: l.slice(11, 24).trim(), ra: sexa(m[1]) * 15, dec: sexa(m[2]), kpc: +m[5] };
    } else if (part === 2 && p1[id]) p1[id].vt = num(l.slice(40, 46));
    else if (part === 3 && p1[id]) p1[id].rh = num(l.slice(64, 71));
  }
  Object.keys(p1).forEach(function (k) {
    var h = p1[k], ly = h.kpc * 1000 * LY;
    var g = nearest(h.ra, h.dec, ['GC', 'OC'], function (d) { return Math.max(2.5, 0.25 * (d.maj || 0)) / 60; });
    if (g) { g.dist = ly; g.src = 2; g.t = 'GC'; if (!g.common && h.alt && !/^M \d/.test(h.alt)) g.common = h.alt.replace(/^omega/, 'Omega').replace(/^47 Tuc$/, '47 Tucanae'); hit++; return; }
    deep.push({ id: h.id, name: h.id, t: 'GC', ra: h.ra, dec: h.dec, maj: h.rh === h.rh ? h.rh * 5 : NaN, min: NaN, pa: NaN, mag: h.vt, hub: '', pax: NaN, v: NaN, z: NaN, m: 0, common: h.alt && h.alt !== h.id ? h.alt : '', dist: ly, src: 2 });
    extra.harris++;
  });
  console.log('Harris clusters', Object.keys(p1).length, 'matched', hit, 'added', extra.harris);
})();

// ---- open clusters with Gaia distances (Cantat-Gaudin 2020)
(function () {
  var rows = read('ocl.tsv').split(/\r?\n/).filter(function (l) { return l && l[0] !== '#'; }).slice(3), hit = 0;
  var alias = { NGC: 'NGC', IC: 'IC', Melotte: 'Mel' };
  rows.forEach(function (l) {
    var c = l.split('\t'); if (c.length < 19) return;
    var name = c[1].trim(), ra = num(c[2]), dec = num(c[3]), r50 = num(c[6]), plx = num(c[12]), pc = num(c[18]);
    if (plx >= 1 || (!(pc > 0) && plx > 0.2)) pc = 1000 / (plx + 0.029);      // near clusters: the Gaia parallax itself (with its known 0.029 mas offset) is the best distance
    if (!(pc > 0)) return;
    var ly = pc * LY, m = /^([A-Za-z]+)_(\d+)(.*)$/.exec(name), g = null;
    if (m && alias[m[1]]) g = byId(alias[m[1]] + ('0000' + m[2]).slice(m[1] === 'Melotte' ? -3 : -4) + m[3]);
    if (g && Cosmo.sep(ra, dec, g.ra, g.dec) > 1.5) g = null;
    var named = !!g;
    if (!g) g = nearest(ra, dec, ['OC', 'CN', 'AS'], function (d) { return (d.t === 'AS' ? 2 : Math.max(3, Math.min(12, 0.3 * (d.maj || 0)))) / 60; });
    if (g) { if (!g.src || (named && !g.named)) { g.dist = ly; g.src = 3; g.named = named; hit++; } return; }
    deep.push({ id: name, name: name.replace(/_/g, ' '), t: 'OC', ra: ra, dec: dec, maj: r50 === r50 ? r50 * 60 * 3 : NaN, min: NaN, pa: NaN, mag: NaN, hub: '', pax: NaN, v: NaN, z: NaN, m: 0, common: '', dist: ly, src: 3 });
    extra.ocl++;
  });
  console.log('Gaia open clusters', rows.length, 'matched', hit, 'added', extra.ocl);
})();

// ---- planetary nebulae: parallax of the central star
deep.forEach(function (d) { if (!d.src && d.t === 'PN' && d.pax >= 0.3) { d.dist = 1000 / d.pax * LY; d.src = 4; } });

// ---- famous nebulae: published distances in light-years (values differ between papers by 5–20%)
var PUBLISHED = {
  NGC1952: 6500, NGC1976: 1344, NGC1982: 1344, NGC1977: 1350, NGC1973: 1350, NGC1975: 1350, NGC1980: 1350, NGC1981: 1350, NGC2068: 1350, NGC2071: 1350, NGC2024: 1350, NGC2023: 1350,
  IC0434: 1375, B033: 1375, NGC6523: 4100, NGC6611: 5700, IC4703: 5700, NGC6618: 5500, NGC6514: 4100, NGC7000: 2590, IC5070: 2590, IC5067: 2590,
  NGC6960: 2400, NGC6992: 2400, NGC6995: 2400, NGC6974: 2400, NGC6979: 2400, IC1340: 2400, NGC2237: 5000, NGC2238: 5000, NGC2239: 5000, NGC2246: 5000, NGC2244: 5000,
  NGC3372: 7500, NGC2070: 162000, NGC7635: 7100, NGC6888: 5000, NGC1499: 1000, IC0405: 1500, IC0443: 5000, NGC2264: 2350, NGC2261: 2500, NGC7023: 1300,
  NGC0281: 9200, IC1396: 2400, NGC6334: 5500, IC0349: 444, NGC1432: 444, NGC1435: 444, Mel022: 444, IC4604: 450, NGC1555: 470, NGC1909: 900, IC2118: 900,
  C099: 600, C009: 2400, C041: 153, IC2220: 1200, NGC1333: 980, IC0059: 550, IC0063: 550, NGC6726: 500, NGC6727: 500, NGC6729: 500, Mel111: 280, IC4715: 10000, NGC0650: 2500, NGC0651: 2500
};
// one nearby galaxy where the catalogue value is known to be too small: M 32 is a companion of M 31 (2.49 million light-years)
var OVERRIDE = { NGC0221: 2.49e6 };
Object.keys(OVERRIDE).forEach(function (id) { var d = byId(id); if (d) { d.dist = OVERRIDE[id]; d.src = 8; } });
var cmp = [];
Object.keys(PUBLISHED).forEach(function (id) {
  var d = byId(id); if (!d) return;
  if (d.src) { cmp.push(d.name + ' ' + SOURCES[d.src] + ' ' + Math.round(d.dist) + ' vs published ' + PUBLISHED[id]); return; }
  d.dist = PUBLISHED[id]; d.src = 8;
});
console.log('published-distance table used for', deep.filter(function (d) { return d.src === 8; }).length, '| already had a catalogue distance:\n  ' + cmp.join('\n  '));

// ---- other clusters and nebulae with a Gaia parallax in OpenNGC
deep.forEach(function (d) { if (!d.src && d.t !== 'G' && d.t !== 'GG' && d.t !== 'PN' && d.pax >= 0.25) { d.dist = 1000 / d.pax * LY; d.src = 4; } });

// ---- clusters and nebulae that sit inside a nearby galaxy (Magellanic Clouds, M 31, M 33 …) take that galaxy's distance
(function () {
  var hosts = deep.filter(function (d) { return d.t === 'G' && d.src === 1 && d.maj >= 10; }), n = 0;
  deep.forEach(function (d) {
    if (d.src || d.t === 'G' || d.t === 'GG') return;
    var best = null, i, h, s;
    for (i = 0; i < hosts.length; i++) {
      h = hosts[i]; if (Math.abs(h.dec - d.dec) > 7) continue;
      s = Cosmo.sep(d.ra, d.dec, h.ra, h.dec) * 60;
      if (s < 0.5 * h.maj && (!best || h.dist < best.dist)) best = h;
    }
    if (best) { d.dist = best.dist; d.src = 7; d.host = best.name; n++; }
  });
  console.log('placed inside a host galaxy', n);
})();

// ---- galaxies: cluster members, then the Hubble law
// Near us the speed is taken as seen from the Local Group (Yahil+ 1977), far away as seen against the cosmic background.
// The test below shows why: for near galaxies the Local Group speed gives much better distances.
var H0_LOCAL = 70;                                     // km/s/Mpc; the measured galaxies in this same data give 70.2
function vLG(v, ra, dec) { var g = Cosmo.lb(ra, dec), l = g[0] * Cosmo.D2R, b = g[1] * Cosmo.D2R; return v - 79 * Math.cos(l) * Math.cos(b) + 296 * Math.sin(l) * Math.cos(b) - 36 * Math.sin(b); }
function vFlow(v, ra, dec) { var a = vLG(v, ra, dec), w = Math.max(0, Math.min(1, (a - 3000) / 3000)); return (1 - w) * a + w * Cosmo.vCmb(v, ra, dec); }
function hubbleLy(v) { return Cosmo.comovingGly(v / Cosmo.C_KMS) * 1e9 * Cosmo.H0 / H0_LOCAL; }
(function () {
  var test = deep.filter(function (d) { return d.src === 1 && d.v === d.v && d.dist > 4e6 * LY; });
  function score(label, f) {
    var r = [], i, x;
    for (i = 0; i < test.length; i++) { x = f(test[i]); if (x > 50) r.push(Math.log(x / (test[i].dist / 1e6 / LY))); }
    r.sort(function (a, b) { return a - b; });
    var med = r[r.length >> 1], dev = r.map(function (x) { return Math.abs(x - med); }).sort(function (a, b) { return a - b; })[r.length >> 1];
    console.log('  ' + label + ': ' + r.length + ' galaxies, best H0 = ' + Math.exp(med).toFixed(1) + ' km/s/Mpc, typical error ' + (100 * (Math.exp(dev) - 1)).toFixed(0) + '%');
  }
  console.log('redshift-distance test against ' + test.length + ' galaxies with directly measured distances (4 to 11 Mpc):');
  score('speed against the cosmic background', function (d) { return Cosmo.vCmb(d.v, d.ra, d.dec); });
  score('speed from the Local Group (used)', function (d) { return vLG(d.v, d.ra, d.dec); });
  var nCl = 0, nZ = 0, nNo = 0;
  deep.forEach(function (d) {
    if (d.src || (d.t !== 'G' && d.t !== 'GG')) return;
    if (d.v === d.v) {
      if (Cosmo.sep(d.ra, d.dec, 187.706, 12.391) < 10 && d.v > -800 && d.v < 2700) { d.dist = 16.5e6 * LY; d.src = 6; d.host = 'Virgo Cluster'; nCl++; return; }
      if (Cosmo.sep(d.ra, d.dec, 54.621, -35.450) < 4 && d.v > 600 && d.v < 2300) { d.dist = 20.0e6 * LY; d.src = 6; d.host = 'Fornax Cluster'; nCl++; return; }
      var vc = vFlow(d.v, d.ra, d.dec);
      if (vc >= 500) { d.dist = hubbleLy(vc); d.src = 5; nZ++; return; }
    }
    nNo++;
  });
  console.log('galaxies: cluster members', nCl, 'from redshift', nZ, 'no distance', nNo);
  console.log('  spot checks: ' + ['NGC0224', 'NGC0221', 'NGC1068', 'NGC3623', 'NGC3992', 'NGC5866', 'NGC4889', 'NGC1275', 'NGC6166', 'NGC4038', 'NGC7331', 'NGC1365', 'NGC1316'].map(function (id) {
    var d = byId(id); return d ? d.name + ' ' + (d.dist / 1e6).toFixed(1) + ' Mly (' + SOURCES[d.src] + ')' : id + ' ?';
  }).join(', '));
})();

// ================================================================ 44,000 more galaxies: the 2MASS Redshift Survey
// Every galaxy brighter than K = 11.75 over 91% of the sky, each with a measured redshift. Those already in OpenNGC are skipped.
(function () {
  var rows = read('2mrs.tsv').split(/\r?\n/).filter(function (l) { return l && l[0] !== '#'; }).slice(3);
  var grid = {}, CELL = 0.05;                              // deep-sky galaxies filed by small patches of sky, to find neighbours fast
  function key(ra, dec) { return Math.floor(dec / CELL) + ':' + Math.floor(ra * Math.cos(dec * Cosmo.D2R) / CELL); }
  deep.forEach(function (d) { if (d.t !== 'G' && d.t !== 'GG') return; var k = key(d.ra, d.dec); (grid[k] = grid[k] || []).push(d); });
  function known(ra, dec) {
    var a = Math.floor(dec / CELL), b = Math.floor(ra * Math.cos(dec * Cosmo.D2R) / CELL), i, j, k, list;
    for (i = -1; i <= 1; i++) for (j = -1; j <= 1; j++) { list = grid[(a + i) + ':' + (b + j)]; if (!list) continue; for (k = 0; k < list.length; k++) if (Cosmo.sep(ra, dec, list[k].ra, list[k].dec) < Math.max(0.7, 0.2 * (list[k].maj || 0)) / 60) return true; }
    return false;
  }
  var HUBS = [''], out = [], skipped = 0, noDist = 0, nCl = 0;
  rows.forEach(function (l) {
    var c = l.split('\t'); if (c.length < 8) return;
    var ra = num(c[1]), dec = num(c[2]), kt = num(c[3]), riso = num(c[4]), ba = num(c[5]), type = c[6], cz = num(c[7]);
    if (!(ra === ra) || !(dec === dec)) return;
    if (known(ra, dec)) { skipped++; return; }
    var T = parseInt(type.slice(0, 2), 10), bar = type[2], hub = '';
    if (T === T) {
      if (T <= -5) hub = 'E'; else if (T <= -1) hub = 'S0'; else if (T === 0) hub = 'S0-a';
      else if (T <= 9) hub = 'S' + (bar === 'B' ? 'B' : bar === 'X' ? 'AB' : '') + ['a', 'ab', 'b', 'bc', 'c', 'cd', 'd', 'dm', 'm'][T - 1];
      else if (T === 10) hub = 'I';
    }
    var hi = HUBS.indexOf(hub); if (hi < 0) { hi = HUBS.length; HUBS.push(hub); }
    var mly = 0;
    if (cz === cz) {
      if (Cosmo.sep(ra, dec, 187.706, 12.391) < 10 && cz > -800 && cz < 2700) { mly = 16.5 * LY; nCl++; }
      else if (Cosmo.sep(ra, dec, 54.621, -35.450) < 4 && cz > 600 && cz < 2300) { mly = 20.0 * LY; nCl++; }
      else { var vc = vFlow(cz, ra, dec); if (vc >= 500) mly = hubbleLy(vc) / 1e6; }
    }
    if (!mly) noDist++;
    out.push({ ra: ra, dec: dec, mly: mly, k: kt, maj: riso === riso ? 2 * Math.pow(10, riso) / 60 : 0.8, q: ba === ba ? ba : 1, hub: hi });
  });
  out.sort(function (a, b) { return a.k - b.k; });
  var REC = 14, buf = Buffer.alloc(out.length * REC), i, g, o;
  for (i = 0; i < out.length; i++) {
    g = out[i]; o = i * REC;
    buf.writeUIntLE(Math.round(g.ra / 360 * 16777216) % 16777216, o, 3); buf.writeUIntLE(Math.round((g.dec + 90) / 180 * 16777215), o + 3, 3);
    buf.writeFloatLE(g.mly, o + 6);
    buf.writeUInt8(Math.max(0, Math.min(255, Math.round(g.k * 20))), o + 10);            // K magnitude x20
    buf.writeUInt8(Math.max(1, Math.min(255, Math.round(g.maj * 20))), o + 11);         // long size in arcminutes x20
    buf.writeUInt8(Math.max(30, Math.min(255, Math.round(g.q * 255))), o + 12);        // short size / long size x255
    buf.writeUInt8(g.hub, o + 13);
  }
  var txt = '// GENERATED by tools/build_universe.js - do not edit by hand.\n' +
    '// Galaxies of the 2MASS Redshift Survey (Huchra et al. 2012, ApJS 199, 26) that are not already in js/uni-deep.js. Table from VizieR (CDS, Strasbourg).\n' +
    '// This work makes use of data products from the Two Micron All Sky Survey (University of Massachusetts and IPAC/Caltech, funded by NASA and the NSF).\n' +
    '// Each galaxy is 14 bytes, brightest first: RA (3 bytes), Dec (3), distance in millions of light-years as float32 (0 = not known),\n' +
    '// K magnitude x20, long size in arcminutes x20, short/long size x255, galaxy class number (index into "hubs").\n' +
    'var UNI_GALAXIES = {n:' + out.length + ',rec:' + REC + ',hubs:' + js(HUBS) + ',\nb64:"' + buf.toString('base64') + '"};\n';
  fs.writeFileSync(path.join(OUT, 'uni-galaxies.js'), txt);
  var far = out.reduce(function (m, g) { return Math.max(m, g.mly); }, 0), med = out.map(function (g) { return g.mly; }).filter(Boolean).sort(function (a, b) { return a - b; });
  console.log('2MASS Redshift Survey rows', rows.length, 'already in OpenNGC', skipped, 'added', out.length, '(cluster members ' + nCl + ', no distance ' + noDist + ')',
    'median distance', med[med.length >> 1].toFixed(0), 'Mly, farthest', far.toFixed(0), 'Mly -> uni-galaxies.js', (txt.length / 1e6).toFixed(2), 'MB');
})();

(function () {
  var bySrc = {}, byType = {};
  deep.forEach(function (d) { bySrc[SOURCES[d.src]] = (bySrc[SOURCES[d.src]] || 0) + 1; byType[d.t] = (byType[d.t] || 0) + 1; });
  console.log('deep-sky objects', deep.length, byType, bySrc);
  var mm = deep.filter(function (d) { return d.m; }).sort(function (a, b) { return a.m - b.m; });
  console.log('Messier objects', mm.length, 'without distance:', mm.filter(function (d) { return !d.src; }).map(function (d) { return 'M' + d.m; }).join(' ') || 'none');
  console.log(mm.map(function (d) { return 'M' + d.m + ' ' + d.t + ' ' + (d.dist >= 1e6 ? (d.dist / 1e6).toFixed(1) + 'Mly' : Math.round(d.dist) + 'ly') + ' ' + SOURCES[d.src]; }).join(' | '));
  deep.sort(function (a, b) { return (a.mag === a.mag ? a.mag : 99) - (b.mag === b.mag ? b.mag : 99); });
  var rows = deep.map(function (d) {
    return [d.name, TYPES.indexOf(d.t), fix(d.ra, 4), fix(d.dec, 4), sig(d.maj, 4), sig(d.min, 4), d.pa === d.pa ? Math.round(d.pa) : null, sig(d.mag, 4), d.hub || null,
      d.src ? sig(d.dist, 5) : null, d.src || null, d.m || null, d.common || null, d.host || null];
  });
  var txt = '// GENERATED by tools/build_universe.js - do not edit by hand.\n' +
    '// Galaxies, nebulae and star clusters. Positions, sizes, shapes and brightness: OpenNGC by Mattia Verga (CC BY-SA 4.0), https://github.com/mattiaverga/OpenNGC\n' +
    '// Distances: Karachentsev+ 2013 (nearby galaxies), Harris 1996, 2010 edition (globular clusters, https://physics.mcmaster.ca/~harris/mwgc.dat),\n' +
    '// Cantat-Gaudin+ 2020 (open clusters from Gaia), Gaia parallaxes listed in OpenNGC, and the Hubble law for far galaxies. Tables from VizieR (CDS, Strasbourg).\n' +
    '// Licence of this data file: CC BY-SA 4.0.\n' +
    '// Each row: name, kind, RA°, Dec°, long size (arcmin), short size, angle, magnitude, galaxy class, distance (light-years), where the distance comes from, Messier number, common name, host.\n' +
    'var UNI_DEEP = {types:' + js(TYPES) + ',sources:' + js(SOURCES) + ',o:[\n' + rows.map(function (r) { while (r.length && r[r.length - 1] == null) r.pop(); return js(r); }).join(',\n') + '\n]};\n';
  fs.writeFileSync(path.join(OUT, 'uni-deep.js'), txt);
  console.log('-> uni-deep.js', (txt.length / 1e6).toFixed(2), 'MB');
})();

// ================================================================ planets round other stars
(function () {
  var lines = read('planets.csv').split(/\r?\n/), H = csv(lines[0], ','), ix = {}, i, c, hosts = {}, order = [], METHODS = [];
  H.forEach(function (h, k) { ix[h] = k; });
  for (i = 1; i < lines.length; i++) {
    if (!lines[i]) continue; c = csv(lines[i], ',');
    var hn = c[ix.hostname], h = hosts[hn];
    if (!h) {
      var hip = +(/(\d+)/.exec(c[ix.hip_name] || '') || [0, 0])[1], hd = +(/(\d+)/.exec(c[ix.hd_name] || '') || [0, 0])[1];
      var si = hip && hipIx[hip] != null ? hipIx[hip] : hd && hdIx[hd] != null ? hdIx[hd] : -1;
      h = hosts[hn] = [hn, fix(num(c[ix.ra]), 4), fix(num(c[ix.dec]), 4), sig(num(c[ix.sy_dist]), 5), sig(num(c[ix.sy_vmag]), 4), sig(num(c[ix.st_teff]), 4), sig(num(c[ix.st_rad]), 3),
        sig(num(c[ix.st_mass]), 3), sig(num(c[ix.st_lum]), 3), c[ix.st_spectype] || null, si >= 0 ? si : null, +c[ix.sy_snum] || 1, []];
      order.push(hn);
    }
    var mi = METHODS.indexOf(c[ix.discoverymethod]); if (mi < 0) { mi = METHODS.length; METHODS.push(c[ix.discoverymethod]); }
    h[12].push([c[ix.pl_letter], mi, +c[ix.disc_year] || null, sig(num(c[ix.pl_orbper]), 5), sig(num(c[ix.pl_orbsmax]), 4), sig(num(c[ix.pl_rade]), 3), sig(num(c[ix.pl_bmasse]), 3),
      sig(num(c[ix.pl_orbeccen]), 2), sig(num(c[ix.pl_eqt]), 3), sig(num(c[ix.pl_insol]), 3)]);
  }
  var rows = order.map(function (k) {
    var h = hosts[k];
    h[12].sort(function (a, b) { return (a[4] || a[3] / 1e4 || 1e9) - (b[4] || b[3] / 1e4 || 1e9); });
    h[12] = h[12].map(function (p) { while (p.length && p[p.length - 1] == null) p.pop(); return p; });
    return h;
  });
  var np = rows.reduce(function (s, h) { return s + h[12].length; }, 0);
  var txt = '// GENERATED by tools/build_universe.js - do not edit by hand.\n' +
    '// Planets round other stars: NASA Exoplanet Archive, Planetary Systems Composite Parameters table, fetched ' + new Date().toISOString().slice(0, 10) + '.\n' +
    '// https://exoplanetarchive.ipac.caltech.edu  (operated by Caltech under contract with NASA)\n' +
    '// Each star: name, RA°, Dec°, distance (parsecs), magnitude, temperature (K), radius (Suns), mass (Suns), log10 brightness (Suns), spectral type,\n' +
    '// number in the star file, stars in the system, planets. Each planet: letter, how found, year, period (days), orbit size (AU), radius (Earths),\n' +
    '// mass (Earths), orbit stretch, temperature (K), sunlight (Earth = 1).\n' +
    'var UNI_PLANETS = {methods:' + js(METHODS) + ',hosts:[\n' + rows.map(js).join(',\n') + '\n]};\n';
  fs.writeFileSync(path.join(OUT, 'uni-planets.js'), txt);
  console.log('planet systems', rows.length, 'planets', np, 'linked to a catalogue star', rows.filter(function (h) { return h[10] != null; }).length, '-> uni-planets.js', (txt.length / 1e6).toFixed(2), 'MB');
})();
