// Measures the Jupiter-past-Earth scenarios found by tools/jupiter_scenarios.js.
//   Run:  node tools/jupiter_report.js                 first-pass table for every distance
//         node tools/jupiter_report.js long 1000000    long follow-up (both scenarios) for one closest-pass distance in km
const path = require('path'), fs = require('fs'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const P = require(path.join(ROOT, 'js', 'physics.js')), E = require(path.join(ROOT, 'js', 'encounter.js'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8') + '\nthis.__D = SOLAR_DATA;', ctx);
const DATA = ctx.__D, AU = P.AU_KM, KMS = E.KMS, SUN = 0, EARTH = 3, MOON = 4, JUP = 6, CAP = 0.04, ETA = 0.012;
const S = JSON.parse(fs.readFileSync(path.join(__dirname, 'jupiter_scenarios.json'), 'utf8'));
const NAMES = DATA.bodies.map(b => b.name), R_SUN_AU = DATA.bodies[0].radius / AU, R_JUP = DATA.bodies[6].radius;
const realAt = jd => { const s = P.loadReal(DATA, jd, { gr: true, cap: CAP }); s.collide = true; return s; };
const D = jd => P.formatJd(jd, true), f = (x, n) => Number(x).toFixed(n);
const hms = s => { const x = Math.round(s), sg = x < 0 ? '-' : ''; const a = Math.abs(x); return sg + Math.floor(a / 3600) + ' h ' + String(Math.floor(a % 3600 / 60)).padStart(2, '0') + ' m ' + String(a % 60).padStart(2, '0') + ' s'; };
const span = d => d < 2 / 24 ? f(d * 1440, 0) + ' min' : d < 2 ? f(d * 24, 1) + ' h' : f(d, 1) + ' d';
const tempC = (dAU) => Math.round(Math.pow(1361 / (dAU * dAU) * (1 - 0.306) / (4 * 5.670374e-8), 0.25) - 273.15);
const MU = (DATA.bodies[0].gm + DATA.bodies[3].gm) * P.GM_SCALE;
function solarDay(o) {                                    // noon-to-noon day from the orbit; Earth's own spin (23 h 56 m 4 s) is left unchanged
  if (!o || !o.bound) return null;
  const SID = 86164.0905, spin = 2 * Math.PI / SID, hh = Math.sqrt(MU * o.a * (1 - o.e * o.e)), day = r => 2 * Math.PI / (spin - hh / (r * r) / 86400);
  return { mean: SID / (1 - SID / (o.period * 86400)), longest: day(o.peri), shortest: day(o.apo) };
}
const get = (sc, km) => S.cases.find(c => c.scenario === sc && c.passKm === km);
function start(c) {
  const base = realAt(c.jd), s = base.clone(); s.collide = true;
  const pl = { mover: JUP, target: EARTH, sun: SUN, kids: [], dX: [0, 0, 0], v: c.vel, T: c.T, t0: c.jd, tAim: c.jd + c.T };
  E.applyPlan(s, pl); P.accel(s);
  return { base, s, pl, mon: new E.Monitor(s, JUP, EARTH, { geoAlbedo: 0.538 }), events: [] };
}
function advance(R, tEnd, each) {
  const s = R.s;
  while (s.t < tEnd) { const ev = P.step(s, P.chooseDt(s, CAP, ETA)); if (ev) { ev.jupSpeed = R.mon.vs * KMS; R.events.push(ev); } R.mon.update(s); if (each) each(s); }
}
const fateTxt = (fa) => fa.code === 'sun' ? 'circles the Sun' : fa.code === 'orbits' ? 'circles ' + NAMES[fa.around] : fa.code === 'escape' ? 'thrown out (' + f(fa.vInfKms, 1) + ' km/s)' : fa.code === 'gone' ? 'destroyed' : fa.code;

if (process.argv[2] !== 'long') {
  for (const sc of ['A', 'B']) {
    console.log('\n===== Scenario ' + sc + ': Jupiter ' + S.cases.find(c => c.scenario === sc).name + ' — the pass by Earth, read 400 days later =====');
    const only = process.argv[2] === 'only' ? process.argv.slice(3).map(Number) : null;      // node tools/jupiter_report.js only 143000 162000
    for (const c of S.cases.filter(x => x.scenario === sc && (!only || only.includes(x.passKm))).sort((a, b) => a.passKm - b.passKm)) {
      const R = start(c); advance(R, c.jd + c.T + 400);
      const r = E.summarize(R.base, R.s, R.mon, R.pl, R.events), b = r.before, a = r.after, ok = r.fate.code === 'sun' && a;
      const sd0 = solarDay(b), sd1 = ok ? solarDay(a) : null, jl = E.describeOrbit(R.base, JUP, SUN);
      console.log('\n-- closest pass asked: ' + c.passKm.toLocaleString('en-US') + ' km (centre to centre) --');
      console.log('   launch ' + D(c.jd) + ': Jupiter keeps ' + f(c.speedKms, 2) + ' km/s, direction turned ' + f(c.turnDeg, 1) + '°; flight ' + f(c.T, 1) + ' days');
      console.log('   closest pass ' + D(r.tMin) + ': ' + Math.round(r.dMinKm).toLocaleString('en-US') + ' km = ' + f(r.dMinKm / 384400, 2) + ' Moon distances, ' + Math.round(r.dMinKm - R_JUP - 6371).toLocaleString('en-US') + ' km surface to cloud tops; passing speed ' + f(r.vMinKms, 1) + ' km/s');
      console.log('   pull: strongest ' + r.pullMax.toExponential(2) + ' m/s² = ' + f(r.pullVsSun, 1) + ' x Sun; above half for ' + span(r.halfDays) + '; push ' + f(r.pushKms, 2) + ' km/s, along path ' + f(r.pushAlongKms, 2) + ' km/s');
      console.log('   break-up distance ' + Math.round(r.rocheKm).toLocaleString('en-US') + ' km -> ' + (r.insideRoche ? 'INSIDE: Earth would be pulled apart' : 'outside') + '; tide (low to high) about ' + (r.tideM > 2000 ? f(r.tideM / 1000, 1) + ' km' : f(r.tideM, 1) + ' m') + '; stretch at surface ' + r.tideAcc.toExponential(2) + ' m/s² = ' + f(100 * r.tideAcc / 9.81, 3) + '% of weight');
      console.log('   Earth after: ' + fateTxt(r.fate) + (ok ? '; year ' + f(b.period, 2) + ' -> ' + f(a.period, 2) + ' d; distance ' + f(a.peri, 3) + ' to ' + f(a.apo, 3) + ' AU (shape ' + f(a.e, 3) + '); average speed ' + f(b.meanKms, 2) + ' -> ' + f(a.meanKms, 2) + ' km/s' : ''));
      if (ok) console.log('   sunlight ' + f(100 / (a.peri * a.peri), 0) + '% to ' + f(100 / (a.apo * a.apo), 0) + '% of today; temperature (no greenhouse) ' + tempC(a.peri) + ' to ' + tempC(a.apo) + ' °C (today ' + tempC(b.peri) + ' to ' + tempC(b.apo) + ')');
      console.log('   Moon: ' + (r.moons.length ? fateTxt(r.moons[0].fate) + (r.moons[0].fate.code === 'orbits' ? ', one lap ' + f(r.moons[0].before, 2) + ' -> ' + f(r.moons[0].fate.period, 2) + ' d' : '') : '-'));
      console.log('   day (noon to noon): today mean ' + hms(sd0.mean) + ', longest ' + hms(sd0.longest) + ', shortest ' + hms(sd0.shortest) + (sd1 ? '  ->  after: mean ' + hms(sd1.mean) + ', longest ' + (sd1.longest > 0 && sd1.longest < 864000 ? hms(sd1.longest) : 'no limit (near the Sun, Earth swings round it faster than it turns)') + ', shortest ' + hms(sd1.shortest) : ''));
      const li = r.light;
      console.log('   Jupiter in the sky at its brightest (' + D(li.t) + '): ' + f(li.angDeg, 1) + '° wide (Moon 0.5°), ' + f(li.litPct, 0) + '% lit, ' + f(li.elongDeg, 0) + '° from the Sun; light ' + (100 * li.max).toPrecision(3) + '% of full sunlight');
      console.log('   that light stays above: a dull day (1%) for ' + span(li.daysDay) + '; twilight for ' + span(li.daysTwilight) + '; a full Moon for ' + span(li.daysMoon));
      if (r.events.length) console.log('   events: ' + r.events.map(e => NAMES[e.absorbed] + ' hits ' + NAMES[e.absorber] + ' ' + D(e.t) + (e.absorbed === JUP ? ' at ' + f(e.jupSpeed, 0) + ' km/s' : '')).join('; '));
      console.log('   Jupiter 400 d later: ' + fateTxt(r.moverFate) + (r.moverFate.code === 'sun' ? ', ' + f(r.moverFate.peri, 4) + ' to ' + f(r.moverFate.apo, 2) + ' AU, lap ' + f(r.moverFate.period / 365.25, 2) + ' yr' : '') + (r.perihelia.length ? '; nearest to Sun ' + D(r.perihelia[0].t) + ' at ' + f(r.perihelia[0].au, 4) + ' AU = ' + f(r.perihelia[0].au / R_SUN_AU, 1) + ' Sun radii, ' + f(r.perihelia[0].kms, 0) + ' km/s' : ''));
      console.log('   Sun: speed against the system centre ' + f(r.sun.v0, 1) + ' -> at most ' + f(r.sun.vMax, 1) + ' m/s (' + D(r.sun.tMax) + '); mass ' + (r.sun.massGainPct > 0 ? '+' + f(r.sun.massGainPct, 4) + '%' : 'unchanged'));
    }
  }
} else {
  const km = +process.argv[3] || 1e6, years = +process.argv[4] || 60;
  for (const sc of ['A', 'B']) {
    const c = get(sc, km), R = start(c), tEnd = c.jd + years * 365.25;
    console.log('\n===== Scenario ' + sc + ' (' + c.name + '), closest pass ' + km.toLocaleString('en-US') + ' km — followed for ' + years + ' years from ' + D(c.jd) + ' =====');
    const others = [1, 2, 5, 7, 8, 9].map(k => new E.Monitor(R.s, JUP, k)), marks = [1, 2, 5, 10, 20, 40, years].filter(y => y <= years).map(y => c.jd + c.T + y * 365.25), snaps = [];
    let mi = 0; const sunStart = [R.s.x[0], R.s.x[1], R.s.x[2]];
    advance(R, tEnd, s => { others.forEach(m => m.update(s)); if (mi < marks.length && s.t >= marks[mi]) { snaps.push({ t: s.t, yr: [1, 2, 5, 10, 20, 40, years][mi], rows: [1, 2, 3, 4, 5, 7, 8, 9, 10].map(k => ({ k, o: E.describeOrbit(s, k, SUN), fa: E.fateOf(s, k, SUN, k === MOON ? [EARTH, JUP] : [JUP]) })), jup: E.fateOf(s, JUP, SUN, []) }); mi++; } });
    const r = E.summarize(R.base, R.s, R.mon, R.pl, R.events);
    console.log('events: ' + (r.events.length ? r.events.map(e => NAMES[e.absorbed] + ' hits ' + NAMES[e.absorber] + ' on ' + D(e.t) + (e.absorbed === JUP ? ' at ' + f(e.jupSpeed, 0) + ' km/s' : '')).join('; ') : 'no collisions'));
    console.log('Sun: speed against the system centre ' + f(r.sun.v0, 1) + ' m/s at the start, at most ' + f(r.sun.vMax, 1) + ' m/s on ' + D(r.sun.tMax) + '; mass ' + (r.sun.massGainPct > 0 ? '+' + f(r.sun.massGainPct, 4) + '%' : 'unchanged'));
    console.log('Jupiter nearest to the Sun: ' + (r.perihelia.length ? r.perihelia.slice(0, 8).map(p => D(p.t) + ' ' + f(p.au, 4) + ' AU (' + f(p.au / R_SUN_AU, 1) + ' Sun radii) ' + f(p.kms, 0) + ' km/s').join(' | ') : 'none'));
    const near = r.passes.filter(p => p.km < 0.5 * AU);
    console.log('Jupiter passes within 0.5 AU of Earth (' + near.length + '): ' + near.map(p => D(p.t) + ' ' + (p.km / 1e6).toFixed(2) + ' M km at ' + f(p.kms, 0) + ' km/s').join(' | '));
    others.forEach(m => { const best = m.passes.slice().sort((a, b) => a.d - b.d)[0]; if (best) console.log('  nearest pass of Jupiter to ' + NAMES[m.it] + ': ' + (best.d * AU / 1e6).toFixed(2) + ' M km on ' + D(best.t) + (m.ended ? '  (pair ended)' : '')); });
    for (const sn of snaps) {
      console.log('--- ' + sn.yr + ' years after the pass (' + D(sn.t) + '): Jupiter ' + fateTxt(sn.jup) + (sn.jup.code === 'sun' ? ' ' + f(sn.jup.peri, 3) + '–' + f(sn.jup.apo, 2) + ' AU, lap ' + f(sn.jup.period / 365.25, 2) + ' yr' : ''));
      console.log('    ' + sn.rows.map(x => NAMES[x.k] + ': ' + (x.fa.code === 'sun' && x.o ? f(x.o.period, x.o.period < 1000 ? 1 : 0) + ' d, ' + f(x.o.peri, 2) + '–' + f(x.o.apo, 2) + ' AU' : fateTxt(x.fa))).join(' | '));
    }
    const b0 = [1, 2, 3, 5, 7, 8, 9, 10].map(k => NAMES[k] + ' ' + f(E.describeOrbit(R.base, k, SUN).period, 1) + ' d');
    console.log('    (real values at the start: ' + b0.join(', ') + ')');
  }
}
