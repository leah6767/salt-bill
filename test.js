// Run: node test.js
const assert = require('assert');
const S = require('./salt.js');

let passed = 0;
function t(name, fn) { fn(); passed++; console.log('ok  -', name); }
const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b}, got ${a}`);
const farm = JSON.parse(JSON.stringify(S.DEMO_FARM));

t('the pitch example: 300 palms x 300 L x 5 g/L = 450 kg', () => {
  near(S.saltKg(300 * 300, 5 / S.TDS_FACTOR), 450, 1e-9);
});
t('salt grows in step with litres and with EC', () => {
  near(S.saltKg(2000, 5), 2 * S.saltKg(1000, 5), 1e-9);
  near(S.saltKg(1000, 10), 2 * S.saltKg(1000, 5), 1e-9);
});
t('zero or negative inputs give zero salt, never negative', () => {
  assert.strictEqual(S.saltKg(0, 8), 0);
  assert.strictEqual(S.saltKg(-50, 8), 0);
  assert.strictEqual(S.saltKg(100, -3), 0);
});
t('FAO 29 leaching fraction, bubbler: ECw / (5 ECe - ECw)', () => {
  near(S.leachingFraction(6, 'bubbler', 90), 6 / (5 * 6.8 - 6), 1e-12);
  near(S.leachingFraction(6, 'bubbler', 100), 6 / (5 * 4.0 - 6), 1e-12);
});
t('FAO 29 leaching fraction, drip: ECw / (2 x 32)', () => {
  near(S.leachingFraction(6.4, 'drip'), 0.1, 1e-12);
});
t('saltier water needs more flushing water', () => {
  assert.ok(S.needPerPalm(9, farm).litres > S.needPerPalm(5, farm).litres);
  assert.ok(S.needPerPalm(5, farm).litres > farm.cropNeedL);
});
t('water too salty for the target yield is flagged, not divided by zero', () => {
  const n = S.needPerPalm(40, { ...farm, targetYield: 100 });
  assert.ok(Number.isFinite(n.litres));
  assert.strictEqual(n.tooSalty, true);
});
t('a run can be logged as minutes (runtime x flow) or as litres (flow sensor)', () => {
  const a = S.assessDay(farm, { date: 'd', runs: [{ well: 'A', minutes: 100 }] });
  const b = S.assessDay(farm, { date: 'd', runs: [{ well: 'A', litres: 100 * farm.wells[0].flowLpm }] });
  near(a.litres, 12000, 1e-9); near(a.kg, b.kg, 1e-9);
});
t('a probe EC reading overrides the well default', () => {
  const a = S.assessDay(farm, { date: 'd', runs: [{ well: 'A', litres: 1000, ec: 10 }] });
  near(a.kg, S.saltKg(1000, 10), 1e-9);
});
t('blended EC is the litre-weighted mean of the runs', () => {
  near(S.blendEC([{ litres: 1000, ec: 4 }, { litres: 3000, ec: 8 }]), 7, 1e-12);
});
t('unknown wells in a log are ignored', () => {
  const d = S.assessDay(farm, { date: 'd', runs: [{ well: 'Z', minutes: 500 }, { well: 'A', minutes: 10 }] });
  near(d.litres, 1200, 1e-9);
});
t('overwatering gives a positive over % and avoidable salt; watering to need gives none', () => {
  const plan = S.planTomorrow(farm);
  const good = S.assessDay(farm, { date: 'd', runs: plan.runs.map(r => ({ well: r.well, litres: r.litres })) });
  assert.ok(good.overPct <= 2, `over ${good.overPct}`);
  const bad = S.assessDay(farm, { date: 'd', runs: plan.runs.map(r => ({ well: r.well, litres: r.litres * 2 })) });
  assert.ok(bad.overPct > 90); assert.ok(bad.avoidableKg > 0);
});
t('the plan meets the need (with flushing) and uses the freshest well first', () => {
  const plan = S.planTomorrow(farm);
  assert.strictEqual(plan.runs[0].well, 'A');
  assert.ok(plan.litres >= plan.target - 1);
  plan.runs.forEach(r => assert.strictEqual(r.minutes % 5, 0));
});
t('the plan respects the maximum minutes per well and spills over to the next well', () => {
  const small = { ...farm, maxMinutesPerWell: 120 };
  const plan = S.planTomorrow(small);
  plan.runs.forEach(r => assert.ok(r.minutes <= 120));
  assert.ok(plan.runs.length === 2);
  assert.ok(plan.steps.some(s => s.type === 'order'));
});
t('the plan says when the wells cannot supply the need', () => {
  const plan = S.planTomorrow({ ...farm, maxMinutesPerWell: 10 });
  assert.strictEqual(plan.short, true);
});
t('an afternoon run today adds "skip the afternoon cycle" tomorrow', () => {
  const d = S.assessDay(farm, { date: 'd', runs: [{ well: 'A', minutes: 100, start: '13:00' }] });
  assert.ok(S.planTomorrow(farm, d).steps.some(s => s.type === 'skipAfternoon'));
  const e = S.assessDay(farm, { date: 'd', runs: [{ well: 'A', minutes: 100, start: '19:00' }] });
  assert.ok(!S.planTomorrow(farm, e).steps.some(s => s.type === 'skipAfternoon'));
});
t('the owner bill states the kg, the over % and the instruction (English and Arabic)', () => {
  const d = S.assessDay(farm, { date: '2026-12-15', runs: [{ well: 'A', minutes: 600 }, { well: 'B', minutes: 400 }] });
  const plan = S.planTomorrow(farm, d);
  const en = S.ownerBill(farm, d, plan, 'en');
  assert.ok(en.includes(Math.round(d.kg).toLocaleString('en-US') + ' kg'));
  assert.ok(en.includes(d.overPct + '%'));
  assert.ok(S.ownerBill(farm, d, plan, 'ar').includes('فاتورة الملح'));
});
t('every worker language renders every instruction with the numbers in it', () => {
  const plan = S.planTomorrow({ ...farm, maxMinutesPerWell: 120 }, { afternoon: true });
  Object.keys(S.WORKER).forEach(l => {
    const note = S.workerNote(plan, l);
    plan.runs.forEach(r => assert.ok(note.includes(String(r.minutes)), `${l} missing ${r.minutes}`));
    assert.ok(note.length > 20, l);
  });
});
t('simulation is repeatable with the same seed and differs with another', () => {
  const a = JSON.stringify(S.simulate(farm, { seed: 3 })), b = JSON.stringify(S.simulate(farm, { seed: 3 }));
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, JSON.stringify(S.simulate(farm, { seed: 4 })));
});
t('simulated bill week uses less salt than the baseline week', () => {
  const days = S.simulate(farm, {}).map(d => S.assessDay(farm, d));
  const w = S.weekScore(days);
  assert.ok(w.currentKgDay < w.baselineKgDay);
  assert.ok(w.savedPct > 0 && w.savedPct < 100);
  near(w.weekSavedKg, w.savedKgDay * 7, 1e-9);
});
t('week score with no bill days yet shows 0% saved, not an error', () => {
  const days = S.simulate(farm, { days: 5 }).map(d => S.assessDay(farm, d));
  assert.strictEqual(S.weekScore(days).savedPct, 0);
});
t('probe CSV is grouped by date, keeps minutes or litres, and is sorted', () => {
  const csv = 'date,well,minutes,litres,ec,start\n2026-12-02,A,300,,6.4,18:30\n2026-12-01,A,,40000,,13:00\n2026-12-01,B,200,,9.8,06:00';
  const days = S.parseCSV(csv);
  assert.deepStrictEqual(days.map(d => d.date), ['2026-12-01', '2026-12-02']);
  assert.strictEqual(days[0].runs.length, 2);
  assert.strictEqual(days[0].runs[0].litres, 40000);
  assert.strictEqual(days[0].runs[1].ec, 9.8);
  assert.ok(!('litres' in days[1].runs[0]));
});
t('CSV without date and well columns is refused with a clear message', () => {
  assert.throws(() => S.parseCSV('day,pump\n1,2'), /date and well/);
});
t('CSV export has a header and one line per day', () => {
  const days = S.simulate(farm, {}).map(d => S.assessDay(farm, d));
  const lines = S.toCSV(farm, days).split('\n');
  assert.strictEqual(lines.length, 15);
  assert.ok(lines[0].startsWith('date,litres'));
});

console.log(`\n${passed} tests passed`);
