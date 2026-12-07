// The clinic's own website (v3.15). A public page a clinic can put on Google, Instagram or a QR poster,
// and the editor for it in Settings. The page reads the same records the clinic app does, so a booking
// made here is the clinic's appointment, not a message waiting in someone's inbox.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData, patchSettings, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { LangSwitch } from '../App.jsx';
import { Icon, Field, QR } from '../ui.jsx';
import { today, money } from '../util.js';
import { SERVICES } from '../seed.js';
import { siteOf, siteLink, serviceMenu, nextOpenSlots, doctorHours, slugify } from '../site.js';

const DAY_NAMES = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ar: ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'] };

export function ClinicSite() {
  const d = useData(); const { t, lang, pick, day } = useT();
  const [sp] = useSearchParams();
  const site = siteOf(d.settings); const clinic = d.settings.clinic || {};
  const name = (lang === 'ar' ? clinic.nameAr : clinic.name) || clinic.name || 'Clinic';
  const tagline = lang === 'ar' ? clinic.taglineAr : clinic.tagline;
  const address = lang === 'ar' ? clinic.addressAr : clinic.address;
  const headline = lang === 'ar' ? site.headlineAr : site.headline;
  const about = lang === 'ar' ? site.aboutAr : site.about;
  const svcName = (k) => (lang === 'ar' ? SERVICES[k]?.ar : SERVICES[k]?.en) || k;
  const next = nextOpenSlots(d.doctors, d.appointments, today(), { limit: 6 });
  const menu = serviceMenu(d.doctors, SERVICES);
  const slug = sp.get('c') || site.slug;
  const bookHref = (docId, date) => `#/book${docId ? `?d=${docId}${date ? `&date=${date}` : ''}` : ''}`;
  const docName = (id) => pick(d.doctors.find((x) => x.id === id), 'name');

  return (
    <div className="public site" style={{ '--accent': site.accent }}>
      <header className="pub-head">
        <div className="brand dark">
          {site.logo ? <img className="site-logo" src={site.logo} alt={name} /> : <span className="mark"><Icon name="plus" /></span>}
          <div><b>{name}</b><small>{tagline}</small></div>
        </div>
        <LangSwitch />
      </header>
      <main className="pub-main site-main">
        <section className="site-hero">
          <h1>{headline}</h1>
          <p>{about}</p>
          <div className="row-gap">
            <a className="btn primary" href={bookHref()}><Icon name="cal" size={16} /> {t('Book an appointment')}</a>
            {clinic.phone && <a className="btn" href={`tel:${String(clinic.phone).replace(/\s/g, '')}`}><Icon name="phone" size={15} /> {clinic.phone}</a>}
          </div>
          <p className="tiny muted">{t('No account, no forms to print. Your booking goes straight into the clinic diary.')}</p>
        </section>

        <section className="card step">
          <h2><span className="n">1</span> {t('Next free times')}</h2>
          {next.length === 0 ? <p className="muted">{t('No free times in the next week. Please call the clinic.')}</p> : (
            <div className="site-next">
              {next.map((s) => (
                <a key={s.doctorId + s.date} className="site-slot" href={bookHref(s.doctorId, s.date)}>
                  <small>{day(s.date)}</small>
                  <b>{s.time}</b>
                  <span>{docName(s.doctorId)}</span>
                  <em>{s.turn ? t('Turn number') : t('Book')}</em>
                </a>
              ))}
            </div>
          )}
        </section>

        <section className="card step">
          <h2><span className="n">2</span> {t('Doctors and hours')}</h2>
          <div className="site-docs">
            {d.doctors.map((doc) => (
              <div key={doc.id} className="site-doc" style={{ '--c': doc.color }}>
                <b>{pick(doc, 'name')}</b>
                <small>{pick(doc, 'specialty')}</small>
                <span className="mono">{doctorHours(doc)}</span>
                <small>{doc.days.map((n) => DAY_NAMES[lang === 'ar' ? 'ar' : 'en'][n]).join(' · ')}</small>
                <a className="btn sm" href={bookHref(doc.id)}>{t('Book with this doctor')}</a>
              </div>
            ))}
          </div>
        </section>

        <section className="card step">
          <h2><span className="n">3</span> {t('Services')}</h2>
          <table className="tbl site-menu"><tbody>
            {menu.map((s) => (
              <tr key={s.key}><td>{lang === 'ar' ? s.ar : s.en}</td>
                <td className="muted small-p">{s.doctors.length} {s.doctors.length === 1 ? t('doctor') : t('doctors')}</td>
                {site.showPrices && <td className="mono">{money(s.price, lang)}</td>}</tr>
            ))}
          </tbody></table>
          {!site.showPrices && <p className="tiny muted">{t('Prices are given at the clinic.')}</p>}
        </section>

        <section className="card step">
          <h2><Icon name="pin" size={17} /> {t('Find us')}</h2>
          <p>{address}</p>
          {site.mapUrl && <a className="btn sm" href={site.mapUrl} target="_blank" rel="noreferrer">{t('Open in Maps')}</a>}
          {clinic.phone && <p className="mono" dir="ltr">{clinic.phone}</p>}
        </section>

        <p className="tiny muted center">
          {name} · {slug ? <span className="mono">{slug}</span> : null} · <Link to="/">{t('Clinic sign-in')}</Link> · <Link to="/book">{t('Booking page')}</Link>
        </p>
        <p className="tiny muted center">{t('Demo: this site, the booking and the clinic app share one browser store. A real clinic would host it on its own domain.')}</p>
      </main>
    </div>
  );
}

