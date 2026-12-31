/* SPDX-License-Identifier: Apache-2.0 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const runtime = process.env.FUSION_PLAYWRIGHT_PATH;
const { chromium } = await import(runtime ? pathToFileURL(runtime) : 'playwright-core');
const root = new URL(process.env.FUSION_TEST_URL || 'http://localhost:8765/');

for (const [width,height] of [[1366,800],[1920,1080]]) {
  test(`Workspace flows at ${width}×${height}`, async t => {
    const browser = await chromium.launch({executablePath:process.env.FUSION_CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport:{width,height}});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Inject only the simulated picker. Load the shipped app from the root redirect.
    await page.route(new URL('cps/',root).href,async route => {
      const response = await route.fetch();
      const setup = `<script type="module">
        import {MockPort,mockSerial,fixture} from './tests/mock-serial.mjs';
        import {editChannel} from './channels.mjs';
        const port = new MockPort({version:'F4HWN Dev0.5',bytes:fixture('Dev0.5')});
        Object.defineProperty(navigator,'serial',{value:mockSerial(port)});
        window.writeCount = () => port.writes.length;
        window.fillSlots = () => {
          for (let id=2; id<1024; id++) {
            editChannel(port.memory,id,{name:'CH'+String(id).padStart(4,'0'),rx:'145.50000',scanList:1});
          }
        };
      </script>`;
      await route.fulfill({response,body:(await response.text()).replace('<script type="module"', setup + '<script type="module"')});
    });
    await page.goto(root.href);
    await page.waitForURL(new URL('cps/',root).href);
    const action = key => page.locator(`[data-action="${key}"]`);
    const click = key => action(key).click();
    const visit = async key => {
      await click('page-'+key);
      await page.locator(`main[data-page="${key}"]`).waitFor();
      assert.deepEqual(await page.locator('nav [aria-current=page]').evaluateAll(nodes=>nodes.map(n=>n.dataset.action)),['page-'+key]);
      assert.deepEqual(await page.evaluate(()=>['body','nav','main'].map(s=>{
        const e = document.querySelector(s);
        return e.scrollWidth-e.clientWidth;
      })),[0,0,0]);
    };
    const shot = async name => {
      if (process.env.FUSION_SHOTS) await page.screenshot({path:`${process.env.FUSION_SHOTS}/after-${width}-${name}.png`});
    };
    await page.waitForSelector('nav [aria-current]');
    await t.test('single connection control and resource actions before and after connection', async () => {
      assert.equal(await action('connect').count(),1);
      assert.equal(await action('flash').count(),1);
      await click('connect');
      await page.waitForSelector('header .ok');
      assert.equal(await action('disconnect').count(),1);
      assert.equal(await action('flash').count(),0);
      assert.equal(await action('read').count(),1);
      await click('read');
      await page.getByText('2 / 1024 个信道',{exact:true}).waitFor();
      for (const id of ['backup-in','backup-out','calibration','boot-read','boot-preview','boot-write','font']) {
        assert.equal(await action(id).count(),1,id);
      }
      assert.equal(await page.locator('a[download]').count(),3);
      await shot('device');
    });
    await t.test('four destinations, native back/forward and persistent contact search',async()=>{
      assert.equal(await page.locator('nav button').count(),4);
      await visit('contacts');
      await shot('contacts');
      await page.fill('#contact-query','test1');
      assert.equal(await page.locator('tbody tr:visible').count(),1);
      await visit('settings');
      await page.goBack();
      assert.equal(await page.inputValue('#contact-query'),'test1');
      await page.goForward();
      await page.waitForSelector('main[data-page=settings]');
      await visit('device');
      await page.click('#help summary');
      await visit('contacts');
      await visit('device');
      assert.ok(await page.$eval('#help', el=>el.open));
      await page.click('#help summary');
    });
    await t.test('channel draft, selection, filter and two scroll axes survive navigation',async()=>{
      await visit('channels');
      await shot('channels');
      await click('edit-1');
      await page.fill('dialog [data-field=name]','暂存');
      await page.click('dialog [type=submit]');
      await page.waitForSelector('dialog',{state:'hidden'});
      await page.check('[data-select="1"]');
      await page.fill('#query','1');
      const offset = await page.$eval('#results .scroll',e=>{
        e.scrollTo(175,410);
        return [e.scrollLeft,e.scrollTop];
      });
      assert.equal(offset[1],410);
      if (width===1366) assert.equal(offset[0],175);
      await visit('contacts');
      await visit('channels');
      assert.equal(await page.inputValue('#query'),'1');
      assert.deepEqual(await page.$eval('#results .scroll',e=>[e.scrollLeft,e.scrollTop]),offset);
      assert.ok(await page.isChecked('[data-select="1"]'));
      assert.match(await page.innerText('tr[data-id="1"]'),/暂存/);
      await page.fill('#query','1024');
      assert.match(await page.innerText('#selection'),/筛选外 1/);
      await click('deselect');
      await click('reset');
      await page.selectOption('#usage','used');
      await page.check('#select-all');
      await click('edit');
      assert.match(await page.innerText('#dialog-title'),/批量编辑 · 2/);
      await click('cancel');
      await click('deselect');
      await click('reset');
      await click('theme');
      await shot('dark');
      await click('theme');
    });
    await t.test('desktop range selection, keyboard editing and frozen table controls',async()=>{
      await page.keyboard.press('/');
      assert.ok(await page.$eval('#query',e=>e===document.activeElement));
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Shift+ArrowDown');
      assert.equal(await page.locator('[data-select]:checked').count(),2);
      await click('deselect');
      await page.check('[data-select="1"]');
      await page.click('[data-select="5"]',{modifiers:['Shift']});
      assert.equal(await page.locator('[data-select]:checked').count(),5);
      await click('deselect');
      await action('edit-1').focus();
      await page.keyboard.press('End');
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),'edit-1024');
      await page.keyboard.press('Space');
      assert.ok(await page.isChecked('[data-select="1024"]'));
      await page.keyboard.press('Enter');
      assert.match(await page.innerText('#dialog-title'),/1024/);
      await click('cancel');
      await click('deselect');
      const frozen = () => page.evaluate(()=>[
        document.querySelector('#query').getBoundingClientRect().top,
        document.querySelector('#channels th').getBoundingClientRect().top,
        ...[...document.querySelector('tbody tr').cells].slice(0,3).map(c=>c.getBoundingClientRect().left)
      ]);
      await page.$eval('#results .scroll',e=>e.scrollTo(0,0));
      const initial = await frozen();
      const scrolled = await page.$eval('#results .scroll',e=>{
        e.scrollTo(420,2500);
        return [e.scrollLeft,e.scrollTop];
      });
      assert.equal(scrolled[1],2500);
      if (width===1366) assert.ok(scrolled[0] > 0);
      assert.deepEqual(await frozen(),initial);
      await shot('frozen');
    });
    await t.test('scan membership uses the active filter, respects all-list members and cancel',async()=>{
      await page.selectOption('#filter-list','1');
      await shot('scans');
      assert.equal(await page.locator('tr[data-id]').count(),1);
      await click('members');
      assert.ok(await page.isDisabled('#member-1024'));
      await page.fill('#member-query','暂存');
      assert.equal(await page.locator('#member-rows label:visible').count(),1);
      await page.check('#member-1');
      await page.fill('#member-query','');
      await page.check('#members-only');
      assert.equal(await page.locator('#member-rows label:visible').count(),2);
      await shot('members');
      await click('cancel');
      assert.equal(await page.locator('tr[data-id]').count(),1);
      await click('members');
      assert.ok(!await page.isChecked('#member-1'));
      await page.check('#member-1');
      await page.fill('#member-query','1024');
      await page.click('dialog [type=submit]');
      await page.waitForSelector('dialog',{state:'hidden'});
      assert.equal(await page.locator('tr[data-id]').count(),2);
      await click('rename');
      await page.fill('#rename','本地列表');
      await page.click('dialog [type=submit]');
      await visit('device');
      await visit('channels');
      assert.match(await page.innerText('#filter-list option:checked'),/本地列表/);
      await click('members');
      await page.uncheck('#member-1');
      await page.click('dialog [type=submit]');
      assert.equal(await page.locator('tr[data-id]').count(),1);
    });
    await t.test('valid settings commit on first click, VFO jump and active group persist',async()=>{
      await visit('settings');
      await shot('settings');
      await page.fill('[data-field=squelch]','99');
      await click('page-contacts');
      assert.equal(await page.inputValue('[data-field=squelch]'),'99');
      await page.fill('[data-field=squelch]','3');
      await visit('contacts');
      await visit('settings');
      assert.equal(await page.inputValue('[data-field=squelch]'),'3');
      for (const index of [7,13,0,8]) {
        await page.click(`[data-group="${index}"]`);
        const panel = page.locator('main .panel').nth(index);
        assert.equal(await page.getAttribute(`[data-group="${index}"]`,'aria-pressed'),'true');
        assert.ok(await panel.evaluate(e=>{
          const box=e.querySelector('h2').getBoundingClientRect();
          return box.top>=document.querySelector('.title').getBoundingClientRect().bottom && box.bottom<=document.querySelector('main').getBoundingClientRect().bottom;
        }), 'group '+index);
      }
      await shot('vfo');
      await visit('device');
      await visit('settings');
      assert.equal(await page.getAttribute('[data-group="8"]','aria-pressed'),'true');
      assert.ok(await action('prepare').isEnabled());
      assert.equal(await page.evaluate(()=>window.writeCount()),0);
      assert.deepEqual(errors,[]);
    });
    await t.test('1024 occupied slots: sort, select a visible range and refine the search', async()=>{
      await page.evaluate(()=>window.fillSlots());
      await click('read');
      await page.click('dialog [type=submit]');
      await page.waitForSelector('dialog',{state:'hidden'});
      await visit('channels');
      assert.equal(await page.locator('#channels tbody tr').count(),1024);
      assert.equal(await page.locator('#channels tbody small').count(),0);
      await click('sort-id');
      assert.equal(await page.locator('#channels tbody tr').first().getAttribute('data-id'),'1024');
      await page.check('[data-select="1024"]');
      await page.click('[data-select="1019"]',{modifiers:['Shift']});
      assert.equal(await page.locator('[data-select]:checked').count(),6);
      await shot('loaded');
      await page.fill('#query','CH102');
      assert.equal(await page.locator('#channels tbody tr').count(),4);
      assert.match(await page.innerText('#selection'),/筛选外 2/);
      assert.equal(await page.evaluate(()=>window.writeCount()),0);
      assert.deepEqual(errors,[]);
    });
  });
}
