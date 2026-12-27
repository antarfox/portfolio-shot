import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {capturePair,normalizeOptions} from './capture.mjs';
import {zipFiles} from './zip.mjs';

const port=Number(process.env.PORT||4177);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid PORT.');
const host='127.0.0.1:'+port;
const origin='http://'+host;
const token=randomBytes(24).toString('hex');
let job=null;
const maxResultBytes=128*1024*1024;
const staticFiles=new Map([['/','index.html'],['/app.js','app.js'],['/styles.css','styles.css'],['/vendor/tokens.css','vendor/tokens.css'],['/vendor/components.css','vendor/components.css'],['/vendor/fonts/IBMPlexMono-Light.ttf','vendor/fonts/IBMPlexMono-Light.ttf'],['/vendor/fonts/OFL.txt','vendor/fonts/OFL.txt']]);
const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',ttf:'font/ttf',txt:'text/plain; charset=utf-8'};
const headers={
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
};
const json=(res,code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
const sanitizedError=err=>{
 const s=String(err?.message||'');
 if(s.startsWith('Page ')||s.startsWith('This page ')||s.startsWith('Only ')||s.startsWith('Target ')||s.startsWith('Local,')||s.startsWith('IPv6')||s.startsWith('Enter ')||s.startsWith('Invalid '))return s;
 if(/executable|browserType.launch/.test(s))return 'Unable to launch Chrome. Install Chrome or set CHROME_PATH; do not disable its sandbox.';
 if(/timeout|Timeout/.test(s))return 'The page took too long to load. Try a lighter public URL.';
 return 'Capture failed. Check the URL, network access and Chrome installation.';
};
function responseForJob(){
 if(!job)return null;
 const j={id:job.id,status:job.status,stage:job.stage,error:job.error};
 if(job.status==='complete')j.output=job.output;
 return j;
}
async function run(config){
 const id=randomBytes(12).toString('hex');
 job={id,status:'working',stage:'Starting capture'};
 try{
 const {results,config:settings}=await capturePair(config,(preset,stage)=>{job.stage=preset+' · '+stage});
 const entries=Object.entries(results).map(([name,v])=>({name:name+'.png',data:v.buffer}));
 const total=entries.reduce((a,b)=>a+b.data.length,0);
 if(total>maxResultBytes)throw new Error('This page is too large to export. Try 1×.');
 const output={};
 for(const [name,v] of Object.entries(results)){
  const w=v.buffer.readUInt32BE(16),h=v.buffer.readUInt32BE(20);
  output[name]={width:w,height:h,warnings:v.detail?.warnings??[],file:'/result/'+id+'/'+name+'.png'};
 }
 const manifest={tool:'Portfolio Shot',capturedAt:new Date().toISOString(),scale:settings.scale,reducedMotion:settings.reducedMotion,
 ...(settings.projectLabel?{projectLabel:settings.projectLabel}:{}),
 ...(settings.credit?{credit:settings.credit}:{}),
 captures:Object.fromEntries(Object.entries(output).map(([key,v])=>[key,{filename:key+'.png',width:v.width,height:v.height,warnings:v.warnings}]))};
 job.files=new Map(entries.map(({name,data})=>[name,data]));
 job.zip=zipFiles([...entries,{name:'capture.json',data:JSON.stringify(manifest,null,2)+'\n'}]);
 job.output=output;job.status='complete';job.stage='Ready to export';
 }catch(error){job.status='error';job.error=sanitizedError(error);job.stage='Capture stopped'}
}
const server=http.createServer(async(req,res)=>{
 for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
 if(req.headers.host!==host){json(res,403,{error:'Unexpected host.'});return}
 let path;try{path=new URL(req.url,origin).pathname;}catch{json(res,400,{error:'Invalid request target.'});return;}
 try{
  if(req.method==='GET'&&staticFiles.has(path)){
   const file=staticFiles.get(path),data=await readFile(new URL('../public/'+file,import.meta.url));
   res.writeHead(200,{'Content-Type':types[file.split('.').pop()]});res.end(data);return;
  }
  if(path==='/api/session'&&req.method==='GET'){json(res,200,{token});return}
  if(path==='/api/status'&&req.method==='GET'){json(res,200,responseForJob());return}
  if(path==='/api/capture'&&req.method==='POST'){
   if(req.headers.origin!==origin || req.headers['x-portfolio-token']!==token || !req.headers['content-type']?.startsWith('application/json')){json(res,403,{error:'Request not authorized.'});return}
   if(job?.status==='working'){json(res,409,{error:'A capture is already running.'});return}
   let size=0,parts=[];
   for await(const chunk of req){size+=chunk.length;if(size>8192){res.writeHead(413);res.end();return}parts.push(chunk)}
   try{const options=normalizeOptions(JSON.parse(Buffer.concat(parts).toString()));if(job?.status==='working'){json(res,409,{error:'A capture is already running.'});return}void run(options);json(res,202,responseForJob());return}
   catch(e){json(res,400,{error:sanitizedError(e)});return}
  }
  if(req.method==='GET'&&job?.status==='complete'&&path.startsWith('/result/'+job.id+'/')){
   const name=path.split('/').pop();
   if(name==='portfolio-kit.zip'){res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="portfolio-kit.zip"'});res.end(job.zip);return}
   const file=job.files.get(name);
   if(file){res.writeHead(200,{'Content-Type':'image/png','Content-Disposition':'inline'});res.end(file);return}
  }
  json(res,404,{error:'Not found.'});
 }catch{if(!res.headersSent)json(res,500,{error:'An unexpected error occurred.'});else res.end()}
});
server.requestTimeout=15000;
server.listen(port,'127.0.0.1',()=>console.log('Portfolio Shot · '+origin));
