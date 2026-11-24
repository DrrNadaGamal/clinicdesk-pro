import { useState } from 'react';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Empty } from '../ui.jsx';
import { messageText, waLink, smsLink, today, addDays, live, uid } from '../util.js';

export const contactOf = (d, a) => (a.patientId ? d.patients.find((p) => p.id === a.patientId) : { name: a.guest?.name, phone: a.guest?.phone });

export function MessageModal({ appt, kind, onClose }) {
  const d = useData(); const { t, lang: ui, ts } = useT();
  const [lang, setLang] = useState(ui); const c = contactOf(d, appt); const doctor = d.doctors.find((x) => x.id === appt.doctorId);
  const [text, setText] = useState(() => messageText(kind, ui, { patient: c.name, doctor, appt, clinic: d.settings.clinic }));
  const swap = (l) => { setLang(l); setText(messageText(kind, l, { patient: c.name, doctor, appt, clinic: d.settings.clinic })); };
  const [copied, setCopied] = useState(false);
  const mark = async (channel) => { await save('outbox', { id: uid('o'), ts: Date.now(), apptId: appt.id, kind, channel, lang, to: c.name, phone: c.phone, text, by: d.session?.name }); log('message prepared', 'message', `${kind} to ${c.name} via ${channel}`); };
  const KIND = { confirm: 'Confirmation', reminder: 'Reminder', declined: 'Could not confirm' };
  return (
    <Modal title={`${t(KIND[kind])} · ${c.name}`} onClose={onClose} foot={<button className="btn" onClick={onClose}>{t('Close')}</button>}>
      <div className="seg"><button className={lang === 'ar' ? 'on' : ''} onClick={() => swap('ar')}>العربية</button><button className={lang === 'en' ? 'on' : ''} onClick={() => swap('en')}>English</button></div>
      <textarea className="msg" rows="5" value={text} onChange={(e) => setText(e.target.value)} dir={lang === 'ar' ? 'rtl' : 'ltr'} />
      <div className="row-gap">
        <a className="btn primary" href={waLink(c.phone, text)} target="_blank" rel="noreferrer" onClick={() => mark('whatsapp')}><Icon name="send" size={15} /> {t('Open in WhatsApp')}</a>
        <a className="btn" href={smsLink(c.phone, text)} onClick={() => mark('sms')}>SMS</a>
        <button className="btn" onClick={async () => { await navigator.clipboard?.writeText(text); setCopied(true); mark('copy'); }}>{copied ? t('Copied') : t('Copy')}</button>
      </div>
      <p className="tiny muted">{t('The message opens ready-to-send in your own WhatsApp or SMS app. Fully automatic sending needs a WhatsApp Business or SMS gateway account, which this demo does not have.')}</p>
    </Modal>
  );
}

export default function Notify() {
  const d = useData(); const { t, pick, date, ts } = useT(); const T = today();
  const [msg, setMsg] = useState(null); const [day, setDay] = useState(addDays(T, 1));
  const list = d.appointments.filter((a) => !a.deleted && a.date === day && (a.status === 'scheduled' || a.status === 'pending')).sort((a, b) => a.time.localeCompare(b.time));
  const sent = (a, k) => d.outbox.some((o) => o.apptId === a.id && o.kind === k);
  const log_ = [...d.outbox].sort((a, b) => b.ts - a.ts).slice(0, 12);
  return (
    <>
      <div className="topbar"><div><h1>{t('Messages to patients')}</h1><p className="muted">{t('Confirmations and reminders in Arabic or English, ready to send on WhatsApp or SMS.')}</p></div>
        <div className="row-gap"><button className="btn sm" onClick={() => setDay(addDays(day, -1))}>‹</button><input type="date" value={day} onChange={(e) => setDay(e.target.value)} /><button className="btn sm" onClick={() => setDay(addDays(day, 1))}>›</button></div></div>
      <div className="infobox">{t('Honest note: the app prepares the message and opens your own WhatsApp or SMS. Automatic sending without a click needs a WhatsApp Business or SMS provider account.')}</div>
      <div className="grid2">
        <section className="card"><div className="card-h"><h2>{t('Appointments on {day}', { day: date(day) })}</h2></div>
          {list.length === 0 ? <Empty>{t('No appointments to remind on this day.')}</Empty> : (
            <table className="tbl"><tbody>{list.map((a) => { const c = contactOf(d, a); return (
              <tr key={a.id}><td className="mono">{a.time}</td><td><b>{c.name}</b><small className="sub">{pick(d.doctors.find((x) => x.id === a.doctorId), 'name')}</small></td>
                <td><Badge status={a.status} /></td>
                <td className="actions"><button className="btn sm primary" onClick={() => setMsg({ a, kind: a.status === 'pending' ? 'confirm' : 'reminder' })}><Icon name="bell" size={13} /> {a.status === 'pending' ? t('Confirm') : t('Remind')}</button>{sent(a, a.status === 'pending' ? 'confirm' : 'reminder') && <span className="ok-s"><Icon name="check" size={14} /></span>}</td></tr>); })}</tbody></table>
          )}
        </section>
        <section className="card"><div className="card-h"><h2>{t('Message log')}</h2></div>
          {log_.length === 0 ? <Empty>{t('Nothing sent yet.')}</Empty> : <ul className="hist">{log_.map((o) => <li key={o.id}><b>{o.to}</b> · {o.channel} <small>{ts(o.ts)} · {o.kind}</small></li>)}</ul>}
        </section>
      </div>
      {msg && <MessageModal appt={msg.a} kind={msg.kind} onClose={() => setMsg(null)} />}
    </>
  );
}