// The editor that lives in Settings: everything on the site is a field here, and the link is ready to copy.
export function SiteSettings() {
  const d = useData(); const { t } = useT();
  const saved = siteOf(d.settings);
  const [s, setS] = useState(saved);
  const [ok, setOk] = useState(false); const [copied, setCopied] = useState(false);
  const set = (k) => (e) => { setS({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); setOk(false); };
  const link = siteLink(s.slug);
  const copy = async () => { await navigator.clipboard?.writeText(link); setCopied(true); };
  const upload = async (file) => {
    if (!file) return;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 256 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    setS({ ...s, logo: c.toDataURL('image/png') }); setOk(false);
  };
  const save = async () => {
    await patchSettings({ site: { ...s, slug: slugify(s.slug) || slugify(d.settings.clinic?.name) || 'clinic' } });
    log('clinic website changed', 'settings', s.slug); setOk(true);
  };
  return (
    <section className="card" id="website">
      <div className="card-h"><h2><Icon name="globe" size={17} /> {t('Your clinic website')}</h2></div>
      <p className="muted">{t('This is the page a patient lands on from Google, Instagram or a QR poster. Everything on it comes from the fields below, and the booking button feeds the clinic diary.')}</p>
      <div className="form-grid">
        <Field label={t('Web address (slug)')}><input value={s.slug} onChange={set('slug')} dir="ltr" placeholder="sunrise-family-clinic" /></Field>
        <Field label={t('Your own domain (optional)')}><input value={s.domain} onChange={set('domain')} dir="ltr" placeholder="sunriseclinic.com" /></Field>
        <Field label={t('Headline (English)')}><input value={s.headline} onChange={set('headline')} /></Field>
        <Field label={t('Headline (Arabic)')}><input value={s.headlineAr} onChange={set('headlineAr')} dir="rtl" /></Field>
        <Field label={t('About (English)')} span><textarea rows={3} value={s.about} onChange={set('about')} /></Field>
        <Field label={t('About (Arabic)')} span><textarea rows={3} value={s.aboutAr} onChange={set('aboutAr')} dir="rtl" /></Field>
        <Field label={t('Accent colour')}><input type="color" value={s.accent} onChange={set('accent')} /></Field>
        <Field label={t('Map link (optional)')}><input value={s.mapUrl} onChange={set('mapUrl')} dir="ltr" placeholder="https://maps.google.com/..." /></Field>
        <Field label={t('Logo')} span><input type="file" accept="image/*" onChange={(e) => upload(e.target.files?.[0])} /></Field>
      </div>
      <div className="row-gap site-toggles">
        <label className="check"><input type="checkbox" checked={!!s.published} onChange={set('published')} /> {t('Site is published')}</label>
        <label className="check"><input type="checkbox" checked={!!s.showPrices} onChange={set('showPrices')} /> {t('Show prices on the site')}</label>
        <label className="check"><input type="checkbox" checked={!!s.autoConfirm} onChange={set('autoConfirm')} /> {t('Confirm online bookings automatically')}</label>
      </div>
      <p className="tiny muted">{s.autoConfirm
        ? t('A booking arrives as a confirmed appointment, matched to the patient by phone number, and a new file is opened when the number is new.')
        : t('A booking arrives as a request the clinic confirms from the appointments screen.')}</p>
      <div className="row-gap"><button className="btn primary" onClick={save}>{t('Save')}</button>{ok && <span className="ok-s">{t('Saved')}</span>}
        <button className="btn" onClick={copy}>{copied ? t('Copied') : t('Copy website link')}</button>
        <a className="btn" href={link} target="_blank" rel="noreferrer">{t('Open the website')}</a></div>
      <div className="site-share">
        <QR text={link} size={116} label={s.slug} />
        <div><p className="muted small-p" dir="ltr">{link}</p>
          <p className="tiny muted">{t('Print this code on a poster or a receipt. Scanning it opens the site, not just a booking form.')}</p></div>
      </div>
    </section>
  );
}
