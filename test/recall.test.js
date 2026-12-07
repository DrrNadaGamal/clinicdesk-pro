import test from 'node:test'; import assert from 'node:assert/strict';
import { buildSegments, growthKpis, sourceBreakdown, messageFor, fillTemplate, patientSource, lastVisitByPatient, monthShift, recentMonths } from '../src/recall.js';

const today = '2026-12-07';
const patients = [
  { id: 'p1', name: 'Lapsed One', phone: '+201000000001', createdAt: new Date('2025-11-01T10:00:00').getTime() },
  { id: 'p2', name: 'Recent One', phone: '+201000000002', createdAt: new Date('2026-12-02T10:00:00').getTime(), source: 'referral' },
  { id: 'p3', name: 'Missed One', phone: '+201000000003', createdAt: new Date('2026-06-01T10:00:00').getTime() },
  { id: 'p4', name: 'Package One', phone: '+201000000004', createdAt: new Date('2026-08-30T10:00:00').getTime() },
  { id: 'p5', name: 'Gone', phone: '+201000000005', createdAt: new Date('2026-09-01T10:00:00').getTime(), deleted: 1 },
];
const visits = [
  { id: 'v1', patientId: 'p1', date: '2025-12-01', diagnosis: 'Asthma' },
  { id: 'v2', patientId: 'p2', date: '2026-12-01', diagnosis: 'Cold' },
  { id: 'v3', patientId: 'p3', date: '2026-09-01', diagnosis: 'Gastritis' },
  { id: 'v4', patientId: 'p4', date: '2026-11-20', diagnosis: 'Back pain' },
  { id: 'v5', patientId: 'p4', date: '2026-11-27', diagnosis: 'Back pain' },
  { id: 'v6', patientId: 'p4', date: '2026-12-02', diagnosis: 'Back pain' },
  { id: 'v7', patientId: 'p1', date: '2026-01-01', deleted: 1 },
];
const appointments = [
  { id: 'a1', patientId: 'p3', date: '2026-11-10', status: 'no_show' },
  { id: 'a2', patientId: 'p3', date: '2026-10-01', status: 'completed' },
  { id: 'a3', patientId: 'p2', date: '2026-11-01', status: 'completed', source: 'online' },
];
const packages = [{ id: 'k1', patientId: 'p4', sessions: 10, used: 7 }];

test('the last visit wins and deleted visits are ignored', () => {
  const m = lastVisitByPatient(visits);
  assert.equal(m.get('p1').date, '2025-12-01');
  assert.equal(m.get('p4').date, '2026-12-02');
  assert.equal(m.has('p5'), false);
});

test('a patient with no source takes it from the first booking', () => {
  assert.equal(patientSource({ id: 'p9' }, [{ patientId: 'p9', date: '2026-01-01', source: 'online' }]), 'online');
  assert.equal(patientSource({ id: 'p9' }, []), 'walk-in');
  assert.equal(patientSource({ id: 'p9', source: 'insurance' }, []), 'insurance');
});

test('segments list only the patients that belong in them', () => {
  const seg = buildSegments({ patients, visits, appointments, packages, today, lapsedMonths: 6 });
  const by = Object.fromEntries(seg.map((s) => [s.id, s]));
  assert.equal(by.lapsed.count, 1);
  assert.equal(by.lapsed.rows[0].patientId, 'p1');
  assert.equal(by.noshow.count, 1);
  assert.equal(by.noshow.rows[0].patientId, 'p3');
  assert.equal(by.packages.count, 1);
  assert.equal(by.packages.rows[0].detailEn, '3 sessions left on the package');
  assert.equal(by.loyal.count, 1);
  assert.equal(by.loyal.rows[0].patientId, 'p4');
});

test('kpis are counted from the records', () => {
  const k = growthKpis({ patients, visits, appointments, today, lapsedMonths: 6 });
  assert.equal(k.totalPatients, 4);
  assert.equal(k.lapsed, 1);
  assert.equal(k.newThisMonth, 1);
  assert.equal(k.noShowRate, 33); // 1 missed of 3 completed-or-missed in the last 90 days
  assert.equal(k.repeatRate, 25);
});

test('source breakdown adds up to the patient count', () => {
  const { bySource, monthly } = sourceBreakdown({ patients, appointments, today, months: 3 });
  const total = bySource.reduce((s, x) => s + x.count, 0);
  assert.equal(total, 4);
  assert.equal(monthly.length, 3);
  assert.equal(monthly[2].month, '2026-12');
  assert.equal(bySource.find((s) => s.key === 'referral').count, 1);
});

test('month maths walks backwards across a year boundary', () => {
  assert.equal(monthShift('2026-01', -1), '2025-12');
  assert.deepEqual(recentMonths('2026-02-10', 3), ['2025-12', '2026-01', '2026-02']);
});

test('campaign text fills the clinic and the patient, and leaves unknown fields alone', () => {
  const msg = messageFor({ campaign: 'recall', patient: { name: 'Mona' }, clinic: { name: 'Sunrise' }, doctor: { name: 'Dr. Salma' }, lang: 'en' });
  assert.match(msg, /Mona/);
  assert.match(msg, /Sunrise/);
  assert.match(msg, /Dr\. Salma/);
  assert.doesNotMatch(msg, /\{name\}/);
  const ar = messageFor({ campaign: 'recall', patient: { name: 'منى' }, clinic: { name: 'الشروق' }, doctor: { name: 'د. سلمى' }, lang: 'ar' });
  assert.match(ar, /منى/);
  assert.equal(fillTemplate('a {x} b {y}', { x: 1 }), 'a 1 b {y}');
});
