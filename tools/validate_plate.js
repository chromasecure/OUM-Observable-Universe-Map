// Accuracy check for the Sand Pattern Lab plate engine (js/plate.js).   Run:  node tools/validate_plate.js
// Compares the computed natural frequencies with published values and checks that the answers stop changing
// when the calculation is made finer.
const path = require('path');
const P = require(path.join(__dirname, '..', 'js', 'plate.js'));
let bad = 0;
const pct = (a, b) => 100 * (a - b) / b;
function row(label, got, ref, tolPct) {
  const e = pct(got, ref), ok = Math.abs(e) <= tolPct; if (!ok) bad++;
  console.log('  ' + label.padEnd(30) + got.toFixed(4).padStart(12) + String(ref).padStart(15) + (e >= 0 ? '   +' : '   ') + e.toFixed(4) + '%' + (ok ? '' : '   <-- CHECK'));
}

console.log('1. Bessel functions against standard tables');
const J = P.besselJ(6, 10), J1 = P.besselJ(2, 1), I1 = P.besselIs(2, 1), I5 = P.besselIs(4, 5);
row('J0(1)', J1[0], 0.7651976866, 1e-7); row('J1(1)', J1[1], 0.4400505857, 1e-7); row('J5(10)', J[5], -0.2340615282, 1e-6);
row('I0(1)', I1[0] * Math.E, 1.2660658778, 1e-7); row('I3(5)', I5[3] * Math.exp(5), 10.3311501691, 1e-6);

console.log('\n2. Round plate, free edge, Poisson ratio 1/3 — frequency number W = lambda²');
console.log('   Reference: A. W. Leissa, "Vibration of Plates", NASA SP-160 (1969), free circular plate table.');
console.log('   The table is printed to 4 digits; differences below 0.1 % are its own rounding.');
console.log('   (lines through centre, rings)      computed      published');
const cm = P.circleModes(1 / 3, 700), find = (m, n) => cm.find(q => q.m === m && q.n === n && !q.rigid).W;
[[2, 0, 5.253], [0, 1, 9.084], [3, 0, 12.23], [1, 1, 20.52], [2, 1, 35.25], [0, 2, 38.55]].forEach(r => row('(' + r[0] + ', ' + r[1] + ')', find(r[0], r[1]), r[2], 0.1));

console.log('\n   Radius of the still rings (fraction of the plate radius), Poisson ratio 0.33 — same reference');
{
  const c33 = P.circleModes(0.33, 200), NR = 400;
  const rings = (m, n) => { const R = c33.find(q => q.m === m && q.n === n && !q.rigid).R, z = []; for (let i = 2; i <= NR; i++) if ((R[i - 1] < 0) !== (R[i] < 0)) z.push((i - 1 + R[i - 1] / (R[i - 1] - R[i])) / NR); return z; };
  [[0, 1, [0.680]], [0, 2, [0.391, 0.841]], [0, 3, [0.257, 0.591, 0.893]], [1, 1, [0.781]], [2, 1, [0.822]]].forEach(r => rings(r[0], r[1]).forEach((z, i) => row('(' + r[0] + ', ' + r[1] + ') ring ' + (i + 1), z, r[2][i], 0.2)));
}

console.log('\n3. Round plate — the shapes must be independent of each other (overlap should be 0, own size 1)');
{
  let worst = 0, own = 0; const NR = 400;
  for (let m = 0; m <= 8; m++) {
    const set = cm.filter(q => q.m === m);
    for (let a = 0; a < set.length; a++) for (let b = a; b < set.length; b++) {
      let s = 0; for (let i = 0; i <= NR; i++) s += (i === 0 || i === NR ? 1 : (i & 1) ? 4 : 2) * set[a].R[i] * set[b].R[i] * (i / NR);
      s *= (1 / NR) / 3 * (m === 0 ? 2 : 1) * Math.PI;
      if (a === b) own = Math.max(own, Math.abs(s - 1)); else worst = Math.max(worst, Math.abs(s));
    }
  }
  console.log('  largest overlap between two different shapes: ' + worst.toExponential(2) + '   largest error in own size: ' + own.toExponential(2));
  if (worst > 2e-4 || own > 1e-5) { bad++; console.log('  <-- CHECK'); }
}

console.log('\n4. Square plate, free edges, Poisson ratio 0.3 — frequency number W = omega·side²·sqrt(rho·h/D)');
console.log('   Reference: values widely quoted in the plate-vibration literature for the completely free square plate.');
const t0 = Date.now(), s30 = P.squareModes(0.3, 30), tSq = Date.now() - t0, el = s30.filter(q => !q.rigid);
[13.468, 19.596, 24.270, 34.801, 34.801, 61.093, 61.093, 63.686, 69.265].forEach((r, i) => row('mode ' + (i + 1), el[i].W, r, 0.01));
const nRigid = s30.filter(q => q.rigid).length;
console.log('  rigid motions found (must be 3): ' + nRigid + '    time for all modes: ' + tSq + ' ms');
if (nRigid !== 3) bad++;

console.log('\n5. Square plate — do the answers change when the calculation is made finer? (30 vs 38 polynomials)');
{
  const fine = P.squareModes(0.3, 38).filter(q => !q.rigid);
  let worst = 0, n = 0, w2 = 0;
  for (let i = 0; i < fine.length && fine[i].W <= 2400; i++) {
    const e = Math.abs(pct(el[i].W, fine[i].W));
    if (fine[i].W <= 1500) { n++; worst = Math.max(worst, e); }
    w2 = Math.max(w2, e);
  }
  console.log('  modes up to W = 1500 (the range the page plays): ' + n + '   largest change: ' + worst.toExponential(2) + ' %');
  console.log('  modes up to W = 2400 (background modes):                largest change: ' + w2.toExponential(2) + ' %');
  if (worst > 0.001 || w2 > 0.5) { bad++; console.log('  <-- CHECK'); }
}

console.log('\n6. Example plate: aluminium, 1 mm thick');
{
  const k = P.hzPerW(P.MATERIALS.aluminium, 0.12, 0.001), c = P.circleModes(0.33, 700);
  const f = (m, n) => (c.find(q => q.m === m && q.n === n && !q.rigid).W * k).toFixed(1) + ' Hz';
  console.log('  round, 24 cm across:  lowest ' + f(2, 0) + '   10 rays ' + f(5, 0) + '   12 rays ' + f(6, 0) + '   22 rays ' + f(11, 0));
  console.log('  round plate modes up to W = 420: ' + c.filter(q => q.W > 0 && q.W <= 420).length + '   up to 700: ' + c.filter(q => q.W > 0).length);
  const ks = P.hzPerW(P.MATERIALS.aluminium, 0.24, 0.001), s = P.squareModes(0.33, 30).filter(q => !q.rigid);
  console.log('  square, 24 cm side:   lowest ' + (s[0].W * ks).toFixed(1) + ' Hz   modes up to W = 1500: ' + s.filter(q => q.W <= 1500).length);
}
console.log(bad ? '\n' + bad + ' check(s) outside tolerance' : '\nAll checks passed');
process.exit(bad ? 1 : 0);
