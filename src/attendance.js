// Staff attendance: clock in and out, late and overtime against the clinic shift, and a monthly sheet.
// Pure functions only (no React, no dictionary) so they can be tested with node --test.
export const DEFAULT_SHIFT = { start: '09:00', end: '17:00', grace: 10, workdays: [6, 0, 1, 2, 3, 4] };

export const toMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
  if (!m) return null;
  const h = Number(m[1]); const mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  return h * 60 + mm;
};
export const fromMin = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
// 95 -> "1:35"
export const dur = (mins) => {
  const n = Math.abs(Math.round(Number(mins) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};

export const shiftOf = (cfg) => ({ ...DEFAULT_SHIFT, ...(cfg || {}), workdays: (cfg && cfg.workdays) || DEFAULT_SHIFT.workdays });

export const recordFor = (records, staffId, date) => (records || []).find((r) => r.staffId === staffId && r.date === date && !r.deleted) || null;

// Clock in: one record per staff member per day. A second clock-in returns the record unchanged.
export function clockIn(records, { staffId, date, time, by = '' }, cfg = DEFAULT_SHIFT) {
  const shift = shiftOf(cfg);
  const start = toMin(time);
  if (start === null) return null;
  const ex = recordFor(records, staffId, date);
  if (ex && ex.in) return ex;
  const lateMin = Math.max(0, start - (toMin(shift.start) + (Number(shift.grace) || 0)));
  return {
    ...(ex || {}),
    id: (ex && ex.id) || `att-${staffId}-${date}`,
    staffId, date, in: fromMin(start), out: (ex && ex.out) || '',
    lateMin, by: by || (ex && ex.by) || '',
  };
}

// Clock out: refuses a time before the clock-in, and fills the worked minutes.
export function clockOut(record, time, cfg = DEFAULT_SHIFT) {
  const shift = shiftOf(cfg);
  if (!record || !record.in) return null;
  const end = toMin(time);
  const start = toMin(record.in);
  if (end === null || start === null || end < start) return null;
  const overtimeMin = Math.max(0, end - toMin(shift.end));
  return { ...record, out: fromMin(end), workedMin: end - start, overtimeMin };
}

export const workedMinutes = (rec) => {
  if (!rec || !rec.in) return 0;
  const start = toMin(rec.in);
  const end = toMin(rec.out);
  if (start === null || end === null || end < start) return 0;
  return end - start;
};
export const lateMinutes = (rec) => Math.max(0, Number(rec && rec.lateMin) || 0);
export const overtimeMinutes = (rec) => Math.max(0, Number(rec && rec.overtimeMin) || 0);

// Working days of a month, up to and including `until` (a date key). Today is not counted as an absence.
export function workingDays(month, cfg = DEFAULT_SHIFT, until = '') {
  const shift = shiftOf(cfg);
  const [y, m] = String(month).split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const out = [];
  for (let d = 1; d <= last; d++) {
    const key = `${month}-${String(d).padStart(2, '0')}`;
    if (until && key >= until) break;
    const wd = new Date(y, m - 1, d).getDay();
    if (shift.workdays.includes(wd)) out.push(key);
  }
  return out;
}

const onLeave = (leaves, staffId, date) => (leaves || []).some((l) => l.staffId === staffId && l.status === 'approved' && l.from <= date && l.to >= date);

// One row of the monthly sheet for one staff member.
export function staffMonth({ records = [], staffId, month, cfg = DEFAULT_SHIFT, leaves = [], until = '' } = {}) {
  const days = workingDays(month, cfg, until);
  const out = { staffId, days: days.length, present: 0, lateDays: 0, lateMin: 0, workedMin: 0, overtimeMin: 0, leaveDays: 0, absent: 0, open: 0 };
  for (const date of days) {
    const rec = recordFor(records, staffId, date);
    if (rec && rec.in) {
      out.present += 1;
      if (lateMinutes(rec) > 0) { out.lateDays += 1; out.lateMin += lateMinutes(rec); }
      out.workedMin += workedMinutes(rec);
      out.overtimeMin += overtimeMinutes(rec);
      if (!rec.out) out.open += 1;
    } else if (onLeave(leaves, staffId, date)) {
      out.leaveDays += 1;
    } else {
      out.absent += 1;
    }
  }
  return out;
}

// Today's board: who is on duty, who is late, who has not clocked in.
export function board({ records = [], staff = [], date, cfg = DEFAULT_SHIFT } = {}) {
  return (staff || []).filter((s) => !s.deleted && s.status !== 'left').map((s) => {
    const rec = recordFor(records, s.id, date);
    const state = !rec || !rec.in ? 'none' : rec.out ? 'done' : 'in';
    return { staff: s, record: rec, state, late: !!(rec && lateMinutes(rec) > 0) };
  });
}
