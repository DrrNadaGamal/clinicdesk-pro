// Patient growth: recall lists, arrival-source analytics and campaign texts.
// Pure functions only (no React, no dictionary) so they can be tested with node --test.
import { addDays, dkey } from './util.js';
import { remaining } from './packages.js';

export const SOURCES = [
  { key: 'walk-in', en: 'Walk-in', ar: 'حضور مباشر' },
  { key: 'referral', en: 'Referral', ar: 'تحويل من مريض' },
  { key: 'online', en: 'Online booking', ar: 'حجز أونلاين' },
  { key: 'insurance', en: 'Insurance', ar: 'تأمين' },
];
export const sourceLabel = (key, lang = 'en') => {
  const s = SOURCES.find((x) => x.key === key);
  return s ? (lang === 'ar' ? s.ar : s.en) : String(key || '');
};

const live = (list) => (list || []).filter((x) => !x.deleted);

export function lastVisitByPatient(visits) {
  const m = new Map();
  for (const v of live(visits)) {
    const cur = m.get(v.patientId);
    if (!cur || String(v.date) > String(cur.date)) m.set(v.patientId, v);
  }
  return m;
}

export function visitCountByPatient(visits) {
  const m = new Map();
  for (const v of live(visits)) m.set(v.patientId, (m.get(v.patientId) || 0) + 1);
  return m;
}

// A patient's arrival source: the field on the record, or the first booking if the record has none.
export function patientSource(p, appointments = []) {
  if (p && p.source) return p.source;
  const first = live(appointments).filter((a) => a.patientId === p.id).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
  return first && first.source === 'online' ? 'online' : 'walk-in';
}

export const monthOf = (ts) => dkey(new Date(ts || Date.now())).slice(0, 7);
export const monthShift = (month, n) => {
  const [y, m] = String(month).split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const recentMonths = (today, n = 6) => {
  const month = String(today).slice(0, 7);
  return Array.from({ length: n }, (_, i) => monthShift(month, -(n - 1 - i)));
};

// Headline numbers for the growth page. Every one of them is counted from the records, none is invented.
export function growthKpis({ patients = [], visits = [], appointments = [], today, lapsedMonths = 6 } = {}) {
  const ps = live(patients);
  const month = String(today).slice(0, 7);
  const prev = monthShift(month, -1);
  const newIn = (m) => ps.filter((p) => p.createdAt && monthOf(p.createdAt) === m).length;
  const last = lastVisitByPatient(visits);
  const counts = visitCountByPatient(visits);
  const cutoff = addDays(today, -Math.round(lapsedMonths * 30));
  const lapsed = ps.filter((p) => last.get(p.id) && String(last.get(p.id).date) < cutoff).length;
  const seen = ps.filter((p) => counts.get(p.id)).length;
  const repeat = ps.filter((p) => (counts.get(p.id) || 0) >= 2).length;
  const window90 = addDays(today, -90);
  const recent = live(appointments).filter((a) => String(a.date) >= window90 && String(a.date) <= today);
  const completed = recent.filter((a) => a.status === 'completed').length;
  const noShow = recent.filter((a) => a.status === 'no_show').length;
  return {
    totalPatients: ps.length,
    newThisMonth: newIn(month),
    newPrevMonth: newIn(prev),
    lapsed,
    repeatRate: seen ? Math.round((repeat / seen) * 100) : 0,
    noShowRate: completed + noShow ? Math.round((noShow / (completed + noShow)) * 100) : 0,
    seenPatients: seen,
  };
}

// Where patients come from, and how many arrive each month.
export function sourceBreakdown({ patients = [], appointments = [], today, months = 6 } = {}) {
  const ps = live(patients);
  const bySource = SOURCES.map((s) => {
    const count = ps.filter((p) => patientSource(p, appointments) === s.key).length;
    return { ...s, count, share: ps.length ? Math.round((count / ps.length) * 100) : 0 };
  });
  const keys = recentMonths(today, months);
  const monthly = keys.map((m) => ({
    month: m,
    online: ps.filter((p) => monthOf(p.createdAt) === m && patientSource(p, appointments) === 'online').length,
    walkin: ps.filter((p) => monthOf(p.createdAt) === m && patientSource(p, appointments) !== 'online').length,
  }));
  return { bySource, monthly };
}

// Recall lists. Each row carries the patient and a short reason in both languages.
export function buildSegments({ patients = [], visits = [], appointments = [], packages = [], today, lapsedMonths = 6 } = {}) {
  const ps = live(patients);
  const last = lastVisitByPatient(visits);
  const counts = visitCountByPatient(visits);
  const cutoff = addDays(today, -Math.round(lapsedMonths * 30));
  const recentCut = addDays(today, -120);
  const newCut = addDays(today, -45);
  const row = (p, detailEn, detailAr, extra = {}) => ({
    patientId: p.id, name: p.name, phone: p.phone, fileNo: p.fileNo,
    last: last.get(p.id) ? String(last.get(p.id).date) : '', visits: counts.get(p.id) || 0, detailEn, detailAr, ...extra,
  });

  const lapsed = ps
    .filter((p) => last.get(p.id) && String(last.get(p.id).date) < cutoff)
    .sort((a, b) => String(last.get(a.id).date).localeCompare(String(last.get(b.id).date)))
    .map((p) => row(p, `Last visit ${last.get(p.id).date}`, `آخر زيارة ${last.get(p.id).date}`));

  const missed = new Map();
  for (const a of live(appointments)) {
    if (a.status !== 'no_show' || !a.patientId || String(a.date) < recentCut) continue;
    const cur = missed.get(a.patientId);
    if (!cur || String(a.date) > String(cur.date)) missed.set(a.patientId, a);
  }
  const noshow = ps
    .filter((p) => missed.get(p.id) && (!last.get(p.id) || String(last.get(p.id).date) < String(missed.get(p.id).date)))
    .sort((a, b) => String(missed.get(b.id).date).localeCompare(String(missed.get(a.id).date)))
    .map((p) => row(p, `Missed the appointment on ${missed.get(p.id).date}`, `فوّت ميعاد ${missed.get(p.id).date}`));

  const pkg = live(packages)
    .filter((k) => remaining(k) > 0)
    .sort((a, b) => remaining(b) - remaining(a))
    .map((k) => {
      const p = ps.find((x) => x.id === k.patientId);
      if (!p) return null;
      return row(p, `${remaining(k)} sessions left on the package`, `فاضل ${remaining(k)} جلسة في الباقة`);
    })
    .filter(Boolean);

  const loyal = ps
    .filter((p) => (counts.get(p.id) || 0) >= 3)
    .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0))
    .map((p) => row(p, `${counts.get(p.id)} visits so far`, `${counts.get(p.id)} زيارة حتى الآن`));

  const fresh = ps
    .filter((p) => p.createdAt && monthOf(p.createdAt) >= newCut.slice(0, 7) && !counts.get(p.id))
    .sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
    .map((p) => row(p, 'Registered, no visit yet', 'اتسجل ومجاش للكشف'));

  return [
    { id: 'lapsed', count: lapsed.length, rows: lapsed },
    { id: 'noshow', count: noshow.length, rows: noshow },
    { id: 'packages', count: pkg.length, rows: pkg },
    { id: 'loyal', count: loyal.length, rows: loyal },
    { id: 'fresh', count: fresh.length, rows: fresh },
  ];
}

