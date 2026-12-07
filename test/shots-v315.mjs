// Screenshots of the v3.15 website work, taken from the running build.
import puppeteer from 'puppeteer-core';
const B = process.env.BASE || 'http://localhost:4173';
const OUT = process.env.OUT || '/downloads/cdp-shots';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (page, name, full = true) => { await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); console.log('shot', name); };

const p = await br.newPage(); await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await p.goto(B + '/#/site', { waitUntil: 'networkidle0' }); await sleep(5000);
await shot(p, 'site');
// services + doctors block
await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent.includes('Services')); h && h.scrollIntoView({ block: 'start' }); });
await sleep(700); await shot(p, 'site-services', false);

// the booking, confirmed on the spot
await p.evaluate(() => window.scrollTo(0, 0)); await sleep(400);
const bookedDate = new URLSearchParams(String(await p.$eval('.site-slot', (a) => a.getAttribute('href'))).split('?')[1]).get('date');
await p.click('.site-slot'); await sleep(1500);
await p.evaluate(() => { const s = document.querySelector('.slots .slot'); if (s) s.click(); else { const t = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Take this turn')); if (t) t.click(); } });
await sleep(900);
const det = await p.evaluateHandle(() => [...document.querySelectorAll('.card.step')].find((c) => c.innerText.includes('Your details')));
const ins = await det.asElement().$$('input');
await ins[0].type('Mona Web Booking'); await ins[1].type('+201055443322'); await sleep(300);
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Book this appointment')); if (b) b.click(); });
await sleep(2500); await shot(p, 'booking-done', false);

// Arabic site
await p.goto(B + '/#/site', { waitUntil: 'networkidle0' }); await sleep(1500);
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('العربية')); if (b) b.click(); });
await sleep(1200); await shot(p, 'site-ar');
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('English')); if (b) b.click(); });
await sleep(900);

// mobile
const m = await br.newPage(); await m.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
await m.goto(B + '/#/site', { waitUntil: 'networkidle0' }); await sleep(4500);
await shot(m, 'site-mobile');
await m.close();

// the editor in Settings
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(1500);
const signedIn = await p.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) { e.click(); return true; } return false; });
await sleep(2000);
if (!signedIn) console.log('WARN could not find the Nada Gamal sign-in button');
await p.evaluate(() => { location.hash = '#/settings'; }); await sleep(1500);
await p.evaluate(() => { const c = document.querySelector('#website'); c && c.scrollIntoView({ block: 'start' }); }); await sleep(600);
await shot(p, 'site-settings', false);

// the booking in the clinic diary
await p.evaluate(() => { location.hash = '#/appointments'; }); await sleep(1500);
await p.evaluate((d) => { const i = document.querySelector('input[type=date]'); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, d); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, bookedDate);
await sleep(1500);
await p.evaluate(() => window.scrollTo(0, 0)); await sleep(500);
await shot(p, 'site-in-diary', false);
await br.close();
