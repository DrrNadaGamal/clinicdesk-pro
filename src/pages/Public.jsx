import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { LangSwitch } from '../App.jsx';
import { Icon, Badge, Avatar, QR } from '../ui.jsx';
import { today, addDays, freeSlots, isWorkingDay, uid, waLink, timeToMin, minToTime } from '../util.js';
import { SERVICES } from '../seed.js';
import { newRef } from './Appointments.jsx';

export function Book() {
  const d = useData(); const { t, lang, pick, day, date: fdate } = useT(); const clinic = d.settings.clinic;
  const [doctorId, setDoctorId] = useState(null); const [service, setService] = useState(null); const [date, setDate] = useState(null); const [time, setTime] = useState(null);
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const [q, setQ] = useState({ ref: '', phone: '' }); const [found, setFound] = useState(undefined);
  const [spec, setSpec] = useState('all');
  const specs = [...new Set(d.doctors.map((x) => x.specialty))];
  const shown = d.doctors.filter((x) => spec === 'all' || x.specialty === spec);
  const doc = d.doctors.find((x) => x.id === doctorId);
  const days = doc ? Array.from({ length: 21 }, (_, i) => addDays(today(), i)).filter((k) => isWorkingDay(doc, k)).slice(0, 10) : [];
  const slots = doc && date ? freeSlots(doc, date, d.appointments) : [];
  const isTurn = !!doc && doc.bookingMode === 'turn';
  const turn = (() => {
    if (!isTurn || !date) return null;
    const booked = d.appointments.filter((a) => !a.deleted && a.doctorId === doc.id && a.date === date && a.status !== 'cancelled' && a.status !== 'declined').length;
    const max = doc.maxPerDay || null;
    return { no: booked + 1, booked, max, approx: minToTime(timeToMin(doc.start) + booked * doc.slot), full: !!max && booked >= max };
  })();
  const svc = (k) => (lang === 'ar' ? SERVICES[k].ar : SERVICES[k].en);

  const submit = async () => {
    if (name.trim().length < 3) return setErr(t('Enter your full name.'));
    if (!/^\+?[\d\s-]{8,}$/.test(phone)) return setErr(t('Enter a valid phone number.'));
    if (!isTurn && !freeSlots(doc, date, d.appointments).includes(time)) { setTime(null); return setErr(t('That time was just taken. Please pick another.')); }
    if (isTurn && turn?.full) return setErr(t('This day is full. Please pick another day.'));
    const a = await save('appointments', { id: uid('a'), ref: newRef(), patientId: null, guest: { name: name.trim(), phone: phone.trim() }, doctorId, date, time, service, status: 'pending', source: 'online', bookingType: isTurn ? 'turn' : 'slot', turnNo: isTurn ? turn.no : null, createdAt: Date.now() }, { pub: true });
    log('online booking request', 'appointment', `${name.trim()} ${date} ${time}`); setDone(a);
  };
  const lookup = () => {
    const dig = q.phone.replace(/\D/g, '');
    setFound(d.appointments.find((a) => !a.deleted && a.ref.toLowerCase() === q.ref.trim().toLowerCase() && ((a.guest?.phone || d.patients.find((p) => p.id === a.patientId)?.phone || '').replace(/\D/g, '') === dig)) || null);
  };
  const live = found ? d.appointments.find((a) => a.id === found.id) : null;
  const STATUS_NOTE = { pending: 'Waiting for the clinic to confirm. You will get a message.', scheduled: 'Confirmed. See you then!', checked_in: 'You are checked in.', in_progress: 'The doctor is ready for you.', completed: 'Visit completed.', cancelled: 'This booking was cancelled.', declined: 'The clinic could not confirm this time. Please book another slot.', no_show: 'Marked as missed.' };

  return (
    <div className="public">
      <header className="pub-head"><div className="brand dark"><span className="mark"><Icon name="plus" /></span><div><b>{lang === 'ar' ? clinic.nameAr : clinic.name}</b><small>{lang === 'ar' ? clinic.taglineAr : clinic.tagline}</small></div></div><LangSwitch /></header>
      <main className="pub-main">
        {done ? (
          <section className="card done">
            <div className="big-check"><Icon name="check" size={34} /></div>
            <h1>{t('Request sent')}</h1>
            <p>{t('The clinic will confirm your appointment by message.')}</p>
            <div className="ref">{done.ref}</div>
            <QR text={`CLINICDESK:${done.ref}`} size={150} label={`${t('Booking')} ${done.ref}`} />
            <p className="qr-note">{t('Show this code at reception. It carries your booking reference; the clinic still confirms the time by message.')}</p>
            <p className="muted">{day(done.date)} · {done.time}<br />{pick(doc, 'name')} · {svc(done.service)}</p>
            {done.turnNo && <p className="summary">{t('Your turn number')}: <b>{done.turnNo}</b> · {t('come around')} {done.time}</p>}
            <div className="row-gap center">
              <a className="btn" href={waLink(clinic.phone, `${t('Booking')} ${done.ref}`)} target="_blank" rel="noreferrer"><Icon name="send" size={15} /> {t('Message the clinic')}</a>
              <button className="btn primary" onClick={() => { setDone(null); setTime(null); setDate(null); setDoctorId(null); setService(null); setName(''); setPhone(''); }}>{t('Book another')}</button>
            </div>
          </section>
        ) : (
          <>
            <h1>{t('Book an appointment')}</h1>
            <p className="muted">{t('Choose a doctor and a time. It takes one minute. No account needed.')}</p>
            <section className="card step"><h2><span className="n">1</span> {t('Doctor')}</h2>
              <div className="spec-filter" role="group" aria-label={t('Specialty')}>
                <button className={`chip ${spec === 'all' ? 'on' : ''}`} onClick={() => setSpec('all')}>{t('All')}</button>
                {specs.map((s) => <button key={s} className={`chip ${spec === s ? 'on' : ''}`} onClick={() => setSpec(s)}>{pick(d.doctors.find((x) => x.specialty === s), 'specialty')}</button>)}
              </div>
              <div className="doc-grid">{shown.map((x) => { const freeToday = freeSlots(x, today(), d.appointments).length > 0 || (x.bookingMode === 'turn' && isWorkingDay(x, today())); return <button key={x.id} className={`doc-card ${doctorId === x.id ? 'on' : ''}`} onClick={() => { setDoctorId(x.id); setService(x.services[0]); setDate(null); setTime(null); }} style={{ '--c': x.color }}><Avatar name={x.name} /><b>{pick(x, 'name')}</b><small>{pick(x, 'specialty')}</small><span className={`free-tag ${freeToday ? '' : 'none'}`}>{freeToday ? t('Free times today') : t('Not available today')}</span></button>; })}</div></section>
            {doc && <section className="card step"><h2><span className="n">2</span> {t('Service and day')}</h2>
              <div className="chips">{doc.services.map((s) => <button key={s} className={`chip ${service === s ? 'on' : ''}`} onClick={() => setService(s)}>{svc(s)}</button>)}</div>
              <div className="days">{days.map((k) => <button key={k} className={`day ${date === k ? 'on' : ''}`} onClick={() => { setDate(k); setTime(null); }}><small>{new Date(k + 'T12:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short' })}</small><b>{new Date(k + 'T12:00').getDate().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en')}</b><small>{new Date(k + 'T12:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'short' })}</small></button>)}</div></section>}
            {doc && date && !isTurn && <section className="card step"><h2><span className="n">3</span> {t('Time')}</h2>
              {slots.length === 0 ? <p className="muted">{t('No free times on this day. Try another day.')}</p> : <div className="slots">{slots.map((s) => <button key={s} className={`slot ${time === s ? 'on' : ''}`} onClick={() => setTime(s)}>{s}</button>)}</div>}</section>}
            {doc && date && isTurn && <section className="card step"><h2><span className="n">3</span> {t('Your turn')}</h2>
              {turn?.full ? <p className="muted">{t('This day is full. Please pick another day.')}</p> : (
                <>
                  <div className="turncard"><div className="no">{turn.no}</div><div><b>{t('Turn number')} {turn.no}</b>
                    <p className="muted small">{t('Approximate time')}: {turn.approx}{turn.max ? ` · ${turn.booked} ${t('of')} ${turn.max} ${t('booked')}` : ''}</p></div></div>
                  <button className="btn primary" onClick={() => setTime(turn.approx)}>{t('Take this turn')}</button>
                  <p className="tiny muted">{t('This clinic works by turn number on this day, not fixed times. Your number comes in the confirmation message.')}</p>
                </>
              )}</section>}
            {time && <section className="card step"><h2><span className="n">4</span> {t('Your details')}</h2>
              <div className="form-grid"><label className="field"><span>{t('Full name')}</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
                <label className="field"><span>{t('Phone (WhatsApp)')}</span><input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" inputMode="tel" placeholder="+20 10 0000 0000" autoComplete="tel" /></label></div>
              <div className="summary">{pick(doc, 'name')} · {day(date)} · <b>{time}</b></div>
              {err && <p className="err">{err}</p>}
              <button className="btn primary block" onClick={submit}>{t('Request this appointment')}</button></section>}
            {err && !time && <p className="err">{err}</p>}
          </>
        )}
        <section className="card step"><h2><Icon name="clock" size={17} /> {t('Check my booking')}</h2>
          <div className="form-grid"><label className="field"><span>{t('Booking reference')}</span><input value={q.ref} onChange={(e) => setQ({ ...q, ref: e.target.value })} placeholder="CD-XXXXX" dir="ltr" /></label>
            <label className="field"><span>{t('Phone used to book')}</span><input value={q.phone} onChange={(e) => setQ({ ...q, phone: e.target.value })} dir="ltr" inputMode="tel" /></label></div>
          <button className="btn" onClick={lookup}>{t('Check')}</button>
          {found === null && <p className="err">{t('No booking found with these details.')}</p>}
          {live && <div className="lookup"><Badge status={live.status} /><b>{day(live.date)} · {live.time}</b><span className="muted">{pick(d.doctors.find((x) => x.id === live.doctorId), 'name')}</span><p>{t(STATUS_NOTE[live.status])}</p>{(live.status === 'scheduled' || live.status === 'pending') && <QR text={`CLINICDESK:${live.ref}`} size={120} label={live.ref} />}</div>}
        </section>
        <p className="tiny muted center">{t('Demo: bookings are stored in this browser and appear in the clinic app opened in the same browser.')} <Link to="/">{t('Open the clinic app')}</Link> · <Link to="/wa">{t('Try the WhatsApp booking chat')}</Link></p>
      </main>
    </div>
  );
}

