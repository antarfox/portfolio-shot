import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli=fileURLToPath(new URL('../skills/portfolio-shot/scripts/capture-kit.mjs',import.meta.url));
test('standalone CLI help is usable and does not start the service',()=>{
  assert.match(execFileSync(process.execPath,[cli,'--help'],{encoding:'utf8'}),/--url.*--out/);
});
test('CLI rejects an existing destination and a private target before producing artifacts',()=>{
  const parent=mkdtempSync(join(tmpdir(),'portfolio-cli-'));
  try{
    const taken=join(parent,'taken');mkdirSync(taken);
    assert.throws(()=>execFileSync(process.execPath,[cli,'--url','https://example.com','--out',taken],{stdio:'pipe'}),e=>e.status===1 && /already exists/.test(String(e.stderr)));
    const fresh=join(parent,'private');
    assert.throws(()=>execFileSync(process.execPath,[cli,'--url','http://127.0.0.1','--out',fresh],{stdio:'pipe'}),e=>e.status===1 && /private and reserved/.test(String(e.stderr)));
    assert.equal(existsSync(fresh),false);
  }finally{rmSync(parent,{recursive:true,force:true});}
});
