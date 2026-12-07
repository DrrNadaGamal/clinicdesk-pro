import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Icon, Empty, Bars } from '../ui.jsx';
import { today, uid, waLink, downloadCSV } from '../util.js';
import { buildSegments, growthKpis, sourceBreakdown, sourceLabel, CAMPAIGNS, messageFor } from '../recall.js';

const SEG_LABEL = { lapsed: 'Lapsed patients', noshow: 'Missed appointments', packages: 'Sessions left', loyal: 'Repeat patients', fresh: 'Registered, no visit yet' };
const SEG_WHY = {
  lapsed: 'No visit in the last six months',
  noshow: 'Missed an appointment and did not come back',
  packages: 'Prepaid sessions still unused',
  loyal: 'Three visits or more: the patients worth a thank-you',
  fresh: 'Opened a file and never came in',
};

export default function Growth() {
  const d = useData(); const { t, lang, date } = useT();
  const T = today();
  const [tab, setTab] = useState('overview');
  const [segId, setSegId] = useState('lapsed');
  const [campId, setCampId] = useState('recall');
  const [copied, setCopied] = useState('');

  const kpis = useMemo(() => growthKpis({ patients: d.patients || [], visits: d.visits || [], appointments: d.appointments || [], today: T }), [d.patients, d.visits, d.appointments, T]);
  const sources = useMemo(() => sourceBreakdown({ patients: d.patients || [], appointments: d.appointments || [], today: T }), [d.patients, d.appointments, T]);
  const segments = useMemo(() => buildSegments({ patients: d.patients || [], visits: d.visits || [], appointments: d.appointments || [], packages: d.packages || [], today: T }), [d.patients, d.visits, d.appointments, d.packages, T]);
  const seg = segments.find((s) => s.id === segId) || segments[0];
  const monthLabel = (m) => new Date(m + '-01T12:00:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'short' });

  const lastDoctor = (patientId) => {
    const v = (d.visits || []).filter((x) => x.patientId === patientId && !x.deleted).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    return d.doctors.find((x) => x.id === (v && v.doctorId)) || d.doctors[0];
  };
  const textFor = (row, campaign = campId) => messageFor({ campaign, patient: { name: row.name }, clinic: d.settings && d.settings.clinic, doctor: lastDoctor(row.patientId), lang });
  const isPrepared = (row) => (d.outbox || []).some((o) => o.kind === 'campaign' && o.patientId === row.patientId && o.campaignId === campId);
  const prepare = async (row) => {
    await save('outbox', { id: uid('o'), ts: Date.now(), patientId: row.patientId, campaignId: campId, kind: 'campaign', channel: 'whatsapp', lang, to: row.name, phone: row.phone, text: textFor(row), by: d.session && d.session.name });
    log('campaign message prepared', 'message', `${campId} to ${row.name}`);
  };
  const copy = async (row) => { try { await navigator.clipboard.writeText(textFor(row)); setCopied(row.patientId); setTimeout(() => setCopied(''), 1500); } catch { setCopied(''); } };
  const exportSeg = () => downloadCSV(`recall-${seg.id}.csv`, [['Name', 'Phone', 'File', 'Reason', 'Last visit', 'Visits'], ...seg.rows.map((r) => [r.name, r.phone, r.fileNo, lang === 'ar' ? r.detailAr : r.detailEn, r.last, r.visits])]);
  const preparedCount = seg.rows.filter(isPrepared).length;

  return (
    <>
      <div className="topbar">
        <div><h1>{t('Marketing & growth')}</h1><p className="muted">{t('Recall lists built from the clinic record, where patients come from, and messages ready to send.')}</p></div>
        <div className="row-gap"><button className="btn" onClick={exportSeg}><Icon name="upload" size={15} /> {t('Download this list (CSV)')}</button></div>
      </div>

      <div className="stats">
        <div className="stat"><span className="k">{t('New patients this month')}</span><b>{kpis.newThisMonth}</b><small>{t('Last month')}: {kpis.newPrevMonth}</small></div>
        <div className="stat"><span className="k">{t('Lapsed patients')}</span><b className={kpis.lapsed ? 'neg' : ''}>{kpis.lapsed}</b><small>{t('No visit in six months')}</small></div>
        <div className="stat"><span className="k">{t('Repeat patients')}</span><b>{kpis.repeatRate}%</b><small>{t('Two visits or more, of {n} seen', { n: kpis.seenPatients })}</small></div>
        <div className="stat"><span className="k">{t('No-shows')}</span><b>{kpis.noShowRate}%</b><small>{t('Of the last 90 days of appointments')}</small></div>
      </div>

      <div className="tabs">{['overview', 'recall', 'campaign'].map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t({ overview: 'Overview', recall: 'Recall lists', campaign: 'Campaign' }[k])}</button>)}</div>

      {tab === 'overview' && (
        <div className="grid2">
          <section className="card">
            <div className="card-h"><h2><Icon name="chart" size={17} /> {t('Where patients come from')}</h2><span className="tag">{kpis.totalPatients} {t('patients')}</span></div>
            {kpis.totalPatients === 0 ? <Empty>{t('No patients yet.')}</Empty> : (
              <>
                {sources.bySource.map((s) => (
                  <div className="bar-row" key={s.key}>
                    <span className="nm">{sourceLabel(s.key, lang)}</span>
                    <span className="bar"><i style={{ width: `${s.share}%` }} /></span>
                    <span className="val">{s.count} · {s.share}%</span>
                  </div>
                ))}
                <p className="tiny muted">{t('Counted from the “how the patient arrived” field on each file, and from the booking source where that field is empty.')}</p>
              </>
            )}
          </section>
          <section className="card">
            <div className="card-h"><h2>{t('New patients each month')}</h2></div>
            <Bars data={sources.monthly.map((m) => ({ label: monthLabel(m.month), walkin: m.walkin, online: m.online }))} series={[{ key: 'walkin', color: '#2b6cb0' }, { key: 'online', color: '#0e7c7b' }]} height={180} />
            <p className="tiny muted">{t('Blue: registered at reception. Green: came through the online booking page.')}</p>
          </section>
        </div>
      )}

      {tab === 'recall' && (
        <>
          <div className="chips">{segments.map((s) => <button key={s.id} className={`chip ${segId === s.id ? 'on' : ''}`} onClick={() => setSegId(s.id)}>{t(SEG_LABEL[s.id])} · {s.count}</button>)}</div>
          <section className="card">
            <div className="card-h"><h2>{t(SEG_LABEL[seg.id])}</h2><span className="tag">{t(SEG_WHY[seg.id])}</span></div>
            {seg.rows.length === 0 ? <Empty>{t('Nobody in this list right now.')}</Empty> : (
              <div className="scroll-x"><table className="tbl hover">
                <thead><tr><th>{t('Patient')}</th><th>{t('Phone')}</th><th>{t('Why they are here')}</th><th>{t('Last visit')}</th><th /></tr></thead>
                <tbody>{seg.rows.map((r) => (
                  <tr key={r.patientId}>
                    <td><Link to={`/patients/${r.patientId}`} className="link-s">{r.name}</Link><small className="sub mono">{r.fileNo}</small></td>
                    <td className="mono" dir="ltr">{r.phone}</td>
                    <td>{lang === 'ar' ? r.detailAr : r.detailEn}</td>
                    <td>{r.last ? date(r.last) : '-'}</td>
                    <td className="actions">
                      <a className="btn sm" href={waLink(r.phone, textFor(r))} target="_blank" rel="noreferrer" onClick={() => prepare(r)}><Icon name="send" size={13} /> WhatsApp</a>
                      <button className="btn sm" onClick={() => copy(r)}>{copied === r.patientId ? t('Copied') : t('Copy the message')}</button>
                    </td>
                  </tr>))}</tbody>
              </table></div>
            )}
          </section>
          <div className="infobox">{t('Honest note: this list is built from the appointments and visits already in the clinic. The app prepares the message and opens WhatsApp; a person still presses send, and there is no bulk sender.')}</div>
        </>
      )}

      {tab === 'campaign' && (
        <>
          <section className="card">
            <div className="card-h"><h2><Icon name="bell" size={17} /> {t('Pick a list and a message')}</h2><span className="tag">{preparedCount} / {seg.rows.length} {t('prepared')}</span></div>
            <div className="form-grid">
              <label className="field"><span>{t('List')}</span><select value={segId} onChange={(e) => setSegId(e.target.value)}>{segments.map((s) => <option key={s.id} value={s.id}>{t(SEG_LABEL[s.id])} ({s.count})</option>)}</select></label>
              <label className="field"><span>{t('Message')}</span><select value={campId} onChange={(e) => setCampId(e.target.value)}>{CAMPAIGNS.map((c) => <option key={c.id} value={c.id}>{t({ recall: 'Come back for a visit', noshow: 'You missed your appointment', package: 'Sessions left on the package', thanks: 'Thank you and a review', welcome: 'Welcome, first visit' }[c.id])}</option>)}</select></label>
            </div>
            {seg.rows[0] && (
              <div className="preview">
                <span className="tag">{t('Preview, written for {name}', { name: seg.rows[0].name })}</span>
                <p dir={lang === 'ar' ? 'rtl' : 'ltr'}>{textFor(seg.rows[0])}</p>
              </div>
            )}
            <p className="tiny muted">{t('The clinic name, the patient name and the doctor come from the record. Edit the wording in the list below before you send if you want a different tone.')}</p>
          </section>
          <section className="card">
            <div className="card-h"><h2>{t('Recipients')}</h2><span className="tag">{t(SEG_LABEL[seg.id])}</span></div>
            {seg.rows.length === 0 ? <Empty>{t('Nobody in this list right now.')}</Empty> : (
              <div className="scroll-x"><table className="tbl hover">
                <thead><tr><th>{t('Patient')}</th><th>{t('Phone')}</th><th>{t('Message')}</th><th>{t('State')}</th><th /></tr></thead>
                <tbody>{seg.rows.map((r) => (
                  <tr key={r.patientId}>
                    <td>{r.name}</td>
                    <td className="mono" dir="ltr">{r.phone}</td>
                    <td className="msg-cell"><span dir={lang === 'ar' ? 'rtl' : 'ltr'}>{textFor(r)}</span></td>
                    <td>{isPrepared(r) ? <span className="tag ok">{t('Prepared')}</span> : <span className="tag">{t('Not prepared')}</span>}</td>
                    <td className="actions">
                      <a className="btn sm primary" href={waLink(r.phone, textFor(r))} target="_blank" rel="noreferrer" onClick={() => prepare(r)}><Icon name="send" size={13} /> WhatsApp</a>
                      <button className="btn sm" onClick={() => copy(r)}>{copied === r.patientId ? t('Copied') : t('Copy')}</button>
                    </td>
                  </tr>))}</tbody>
              </table></div>
            )}
          </section>
          <div className="infobox">{t('“Prepared” means the app wrote the message and logged it in the activity log. It does not mean the patient received it.')}</div>
        </>
      )}
    </>
  );
}
