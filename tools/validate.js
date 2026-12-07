// Accuracy check: integrate the engine from one JPL epoch to another and compare with JPL's own answer.
// Usage:  node tools/validate.js            (default checks)
//         node tools/validate.js --all      (every 5-year segment 1800-2200)
const P = require('../js/physics.js');
const DATA = require('../js/data.js');

function compare(sys, idx) {
  const out = [];
  DATA.bodies.forEach((B, b) => {
    const ref = DATA.states[B.key][idx];
    const dx = sys.x[3 * b] - ref[0], dy = sys.x[3 * b + 1] - ref[1], dz = sys.x[3 * b + 2] - ref[2];
    const errKm = Math.hypot(dx, dy, dz) * P.AU_KM;
    // angle as seen from the Sun (or from Earth for the Moon)
    const c = B.key === 'moon' ? 3 : 0;
    const rc = DATA.states[DATA.bodies[c].key][idx];
    const dist = Math.hypot(ref[0] - rc[0], ref[1] - rc[1], ref[2] - rc[2]) * P.AU_KM;
    out.push({ name: B.name, errKm, arcsec: b === 0 ? 0 : (errKm / dist) * 206265 });
  });
  return out;
}

function run(fromIdx, toIdx, opts) {
  const s = P.loadEpoch(DATA, fromIdx, opts);
  const e0 = P.energy(s);
  const t0 = Date.now();
  P.integrateTo(s, DATA.epochs[toIdx], (opts && opts.cap) || 0.04);
  const ms = Date.now() - t0;
  return { rows: compare(s, toIdx), dE: Math.abs((P.energy(s) - e0) / e0), ms };
}

function show(title, r) {
  console.log('\n' + title + `   (energy drift ${r.dE.toExponential(1)}, ${r.ms} ms)`);
  r.rows.forEach((x) => console.log('  ' + x.name.padEnd(9) + x.errKm.toFixed(1).padStart(14) + ' km' + (x.arcsec ? x.arcsec.toFixed(3).padStart(12) + '"' : '')));
}

const idxOf = (jd) => DATA.epochs.findIndex((e) => Math.abs(e - jd) < 1e-6);
const J2000 = idxOf(2451545.0);
const label = (i) => P.formatJd(DATA.epochs[i]);

if (process.argv.includes('--all')) {
  const worst = DATA.bodies.map(() => 0);
  for (let i = 0; i + 1 < DATA.epochs.length; i++) {
    const r = run(i, i + 1);
    r.rows.forEach((x, b) => { worst[b] = Math.max(worst[b], x.errKm); });
  }
  console.log('Worst error over every 5-year segment 1800-2200 (km):');
  DATA.bodies.forEach((B, b) => console.log('  ' + B.name.padEnd(9) + worst[b].toFixed(1).padStart(12)));
} else {
  show(`5 years   ${label(J2000)} -> ${label(J2000 + 1)}   [relativity ON]`, run(J2000, J2000 + 1));
  show(`5 years   ${label(J2000)} -> ${label(J2000 + 1)}   [relativity OFF]`, run(J2000, J2000 + 1, { gr: false }));
  show(`5 years backwards ${label(J2000)} -> ${label(J2000 - 1)}`, run(J2000, J2000 - 1));
  show(`25 years  ${label(J2000)} -> ${label(J2000 + 5)}`, run(J2000, J2000 + 5));
  show(`100 years ${label(J2000)} -> ${label(J2000 + 20)}`, run(J2000, J2000 + 20));
  show(`5 years, half step (0.02 d)`, run(J2000, J2000 + 1, { cap: 0.02 }));
}
