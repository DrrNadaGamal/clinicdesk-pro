// End-to-end check of the clinic website (v3.15): a patient books from the site and the booking lands in the
// clinic diary as a confirmed appointment with a patient file, without anyone touching the clinic app.
import puppeteer from 'puppeteer-core';
const B = process.env.BASE || 'http://localhost:4173';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1366, height: 900 });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = () => p.evaluate(() => document.body.innerText);
let fail = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); if (!ok) fail++; };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t)); if (e) { e.click(); return true; } return false; }, txt, sel); await sleep(700); return ok; };
const setInput = async (sel, value) => { await p.evaluate((s, v) => { const i = document.querySelector(s); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, sel, value); await sleep(900); };
const patientCount = async () => { const s = await p.evaluate(() => document.querySelector('.topbar p')?.innerText || ''); const m = s.match(/(\d+)/); return m ? Number(m[1]) : -1; };
const PATIENT = 'E2E Web Patient';
const PHONE = '+201099887766';

// 0. how many patient files the clinic has before anyone books
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(4500);
await clickText('Nada Gamal'); await sleep(1500);
await p.evaluate(() => { location.hash = '#/patients'; }); await sleep(1200);
const before = await patientCount();
check('the patient list loads with a count', before > 0, String(before));

// 1. the site itself
await p.goto(B + '/#/site', { waitUntil: 'networkidle0' }); await sleep(2000);
const t0 = await text();
check('the website shows the clinic name', t0.includes('Sunrise Family Clinic'));
const slots = await p.$$eval('.site-slot', (els) => els.length).catch(() => 0);
check('the next free times are listed', slots >= 3, slots + ' slots');
check('services and prices are on the page', t0.includes('Consultation') && /EGP|ج\.م/.test(t0));
check('doctors and their hours are on the page', t0.includes('Dr. Salma Hassan') && /\d\d:\d\d - \d\d:\d\d/.test(t0));
check('the address is on the page', t0.includes('12 Example Street'));

// 2. a free time on the site opens the booking with that doctor already chosen
const href = await p.$eval('.site-slot', (a) => a.getAttribute('href'));
const date = new URLSearchParams(String(href).split('?')[1]).get('date');
await p.click('.site-slot'); await sleep(1500);
const t1 = await text();
check('a free time on the site opens the booking on that doctor', t1.includes('Service and day'), href);
// a clinic can work by fixed slots or by turn number; both have to be bookable from the site
const picked = await p.evaluate(() => {
  const slot = document.querySelector('.slots .slot');
  if (slot) { slot.click(); return slot.textContent.trim(); }
  const turn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Take this turn'));
  if (turn) { turn.click(); return 'turn'; }
  return null;
});
await sleep(1000);
check('a time can be picked', !!picked, picked || 'no free slot');

// 3. details, then the booking goes in on the spot
const details = await p.evaluateHandle(() => [...document.querySelectorAll('.card.step')].find((c) => c.innerText.includes('Your details')));
const inputs = await details.asElement().$$('input');
check('the details form asks only for a name and a phone', inputs.length === 2, String(inputs.length));
await inputs[0].type(PATIENT);
await inputs[1].type(PHONE);
await sleep(400);
const booked = await clickText('Book this appointment');
await sleep(2500);
const t2 = await text();
check('the patient can submit the booking', booked);
check('the booking is confirmed on the spot, not left waiting', t2.includes('Appointment booked'), t2.split('\n').slice(-4).join(' / '));
const ref = await p.$eval('.ref', (el) => el.textContent.trim()).catch(() => '');
check('the patient gets a booking reference', /^CD-/.test(ref), ref);
const fileNo = (t2.match(/CD-1\d\d\d/) || [''])[0];
check('a new patient file number is shown', !!fileNo, fileNo);

// 4. the clinic sees it without doing anything
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(1500);
await clickText('Nada Gamal'); await sleep(1800);
await p.evaluate(() => { location.hash = '#/appointments'; }); await sleep(1200);
await setInput('input[type=date]', date);
const t3 = await text();
check('the booking is in the clinic diary for that day', t3.includes(PATIENT), date);
const pendingPanel = await p.evaluate(() => { const s = document.querySelector('section.card.online'); return s ? s.innerText : ''; });
check('it is a confirmed appointment, not a request to confirm', !pendingPanel.includes(PATIENT), pendingPanel ? 'the request panel does not list it' : 'no request panel at all');

// 5. and a patient file was opened for them
await p.evaluate(() => { location.hash = '#/patients'; }); await sleep(1500);
const after = await patientCount();
check('a patient file was opened for the new booking', after === before + 1, `${before} → ${after}`);

// 6. the same site in Arabic
await p.goto(B + '/#/site', { waitUntil: 'networkidle0' }); await sleep(2000);
await clickText('العربية'); await sleep(1200);
const t5 = await text();
const dir = await p.evaluate(() => document.documentElement.dir);
check('the website reads in Arabic', t5.includes('عيادة الشروق'), t5.split('\n')[0]);
check('the Arabic website runs right to left', dir === 'rtl', dir);

check('no page or console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail === 0 ? 'ALL PASS' : fail + ' FAILED');
process.exit(fail === 0 ? 0 : 1);
