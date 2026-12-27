#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { mkdir, lstat, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const usage = `Portfolio Shot — standalone agent skill
Usage:
  node capture-kit.mjs --url https://www.example.com --out ./portfolio-kit
Options:
  --scale 1|2           Pixel density (default 1)
  --settle 300|600|1200|2400   Settle time in ms (default 600)
  --motion reduce|preserve    Reduced motion (default reduce)
  --project-label TEXT  Optional manifest label
  --credit TEXT         Optional manifest credit supplied by the user
  --help                Show usage
The output directory must not exist. The target must be a public HTTP(S) URL.
`;
async function main() {
  let values;
  try {
    ({values}=parseArgs({strict:true,allowPositionals:false,options:{
      help:{type:'boolean'},url:{type:'string'},out:{type:'string'},
      scale:{type:'string',default:'1'},settle:{type:'string',default:'600'},
      motion:{type:'string',default:'reduce'},'project-label':{type:'string'},credit:{type:'string'}
    }}));
    if(values.help){process.stdout.write(usage);return;}
    if(!values.url||!values.out||!['reduce','preserve'].includes(values.motion))throw Error('Invalid arguments. Use --help.');
  } catch {throw Error('Invalid arguments. Use --help.');}
  const output=resolve(values.out);
  try{ await lstat(output); throw Error('Output directory already exists. Choose a fresh directory.'); }
  catch(e){if(e.code!=='ENOENT')throw e;}
  let capturePair, normalizeOptions, zipFiles;
  try{
    ({capturePair,normalizeOptions}=await import('./capture.mjs'));
    ({zipFiles}=await import('./zip.mjs'));
  }catch{throw Error('Dependencies are not available. See SKILL.md for the pinned installation.');}
  const input=normalizeOptions({url:values.url,scale:Number(values.scale),settle:Number(values.settle),reducedMotion:values.motion==='reduce',projectLabel:values['project-label'],credit:values.credit});
  const {results,config}=await capturePair(input,(preset,stage)=>process.stderr.write(preset+' · '+stage+'\n'));
  const entries=['desktop','mobile','cover'].map(name=>({name:name+'.png',data:results[name].buffer}));
  if(entries.reduce((a,b)=>a+b.data.length,0)>128*1024*1024)throw Error('Export exceeds the 128 MiB limit. Try 1× or a shorter page.');
  const captures=Object.fromEntries(entries.map(({name,data})=>{
    const key=name.slice(0,-4),width=data.readUInt32BE(16),height=data.readUInt32BE(20);
    return [key,{filename:name,width,height,warnings:results[key].detail?.warnings??[]}];
  }));
  const manifest={tool:'Portfolio Shot',capturedAt:new Date().toISOString(),scale:config.scale,reducedMotion:config.reducedMotion,
    ...(config.projectLabel?{projectLabel:config.projectLabel}:{}),...(config.credit?{credit:config.credit}:{}),captures};
  const manifestBytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n');
  entries.push({name:'capture.json',data:manifestBytes});
  const archive=zipFiles(entries);
  // Exclusive creation prevents overwriting an existing project artifact or symlink.
  await mkdir(output,{mode:0o700});
  for(const {name,data} of entries)await writeFile(join(output,name),data,{flag:'wx',mode:0o600});
  await writeFile(join(output,'portfolio-shot.zip'),archive,{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify({output,files:[...entries.map(e=>e.name),'portfolio-shot.zip'],captures},null,2)+'\n');
}
main().catch(e=>{
  const m=String(e?.message||'');
  // Avoid printing raw browser errors or the input URL.
  const safe=['Invalid arguments.','Output directory already exists.','Dependencies are not available.','Export exceeds','Page exceeds','This page is too large','Page did not load','Only ','Target ','Local,','IPv6','Enter ','Invalid '].some(prefix=>m.startsWith(prefix));
  process.stderr.write((safe?m:'Capture failed. Check that the target is public, Chrome is installed, the output parent exists, and network access is permitted.')+'\n');
  process.exitCode=1;
});
