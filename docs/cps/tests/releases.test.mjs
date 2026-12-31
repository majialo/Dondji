/* SPDX-License-Identifier: Apache-2.0 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sha256 } from '../config.mjs';
import { capacity,fetchManifest,fetchFirmware,inspectFirmware,parseManifest,repository } from '../releases.mjs';
const bin=await readFile(new URL('../../firmware/Dondji.fusion.bin',import.meta.url));
const hash=await sha256(bin);
const row=v=>'| '+v+' | Fusion-'+v+'.bin | '+hash+' | '+hash.slice(0,40)+' | 2026-01-01 | UV-K1, UV-K5(8)/K6 V3 |';
const md=['| Version | File | SHA-256 | Commit | Date | Models |','|---|---|---|---|---|---|',
  row('Dev0.9'),row('Dev0.10.1'),'','## Dev0.9','old','## Dev0.10.1','new','### 维护与 CPS 解析','private'].join('\r\n');
test('numeric version order, sections and model names',()=>{
  const [latest,older]=parseManifest(md);
  assert.equal(latest.version,'Dev0.10.1');
  assert.equal(latest.notes,'new');
  assert.equal(older.notes,'old');
  assert.deepEqual(latest.models,['UV-K1','UV-K5(8) V3','UV-K6 V3']);
});
test('malformed rows, path escapes, missing notes and ambiguous versions fail closed',()=>{
  for(const [from,to] of [['Version',''],['Fusion-','../'],[hash,'123'],['2026-01-01','2026-02-30'],['UV-K1','unknown'],['## Dev0.9',''],['Dev0.10.1','Dev0.9.0']]){
    assert.throws(()=>parseManifest(md.replace(from,to)),Error,from);
  }
});
test('one CORS fetch, cache bypass, transfer failure and hash mismatch',async t=>{
  let response=()=>new Response(md),calls=0;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls++;
    assert.equal(url.origin+url.pathname,repository+(calls===1?'README.md':'Fusion-Dev0.10.1.bin'));
    assert.ok(url.searchParams.get('refresh'));
    assert.equal(options.cache,'no-store');
    assert.equal(options.mode,'cors');
    return response();
  });
  const [release]=await fetchManifest();
  assert.equal(calls,1);
  response=()=>new Response(bin);
  assert.equal((await fetchFirmware(release)).size,bin.length);
  response=()=>new Response(Buffer.concat([bin,Buffer.alloc(1)]));
  await assert.rejects(fetchFirmware(release),/SHA-256/);
  response=()=>new Response(null,{status:404});
  await assert.rejects(fetchFirmware(release),/404/);
  response=()=>{throw new TypeError('CORS')};
  await assert.rejects(fetchFirmware(release),/跨域/);
});
test('local variable lengths within application flash, stack and reset vectors',async()=>{
  const extended=new Blob([bin,new Uint8Array(136)]);
  assert.equal((await inspectFirmware(extended)).bytes.length,bin.length+136);
  for(const size of [63,capacity+1]) await assert.rejects(inspectFirmware(new Blob([new Uint8Array(size)])),/容量/);
  for(const index of [0,4]) {
    const copy=Buffer.from(bin);
    copy.writeUInt32LE(0,index);
    await assert.rejects(inspectFirmware(new Blob([copy])),/向量/);
  }
});
