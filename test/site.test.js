import test from 'node:test'; import assert from 'node:assert/strict';
import { slugify, defaultSite, siteOf, serviceMenu, nextOpenSlots, openNow, nextFileNo, confirmNote } from '../src/site.js';

const SERVICES = {
  consult: { en: 'Consultation', ar: 'كشف', price: 300 },
  follow: { en: 'Follow-up', ar: 'متابعة', price: 150 },
  clean: { en: 'Dental cleaning', ar: 'تنظيف أسنان', price: 400 },
  xray: { en: 'X-ray', ar: 'أشعة', price: 150 },
};

// A Monday far enough ahead that "today" never makes slots look taken.
const FROM = '2027-03-01';
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const doc = (id, extra = {}) => ({ id, name: id, specialty: 'x', services: ['consult'], start: '10:00', end: '12:00', slot: 30, days: ALL_DAYS, ...extra });

test('slugify turns a clinic name into a web address', () => {
  assert.equal(slugify('Sunrise Family Clinic'), 'sunrise-family-clinic');
  assert.equal(slugify('  Dr. Nada  Clinic!! '), 'dr-nada-clinic');
  assert.equal(slugify('عيادة الشروق'), '');
  assert.equal(slugify(''), '');
  assert.equal(slugify('a'.repeat(80)).length, 40);
});

test('defaults come from the clinic record and stored settings win field by field', () => {
  const base = defaultSite({ name: 'Sunrise Family Clinic' });
  assert.equal(base.slug, 'sunrise-family-clinic');
  assert.equal(base.published, true);
  assert.equal(base.autoConfirm, true);
  const merged = siteOf({ clinic: { name: 'Sunrise Family Clinic' }, site: { headline: 'Come in today', autoConfirm: false } });
  assert.equal(merged.headline, 'Come in today');
  assert.equal(merged.autoConfirm, false);
  assert.equal(merged.slug, 'sunrise-family-clinic', 'a field the clinic never edited keeps its default');
  assert.equal(siteOf({ clinic: { name: 'X' } }).slug, 'x');
  assert.equal(siteOf(undefined).slug, 'clinic');
});

test('the service menu lists each service once at its lowest price, cheapest first', () => {
  const menu = serviceMenu([
    { id: 'd1', services: ['consult', 'clean'] },
    { id: 'd2', services: ['consult', 'xray'] },
  ], SERVICES);
  assert.deepEqual(menu.map((m) => m.key), ['xray', 'consult', 'clean']);
  const consult = menu.find((m) => m.key === 'consult');
  assert.equal(consult.price, 300);
  assert.deepEqual(consult.doctors, ['d1', 'd2']);
  assert.deepEqual(serviceMenu([], SERVICES), []);
});

test('next free times skip booked slots, closed days and doctors who work by turn', () => {
  const appts = [{ doctorId: 'd1', date: FROM, time: '10:00', status: 'scheduled' }];
  const rows = nextOpenSlots([doc('d1')], appts, FROM, { limit: 2 });
  assert.equal(rows[0].date, FROM);
  assert.equal(rows[0].time, '10:30', 'the booked slot is not offered again');
  assert.equal(rows[0].turn, false);

  const turn = nextOpenSlots([doc('d2', { bookingMode: 'turn' })], [], FROM, { limit: 1 });
  assert.equal(turn[0].turn, true);
  assert.equal(turn[0].time, '10:00');

  const wednesday = nextOpenSlots([doc('d3', { days: [3] })], [], FROM, { limit: 1 });
  assert.equal(wednesday[0].date, '2027-03-03', 'a doctor who does not work today is offered on the next day they do');
});

test('a full day is skipped and the search moves to the next day', () => {
  const full = ['10:00', '10:30', '11:00', '11:30'].map((time) => ({ doctorId: 'd1', date: FROM, time, status: 'scheduled' }));
  const rows = nextOpenSlots([doc('d1')], full, FROM, { limit: 1 });
  assert.equal(rows[0].date, '2027-03-02');
  assert.equal(rows[0].time, '10:00');
  // Seven-day window, first day full, one free slot a day for a single doctor.
  assert.equal(nextOpenSlots([doc('d1')], full, FROM, { limit: 9 }).length, 6);
  assert.equal(nextOpenSlots([doc('d1')], [], FROM, { limit: 20 }).length, 7, 'the window bounds the list even when the limit is higher');
});

test('open now follows the working hours of the doctors', () => {
  const docs = [doc('d1', { days: [1], start: '10:00', end: '12:00' })];
  assert.equal(openNow(docs, FROM, '11:00'), true);
  assert.equal(openNow(docs, FROM, '12:00'), false);
  assert.equal(openNow(docs, FROM, '09:59'), false);
  assert.equal(openNow(docs, '2027-03-02', '11:00'), false);
});

test('a new patient gets the next file number, and an empty clinic still starts at 1001', () => {
  assert.equal(nextFileNo([]), 'CD-1001');
  assert.equal(nextFileNo([{ fileNo: 'CD-1049' }, { fileNo: 'CD-1007' }]), 'CD-1050');
  assert.equal(nextFileNo([{ fileNo: '' }]), 'CD-1001');
});

test('what the patient is told depends on whether the clinic confirms automatically', () => {
  assert.match(confirmNote(true), /already in the clinic diary/);
  assert.match(confirmNote(false), /confirm it by message/);
});
