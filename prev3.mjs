import puppeteer from 'puppeteer-core';
const U=process.env.U;
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox'],headless:'new'});
const p=await br.newPage(); await p.setViewport({width:1100,height:900,deviceScaleFactor:2});
await p.goto(U,{waitUntil:'networkidle0'});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); await sleep(5000);
for (const f of p.frames()) {
  const t=await f.evaluate(()=>document.body?document.body.innerText:'').catch(()=>'');
  if (t.length<200) continue;
  await f.evaluate(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.textContent.trim().startsWith('The demo link')); if(n) n.scrollIntoView({block:'center'});});
  await sleep(900);
  await p.screenshot({path:'/downloads/cdp-file/preview-facts2.png'});
  const r=await f.evaluate(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.textContent.trim().startsWith('The demo link')); return n?n.textContent.trim():'none';});
  console.log('FACT:', r);
}
await br.close();
