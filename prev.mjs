import puppeteer from 'puppeteer-core';
const U=process.env.U;
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox'],headless:'new'});
const p=await br.newPage(); await p.setViewport({width:1100,height:1400,deviceScaleFactor:1});
await p.goto(U,{waitUntil:'networkidle0'});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); await sleep(4000);
const info=await p.evaluate(()=>{
  const t=document.body.innerText;
  const fr=document.querySelector('iframe');
  const d=fr&&fr.contentDocument?fr.contentDocument:document;
  return {height:document.documentElement.scrollHeight, hasLive:t.includes('Live at clinicdesk-pro.vercel.app'), hasOld:t.includes('still serves the previous version'), len:t.length, text:t.slice(0,200)};
});
console.log(JSON.stringify(info));
await p.screenshot({path:'/downloads/cdp-file/preview-v2.png',fullPage:true});
await br.close();
