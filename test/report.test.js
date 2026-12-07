import test from 'node:test'; import assert from 'node:assert/strict';
import { vitalFlags, clinicalFlags, reportModel, reportText } from '../src/visitreport.js';

const today = '2026-12-07';
const patient = { id: 'p1', name: 'Mona Zaki', fileNo: 'CD-1005', birth: '1974-05-20', sex: 'F', phone: '+201000000005', allergies: 'Penicillin' };
const visit = {
  id: 'v1', patientId: 'p1', date: today, doctorId: 'd4', complaint: 'Fever and sore throat', diagnosis: 'Acute tonsillitis',
  exam: { template: 'general', vitals: { sys: 148, dia: 92, pulse: 104, temp: 38.6, spo2: 93 }, f: { Chest: 'n', 'Lymph nodes': 'a' }, note: 'Tonsils enlarged with exudate.' },
  rx: [{ name: 'Amoxicillin 250mg', dose: '1 tab', freq: 'every 8 hours', days: 7 }],
  icd: ['J03.90'], advice: 'Fluids and rest.',
};
const visits = [visit, { id: 'v0', patientId: 'p1', date: '2026-10-01', diagnosis: 'Type 2 diabetes' }];
const appointments = [{ id: 'a1', patientId: 'p1', date: '2026-12-14', time: '11:20', status: 'scheduled' }];

test('vitals outside the adult range are flagged, the rest are not', () => {
  const flags = vitalFlags(visit.exam);
  const codes = flags.map((f) => f.code);
  assert.ok(codes.includes('sys-high'));
  assert.ok(codes.includes('dia-high'));
  assert.ok(codes.includes('pulse-high'));
  assert.ok(codes.includes('temp-high'));
  assert.ok(codes.includes('spo2-low'));
  assert.equal(flags.find((f) => f.code === 'spo2-low').level, 'danger');
  assert.equal(vitalFlags({ vitals: { sys: 120, dia: 78, pulse: 72 } }).length, 0);
  assert.equal(vitalFlags(undefined).length, 0);
});

test('the allergy on the file is caught before the doctor signs', () => {
  const flags = clinicalFlags({ patient, visit, visits, appointments, today });
  const allergy = flags.find((f) => /Allergy/i.test(f.en));
  assert.ok(allergy, 'expected an allergy flag');
  assert.equal(allergy.level, 'danger');
});

test('missing parts of the record are reported as checks, not invented', () => {
  const bare = { id: 'v9', patientId: 'p1', date: today, exam: null, rx: [] };
  const flags = clinicalFlags({ patient, visit: bare, visits: [bare], appointments: [], today });
  const codes = flags.map((f) => f.code);
  assert.ok(codes.includes('no-diagnosis'));
  assert.ok(codes.includes('no-exam'));
  assert.ok(codes.includes('no-plan'));
  assert.equal(codes.includes('no-followup'), false); // nothing is diagnosed, so no follow-up is owed
  const withDx = clinicalFlags({ patient, visit: { ...bare, diagnosis: 'Acute tonsillitis' }, visits: [bare], appointments: [], today });
  assert.ok(withDx.some((f) => f.code === 'no-followup'));
});

test('a run of visits in two weeks is raised', () => {
  const many = [0, 3, 6].map((d) => ({ id: 'x' + d, patientId: 'p1', date: `2026-12-0${d === 0 ? 7 : d}` }));
  const flags = clinicalFlags({ patient, visit: many[0], visits: many, appointments, today });
  assert.ok(flags.some((f) => f.code === 'frequent-visits'));
});

test('the report carries the sections a clinic expects, in the language asked for', () => {
  const m = reportModel({ patient, visit, doctor: { name: 'Dr. Karim Nabil', specialty: 'Internal Medicine' }, clinic: { name: 'Sunrise Family Clinic' }, lang: 'en', visits, appointments, today });
  const ids = m.sections.map((s) => s.id);
  for (const id of ['patient', 'visit', 'complaint', 'history', 'exam', 'assessment', 'plan', 'followup']) assert.ok(ids.includes(id), `missing ${id}`);
  const text = reportText(m);
  assert.match(text, /Acute tonsillitis/);
  assert.match(text, /Amoxicillin 250mg/);
  assert.match(text, /2026-12-14/);
  assert.match(text, /not a diagnosis made by software/);
  const ar = reportModel({ patient, visit, doctor: { name: 'د. كريم نبيل' }, clinic: { name: 'عيادة الشروق' }, lang: 'ar', visits, appointments, today });
  assert.equal(ar.title, 'تقرير طبي');
  assert.ok(ar.sections.find((s) => s.id === 'assessment').lines.includes('التهاب اللوزتين الحاد') === false);
});

test('the report does not claim a diagnosis it was not given', () => {
  const m = reportModel({ patient, visit: { ...visit, diagnosis: '', icd: [] }, doctor: null, clinic: null, lang: 'en', visits: [], appointments: [], today });
  assert.equal(m.sections.find((s) => s.id === 'assessment'), undefined);
});
