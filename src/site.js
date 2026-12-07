// The clinic's own public website: one record inside settings, and the rules that turn it into a page.
// Pure logic, no React, so the page can be tested without a browser.
import { freeSlots, isWorkingDay, addDays, timeToMin } from './util.js';

export const slugify = (s) => String(s || '')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9\s-]/g, '')
  .replace(/\s+/g, '-')
  .replace(/-+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 40);

export function defaultSite(clinic = {}) {
  return {
    slug: slugify(clinic.name) || 'clinic',
    published: true,
    accent: '#0e7c7b',
    logo: '',
    headline: 'Your clinic, bookable in under a minute',
    headlineAr: 'عيادتك، تحجز فيها في أقل من دقيقة',
    about: 'We see adults and children, six days a week. Book a time online and it goes straight into the clinic diary, so no one has to call you back to confirm.',
    aboutAr: 'بنستقبل الكبار والأطفال ستة أيام في الأسبوع. احجز ميعادك أونلاين، والحجز بيدخل جدول العيادة على طول من غير مكالمة تأكيد.',
    showPrices: true,
    autoConfirm: true,
    domain: '',
    mapUrl: '',
  };
}

// Stored settings win over the defaults, field by field, so an older record never loses a new field.
export const siteOf = (settings) => ({ ...defaultSite((settings && settings.clinic) || {}), ...((settings && settings.site) || {}) });

export function siteLink(slug, loc) {
  const l = loc || (typeof location !== 'undefined' ? location : null);
  if (!l) return '';
  const base = `${l.origin}${l.pathname}`;
  return `${base}#/site${slug ? `?c=${encodeURIComponent(slug)}` : ''}`;
}

// The menu on the site: every service at least one doctor offers, at the lowest price, cheapest first.
export function serviceMenu(docs, services) {
  const rows = new Map();
  (docs || []).forEach((doc) => {
    (doc.services || []).forEach((key) => {
      const s = (services || {})[key];
      if (!s) return;
      const row = rows.get(key) || { key, en: s.en, ar: s.ar, price: s.price, doctors: [] };
      row.price = Math.min(row.price, s.price);
      if (!row.doctors.includes(doc.id)) row.doctors.push(doc.id);
      rows.set(key, row);
    });
  });
  return [...rows.values()].sort((a, b) => a.price - b.price || a.en.localeCompare(b.en));
}

// The first free times on the site: day by day, earliest first, one per doctor per day.
export function nextOpenSlots(docs, appts, fromKey, { days = 7, limit = 6 } = {}) {
  const out = [];
  for (let i = 0; i < days && out.length < limit; i++) {
    const date = addDays(fromKey, i);
    const rows = [];
    for (const doc of docs || []) {
      if (!doc || !isWorkingDay(doc, date)) continue;
      if (doc.bookingMode === 'turn') { rows.push({ doctorId: doc.id, date, time: doc.start, turn: true }); continue; }
      const free = freeSlots(doc, date, appts || []);
      if (free.length) rows.push({ doctorId: doc.id, date, time: free[0], turn: false });
    }
    rows.sort((a, b) => timeToMin(a.time) - timeToMin(b.time));
    for (const row of rows) { if (out.length >= limit) break; out.push(row); }
  }
  return out;
}

export const openNow = (docs, key, hm) => (docs || []).some((d) => isWorkingDay(d, key) && hm >= d.start && hm < d.end);

export const doctorHours = (doc) => `${doc.start} - ${doc.end}`;

// The next file number for a patient the clinic has never seen. Same shape as the file numbers the app already uses.
export const nextFileNo = (patients) => `CD-${Math.max(1000, ...(patients || []).map((p) => Number(String(p.fileNo || '').replace(/\D/g, '')) || 0)) + 1}`;

// What the patient is told on the confirmation screen, which depends on how the clinic set the site up.
export const confirmNote = (autoConfirm) => (autoConfirm
  ? 'Your appointment is booked. It is already in the clinic diary and the doctor sees your name today.'
  : 'Your request is with the clinic. They confirm it by message, usually within the hour.');
