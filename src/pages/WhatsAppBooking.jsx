import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { LangSwitch } from '../App.jsx';
import { Icon } from '../ui.jsx';
import { today, addDays, freeSlots, isWorkingDay, uid, waLink } from '../util.js';
import { SERVICES } from '../seed.js';
import { newRef } from './Appointments.jsx';

// A WhatsApp-shaped booking assistant. The conversation runs in this page: it reads the clinic's real
// free slots and writes a real booking request into the same schedule. Sending it on the clinic's own
// WhatsApp number without a person needs the WhatsApp Business API and a server, which this demo has not.
export default function WhatsAppBooking() {
  const d = useData(); const { t, lang, pick, day } = useT();
  const clinic = d.settings.clinic;
  const [msgs, setMsgs] = useState([]);
  const [step, setStep] = useState('doctor');
  const [sel, setSel] = useState({ doctorId: null, service: null, date: null, time: null, name: '', phone: '' });
  const [text, setText] = useState(''); const [done, setDone] = useState(null);
  const endRef = useRef(null);
  const say = (who, body) => setMsgs((m) => [...m, { who, body, id: uid('m') }]);

  useEffect(() => {
    setMsgs([{ who: 'bot', body: t('Welcome to {clinic}. I am the booking assistant. I can book you an appointment here in the chat.', { clinic: lang === 'ar' ? clinic.nameAr : clinic.name }) },
      { who: 'bot', body: t('Which doctor do you want?'), id: uid('m') }]);
    setStep('doctor'); setSel({ doctorId: null, service: null, date: null, time: null, name: '', phone: '' }); setDone(null);
  }, [lang]); // eslint-disable-line

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const doc = d.doctors.find((x) => x.id === sel.doctorId);
  const svc = (k) => (lang === 'ar' ? SERVICES[k].ar : SERVICES[k].en);
  const days = doc ? Array.from({ length: 21 }, (_, i) => addDays(today(), i)).filter((k) => isWorkingDay(doc, k)).slice(0, 6) : [];
  const slots = doc && sel.date ? freeSlots(doc, sel.date, d.appointments).slice(0, 6) : [];

  const chooseDoctor = (x) => { say('me', pick(x, 'name')); setSel({ ...sel, doctorId: x.id, service: x.services[0] }); setStep('service'); say('bot', t('What do you need? {services}', { services: x.services.map(svc).join(' · ') })); };
  const chooseService = (s) => { say('me', svc(s)); setSel({ ...sel, service: s }); setStep('day'); say('bot', t('Which day suits you?')); };
  const chooseDay = (k) => { say('me', day(k)); setSel({ ...sel, date: k }); setStep('slot'); say('bot', t('These times are free:')); };
  const chooseSlot = (s) => { say('me', s); setSel({ ...sel, time: s }); setStep('name'); say('bot', t('Almost done. What is your full name?')); };
  const sendText = async () => {
    const v = text.trim(); if (!v) return;
    setText(''); say('me', v);
    if (step === 'name') { setSel({ ...sel, name: v }); setStep('phone'); say('bot', t('Thanks. What is your phone number (WhatsApp)?')); return; }
    if (step === 'phone') {
      if (!/^\+?[\d\s-]{8,}$/.test(v)) { say('bot', t('That does not look like a phone number. Try again, for example 01000000000.')); return; }
      const a = await save('appointments', { id: uid('a'), ref: newRef(), patientId: null, guest: { name: sel.name, phone: v }, doctorId: sel.doctorId, date: sel.date, time: sel.time, service: sel.service, status: 'pending', source: 'whatsapp', createdAt: Date.now() }, { pub: true });
      log('whatsapp booking request', 'appointment', `${sel.name} ${sel.date} ${sel.time}`);
      setSel({ ...sel, phone: v }); setDone(a); setStep('done');
      say('bot', t('Booked: {name}, {doctor}, {day} at {time}. Your reference is {ref}. The clinic will confirm it here.', { name: sel.name, doctor: pick(doc, 'name'), day: day(sel.date), time: sel.time, ref: a.ref }));
      return;
    }
    if (/^restart$/i.test(v)) return restart();
    say('bot', t('Tap one of the options above, or type "restart" to start again.'));
  };

  const restart = () => { setMsgs([{ who: 'bot', body: t('Starting again. Which doctor do you want?'), id: uid('m') }]); setStep('doctor'); setSel({ doctorId: null, service: null, date: null, time: null, name: '', phone: '' }); setDone(null); };

  return (
    <div className="wa-page">
      <header className="wa-head">
        <Link to="/" className="wa-back" aria-label="Back"><Icon name="out" size={18} /></Link>
        <span className="wa-ava"><Icon name="send" size={18} /></span>
        <div className="wa-who"><b>{lang === 'ar' ? clinic.nameAr : clinic.name}</b><small>{t('Booking assistant · replies instantly')}</small></div>
        <LangSwitch />
      </header>

      <main className="wa-body">
        {msgs.map((m) => <div key={m.id} className={`wa-bub ${m.who}`}>{m.body}</div>)}

        {step === 'doctor' && <div className="wa-quick">{d.doctors.map((x) => <button key={x.id} onClick={() => chooseDoctor(x)}>{pick(x, 'name')} · {pick(x, 'specialty')}</button>)}</div>}
        {step === 'service' && doc && <div className="wa-quick">{doc.services.map((s) => <button key={s} onClick={() => chooseService(s)}>{svc(s)}</button>)}</div>}
        {step === 'day' && <div className="wa-quick">{days.map((k) => <button key={k} onClick={() => chooseDay(k)}>{day(k)}</button>)}</div>}
        {step === 'slot' && <div className="wa-quick">{slots.length === 0 ? <button onClick={() => { setStep('day'); say('bot', t('No free times that day. Try another day.')); }}>{t('Pick another day')}</button> : slots.map((s) => <button key={s} onClick={() => chooseSlot(s)}>{s}</button>)}</div>}
        {done && (
          <div className="wa-done">
            <p><b>{t('Reference')}: {done.ref}</b></p>
            <a className="btn primary" href={waLink(clinic.phone, t('Booking {ref}: {name}, {doctor}, {day} at {time}', { ref: done.ref, name: sel.name, doctor: pick(doc, 'name'), day: day(sel.date), time: sel.time }))} target="_blank" rel="noreferrer"><Icon name="send" size={15} /> {t('Send it to the clinic on WhatsApp')}</a>
            <button className="btn" onClick={restart}>{t('Book another')}</button>
          </div>
        )}

        <div ref={endRef} />
      </main>

      <footer className="wa-foot">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendText()} placeholder={t('Type a message…')} />
        <button className="wa-send" onClick={sendText} aria-label="Send"><Icon name="send" size={18} /></button>
      </footer>
      <p className="wa-note">
        {t('This chat is a simulation of a WhatsApp booking bot running in the page: it reads the clinic’s real free times and writes a real booking request into the schedule. Running it on the clinic’s own WhatsApp number needs the WhatsApp Business API and a server.')}
      </p>
    </div>
  );
}
