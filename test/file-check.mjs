import puppeteer from 'puppeteer-core';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1200, height: 1400 });
await p.goto(process.env.URL, { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 4000));
for (const f of p.frames()) {
  const t = await f.evaluate(() => document.body.innerText).catch(() => '');
  if (t.length > 200) { console.log('FRAME len', t.length); console.log(t.slice(0, 120)); console.log('...TAIL:', t.slice(-300)); 
    const h = await f.evaluate(() => document.body.scrollHeight);
    console.log('scrollHeight', h);
    const el = await f.evaluateHandle(() => document.body);
    await el.asElement().screenshot({ path: '/downloads/cdp-file-full.png' }).catch(e=>console.log('shot err', e.message));
  }
}
await br.close();
