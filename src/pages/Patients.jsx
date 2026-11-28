import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData, save, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Avatar, Field, Empty } from '../ui.jsx';
import { ageOf, invoiceTotals, uid } from '../util.js';

export function PatientForm({ patient, onClose, onSaved }) {
  const d = useData(); const { t } = useT();
  const [f, setF] = useState(patient || { name: '', birth: '', sex: 'F', phone: '', allergies: '' }); const [err, setErr] = useState('');
  const submit = async () => {
    if (f.name.trim().length < 3) return setErr(t('Enter the full name.'));
    if (!/^\+?[\d\s-]{8,}$/.test(f.phone)) return setErr(t('Enter a valid phone number.'));
    const dup = d.patients.find((p) => !p.deleted && p.id !== f.id && p.phone.replace(/\D/g, '') === f.phone.replace(/\D/g, ''));
    if (dup && !patient) return setErr(t('A patient with this phone number already exists: {name}', { name: dup.name }));
    const n = Math.max(1000, ...d.patients.map((p) => Number(p.fileNo.replace(/\D/g, '')) || 0));
    const rec = await save('patients', { ...f, name: f.name.trim(), id: f.id || uid('p'), fileNo: f.fileNo || `CD-${n + 1}`, createdAt: f.createdAt || Date.now() });
    log(patient ? 'patient updated' : 'patient added', 'patient', rec.name); onSaved ? onSaved(rec) : onClose();
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title={patient ? t('Edit patient') : t('New patient')} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={submit}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Full name')} span><input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label={t('Date of birth')}><input type="date" value={f.birth} onChange={set('birth')} /></Field>
        <Field label={t('Sex')}><select value={f.sex} onChange={set('sex')}><option value="F">{t('Female')}</option><option value="M">{t('Male')}</option></select></Field>
        <Field label={t('Phone (WhatsApp)')}><input value={f.phone} onChange={set('phone')} placeholder="+20 10 0000 0000" dir="ltr" /></Field>
        {can('clinical.view') && <Field label={t('Allergies')}><input value={f.allergies} onChange={set('allergies')} /></Field>}
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export default function Patients() {
  const d = useData(); const { t, money } = useT(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [adding, setAdding] = useState(false); const [page, setPage] = useState(0);
  const all = d.patients.filter((p) => !p.deleted);
  const dxMap = {};
  if (can('clinical.view')) d.visits.forEach((v) => { if (!v.deleted && v.diagnosis) dxMap[v.patientId] = (dxMap[v.patientId] || '') + ' ' + v.diagnosis.toLowerCase(); });
  const list = all.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '@@') || p.fileNo.toLowerCase().includes(q.toLowerCase()) || (dxMap[p.id] || '').includes(q.toLowerCase()));
  const PAGE = 14; const rows = list.slice(page * PAGE, page * PAGE + PAGE);
  const lastVisit = (id) => d.visits.filter((v) => v.patientId === id && !v.deleted).map((v) => v.date).sort().pop();
  const bal = (id) => d.invoices.filter((i) => i.patientId === id && !i.deleted).reduce((s, i) => s + Math.max(0, invoiceTotals(i).due), 0);
  return (
    <>
      <div className="topbar"><div><h1>{t('Patients')}</h1><p className="muted">{all.length} {t('registered patients')}</p></div>
        {can('patients.edit') && <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> {t('New patient')}</button>}</div>
      <section className="card">
        <input className="search" placeholder={t('Search by name, phone, file or diagnosis')} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        {rows.length === 0 ? <Empty>{t('No patients match.')}</Empty> : (
          <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('File no.')}</th><th>{t('Patient')}</th><th>{t('Age')}</th><th>{t('Phone')}</th><th>{t('Last visit')}</th>{can('billing.view') && <th>{t('Balance')}</th>}</tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id} onClick={() => nav(`/patients/${p.id}`)}><td className="mono">{p.fileNo}</td><td><span className="who"><Avatar name={p.name} /><Link to={`/patients/${p.id}`}>{p.name}</Link></span></td><td>{ageOf(p.birth)}</td><td dir="ltr" className="mono">{p.phone}</td><td>{lastVisit(p.id) || '-'}</td>{can('billing.view') && <td>{bal(p.id) > 0 ? <b className="neg">{money(bal(p.id))}</b> : '-'}</td>}</tr>
            ))}</tbody></table></div>
        )}
        <div className="pager"><button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button><span>{page + 1} / {Math.max(1, Math.ceil(list.length / PAGE))}</span><button className="btn sm" disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage(page + 1)}>›</button></div>
      </section>
      {adding && <PatientForm onClose={() => setAdding(false)} onSaved={(p) => nav(`/patients/${p.id}`)} />}
    </>
  );
}
