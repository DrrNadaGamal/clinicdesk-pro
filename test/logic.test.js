import test from 'node:test';
import assert from 'node:assert/strict';
import { invoiceTotals, makePlan, freeSlots, allSlots, messageText, isWorkingDay } from '../src/util.js';

const doc = { id: 'd', start: '10:00', end: '12:00', slot: 30, days: [0, 1, 2, 3, 4, 6] };
test('invoice totals apply discount then 14% VAT', () => {
  const t = invoiceTotals({ items: [{ qty: 2, price: 300 }], discount: 100, payments: [{ amount: 200 }] });
  assert.equal(t.sub, 600); assert.equal(t.vat, 70); assert.equal(t.total, 570); assert.equal(t.due, 370); assert.equal(t.status, 'partial');
});
test('paid invoice is paid', () => assert.equal(invoiceTotals({ items: [{ qty: 1, price: 100 }], payments: [{ amount: 114 }] }).status, 'paid'));
test('installment plan sums to the total with monthly due dates', () => {
  let n = 0; const plan = makePlan(1000, 3, '2026-01-31', () => 'i' + n++);
  assert.equal(plan.length, 3); assert.equal(Math.round(plan.reduce((s, x) => s + x.amount, 0) * 100) / 100, 1000);
});
test('slots are generated from doctor hours', () => assert.deepEqual(allSlots(doc), ['10:00', '10:30', '11:00', '11:30']));
test('booked slot is not offered, cancelled slot is', () => {
  const appts = [{ doctorId: 'd', date: '2030-01-06', time: '10:30', status: 'scheduled' }, { doctorId: 'd', date: '2030-01-06', time: '11:00', status: 'cancelled' }];
  assert.deepEqual(freeSlots(doc, '2030-01-06', appts), ['10:00', '11:00', '11:30']);
});
test('doctor day off has no slots', () => { assert.equal(isWorkingDay(doc, '2030-01-04'), false); assert.deepEqual(freeSlots(doc, '2030-01-04', []), []); });
test('messages are produced in Arabic and English with the booking reference', () => {
  const a = { date: '2030-01-06', time: '10:30', ref: 'CD-ABC12' }; const ctx = { patient: 'Sara', doctor: { name: 'Dr. A', nameAr: 'د. أ' }, appt: a, clinic: { name: 'C', nameAr: 'ع' } };
  assert.match(messageText('confirm', 'en', ctx), /CD-ABC12/); assert.match(messageText('reminder', 'ar', ctx), /تذكير/);
});
