import test from 'node:test';import assert from 'node:assert/strict';import {chromium} from 'playwright-core';import {preparePage,PRESETS,verifySize} from '../src/capture.mjs';
test('synthetic long page: scroll reveals lazy sections before screenshot',async()=>{
 const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_PATH|| (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
 try{for(const viewport of Object.values(PRESETS)){
  const page=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});
  await page.setContent('<style>body{margin:0}section{height:700px;background:#a6b9b0}.late{opacity:0}.seen{opacity:1}</style>'+Array.from({length:5},(_,i)=>'<section class="late">Section '+i+'</section>').join('')+'<script>const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("seen");io.unobserve(e.target)}}));document.querySelectorAll("section").forEach(e=>io.observe(e))</script>');
  const result=await preparePage(page,{settle:300});verifySize(result,1);
  assert.equal(await page.locator('.seen').count(),5);assert.equal(await page.evaluate(()=>window.scrollY),0);
  const png=await page.screenshot({fullPage:true,animations:'disabled'});assert.equal(png.readUInt32BE(16),viewport.width);assert.equal(png.readUInt32BE(20),3500);
  await page.close();
 }}finally{await browser.close()}
});
