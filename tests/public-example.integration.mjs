import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import net from 'node:net';
import {chromium} from 'playwright-core';
import {crc32} from '../src/zip.mjs';

async function availablePort(){
 const s=net.createServer();await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve)});
 const port=s.address().port;await new Promise(resolve=>s.close(resolve));return port;
}
function readStoredFiles(buffer){
 let offset=0;const results=new Map();
 while(buffer.readUInt32LE(offset)===0x04034b50){
  const method=buffer.readUInt16LE(offset+8),crc=buffer.readUInt32LE(offset+14),size=buffer.readUInt32LE(offset+18),len=buffer.readUInt16LE(offset+26),extra=buffer.readUInt16LE(offset+28);
  assert.equal(method,0);
  const name=buffer.subarray(offset+30,offset+30+len).toString();
  const start=offset+30+len+extra,data=buffer.subarray(start,start+size);
  assert.equal(crc32(data),crc);results.set(name,data);offset=start+size;
 }
 return results;
}
test('opt-in public example: local UI capture and actual ZIP download', {timeout:120000}, async()=>{
 const port=await availablePort(),url='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['src/server.mjs'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
 let browser;
 try{
 await Promise.race([once(child.stdout,'data'),new Promise((_,reject)=>setTimeout(()=>reject(new Error('start timeout')),3000))]);
 browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
 const outgoing=[];page.on('request',req=>{if(!req.url().startsWith(url+'/'))outgoing.push(req.url())});
 await page.goto(url);
 await page.locator('#url').fill('https://www.example.com');
 await page.locator('#project-label').fill('Sample project');
 await page.locator('#credit').fill('sample-credit');
 await page.locator('#settle').selectOption('300');
 await page.locator('#capture').click();
 await page.waitForFunction(()=>['complete','error'].includes(document.querySelector('#status').dataset.state),{},{timeout:90000});
 assert.equal(await page.locator('#status').getAttribute('data-state'),'complete',await page.locator('#status-text').innerText());
 assert.equal(await page.locator('#desktop-preview img').count(),1);
 assert.equal(await page.locator('#mobile-preview img').count(),1);
 await page.locator('#desktop-preview img').evaluate(img=>img.decode());
 await page.locator('#mobile-preview img').evaluate(img=>img.decode());
 if(process.env.UI_SCREENSHOT)await page.screenshot({path:process.env.UI_SCREENSHOT,fullPage:true});
 const d=page.waitForEvent('download');await page.locator('#download').click();
 const download=await d;
 assert.equal(download.suggestedFilename(),'portfolio-kit.zip');
 const data=await readFile(await download.path()),entries=readStoredFiles(data);
 assert.deepEqual([...entries.keys()].sort(),['capture.json','cover.png','desktop.png','mobile.png']);
 const metadata=JSON.parse(entries.get('capture.json').toString());
 assert.equal(metadata.projectLabel,'Sample project');assert.equal(metadata.credit,'sample-credit');assert.equal('url' in metadata,false);
 for (const [name,width] of [['desktop',1440],['cover',1440],['mobile',390]]){
  const png=entries.get(name+'.png');
  assert.equal(png.readUInt32BE(16),width);assert.equal(metadata.captures[name].height,png.readUInt32BE(20));
  console.log(name,png.readUInt32BE(16)+'×'+png.readUInt32BE(20),png.length+' bytes');
 }
 assert.deepEqual(outgoing,[]);
 console.log('verified ZIP',data.length,'bytes, 4 entries; optional metadata only in local manifest');
 }finally{if(browser)await browser.close();child.kill('SIGTERM');await once(child,'exit').catch(()=>{})}
});
