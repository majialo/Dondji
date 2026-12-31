/* SPDX-License-Identifier: Apache-2.0 */
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const marker = process.env.FUSION_MARKER || 'Dev0.4';
assert.ok(['Dev0.4','Dev0.5'].includes(marker));
const runtime = process.env.FUSION_PLAYWRIGHT_PATH;
const { chromium } = await import(runtime ? pathToFileURL(runtime) : 'playwright-core');
const url = new URL('cps/', process.env.FUSION_TEST_URL || 'http://localhost:8765/');
const downloads = await mkdtemp(join(tmpdir(), 'fusion-cps-browser-'));
const browser = await chromium.launch({ executablePath: process.env.FUSION_CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, acceptDownloads: true });
  page.setDefaultTimeout(12000);
  const pageErrors = [], network = [], missing = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    const destination = new URL(request.url());
    if (['https:', 'http:'].includes(destination.protocol) && destination.origin !== url.origin) network.push(request.url());
  });
  page.on('response', response => { if (!response.ok()) missing.push(`${response.status()} ${response.url()}`); });
  // Keep the production UI and controller intact. Only the browser serial picker is simulated.
  await page.route(new URL('ui.mjs', url).href, async route => {
    const ui = await readFile(new URL('../ui.mjs', import.meta.url), 'utf8');
    await route.fulfill({contentType:'text/javascript', body: `
      import { MockPort, mockSerial, fixture } from './tests/mock-serial.mjs';
      import { decodeChannel } from './channels.mjs';
      const simulatedPort = new MockPort({version:'F4HWN ${marker}', bytes:fixture('${marker}')});
      Object.defineProperty(navigator, 'serial', { value: mockSerial(simulatedPort) });
      window.verifyChannel = id => decodeChannel(simulatedPort.memory, id);
      window.verifyLogo = () => Array.from(simulatedPort.memory.slice(0x1ff000, 0x1ff008));
      ${ui}
    `});
  });
  await page.goto(new URL('../', url).href);
  await page.waitForURL(url.href);
  const action = key => page.locator(`[data-action="${key}"]`).first();
  await action('connect').click();
  await page.waitForFunction(() => document.querySelector('header .status')?.textContent === '已连接');
  await page.locator('header').getByText('F4HWN ' + marker).waitFor();
  await action('read').click();
  await page.getByText('2 / 1024 个信道', { exact: true }).waitFor();
  await action('page-channels').click();
  assert.equal(await page.locator('tbody tr[data-id]').count(), 1024);
  await page.locator('#query').fill('中继');
  assert.equal(await page.locator('tbody tr[data-id]').count(), 1);
  await action('edit-1').click();
  assert.equal(await page.locator('dialog').evaluate(el => el.open), true, await page.locator('#alerts').innerText());
  await page.locator('dialog [data-field="name"]').fill('中文写回');
  await page.locator('dialog [data-field="rx"]').fill('145.526671');
  await page.getByRole('button', { name: '应用到配置' }).click();
  await page.locator('dialog #dialog-status').getByText('频率须为 MHz', { exact: false }).waitFor();
  await page.locator('dialog [data-field="rx"]').fill('145.52668');
  await page.getByRole('button', { name: '应用到配置' }).click();
  await page.locator('dialog').waitFor({ state: 'hidden' });
  await action('prepare').click();
  await page.getByRole('heading', { name: '写入预览' }).waitFor();
  await page.getByText('145.52668', { exact: true }).last().waitFor();
  await page.locator('dialog input[type=checkbox]').check();
  await page.getByRole('button', { name: '确认写入设备' }).click();
  await page.locator('dialog').waitFor({ state: 'hidden' });
  const programmed = await page.evaluate(() => window.verifyChannel(1));
  assert.equal(programmed.name, '中文写回');
  assert.equal(programmed.rx, '145.52668');
  await page.locator('#query').fill('');
  const [xlsx] = await Promise.all([page.waitForEvent('download'), action('xlsx').click()]);
  const workbook = join(downloads, xlsx.suggestedFilename());
  await xlsx.saveAs(workbook);
  assert.match(workbook, /\.xlsx$/);
  const chooser = page.waitForEvent('filechooser');
  await action('channels-in').click();
  await (await chooser).setFiles(workbook);
  await page.locator('dialog button[type=submit]').click();
  await page.locator('dialog').waitFor({ state:'hidden' });
  assert.equal(await page.getByRole('alert').filter({ hasText: '失败' }).count(), 0);
  await action('page-scans').click();
  await page.locator('#scan-id').selectOption('24');
  await page.getByText('共 2 个信道，2 个参与扫描', { exact: false }).waitFor();
  await action('page-contacts').click();
  await page.getByText('TEST1', { exact: true }).waitFor();
  await action('page-tools').click();
  for (const [label, path] of [['Dev0.5','Dondji-Fusion-Dev0.5.bin'],['Dev0.4','Dondji.fusion.bin']]) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByText('下载 ' + label,{exact:true}).click()]);
    assert.deepEqual(await readFile(await download.path()), await readFile(new URL('../../firmware/' + path, import.meta.url)));
  }
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = 'black';
    ctx.fillRect(2, 3, 14, 8);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const imageChooser = page.waitForEvent('filechooser');
  await action('boot-preview').click();
  await (await imageChooser).setFiles({name: 'logo.png',mimeType: 'image/png',buffer: Buffer.from(image, 'base64')});
  await page.locator('img.boot').waitFor();
  assert.equal(await page.locator('img.boot').evaluate(img => img.naturalWidth / img.naturalHeight), 2);
  await action('boot-write').click();
  const resourceBackup = page.waitForEvent('download');
  await page.locator('dialog button[type=submit]').click();
  assert.match((await resourceBackup).suggestedFilename(), /before\.bin$/);
  await page.locator('dialog').waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(() => window.verifyLogo()), [68,79,78,68,74,73,1,0]);
  await action('boot-read').click();
  await page.locator('img.boot').waitFor();
  await action('page-settings').click();
  await page.locator('[data-field="squelch"]').fill('3');
  await page.locator('[data-field="squelch"]').press('Tab');
  assert.equal(await page.locator('[data-field="squelch"]').inputValue(), '3');
  await action('theme').click();
  const theme = await page.locator('html').getAttribute('data-theme');
  assert.ok(['light','dark'].includes(theme));
  await page.setViewportSize({width:375,height:740});
  await action('page-channels').click();
  assert.equal(await page.locator('nav button:visible').count(), 6);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  assert.ok(await page.locator('main .scroll').evaluate(el => el.scrollWidth > el.clientWidth));
  await action('logs').click();
  await page.locator('#logs').getByText('完整读回一致', { exact: false }).waitFor();
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(network, []);
  assert.deepEqual(missing, []);
  console.log('Chromium passed: Web Serial picker simulation, full device read, 1024 rows, search, validation, preview and readback, XLSX export/import, scan lists, contacts, LCD conversion and verified write, settings, theme and layout at 1366×800 and 375×740. No external requests or page errors.');
} finally {
  await browser.close();
  await rm(downloads, { recursive: true, force: true });
}
