import { chromium } from 'playwright-core';
import { access } from 'node:fs/promises';
import { parseTarget, resolvePublic, startPublicProxy } from './network.mjs';

export const PRESETS = Object.freeze({desktop:{width:1440,height:960},mobile:{width:390,height:844}});
const maxPixels = 45_000_000;
const sleep = ms => new Promise(r=>setTimeout(r,ms));

export function normalizeOptions(input) {
  const url = parseTarget(input.url);
  const scale = Number(input.scale ?? 1);
  const settle = Number(input.settle ?? 600);
  if (![1,2].includes(scale) || ![300,600,1200,2400].includes(settle)) throw new Error('Invalid capture options.');
  if (typeof input.reducedMotion !== 'undefined' && typeof input.reducedMotion !== 'boolean') throw new Error('Invalid motion option.');
  const cleanText=(value,label)=>{if(value==null)return '';if(typeof value!=='string'||value.length>120||/[\x00-\x1f\x7f]/.test(value))throw new Error('Invalid '+label+'.');return value.trim()};
  return {url:url.href,scale,settle,reducedMotion:input.reducedMotion!==false,projectLabel:cleanText(input.projectLabel,'project label'),credit:cleanText(input.credit,'credit')};
}

async function executablePath() {
  if (process.env.CHROME_PATH) { await access(process.env.CHROME_PATH); return process.env.CHROME_PATH; }
  const paths = process.platform==='darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium']
    : process.platform==='win32'
      ? [process.env.PROGRAMFILES && process.env.PROGRAMFILES+'\\Google\\Chrome\\Application\\chrome.exe',process.env['PROGRAMFILES(X86)'] && process.env['PROGRAMFILES(X86)']+'\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean)
      : ['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
  for (const path of paths) { try { await access(path);return path; } catch {} }
  return undefined; // Playwright's installed Chromium if available.
}

export async function preparePage(page,{settle=600}={}) {
  await page.evaluate(()=>{document.documentElement.style.scrollBehavior='auto'; if(document.body) document.body.style.scrollBehavior='auto'});
  let previousHeight=0, stable=0, sweeps=0;
  const deadline=Date.now()+18000;
  while(Date.now()<deadline && sweeps<65) {
    const pos=await page.evaluate(()=>({
      y:window.scrollY, h:Math.max(document.documentElement.scrollHeight,document.body?.scrollHeight||0), v:window.innerHeight
    }));
    if (pos.h*1>30000) throw new Error('Page exceeds the 30,000 CSS pixel safety limit.');
    if(pos.y+pos.v>=pos.h-3){
      stable=pos.h===previousHeight?stable+1:0;
      if(stable>=2)break;
    }else {
      stable=0;
      await page.evaluate(y=>window.scrollTo(0,y),Math.min(pos.y+Math.floor(pos.v*.72),pos.h-pos.v));
    }
    previousHeight=pos.h; sweeps++; await sleep(220);
  }
  const warnings=[];
  if(stable<2)warnings.push('Scroll preparation reached its time or step limit. Inspect the bottom of this capture.');
  await page.evaluate(()=>{for(const im of document.images){ if(im.loading==='lazy')im.loading='eager'; }});
  await page.evaluate(async ()=>{
    const pending=[document.fonts?.ready,...Array.from(document.images).filter(i=>!i.complete).map(i=>new Promise(resolve=>{i.addEventListener('load',resolve,{once:true});i.addEventListener('error',resolve,{once:true})}))];
    await Promise.race([Promise.allSettled(pending),new Promise(resolve=>setTimeout(resolve,3500))]);
    window.scrollTo(0,0);
  });
  await sleep(settle);
  const details=await page.evaluate(()=>({
    height:Math.max(document.documentElement.scrollHeight,document.body?.scrollHeight||0),
    width:Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth||0),
    images:Array.from(document.images).filter(im=>im.currentSrc||im.src).length,
    unresolved:Array.from(document.images).filter(im=>(im.currentSrc||im.src)&&(!im.complete||im.naturalWidth===0)).length,
    viewport:innerWidth
  }));
  if(details.unresolved)warnings.push(details.unresolved+' image(s) did not finish loading or could not load.');
  if(details.width>details.viewport+2)warnings.push('Horizontal overflow detected: this screenshot may be wider than the preset.');
  return {...details,warnings};
}

export function verifySize({width,height},scale){
  if(width*scale>30000||height*scale>30000||width*height*scale*scale>maxPixels)throw new Error('This page is too large for the selected export scale. Try 1× or a shorter page.');
}

export async function capturePair(options,progress=()=>{}) {
  const config=normalizeOptions(options);
  const url=parseTarget(config.url);
  await resolvePublic(url.hostname);
  const proxy=await startPublicProxy();
  let browser;
  try {
    browser=await chromium.launch({
      executablePath:await executablePath(),
      headless:true,proxy:{server:proxy.url,bypass:'<-loopback>'},
      chromiumSandbox:true,
      args:['--disable-quic','--disable-background-networking','--disable-dns-prefetch','--disable-component-update','--force-webrtc-ip-handling-policy=disable_non_proxied_udp','--no-first-run']
    });
    const results={};
    for(const [name,preset] of Object.entries(PRESETS)){
      progress(name,'Preparing page');
      const context=await browser.newContext({viewport:preset,deviceScaleFactor:config.scale,reducedMotion:config.reducedMotion?'reduce':'no-preference',serviceWorkers:'block',acceptDownloads:false,isMobile:name==='mobile',hasTouch:name==='mobile'});
      try{
        await context.route('**/*',async route=>{
          const request=route.request();
          try{
            const parsed=new URL(request.url());
            if(['data:','blob:','about:'].includes(parsed.protocol))return await route.continue();
            parseTarget(request.url());
            if(!['GET','HEAD'].includes(request.method()))return await route.abort();
            await route.continue();
          }catch{await route.abort().catch(()=>{})}
        });
        // Never share an authenticated browser profile or grant permissions.
        await context.routeWebSocket('**/*',webSocket=>webSocket.close());
        const page=await context.newPage();
        page.setDefaultTimeout(20000);
        const response=await page.goto(config.url,{waitUntil:'domcontentloaded',timeout:30000});
        if(!response||response.status()>=400)throw new Error('Page did not load successfully (HTTP '+(response?.status()??'unknown')+').');
        parseTarget(page.url());
        progress(name,'Loading offscreen content');
        const detail=await preparePage(page,config);
        verifySize(detail,config.scale);
        progress(name,'Rendering screenshots');
        const shot=await page.screenshot({fullPage:true,animations:'disabled',timeout:30000});
        if(name==='desktop')results.cover={buffer:await page.screenshot({fullPage:false,animations:'disabled',timeout:15000})};
        results[name]={buffer:shot,detail,finalURL:page.url()};
      } finally {await context.close()}
    }
    return {results,config};
  } finally{if(browser)await browser.close();proxy.close()}
}
