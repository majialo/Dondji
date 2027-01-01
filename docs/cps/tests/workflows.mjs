/* SPDX-License-Identifier: Apache-2.0 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const runtime = process.env.FUSION_PLAYWRIGHT_PATH;
const { chromium } = await import(runtime ? pathToFileURL(runtime) : 'playwright-core');
const root = new URL(process.env.FUSION_TEST_URL || 'http://localhost:8765/');

import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { repository } from '../releases.mjs';

test('desktop CPS from site entry',async t=>{
  const browser=await chromium.launch({executablePath:process.env.FUSION_CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1600,height:900}});
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(new URL('cps/',root).href,async route=>{
    const response=await route.fetch();
    const setup=`<script type="module">
      import {MockPort,fixture,Loader} from './tests/mock-serial.mjs';
      import {decodeChannel} from './channels.mjs';
      const ports=['Dev0.5.1','Dev2.10','Dev9.9'].map((marker,i)=>{
        const p=new MockPort({version:'F4HWN '+marker,bytes:fixture(marker)});
        p.memory[0x10008]=10+i;
        return p;
      });
      const loader=new Loader();
      window.programmed=async length=>{
        const bytes=await new Blob(loader.pages).slice(0,length).arrayBuffer();
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
      };
      window.check=(index,id)=>[decodeChannel(ports[index].memory,id).name,ports[index].memory[0x10008]];
      let i=0;
      Object.defineProperty(navigator,'serial',{value:{requestPort:async()=>ports[i++] || loader}});
    </script>`;
    await route.fulfill({response,body:(await response.text()).replace('<script type="module"',setup+'<script type="module"')});
  });
  await page.goto(root.href);
  const click=k=>page.locator('[data-action="'+k+'"]').click();
  const cell=(id,key)=>page.locator('tr[data-id="'+id+'"] [data-cell="'+key+'"]');
  const paste=text=>page.evaluate(text=>{
    const data=new DataTransfer();
    data.setData('text/plain',text);
    document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  },text);
  const press=k=>page.keyboard.press(k);
  await click('connect');
  await click('read');
  await page.getByText('2 / 1024 个信道',{exact:true}).waitFor();
  await click('page-channels');
  await t.test('inline endpoints, signed offset, navigation and empty slots',async()=>{
    await cell(1,'rx').click();
    await page.keyboard.insertText('145.52668');
    await press('Tab');
    await cell(1,'tx').locator('input').waitFor();
    assert.equal(await cell(1,'offset').innerText(),'-0.60001');
    await press('ArrowLeft');
    await press('Enter');
    await cell(2,'rx').locator('input').waitFor();
    await press('ArrowLeft');
    await page.keyboard.insertText('SECOND');
    await press('Tab');
    await page.keyboard.insertText('145.50001');
    await press('Tab');
    await page.keyboard.insertText('145.50002');
    await press('Enter');
    assert.equal(await cell(2,'name').innerText(),'SECOND');
    assert.match(await cell(2,'offset').innerText(),/^\+?0.00001$/);
    await cell(2,'offset').click();
    assert.equal(await cell(2,'offset').locator('input').count(),0);
    await page.uncheck('#offset-visible');
    assert.equal(await cell(2,'offset').count(),0);
    await cell(2,'power').click();
    await cell(2,'power').locator('select').selectOption('7');
    assert.equal(await cell(2,'power').innerText(),'H');
    await cell(2,'locked').click();
    assert.match(await cell(2,'locked').innerText(),/开/);
  });
  await t.test('Excel rectangle validates atomically',async()=>{
    await cell(3,'name').click();
    await paste('A\t145.5\t146\r\nB\t9999\t145\r\n');
    await page.waitForSelector('#alerts .error');
    await press('Escape');
    assert.match(await cell(3,'name').innerText(),/空信道/);
    await cell(3,'name').click();
    await paste('THREE\t145.5\t146\r\nFOUR\t145.50001\t145\r\n');
    assert.equal(await cell(3,'name').innerText(),'THREE');
    assert.equal(await cell(4,'rx').innerText(),'145.50001');
  });
  await t.test('one-click repeated write and two clones without manual reads',async()=>{
    for (const [i,name] of [[0,'THREE'],[0,'EDIT'],[1,'EDIT'],[2,'EDIT']]) {
      if (i) {
        await click('disconnect');
        await click('connect');
      } else if (name==='EDIT') {
        await cell(3,'name').click();
        await page.keyboard.insertText(name);
      }
      await click('write');
      await page.waitForFunction(([i,name])=>!document.querySelector('header').inert && window.check(i,3)[0]===name,[i,name]);
      assert.deepEqual(await page.evaluate(i=>window.check(i,3),i),[name,10+i]);
      assert.equal(await page.locator('dialog[open]').count(),0);
    }
  });
  await click('disconnect');
  await click('page-device');
  await t.test('one manifest per refresh, new release, download and simulated flash',async()=>{
    const bin=await readFile(new URL('../../firmware/Dondji.fusion.bin',import.meta.url));
    const hash=createHash('sha256').update(bin).digest('hex');
    let versions=['Dev0.9','Dev0.10'],requests=0;
    const snapshot=process.env.FUSION_RELEASE_DIR;
    if (!process.env.FUSION_LIVE) await page.route(repository+'**',async route=>{
      const filename=new URL(route.request().url()).pathname.split('/').pop();
      const markdown='| Version | File | SHA-256 | Commit | Date | Models |\n|---|---|---|---|---|---|\n'+
        versions.map(v=>'| '+v+' | '+v+'.bin | '+hash+' | '+hash.slice(0,40)+' | 2026-01-01 | UV-K1 |').join('\n')+
        versions.map(v=>'\n\n## '+v+'\nNotes '+v).join('');
      const body=snapshot ? await readFile(snapshot+'/'+filename) : filename==='README.md'?markdown:bin;
      await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},body});
    });
    page.on('request',r=>{if(r.url().startsWith(repository+'README.md')) requests++});
    await click('releases');
    await page.waitForSelector('#release');
    assert.equal(requests,1);
    const first=await page.inputValue('#release');
    if (!snapshot && !process.env.FUSION_LIVE) {
      assert.equal(first,'Dev0.10');
      await page.selectOption('#release','Dev0.9');
      assert.match(await page.innerText('#release-notes'),/Notes Dev0.9/);
      versions.push('Dev1.0');
      await click('releases');
      await page.waitForFunction(()=>document.querySelector('#release')?.value==='Dev1.0');
      assert.equal(requests,2);
    }
    const expected=await page.innerText('.release-info small:last-child');
    const [download]=await Promise.all([page.waitForEvent('download'),click('download-release')]);
    const bytes=await readFile(await download.path());
    assert.ok(expected.endsWith(createHash('sha256').update(bytes).digest('hex')));
    await click('flash-release');
    await page.selectOption('#model','UV-K1');
    await page.check('dialog input[type=checkbox]');
    await page.getByText('选择串口并升级',{exact:true}).click();
    await page.waitForSelector('dialog',{state:'hidden'});
    assert.equal(await page.evaluate(n=>window.programmed(n),bytes.length),createHash('sha256').update(bytes).digest('hex'));
    const local=process.env.FUSION_LOCAL_BIN ? await readFile(process.env.FUSION_LOCAL_BIN) : bytes;
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('flash')]);
    await chooser.setFiles({name:'offline.bin',mimeType:'application/octet-stream',buffer:local});
    await page.getByText(/本地文件未匹配发布清单/).waitFor();
    await page.selectOption('#model','UV-K6 V3');
    await page.check('dialog input[type=checkbox]');
    await page.getByText('选择串口并升级',{exact:true}).click();
    await page.waitForSelector('dialog',{state:'hidden'});
    assert.equal(await page.evaluate(n=>window.programmed(n),local.length),createHash('sha256').update(local).digest('hex'));
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    await click('logs');
    await click('copy-log');
    const log=await page.evaluate(()=>navigator.clipboard.readText());
    for (const phase of ['打开刷机串口','等待 Bootloader','Bootloader 识别','握手','固件传输','分块写入应答','校验字段=0x1234','刷写完成','UV-K6 V3']) assert.ok(log.includes(phase),phase);
    console.log('Local UV-K6 V3',local.length,createHash('sha256').update(local).digest('hex'));
    console.log(download.suggestedFilename(),bytes.length,expected);
  });
  assert.deepEqual(errors,[]);
});
