import puppeteer from 'puppeteer-core';
const U=process.env.U;
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox'],headless:'new'});
const p=await br.newPage(); await p.setViewport({width:1100,height:1400,deviceScaleFactor:2});
await p.goto(U,{waitUntil:'networkidle0'});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); await sleep(5000);
console.log('frames', p.frames().map(f=>f.url().slice(0,80)));
for (const f of p.frames()) {
  const t=await f.evaluate(()=>document.body?document.body.innerText:'').catch(()=>'');
  if (t.length>200) {
    console.log('FRAME len', t.length, 'hasLive', t.includes('Live at clinicdesk-pro.vercel.app'), 'hasOld', t.includes('still serves the previous version'));
    const el=await f.evaluate(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.textContent.trim().startsWith('The demo link'));if(!n)return null;const r=n.getBoundingClientRect();return {x:r.x,y:r.y,h:r.height};});
    console.log('demo-link el', JSON.stringify(el));
    if (el) { const fh=await f.evaluate(()=>document.documentElement.scrollHeight); await f.evaluate(y=>window.scrollTo(0,y), Math.max(0, el.y-300)); await sleep(600); await p.screenshot({path:'/downloads/cdp-file/preview-facts.png'}); console.log('shot taken, frame height', fh); }
  }
}
await br.close();
