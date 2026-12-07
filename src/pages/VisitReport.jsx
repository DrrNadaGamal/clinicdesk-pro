import { useState } from 'react';
import { useT } from '../i18n.jsx';
import { Modal, Icon } from '../ui.jsx';
import { today } from '../util.js';
import { reportModel, reportText } from '../visitreport.js';

export default function VisitReport({ patient, visit, doctor, clinic, visits, appointments, onClose }) {
  const { t, lang } = useT();
  const [copied, setCopied] = useState(false);
  const model = reportModel({ patient, visit, doctor, clinic, lang, visits, appointments, today: today() });
  const text = reportText(model);
  return (
    <Modal title={t('Visit report')} onClose={onClose} wide
      foot={<>
        <button className="btn" onClick={onClose}>{t('Close')}</button>
        <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } }}>{copied ? t('Copied') : t('Copy the text')}</button>
        <button className="btn primary" onClick={() => window.print()}><Icon name="print" size={16} /> {t('Print / save as PDF')}</button>
      </>}>
      <div className="print-area">
        <h3>{model.title} · {patient.name}</h3>
        {model.flags.length > 0 && (
          <div className="warnbox">
            <b>{t('Checks before signing')}</b>
            <ul className="flag-list">{model.flags.map((f, i) => <li key={f.code + i} className={`flag ${f.level}`}>{lang === 'ar' ? f.ar : f.en}</li>)}</ul>
          </div>
        )}
        {model.sections.map((s) => (
          <div className="report-sec" key={s.id}>
            <h4>{s.title}</h4>
            <ul>{s.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        ))}
        <p className="tiny muted">{model.generatedNote}</p>
      </div>
    </Modal>
  );
}
