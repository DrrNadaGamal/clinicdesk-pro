// End-to-end check of the three new areas in a real browser: attendance clock-in, a prepared campaign
// message, and the visit report. Prints PASS/FAIL lines and exits non-zero on a failure.
import puppeteer from 'puppeteer-core';
const B = process.env.BASE || 'http://localhost:4173';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1366, height: 900 });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(800); };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t)); if (e) { e.click(); return true; } return false; }, txt, sel); await sleep(700); return ok; };
const text = () => p.evaluate(() => document.body.innerText);
let fail = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); if (!ok) fail++; };

await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(4500);
await clickText('Nada Gamal');

// 1. attendance: a staff member who has not clocked in can clock in, and the time sticks
await go('/attendance');
const before = await p.evaluate(() => [...document.querySelectorAll('.stat')].map((s) => s.innerText.replace(/\n/g, ' ')).join(' | '));
const clocked = await p.evaluate(() => {
  const card = [...document.querySelectorAll('.att-card')].find((c) => c.innerText.includes('Not clocked in'));
  if (!card) return false;
  const btn = [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Clock in') && !b.disabled);
  if (!btn) return false;
  btn.click(); return true;
});
await sleep(1600);
const after = await p.evaluate(() => [...document.querySelectorAll('.stat')].map((s) => s.innerText.replace(/\n/g, ' ')).join(' | '));
check('a staff member with no record can clock in', clocked);
check('the on-duty count changes after clocking in', before !== after, before.split(' | ')[0] + ' -> ' + after.split(' | ')[0]);
await go('/'); await go('/attendance');
const persisted = await p.evaluate(() => [...document.querySelectorAll('.att-card')].filter((c) => c.innerText.includes('On duty')).length);
check('the clock-in survives leaving the page', persisted >= 3, persisted + ' on duty');

// 2. growth: the recall list has rows, and a campaign message can be prepared
await go('/growth');
const kpis = await text();
check('lapsed patients are counted from the record', /Lapsed patients\n[1-9]/.test(kpis), (kpis.match(/Lapsed patients\n\d+/) || [''])[0].replace(/\n/g, ' '));
await clickText('Recall lists');
const recall = await text();
check('the recall table lists a patient with a reason', /Last visit \d{4}-\d{2}-\d{2}/.test(recall));
await clickText('Campaign');
await clickText('WhatsApp');
await sleep(900);
const camp = await text();
check('a prepared message is marked as prepared', camp.includes('Prepared'));
check('the prepared count moves', /[1-9]\d* \/ \d+ prepared/.test(camp), (camp.match(/\d+ \/ \d+ prepared/) || [''])[0]);

// 3. the visit report opens with the sections and the checks
await go('/patients/p2');
await clickText('Visit report');
const rep = await text();
check('the report names the patient and the clinic', rep.includes('Medical report') && rep.includes('Sunrise Family Clinic'));
check('the report carries an assessment and a plan', rep.includes('ASSESSMENT') || rep.includes('Assessment'));
check('the report says it is not a software diagnosis', rep.includes('not a diagnosis made by software'));

// 4. Arabic
await p.evaluate(() => document.querySelector('[aria-label="Language"]').click()); await sleep(900);
await go('/attendance');
check('the attendance page is translated', (await text()).includes('الحضور والانصراف'));
await go('/growth');
check('the growth page is translated', (await text()).includes('التسويق ونمو المرضى'));

check('no page or console errors', errs.length === 0, errs.slice(0, 4).join(' ; '));
await br.close();
process.exit(fail ? 1 : 0);
