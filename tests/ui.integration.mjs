import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import {chromium} from 'playwright-core';

async function availablePort(){
 const s=net.createServer();
 await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve)});
 const port=s.address().port;
 await new Promise(resolve=>s.close(resolve));return port;
}
test('local UI, blank optional identity, privacy boundary and rejected private target',async()=>{
 const port=await availablePort(),url='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['src/server.mjs'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
 let browser;
 try{
  await Promise.race([once(child.stdout,'data'),new Promise((_,reject)=>setTimeout(()=>reject(new Error('server start timeout')),3000))]);
  browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const outgoing=[];page.on('request',req=>{if(!req.url().startsWith(url+'/'))outgoing.push(req.url())});
  await page.goto(url);
  assert.equal(await page.locator('#url').inputValue(),'');
  assert.equal(await page.locator('#project-label').inputValue(),'');
  assert.equal(await page.locator('#credit').inputValue(),'');
  const forbidden=await fetch(url+'/api/capture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://example.com'})});
  assert.equal(forbidden.status,403);
  await page.locator('#url').fill('http://127.0.0.1');
  await page.locator('#capture').click();
  await page.waitForFunction(()=>document.querySelector('#status').dataset.state==='error');
  assert.match(await page.locator('#status-text').innerText(),/blocked|public/i);
  assert.deepEqual(outgoing,[]);
  if(process.env.UI_SCREENSHOT){await page.locator('#url').fill('');await page.reload();await page.screenshot({path:process.env.UI_SCREENSHOT,fullPage:true});}
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
 }finally{if(browser)await browser.close();child.kill('SIGTERM');await once(child,'exit').catch(()=>{})}
});