export function Queue() {
  const d = useData(); const { t, pick, lang } = useT(); const [now, setNow] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);
  const T = today(); const first = (n) => { const w = (n || '').split(' ').filter(Boolean); return w.length > 1 ? `${w[0]} ${w[1][0]}.` : w[0]; };
  const name = (a) => first(a.patientId ? d.patients.find((p) => p.id === a.patientId)?.name : a.guest?.name);
  const todays = d.appointments.filter((a) => !a.deleted && a.date === T);
  const num = (n) => (lang === 'ar' ? Number(n).toLocaleString('ar-EG') : n);
  return (
    <div className="queue">
      <header><div><b>{lang === 'ar' ? d.settings.clinic.nameAr : d.settings.clinic.name}</b><small>{t('Waiting room')}</small></div><div className="clock">{now.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</div><LangSwitch /></header>
      <div className="q-grid">
        {d.doctors.map((doc) => {
          const serving = todays.filter((a) => a.doctorId === doc.id && a.status === 'in_progress');
          const wait = todays.filter((a) => a.doctorId === doc.id && a.status === 'checked_in').sort((a, b) => a.queueNo - b.queueNo);
          return (
            <section key={doc.id} className="q-card" style={{ '--c': doc.color }}>
              <div className="q-doc"><b>{pick(doc, 'name')}</b><small>{pick(doc, 'specialty')} · {t('Room')} {doc.room}</small></div>
              <div className="q-now"><span>{t('Now serving')}</span>{serving.length ? serving.map((a) => <div key={a.id} className="big-no">{num(a.queueNo)}<small>{name(a)}</small></div>) : <div className="big-no dim">-</div>}</div>
              <div className="q-next"><span>{t('Waiting')} ({num(wait.length)})</span><div className="nums">{wait.slice(0, 6).map((a) => <i key={a.id}>{num(a.queueNo)}<small>{name(a)}</small></i>)}{wait.length === 0 && <em>{t('Nobody waiting')}</em>}</div></div>
            </section>
          );
        })}
      </div>
      <footer>{t('Queue numbers update live when reception checks patients in. Names are shortened for privacy.')}</footer>
    </div>
  );
}
