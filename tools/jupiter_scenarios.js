// Jupiter falls past Earth at its own present speed — works out the launch for each scenario and measures the result.
//   Run:  node tools/jupiter_scenarios.js            (prints the tables and writes tools/jupiter_scenarios.json)
//
// Rule of the scenario: Jupiter keeps exactly the speed it has around the Sun. Only the DIRECTION of its motion is
// turned. Everything after that is gravity. The program searches for the start date and direction so that Jupiter
//   (1) passes Earth at a chosen closest distance, behind Earth, and
//   (2) then either falls into the Sun (scenario A) or misses it by 0.05 AU (scenario B).
const path = require('path'), fs = require('fs'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const P = require(path.join(ROOT, 'js', 'physics.js')), E = require(path.join(ROOT, 'js', 'encounter.js'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8') + '\nthis.__D = SOLAR_DATA;', ctx);
const DATA = ctx.__D, AU = P.AU_KM, KMS = E.KMS, SUN = 0, EARTH = 3, JUP = 6, CAP = 0.04, ETA = 0.012;
const JD_NOW = P.dateToJd(2026, 12, 2, 0, 0, 0), GEO_ALBEDO_JUPITER = 0.538;
const len = v => Math.hypot(v[0], v[1], v[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vec = (a, i) => [a[3 * i], a[3 * i + 1], a[3 * i + 2]], subv = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const realAt = jd => { const s = P.loadReal(DATA, jd, { gr: true, cap: CAP }); s.collide = true; return s; };   // exactly what the simulator loads

// One trial flight: turn Jupiter to direction `dir` (keeping its speed), fly T days, and report how far it is from the wanted pass point.
function fly(base, dir, T, bAU) {
  const c = base.clone(); c.collide = false;
  const vs = vec(c.v, SUN), sp = len(subv(vec(c.v, JUP), vs));
  for (let k = 0; k < 3; k++) c.v[3 * JUP + k] = vs[k] + sp * dir[k];
  c.tdynMin = Infinity; P.accel(c);
  const tEnd = base.t + T, pX = new Float64Array(c.x.length), pV = new Float64Array(c.v.length); let pT = c.t;
  while (c.t < tEnd) { pT = c.t; pX.set(c.x); pV.set(c.v); P.step(c, P.chooseDt(c, CAP, ETA)); }      // same stepping as the live simulator
  const at = i => P.interp(pT, pX, pV, c.t, c.x, c.v, tEnd, i, new Float64Array(6));
  const J = at(JUP), Ea = at(EARTH), S = at(SUN);
  const r = [J[0] - Ea[0], J[1] - Ea[1], J[2] - Ea[2]], u = unit([J[3] - Ea[3], J[4] - Ea[4], J[5] - Ea[5]]);
  const re = [Ea[0] - S[0], Ea[1] - S[1], Ea[2] - S[2]], ve = [Ea[3] - S[3], Ea[4] - S[4], Ea[5] - S[5]];
  const up = unit(cross(re, ve)), ahead = cross(up, unit(re)), sd = [-ahead[0], -ahead[1], -ahead[2]];          // "behind Earth"
  const w = unit(subv(sd, u.map(x => x * dot(sd, u))));
  while (c.t < tEnd + 3) P.step(c, P.chooseDt(c, CAP, ETA));
  const el = E.orbitAbout(c, JUP, SUN);
  return { F: [r[0] - bAU * w[0], r[1] - bAU * w[1], r[2] - bAU * w[2]], s: el.h[2], peri: el.peri, across: len(subv(sd, u.map(x => x * dot(sd, u)))), vel: [vs[0] + sp * dir[0], vs[1] + sp * dir[1], vs[2] + sp * dir[2]], speedKms: sp * KMS };
}
function solve4(A, b) {                                   // Gaussian elimination, 4 unknowns
  const n = b.length, M = A.map((r, i) => r.concat([b[i]]));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) return null; [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let v = M[r][n]; for (let k = r + 1; k < n; k++) v -= M[r][k] * x[k]; x[r] = v / M[r][r]; }
  return x;
}
// Newton's method on four unknowns: start date, two turn angles, flight time.
// The Sun condition is set on Jupiter's sideways swing around the Sun (angular momentum in the plane of the planets):
// zero means it falls straight in; a set value means it swings past at a set distance.
function solveLaunch(guess, bKm, sTarget, label) {
  let t0 = guess.t0, dir = unit(guess.dir), T = guess.T; const bAU = bKm / AU;
  const res = (r) => [r.F[0], r.F[1], r.F[2], 1e-2 * (r.s - sTarget)], norm = g => Math.hypot(g[0], g[1], g[2], g[3]);
  let base = realAt(t0), cur = fly(base, dir, T, bAU), g = res(cur), err = norm(g), it = 0;
  while (err > 3e-10 && it < 30) {
    it++;
    const e1 = unit(cross(dir, [0, 0, 1])), e2 = cross(dir, e1), h = [0.02, 2e-6, 2e-6, 0.002], cols = [];
    cols.push(res(fly(realAt(t0 + h[0]), dir, T, bAU)));
    cols.push(res(fly(base, unit([dir[0] + h[1] * e1[0], dir[1] + h[1] * e1[1], dir[2] + h[1] * e1[2]]), T, bAU)));
    cols.push(res(fly(base, unit([dir[0] + h[2] * e2[0], dir[1] + h[2] * e2[1], dir[2] + h[2] * e2[2]]), T, bAU)));
    cols.push(res(fly(base, dir, T + h[3], bAU)));
    const Jm = [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(k => (cols[k][r] - g[r]) / h[k])), dx = solve4(Jm, g);
    if (!dx) break;
    let alpha = 1, ok = false;
    for (let ls = 0; ls < 10; ls++) {
      const t0n = t0 - alpha * dx[0], dn = unit([dir[0] - alpha * (dx[1] * e1[0] + dx[2] * e2[0]), dir[1] - alpha * (dx[1] * e1[1] + dx[2] * e2[1]), dir[2] - alpha * (dx[1] * e1[2] + dx[2] * e2[2])]), Tn = T - alpha * dx[3];
      const bn = realAt(t0n), rn = fly(bn, dn, Tn, bAU), gn = res(rn), en = norm(gn);
      if (en < err) { t0 = t0n; dir = dn; T = Tn; base = bn; cur = rn; g = gn; err = en; ok = true; break; }
      alpha *= 0.5;
    }
    if (process.env.TRACE) console.log('     try ' + it + ': left over ' + (err * AU).toFixed(1) + ' km, step ' + alpha);
    if (!ok) break;
  }
  if (err > 1e-7) throw new Error(label + ': no solution (left over ' + (err * AU).toFixed(0) + ' km)');
  return { t0, dir, T, vel: cur.vel, speedKms: cur.speedKms, tries: it, errKm: err * AU, across: cur.across, periAU: cur.peri };
}

// ---- first guess: a straight fall towards the Sun must meet Earth where Earth will be
function firstGuess() {
  const s = realAt(JD_NOW); s.collide = false; const days = [];
  for (let d = 0; d <= 900; d++) { days.push({ e: subv(vec(s.x, EARTH), vec(s.x, SUN)), j: subv(vec(s.x, JUP), vec(s.x, SUN)), el: E.orbitAbout(s, JUP, SUN) }); P.integrateTo(s, JD_NOW + d + 1, CAP, ETA); }
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), mu = s.gm[SUN] + s.gm[JUP];
  let prev = null;
  for (let d = 0; d <= 450; d++) {
    const q = days[d], a = q.el.a, r0 = len(q.j), E0 = Math.acos(1 - r0 / a), E1 = Math.acos(1 - 1 / a);
    const tf = Math.sqrt(a * a * a / mu) * ((E0 - Math.sin(E0)) - (E1 - Math.sin(E1))), k = Math.round(d + tf); if (k >= days.length) break;
    const diff = wrap(Math.atan2(days[k].e[1], days[k].e[0]) - Math.atan2(q.j[1], q.j[0]));
    if (prev && Math.abs(diff) < 0.5 && Math.abs(prev.diff) < 0.5 && (prev.diff < 0) !== (diff < 0)) {
      const f = prev.diff / (prev.diff - diff); return { t0: JD_NOW + d - 1 + f, dir: unit(q.j.map(x => -x)), T: tf };
    }
    prev = { diff };
  }
  throw new Error('no line-up found in the next 450 days');
}

// ---- measuring one scenario
function solarDay(o) {                                    // noon-to-noon day from the orbit (Earth's spin itself is not changed)
  if (!o || !o.bound) return null;
  const SID = 86164.0905, spin = 2 * Math.PI / SID, mu = E.MU_SUN_EARTH, hh = Math.sqrt(mu * o.a * (1 - o.e * o.e));
  const rate = r => hh / (r * r) / 86400, day = r => 2 * Math.PI / (spin - rate(r));
  return { mean: SID / (1 - SID / (o.period * 86400)), longest: day(o.peri), shortest: day(o.apo) };
}
function measure(L, afterDays) {
  const base = realAt(L.t0), pl = { mover: JUP, target: EARTH, sun: SUN, kids: [], dX: [0, 0, 0], v: L.vel, T: L.T, t0: L.t0, tAim: L.t0 + L.T };
  const run = new E.Runner(base, pl, afterDays, CAP, { geoAlbedo: GEO_ALBEDO_JUPITER }); while (!run.advance(5000)) { /* keep going */ }
  return { base, pl, run, r: run.result() };
}
const D = jd => P.formatJd(jd, true), hms = s => { const x = Math.round(s); return Math.floor(x / 3600) + ' h ' + String(Math.floor(x % 3600 / 60)).padStart(2, '0') + ' m ' + String(x % 60).padStart(2, '0') + ' s'; };

E.MU_SUN_EARTH = (DATA.bodies[0].gm + DATA.bodies[3].gm) * P.GM_SCALE;
const DIST = [120000, 143000, 162000, 200000, 384400, 1e6, 2e6, 5e6], out = { made: 'node tools/jupiter_scenarios.js', jdNow: JD_NOW, cases: [] };
console.log('Searching for the launch (this takes a few minutes)…');
const g0 = firstGuess(); console.log('first guess: start ' + D(g0.t0) + ', straight fall takes ' + g0.T.toFixed(1) + ' days');
for (const sc of [{ id: 'A', name: 'falls into the Sun', s: 0 }, { id: 'B', name: 'misses the Sun by 0.05 AU', s: Math.sqrt(2 * 0.05 * DATA.bodies[0].gm * P.GM_SCALE) }]) {
  let guess = g0;
  for (const b of DIST.slice().reverse()) {
    const t = Date.now(), L = solveLaunch(guess, b, sc.s, sc.id + ' ' + b); guess = L;
    const baseV = realAt(L.t0), vOld = subv(vec(baseV.v, JUP), vec(baseV.v, SUN)), vNew = subv(L.vel, vec(baseV.v, SUN));
    L.turnDeg = Math.acos(Math.max(-1, Math.min(1, dot(vOld, vNew) / (len(vOld) * len(vNew))))) * 180 / Math.PI;
    console.log('  ' + sc.id + '  closest pass ' + String(b).padStart(8) + ' km: start ' + D(L.t0) + ', turn ' + L.turnDeg.toFixed(2) + '°, flight ' + L.T.toFixed(2) + ' d, ' + L.tries + ' tries, left over ' + L.errKm.toFixed(2) + ' km, heads for ' + (L.periAU * AU / 695700).toFixed(2) + ' Sun radii from the Sun centre  (' + ((Date.now() - t) / 1000).toFixed(0) + ' s)');
    out.cases.push({ scenario: sc.id, name: sc.name, passKm: b, jd: L.t0, T: L.T, vel: L.vel, speedKms: L.speedKms, turnDeg: L.turnDeg });
  }
}
fs.writeFileSync(path.join(__dirname, 'jupiter_scenarios.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(ROOT, 'js', 'scenarios.js'), '// Made by: node tools/jupiter_scenarios.js   (launch data for the ready-made Jupiter scenarios; do not edit by hand)' + String.fromCharCode(10) + 'var JUPITER_SCENARIOS = ' + JSON.stringify(out) + ';' + String.fromCharCode(10));
console.log('launch data written to tools/jupiter_scenarios.json and js/scenarios.js');
