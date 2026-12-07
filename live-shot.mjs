import puppeteer from 'puppeteer-core';
const B='https://clinicdesk-pro.vercel.app';
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox'],headless:'new'});
const p=await br.newPage(); await p.setViewport({width:1440,height:1000,deviceScaleFactor:2});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const go=async(h)=>{await p.evaluate(x=>{location.hash=x},h);await sleep(1200)};
await p.goto(B+'/#/',{waitUntil:'networkidle0'}); await sleep(4500);
await p.evaluate(()=>{const e=[...document.querySelectorAll('button,a')].find(x=>x.textContent.includes('Nada Gamal'));if(e)e.click()}); await sleep(1500);
for (const [h,f] of [['/growth','live-growth'],['/growth?tab=recall','live-growth-recall'],['/attendance','live-attendance']]) {
  await go(h);
  await p.screenshot({path:'/downloads/cdp-live/'+f+'.png',fullPage:true});
  const v=await p.evaluate(()=>document.body.innerText.match(/ClinicDesk Pro v3\.\d+/)?.[0]||'none');
  console.log(f,'version on screen:',v);
}
await br.close();
