import test from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULT_SHIFT, clockIn, clockOut, workedMinutes, lateMinutes, overtimeMinutes, staffMonth, board, workingDays, dur, toMin, fromMin } from '../src/attendance.js';

test('clock in is late only past the shift start plus the grace period', () => {
  const onTime = clockIn([], { staffId: 's1', date: '2026-12-07', time: '09:08' });
  assert.equal(onTime.in, '09:08');
  assert.equal(lateMinutes(onTime), 0);
  const late = clockIn([], { staffId: 's1', date: '2026-12-07', time: '09:31' });
  assert.equal(lateMinutes(late), 21);
  const early = clockIn([], { staffId: 's1', date: '2026-12-07', time: '08:40' });
  assert.equal(lateMinutes(early), 0);
});

test('a second clock-in the same day does not overwrite the first', () => {
  const first = clockIn([], { staffId: 's1', date: '2026-12-07', time: '09:00' });
  const second = clockIn([first], { staffId: 's1', date: '2026-12-07', time: '10:00' });
  assert.equal(second.in, '09:00');
  assert.equal(second.id, first.id);
});

test('clock out fills the hours and counts overtime after the shift end', () => {
  const rec = clockIn([], { staffId: 's1', date: '2026-12-07', time: '09:00' });
  const done = clockOut(rec, '18:15');
  assert.equal(done.out, '18:15');
  assert.equal(workedMinutes(done), 555);
  assert.equal(overtimeMinutes(done), 75);
  assert.equal(clockOut(rec, '08:00'), null);
  assert.equal(clockOut(null, '17:00'), null);
});

test('the monthly sheet counts present, late, absent and leave days', () => {
  const records = [
    { id: 'r1', staffId: 's1', date: '2026-12-01', in: '09:00', out: '17:00', lateMin: 0 },
    { id: 'r2', staffId: 's1', date: '2026-12-02', in: '09:40', out: '17:00', lateMin: 30 },
    { id: 'r3', staffId: 's1', date: '2026-12-06', in: '09:00', out: '18:00', lateMin: 0, overtimeMin: 60 },
  ];
  const leaves = [{ staffId: 's1', from: '2026-12-03', to: '2026-12-03', status: 'approved' }];
  const row = staffMonth({ records, staffId: 's1', month: '2026-12', leaves, until: '2026-12-08' });
  assert.equal(row.present, 3);
  assert.equal(row.lateDays, 1);
  assert.equal(row.lateMin, 30);
  assert.equal(row.overtimeMin, 60);
  assert.equal(row.leaveDays, 1);
  assert.equal(row.absent, 2); // 4 and 5 December, the 8th is today and not counted
  assert.equal(row.workedMin, 480 + 440 + 540);
});

test('working days follow the clinic week', () => {
  const days = workingDays('2026-12', DEFAULT_SHIFT, '2026-12-08');
  assert.equal(days.length, 6); // 4 December is the clinic day off
  assert.equal(days[0], '2026-12-01');
  assert.equal(days[days.length - 1], '2026-12-07');
});

test('the board says who is in, out and not in yet', () => {
  const staff = [{ id: 's1', name: 'A' }, { id: 's2', name: 'B' }, { id: 's3', name: 'C', status: 'left' }];
  const records = [{ id: 'r1', staffId: 's1', date: '2026-12-07', in: '09:00', out: '' }];
  const rows = board({ records, staff, date: '2026-12-07' });
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.staff.id === 's1').state, 'in');
  assert.equal(rows.find((r) => r.staff.id === 's2').state, 'none');
});

test('time helpers round-trip', () => {
  assert.equal(toMin('17:30'), 1050);
  assert.equal(fromMin(1050), '17:30');
  assert.equal(toMin('99:99'), null);
  assert.equal(dur(95), '1:35');
});