// Message templates. Placeholders are filled from the clinic's own records; nothing is sent by the app.
export const CAMPAIGNS = [
  { id: 'recall', en: 'Hello {name}, this is {clinic}. Your last visit was a while ago, and {doctor} has open times this week. Would you like us to book you a slot?', ar: 'أهلاً {name}، معاك {clinic}. آخر زيارة ليك كانت من فترة، و{doctor} عنده مواعيد فاضية الأسبوع ده. تحب نحجزلك؟' },
  { id: 'noshow', en: 'Hello {name}, this is {clinic}. We missed you at your appointment. Nothing to worry about — reply with a day that suits you and we will move it.', ar: 'أهلاً {name}، معاك {clinic}. ماجتش في ميعادك، ولا يهمك. رد عليّ باليوم اللي يناسبك ونأجله.' },
  { id: 'package', en: 'Hello {name}, this is {clinic}. You still have sessions left on your package. Shall we book the next one?', ar: 'أهلاً {name}، معاك {clinic}. لسه عندك جلسات في الباقة. نحجز الجلسة الجاية؟' },
  { id: 'thanks', en: 'Hello {name}, thank you for trusting {clinic}. If your treatment helped, a short review helps another patient find us. We are here whenever you need us.', ar: 'أهلاً {name}، شكراً لثقتك في {clinic}. لو العلاج ساعدك، رأي قصير ممكن يساعد مريض تاني يوصلنا. إحنا في خدمتك في أي وقت.' },
  { id: 'welcome', en: 'Hello {name}, welcome to {clinic}. Your file is open with us — tell us a day that suits you and we will book your first visit.', ar: 'أهلاً {name}، نورت {clinic}. ملفك اتفتح عندنا — قولنا اليوم اللي يناسبك ونحجز أول زيارة.' },
];
export const campaignFor = (id) => CAMPAIGNS.find((c) => c.id === id) || CAMPAIGNS[0];
export const fillTemplate = (text, vars = {}) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined || vars[k] === null || vars[k] === '' ? m : String(vars[k])));

export function messageFor({ campaign, patient, clinic, doctor, lang = 'en' }) {
  const c = typeof campaign === 'string' ? campaignFor(campaign) : campaign;
  const body = lang === 'ar' ? c.ar : c.en;
  return fillTemplate(body, { name: patient?.name || '', clinic: clinic?.name || '', doctor: doctor?.name || '' });
}
