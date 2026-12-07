// Accuracy check for the Encounter lab (js/encounter.js).   Run:  node tools/validate_encounter.js
// Part 1 compares fly-bys of two lone bodies with the exact textbook solution (a hyperbola).
// Part 2 checks that the aiming calculation really delivers the planet to the requested point.
const path = require('path'), fs = require('fs'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const P = require(path.join(ROOT, 'js', 'physics.js')), E = require(path.join(ROOT, 'js', 'encounter.js'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8') + '\nthis.__D = SOLAR_DATA;', ctx);
const DATA = ctx.__D, AU = P.AU_KM, KMS = E.KMS;
let bad = 0;
const pc = (a, b) => 100 * (a - b) / b;
const chk = (ok) => { if (!ok) bad++; return ok ? '' : '  <-- CHECK'; };

console.log('1. Fly-by of two lone bodies (Jupiter mass and Earth mass, no Sun) against the exact hyperbola');
console.log('   speed    closest pass: simulated / exact (km)       error     push on Earth: simulated / exact (km/s)   error    orbit shape kept   steps');
const gmJ = DATA.bodies[6].gm * P.GM_SCALE, gmE = DATA.bodies[3].gm * P.GM_SCALE;
for (const v of [5, 20, 80, 320, 1000]) {
  const s = new P.System(8); s.gr = false; s.collide = false;
  const D = 0.5, b = 2e6 / AU;
  s.add(gmJ, 0, [0, 0, 0, 0, 0, 0]); s.add(gmE, 0, [-D, b, 0, v / KMS, 0, 0]);
  P.accel(s);
  const el0 = E.orbitAbout(s, 1, 0), v0 = [s.v[3], s.v[4], s.v[5]], mon = new E.Monitor(s, 0, 1);
  let steps = 0, passed = false;
  while (steps < 5e6) {
    P.step(s, P.chooseDt(s, 0.04, 0.012)); mon.update(s); steps++;
    const d = E.dist(s, 0, 1); if (d < 0.9 * D) passed = true; if (passed && d >= D) break;
  }
  const el1 = E.orbitAbout(s, 1, 0), dv = Math.hypot(s.v[3] - v0[0], s.v[4] - v0[1], s.v[5] - v0[2]) * KMS, imp = Math.hypot(...mon.imp) * KMS;
  // exact turn of the relative velocity between the same two distances on the hyperbola
  const mu = gmJ + gmE, e = el0.e, p = el0.a * (1 - e * e), f = Math.acos(Math.max(-1, Math.min(1, (p / D - 1) / e)));
  const vx = -Math.sin(f), vy = e + Math.cos(f), turn = 2 * Math.atan2(Math.abs(vx), vy) * 0 + Math.acos(((-vx) * vx + vy * vy) / (vx * vx + vy * vy));
  const speedAtD = Math.sqrt(mu * (2 / D - 1 / el0.a)), dvExact = 2 * speedAtD * Math.sin(turn / 2) * gmJ / mu * KMS;
  const e1 = pc(mon.dMin, el0.peri), e2 = pc(dv, dvExact), e3 = pc(imp, dv), eShape = Math.abs(el1.e - el0.e) / el0.e;
  console.log('  ' + String(v).padStart(5) + ' km/s   ' + (mon.dMin * AU).toFixed(0).padStart(10) + ' / ' + (el0.peri * AU).toFixed(0).padStart(10) + '   ' + e1.toExponential(1).padStart(9) + ' %   '
    + dv.toFixed(5).padStart(10) + ' / ' + dvExact.toFixed(5).padStart(10) + '   ' + e2.toExponential(1).padStart(9) + ' %   ' + eShape.toExponential(1).padStart(8) + '   ' + String(steps).padStart(7)
    + chk(Math.abs(e1) < 0.02 && Math.abs(e2) < 0.01 && Math.abs(e3) < 0.05 && eShape < 1e-6));
}
console.log('   (the push measured by adding up the pull moment by moment must equal the real change in velocity; checked too)');

console.log('\n2. Real Solar System, 2 December 2026: Jupiter sent to pass 5 million km from Earth (closest point), behind it');
const jd = P.dateToJd(2026, 12, 2, 0, 0, 0), base = P.loadReal(DATA, jd, { gr: true });
function trial(label, o) {
  const t0 = Date.now(), pl = E.plan(base, Object.assign({ mover: 6, target: 3, passKm: 5e6, passSide: 'behind' }, o));
  if (!pl.ok) { console.log('  ' + label.padEnd(30) + ' no path: ' + pl.msg); bad++; return null; }
  const c = base.clone(); c.collide = false; E.applyPlan(c, pl); P.integrateTo(c, pl.tAim, 0.04, 0.012);
  const got = E.dist(c, 6, 3) * AU, tPlan = Date.now() - t0;
  const run = new E.Runner(base, pl, 365.25, 0.04); while (!run.advance(1000)) { /* keep going */ }
  const r = run.result();
  console.log('  ' + label.padEnd(30) + ' arrives after ' + pl.T.toFixed(1).padStart(6) + ' d; closest pass ' + (r.dMinKm / 1e6).toFixed(4) + ' million km (asked 5), ' + ((r.tMin - pl.tAim) * 24).toFixed(2) + ' h from the planned time' + chk(Math.abs(got - 5e6) < 5000 && Math.abs(r.dMinKm - 5e6) < 5000)
    + '   tries ' + pl.iters + '   solve ' + tPlan + ' ms   run ' + (Date.now() - t0 - tPlan) + ' ms');
  return { pl, r };
}
const rows = [];
rows.push(['from its real place, 30 km/s', trial('from its real place, 30 km/s', { start: 'now', speedKms: 30 })]);
for (const v of [5, 10, 20, 40, 80, 160, 320]) rows.push([v + ' km/s from 0.5 AU', trial(v + ' km/s from 0.5 AU away', { start: 'placed', startDist: 0.5, startSide: 'out', speedKms: v })]);

console.log('\n3. What those encounters do to Earth (push measured over the pass; orbit read one year later)');
console.log('   case                           closest pass     at speed   strongest pull   vs Sun   lasted    push on Earth   along its path   new year    orbit shape   Moon');
for (const [label, t] of rows) {
  if (!t) continue; const r = t.r;
  const moon = r.moons.length ? { orbits: r.moons[0].fate.around === 3 ? 'kept' : 'taken by Jupiter', sun: 'lost (orbits Sun)', escape: 'lost (escaping)', gone: 'destroyed' }[r.moons[0].fate.code] : '-';
  const yr = r.fate.code === 'sun' ? r.fate.period.toFixed(1) + ' d' : r.fate.code === 'orbits' ? 'circles Jupiter' : r.fate.code === 'escape' ? 'escaping' : r.fate.code;
  console.log('   ' + label.padEnd(30) + (r.dMinKm / 1e6).toFixed(3).padStart(7) + ' M km' + r.vMinKms.toFixed(1).padStart(10) + ' km/s' + r.pullMax.toExponential(2).padStart(12) + ' m/s²'
    + r.pullVsSun.toFixed(2).padStart(8) + 'x' + r.halfDays.toFixed(3).padStart(8) + ' d' + r.pushKms.toFixed(2).padStart(10) + ' km/s' + r.pushAlongKms.toFixed(2).padStart(11) + ' km/s'
    + yr.padStart(16) + (r.after && r.fate.code === 'sun' ? r.after.e.toFixed(3) : '-').padStart(10) + '     ' + moon);
}
console.log(bad ? '\n' + bad + ' check(s) outside tolerance' : '\nAll checks passed');
process.exit(bad ? 1 : 0);
