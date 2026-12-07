import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, save, patchSettings, log, can } from '../store.js';
import { useT } from '../i18n.jsx';
import { Icon, Empty } from '../ui.jsx';
import { today, nowHM, downloadCSV } from '../util.js';
import { clockIn, clockOut, board, staffMonth, workedMinutes, lateMinutes, overtimeMinutes, dur, shiftOf } from '../attendance.js';

export default function Attendance() {
  const d = useData(); const { t, date } = useT();
  const T = today();
  const [tab, setTab] = useState('today');
  const [month, setMonth] = useState(T.slice(0, 7));
  const [shift, setShift] = useState(() => shiftOf(d.settings && d.settings.attendance));
  const [saved, setSaved] = useState(false);
  const cfg = shiftOf(d.settings && d.settings.attendance);

  const staff = (d.staff || []).filter((s) => !s.deleted && s.status !== 'left').sort((a, b) => a.name.localeCompare(b.name));
  const rows = useMemo(() => board({ records: d.attendance || [], staff, date: T, cfg }), [d.attendance, staff, T, cfg.start, cfg.end, cfg.grace]);
  const monthRows = useMemo(() => staff.map((s) => ({
    s,
    m: staffMonth({ records: d.attendance || [], staffId: s.id, month, cfg, leaves: d.leave || [], until: month === T.slice(0, 7) ? T : '' }),
  })), [staff, d.attendance, d.leave, month, T, cfg.start, cfg.end, cfg.grace]);

  const onDuty = rows.filter((r) => r.state === 'in').length;
  const lateToday = rows.filter((r) => r.late).length;
  const notIn = rows.filter((r) => r.state === 'none').length;
  const monthMinutes = monthRows.reduce((a, r) => a + r.m.workedMin, 0);

  const stamp = async (row, kind) => {
    if (kind === 'in') {
      const rec = clockIn(d.attendance || [], { staffId: row.staff.id, date: T, time: nowHM(), by: d.session && d.session.name }, cfg);
      if (!rec) return;
      await save('attendance', rec);
      log('clocked in', 'attendance', `${row.staff.name} ${rec.in}`);
    } else {
      const rec = clockOut(row.record, nowHM(), cfg);
      if (!rec) return;
      await save('attendance', rec);
      log('clocked out', 'attendance', `${row.staff.name} ${rec.out}`);
    }
  };
  const saveShift = async () => {
    await patchSettings({ attendance: { start: shift.start, end: shift.end, grace: Number(shift.grace) || 0 } });
    setSaved(true); setTimeout(() => setSaved(false), 1500);
  };
  const exportMonth = () => downloadCSV(`attendance-${month}.csv`, [
    ['Name', 'Role', 'Working days', 'Present', 'Late days', 'Late minutes', 'Hours', 'Overtime minutes', 'Leave days', 'Absent days'],
    ...monthRows.map(({ s, m }) => [s.name, s.role, m.days, m.present, m.lateDays, m.lateMin, dur(m.workedMin), m.overtimeMin, m.leaveDays, m.absent]),
  ]);

  return (
    <>
      <div className="topbar">
        <div><h1>{t('Attendance')}</h1><p className="muted">{t('Staff clock in and out, and the month closes on its own. This is not a payroll or a fingerprint device: a person records their own time.')}</p></div>
        <div className="row-gap">
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <button className="btn" onClick={exportMonth}><Icon name="upload" size={15} /> CSV</button>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><span className="k">{t('On duty now')}</span><b>{onDuty}</b><small>{t('Clocked in, not clocked out')}</small></div>
        <div className="stat"><span className="k">{t('Late today')}</span><b className={lateToday ? 'neg' : ''}>{lateToday}</b><small>{t('Past {m} minutes after the shift starts', { m: cfg.grace })}</small></div>
        <div className="stat"><span className="k">{t('Not clocked in')}</span><b>{notIn}</b><small>{t('Of {n} people working here', { n: staff.length })}</small></div>
        <div className="stat"><span className="k">{t('Hours this month')}</span><b>{dur(monthMinutes)}</b><small>{t('All staff, hours and minutes')}</small></div>
      </div>

      <div className="tabs">{['today', 'month'].map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t({ today: 'Today', month: 'Month sheet' }[k])}</button>)}</div>

      {staff.length === 0 && (
        <section className="card"><Empty>{t('No staff records yet.')} <Link to="/hr" className="link-s">{t('Add the team in HR first')}</Link></Empty></section>
      )}

      {tab === 'today' && staff.length > 0 && (
        <>
          <div className="att-grid">
            {rows.map((r) => {
              const me = d.session && r.staff.name === d.session.name;
              const state = r.state === 'in' ? t('On duty') : r.state === 'done' ? t('Finished') : t('Not clocked in');
              return (
                <div className={`att-card${me ? ' me' : ''}`} key={r.staff.id}>
                  <div className="card-h" style={{ margin: 0 }}><h3>{r.staff.name}</h3><span className={`tag${r.late ? ' neg' : ''}`}>{state}</span></div>
                  <small className="muted">{t(r.staff.role)}</small>
                  <div className="att-times">
                    <span>{t('In')} <b>{r.record && r.record.in ? r.record.in : '—'}</b></span>
                    <span>{t('Out')} <b>{r.record && r.record.out ? r.record.out : '—'}</b></span>
                    <span>{t('Hours')} <b>{dur(workedMinutes(r.record))}</b></span>
                  </div>
                  {r.record && lateMinutes(r.record) > 0 && <small className="neg">{t('Late by {m} minutes', { m: lateMinutes(r.record) })}</small>}
                  {r.record && overtimeMinutes(r.record) > 0 && <small className="muted">{t('Overtime {m} minutes', { m: overtimeMinutes(r.record) })}</small>}
                  <div className="row-gap">
                    <button className="btn sm primary" disabled={r.state !== 'none'} onClick={() => stamp(r, 'in')}><Icon name="clock" size={13} /> {t('Clock in')}</button>
                    <button className="btn sm" disabled={r.state !== 'in'} onClick={() => stamp(r, 'out')}><Icon name="out" size={13} /> {t('Clock out')}</button>
                  </div>
                </div>
              );
            })}
          </div>
          <section className="card">
            <div className="card-h"><h2>{t('The clinic shift')}</h2>{saved && <span className="tag ok">{t('Saved')}</span>}</div>
            <div className="form-grid">
              <label className="field"><span>{t('Shift starts')}</span><input type="time" value={shift.start} onChange={(e) => setShift({ ...shift, start: e.target.value })} disabled={!can('settings.edit')} /></label>
              <label className="field"><span>{t('Shift ends')}</span><input type="time" value={shift.end} onChange={(e) => setShift({ ...shift, end: e.target.value })} disabled={!can('settings.edit')} /></label>
              <label className="field"><span>{t('Grace period (minutes)')}</span><input type="number" min="0" value={shift.grace} onChange={(e) => setShift({ ...shift, grace: e.target.value })} disabled={!can('settings.edit')} /></label>
            </div>
            {can('settings.edit') && <button className="btn primary" onClick={saveShift}>{t('Save the shift')}</button>}
            <p className="tiny muted">{t('Late means clocking in more than the grace period after the shift starts. Overtime is time after the shift ends.')}</p>
          </section>
        </>
      )}

      {tab === 'month' && staff.length > 0 && (
        <section className="card">
          <div className="card-h"><h2>{t('Month sheet')} · {month}</h2><span className="tag">{t('Up to today, {d}', { d: date(T) })}</span></div>
          <div className="scroll-x"><table className="tbl">
            <thead><tr><th>{t('Name')}</th><th>{t('Role')}</th><th className="num">{t('Present')}</th><th className="num">{t('Late days')}</th><th className="num">{t('Late minutes')}</th><th className="num">{t('Hours')}</th><th className="num">{t('Overtime')}</th><th className="num">{t('Leave')}</th><th className="num">{t('Absent')}</th></tr></thead>
            <tbody>{monthRows.map(({ s, m }) => (
              <tr key={s.id}>
                <td>{s.name}</td><td>{t(s.role)}</td>
                <td className="num">{m.present}<small className="sub"> / {m.days}</small></td>
                <td className="num">{m.lateDays}</td>
                <td className="num">{m.lateMin}</td>
                <td className="num">{dur(m.workedMin)}</td>
                <td className="num">{m.overtimeMin}</td>
                <td className="num">{m.leaveDays}</td>
                <td className={`num${m.absent ? ' neg' : ''}`}>{m.absent}</td>
              </tr>))}</tbody>
          </table></div>
          <p className="tiny muted">{t('A working day with no clock-in and no approved leave counts as absent. Today is not counted until it is over, so the sheet fills in as the day goes.')}</p>
        </section>
      )}
    </>
  );
}
