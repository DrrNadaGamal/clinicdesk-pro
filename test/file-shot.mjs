import puppeteer from 'puppeteer-core';
const url = process.env.URL;
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 900, height: 1200, deviceScaleFactor: 1 });
await p.goto(url, { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 4000));
await p.screenshot({ path: '/downloads/cdp-file-shot.png', fullPage: true });
console.log(await p.evaluate(() => document.body.innerText.slice(0, 400)));
await br.close();
