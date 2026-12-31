/* SPDX-License-Identifier: Apache-2.0 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Radio, SerialLink, Framer, crc16, packet, view } from '../protocol.mjs';
import { editChannel, decodeChannel, clearChannel, encodeName, CHANNEL_COUNT, ATTR_BASE, NAME_BASE, powers, steps } from '../channels.mjs';
import { decodeSettings, editSetting } from '../settings.mjs';
import { sha256, configurationPlan, decodeContacts, deltaChunks, emptyImage, encodeContacts, exportImage, importImage, previewDiff, readImage, restoreImage, verifyAndWrite } from '../config.mjs';
import { createController } from '../controller.mjs';
import { loadFont, knownFirmware, logoFromPixels, validLogo, programFirmware } from '../resources.mjs';
import { channelRows, csvRows, spreadsheet, writeCsv } from '../spreadsheet.mjs';
import { Loader, MockPort, mockSerial, fixture, memoryStorage, assertConfigRanges } from './mock-serial.mjs';

async function connected(port = new MockPort()) {
  const storage = memoryStorage();
  const downloads = [];
  const cps = createController({ serial: mockSerial(port), storage, download: (...args) => downloads.push(args) });
  await cps.connect();
  return { cps, port, storage, downloads };
}

const file = (name, text) => new File([text], name);
const settings = image => new Map(decodeSettings(image).flatMap(group => group.fields).map(field => [field.key, field]));

test('CRC-16/XMODEM, split sync, noise, command padding and firmware reply sentinel', () => {
  assert.equal(crc16(new TextEncoder().encode('123456789')), 0x31c3);
  const parser = new Framer({ reply: false });
  const expected = Uint8Array.of(1, 2, 3);
  const frame = packet(0x0521, expected);
  assert.deepEqual(parser.push(Uint8Array.of(8, 2, frame[0])), []);
  assert.deepEqual(parser.push(frame.slice(1, 7)), []);
  assert.deepEqual(parser.push(frame.slice(7)), [{ id: 0x0521, data: expected, crc: true }]);
  const reply = new Framer().push(packet(0x0522, expected, true));
  assert.deepEqual(reply, [{ id: 0x0522, data: expected, crc: false }]);
});

test('CRC/footer errors reject and the next complete reply resynchronizes', () => {
  const valid = packet(0x0522, Uint8Array.of(2, 1), true);
  const bad = valid.slice();
  bad[bad.length - 4] ^= 1;
  const tail = valid.slice();
  tail[tail.length - 1] ^= 1;
  const parser = new Framer();
  assert.match(parser.push(bad)[0].error, /CRC/);
  assert.match(parser.push(tail)[0].error, /标记/);
  assert.equal(parser.push(valid).at(-1).id, 0x0522);
});

test('mock serial timeouts, checksum errors and link cleanup', async () => {
  const port = new MockPort();
  const link = new SerialLink(port);
  await link.open();
  const radio = new Radio(link);
  await radio.identify();
  port.corruptNextReply = true;
  await assert.rejects(radio.readChunk(0, 16), /CRC/);
  port.dropNext = true;
  await assert.rejects(link.exchange(0x0514, new Uint8Array(4), 0x0515, 20), /超时/);
  await link.close();
  assert.equal(port.readable, null);
});

test('storage structure, build markers and lock state gate all configuration writes', async () => {
  for (const port of [new MockPort({ locked: true }), new MockPort()]) {
    if (!port.locked && port.version === 'F4HWN Dev0.4') port.memory[0xa158] = 0xff;
    const { cps } = await connected(port);
    assert.equal(cps.state.supported, false);
    await assert.rejects(cps.read(), /兼容性/);
    await assert.rejects(cps.prepareWrite(), /兼容性/);
    await assert.rejects(cps.exportCalibration(), /兼容性/);
    assert.equal(cps.state.channels, null);
    assert.equal(port.writes.length, 0);
    await cps.disconnect();
  }
});

test('read live configuration exposes all slots, settings, lists and contacts through fragmented replies', async () => {
  const { cps, port, downloads } = await connected();
  await cps.read();
  assert.equal(cps.state.channels.length, CHANNEL_COUNT);
  assert.equal(cps.state.channels[0].name, '中继 A');
  assert.equal(cps.state.channels.at(-1).rx, '760.00001');
  assert.equal(cps.state.scanLists.length, 24);
  assert.equal(cps.state.scanLists[23].count, 2);
  assert.equal(cps.state.scanLists[23].name, 'LOC');
  assert.equal(cps.state.contacts[0].id, '1A2B');
  assert.equal(cps.state.settings[0].label, '接收与工作路');
  await cps.exportCalibration();
  assert.equal(downloads[0][1].length, 512);
  assert.equal(downloads[0][1][8], 0x6a);
  assert.equal(port.writes.length, 0);
  await cps.disconnect();
});

test('channel mapping round trips exact frequency, offset, six powers, tones and flags without touching reserved bits', () => {
  const image = fixture();
  image[12] |= 0x80;
  image[13] = 0xd7;
  image[15] = 0x9b;
  image[NAME_BASE + 15] = 0x6a;
  image[ATTR_BASE] |= 0xe0;
  const lock = image[12] & 64;
  editChannel(image, 1, { name: '北京中继 A', rx: '118.00833', tx: '145.00123', modulation: 5, bandwidth: 1, reverse: true,
    locked: true, compander: 3, rxToneType: 1, rxTone: '67.0', txToneType: 3, txTone: '023', step: 6 });
  const record = decodeChannel(image, 1);
  for (const [key,value] of Object.entries({ name: '北京中继 A', rx: '118.00833', tx: '145.00123', offset: '26.99290', modulation: 5,
    bandwidth: 1, reverse: true, locked: true, scanExcluded: true, compander: 3, rxToneType: 1, rxTone: '67.0', txToneType: 3, txTone: '023', step: 6 })) assert.equal(record[key], value, key);
  assert.throws(() => editChannel(image, 1, {power: 7}), /空值标记/);
  editChannel(image, 1, {reverse: false});
  for (const { value } of powers) {
    editChannel(image, 1, { power: value });
    assert.equal(decodeChannel(image, 1).power, value);
    assert.equal((image[12] >> 2) & 7, value);
  }
  for (const { value } of steps) {
    editChannel(image, 1, { step: value });
    assert.equal(decodeChannel(image, 1).step, value);
  }
  assert.equal(image[12] & 64, lock);
  assert.equal(image[12] & 128, 128);
  assert.equal(image[13], 0xd7);
  assert.equal(image[15], 0x9b);
  assert.equal(image[ATTR_BASE] & 0x60, 0x60);
  assert.equal(image[NAME_BASE + 15], 0x6a);
});

test('channel and scan-list boundaries, negative offsets, invalid names, frequencies and tones', () => {
  const image = fixture();
  for (const [rx, tx, membership] of [['18.00000', '18.12345', 0], ['629.99999', '629.50001', 1], ['760.00000', '760.00000', 24], ['1300.00000', '1299.99999', 25]]) {
    editChannel(image, 1024, { rx, tx, scanList: membership, name: '五个字名称' });
    assert.deepEqual([decodeChannel(image, 1024).rx, decodeChannel(image, 1024).tx, decodeChannel(image, 1024).scanList], [rx, tx, membership]);
  }
  for (const id of [0, 1025, NaN]) assert.throws(() => decodeChannel(image, id), /编号/);
  for (const patch of [{ rx: '0' }, { rx: '700' }, { rx: '145.000001' }, { name: '六个字的名称' }, { name: '😀' }, { scanList: 26 },
    { rxToneType: 2, rxTone: '999' }, { txLock: false }, { rx: '145', tx: '146', offset: '0' }]) assert.throws(() => editChannel(image, 1, patch));
  assert.equal(encodeName('五个字名称').length, 15);
  const before = image.slice();
  clearChannel(image, 1024);
  assert.equal(decodeChannel(image, 1024).rx, '');
  assert.equal(deltaChunks(before, image).length, 1);
  editChannel(image, 1024, { rx: '440.57523' });
  assert.equal(decodeChannel(image, 1024).name, '');
});

test('all exposed writable global and VFO descriptors encode and decode through real mapping', () => {
  const initial = fixture();
  for (let slot = 0; slot < 14; slot++) view(initial).setUint32(0x9000 + slot * 16, 14550000, true);
  let exercised = 0;
  for (const field of settings(initial).values()) {
    const image = initial.slice();
    if (field.readonly) {
      assert.throws(() => editSetting(image, field.key, field.value));
      continue;
    }
    let expected;
    if (field.type === 'checkbox') expected = !field.value;
    else if (field.type === 'text') expected = 'A2B4';
    else if (field.type === 'select') expected = field.options.find(option => option.value !== field.value).value;
    else if (field.key === 'backlightMax') expected = 9;
    else if (field.key.startsWith('fmPreset')) expected = 1015;
    else expected = field.min === field.value ? field.min + 1 : field.min;
    editSetting(image, field.key, expected);
    assert.equal(settings(image).get(field.key).value, expected, field.key);
    exercised++;
  }
  assert.ok(exercised > 100);
  const image = fixture();
  assert.throws(() => editSetting(image, 'squelch', 10));
  assert.throws(() => editSetting(image, 'backlightMin', 11));
  assert.throws(() => editSetting(image, 'fmPreset3', 720));
  editSetting(image, 'mdcId', 'AB01');
  assert.deepEqual([...image.subarray(0xa172, 0xa174)], [0xab, 1]);
});

test('MDC address book range, duplicate IDs, reserved bytes and binary round trip', () => {
  const image = fixture();
  image[0x11008] = 0xc3;
  image[0x11018] = 0xd3;
  const rows = Array.from({length: 400}, (_, index) => ({ id: (index + 1).toString(16).toUpperCase().padStart(4,'0'), name: `A${index}` }));
  encodeContacts(image, rows);
  assert.deepEqual(decodeContacts(image), rows);
  assert.equal(image[0x11008], 0xc3);
  assert.equal(image[0x11018], 0xd3);
  assert.throws(() => encodeContacts(image, [...rows, rows[0]]));
  assert.throws(() => encodeContacts(image, [rows[0], rows[0]]));
  assert.throws(() => encodeContacts(image, [{id:'0000',name:'ABC'}]));
});

test('raw archive integrity, recovery excludes calibration, TX locks and custom key area', async () => {
  const port = new MockPort();
  const link = new SerialLink(port);
  await link.open();
  const radio = new Radio(link);
  await radio.identify();
  const original = await readImage(radio, () => {}, port.version);
  const source = original.slice();
  editChannel(source, 1, {name: '恢复', scanList: 3});
  editSetting(source, 'squelch', 7);
  source[0xa138] = 0x70;
  source[12] &= ~64;
  source[0xa150] = 0x99;
  source[0xa008] = 0x15;
  original[0xa008] = 0x8a;
  const archive = await exportImage(source);
  // The hash detects edits anywhere, including bytes outside the declared image.
  await assert.rejects(importImage(archive), /完整性/);
  source[0xa138] = original[0xa138];
  const valid = await exportImage(source);
  assert.deepEqual(await importImage(valid), source);
  await assert.rejects(importImage(valid.replace(/"sha256": "./, '"sha256": "!')), /完整性/);
  const restored = restoreImage(original, source);
  assert.equal(decodeChannel(restored, 1).name, '恢复');
  assert.equal(restored[12] & 64, original[12] & 64);
  assert.equal(restored[0xa150], original[0xa150]);
  assert.equal(restored[0xa001], 7);
  assert.equal(restored[0xa008], 0x15);
  assert.equal(restored[0x10008], 255);
  await link.close();
});

test('controller writes directly with backup and block readback', async () => {
  const { cps, port, downloads, storage } = await connected();
  await cps.read();
  const original = port.memory.slice();
  cps.editChannels([1, 1024], {power: 7, scanList: 24});
  cps.setSetting('backlightMax', 9);
  cps.setContacts([{id:'1A2B',name:'NEW'}]);

  assert.ok(cps.state.diff.some(item => item.label === 'CH 1 · 功率' && item.after === 'H'));
  await cps.write();
  assert.ok(port.writes.length);
  assert.ok(port.writes.every(({address, length}) => assertConfigRanges(address, length)));
  assert.equal(decodeChannel(port.memory, 1).power, 7);
  assert.equal(decodeContacts(port.memory)[0].name, 'NEW');
  assert.equal(port.memory[0x10008], original[0x10008]);
  assert.equal(cps.state.diff.length, 0);
  assert.equal(cps.state.hasAutomaticBackup, true);
  const saved = await importImage(storage.getItem('fusion-cps-automatic-config-backup'));
  assert.equal(decodeChannel(saved, 1).power, 5);
  await cps.disconnect();
  await cps.exportAutomaticBackup();
  assert.match(downloads.at(-1)[0], /写入前/);
});

test('write conflict, missing backup, partial serial disconnect and readback mismatch are visible', async t => {
  await t.test('unrelated change survives direct write', async () => {
    const { cps, port } = await connected();
    await cps.read();
    cps.editChannels([1], {power: 7});
    await cps.prepareWrite();
    port.memory[0xa127] = 0x42;
    await cps.write();
    assert.equal(port.memory[0xa127],0x42);
    assert.equal(decodeChannel(port.memory,1).power,7);
    await cps.disconnect();
  });
  await t.test('missing local storage prevents a write', async () => {
    const port = new MockPort();
    const cps = createController({serial: mockSerial(port), storage: null});
    await cps.connect();
    await cps.read();
    cps.editChannels([1], {power: 7});
    await cps.prepareWrite();
    await assert.rejects(cps.write(), /备份/);
    assert.equal(port.writes.length, 0);
    await cps.disconnect();
  });
  await t.test('disconnect during second write preserves backup and invalidates further writes', async () => {
    const { cps, port } = await connected();
    await cps.read();
    cps.editChannels([1, 1024], {power: 7});
    port.disconnectOnWrite = 2;
    await cps.prepareWrite();
    await assert.rejects(cps.write(), /已校验 1\//);
    assert.equal(cps.state.hasAutomaticBackup, true);
    assert.equal(cps.state.connected, false);
    assert.equal(cps.state.canWrite, false);
  });
  await t.test('incorrect readback throws after ACK', async () => {
    const port = new MockPort();
    const link = new SerialLink(port);
    await link.open();
    const radio = new Radio(link);
    await radio.identify();
    port.corruptReadAt = 12;
    await assert.rejects(radio.writeChunk(12, Uint8Array.of(7)), /读回不一致/);
    await link.close();
  });
});

test('configuration restore staged from file, stable through preview and readback', async () => {
  const { cps, port, downloads } = await connected();
  await cps.read();
  await cps.exportBackup();
  const archived = downloads[0][1];
  cps.editChannels([1], {name: '新名称', rx: '145.55678', tx: '144.92667'});
  await cps.prepareWrite();
  await cps.write();
  assert.equal(decodeChannel(port.memory, 1).tx, '144.92667');
  await cps.importBackup(file('original.fusion.json', archived));
  assert.ok(cps.state.diff.length);
  await cps.prepareWrite();
  await cps.write();
  assert.equal(decodeChannel(port.memory, 1).name, '中继 A');
  assert.equal(decodeChannel(port.memory, 1).rx, '145.52667');
  await cps.disconnect();
});

test('CSV handles quoted Chinese, formulas as data and duplicate IDs', async () => {
  const rows = [['id', 'rx', 'name'], [1, '145.52501', '中文,"A"'], [2, '146.02503', '=SUM(1)']];
  const csv = writeCsv(rows);
  assert.match(csv, /'=SUM/);
  assert.deepEqual(csvRows(csv)[1], ['1', '145.52501', '中文,"A"']);
  const parsed = await channelRows(file('channels.csv', csv));
  assert.equal(parsed[1].patch.name, '=SUM(1)');
  await assert.rejects(channelRows(file('bad.csv', 'id,rx\n1,145\n1,146')), /重复/);
  assert.throws(() => csvRows('"not closed'), /未闭合/);
  const blob = await spreadsheet([decodeChannel(fixture(), 1)], 'csv');
  const [entry] = await channelRows(new File([blob], 'roundtrip.csv'));
  assert.equal(entry.patch.rx, '145.52667');
  const oldCsv = '信道号,接收频率_MHz,功率,接收数字亚音,接收模拟亚音,发射数字亚音,发射模拟亚音,频差方向,频差频率_MHz,调制模式,步进,信道列表,信道名\n2,145.52519,LOW 3,OFF,67.0Hz,D023I,OFF,−,0.60000,FM,12.5 kHz,列表 24,旧表';
  const [legacy] = await channelRows(file('legacy.csv', oldCsv));
  const image = fixture();
  editChannel(image, legacy.id, legacy.patch);
  const oldRecord = decodeChannel(image, 2);
  assert.deepEqual([oldRecord.name, oldRecord.power, oldRecord.tx, oldRecord.rxTone, oldRecord.txToneType, oldRecord.scanList], ['旧表', 2, '144.92519', '67.0', 3, 24]);
});

test('delivery BIN checksum and model check, bundled font structure, LCD page layout', async () => {
  const firmware = await readFile(new URL('../../firmware/Dondji.fusion.bin', import.meta.url));
  assert.equal((await knownFirmware(file('Fusion.bin', firmware), 'UV-K1')).length, 113720);
  await assert.rejects(knownFirmware(file('Fusion.bin', firmware), 'UV-K6 V2'), /兼容/);
  const release = {hash:await sha256(firmware),models:["UV-K1","UV-K6 V3"]};
  firmware[32] ^= 1;
  await assert.rejects(knownFirmware(file('Fusion.bin', firmware), 'UV-K6 V3',release), /SHA-256/);
  const font = await readFile(new URL('../../fonts/cn_font.bin', import.meta.url));
  assert.equal((await loadFont(file('font.bin', font))).length, 205367);
  font[205366] = 3;
  await assert.rejects(loadFont(file('font.bin', font)), /版本/);
  const pixels = new Uint8ClampedArray(128 * 64 * 4).fill(255);
  pixels.fill(0, 4 * (9 * 128 + 127), 4 * (9 * 128 + 127) + 3);
  const logo = logoFromPixels(pixels);
  assert.ok(validLogo(logo));
  assert.equal(logo[8 + 128 + 127], 2);
  assert.equal(logo.slice(8).filter(Boolean).length, 1);
});

test('bootloader transfer sends each page only after valid handshake and checks status', async () => {
  const notice = new Uint8Array(32);
  notice.fill(1, 0, 16);
  notice.set(new TextEncoder().encode('1.01'), 16);
  const pages = [];
  const links = [];
  const link = {
    wait: async id => { assert.equal(id, 0x0518); return notice; },
    send: async (id, bytes) => { assert.equal(id, 0x0530); links.push(bytes); },
    exchange: async (id, data, reply) => {
      assert.equal(id, 0x0519);
      assert.equal(reply, 0x051a);
      pages.push(data);
      return data.slice(0, 8).map((byte, index) => index < 6 ? byte : 0);
    },
  };
  const progress = [];
  await programFirmware(link, new Uint8Array(267).fill(0xb0), (done,total) => progress.push([done,total]), version => assert.equal(version, '1.01'));
  assert.equal(links.length, 3);
  assert.deepEqual(progress, [[1,2],[2,2]]);
  assert.equal(pages[1][22], 0xb0);
  assert.equal(pages[1][23], 0);
  await assert.rejects(programFirmware({...link, exchange: async () => new Uint8Array(8).fill(255)}, new Uint8Array(4), () => {}, () => {}), /中断/);
});

test('byte diff cannot cross a sector boundary or overwrite bytes outside its originating region', async () => {
  const original = new Uint8Array(250);
  const changed = original.map(() => 1);
  const changes = deltaChunks(original, changed, 4090);
  assert.equal(changes[0].data.length, 6);
  assert.equal(changes[1].address, 4096);
  const wrong = { readChunk: async (_, len) => new Uint8Array(len).fill(2), writeChunk: async () => assert.fail('must not write') };
  await assert.rejects(verifyAndWrite(wrong, changes, () => {}), /已变化/);
  assert.deepEqual(previewDiff(emptyImage(), emptyImage()), []);
  const config = emptyImage();
  for (const [address, mask] of [[12,64],[13,1],[ATTR_BASE,32],[ATTR_BASE,128],[0x880e,1],[0xa002,1],[0xa138,1],[0xa150,1],[0x10008,1],[0x11008,1]]) {
    const candidate = config.slice();
    candidate[address] ^= mask;
    assert.throws(() => configurationPlan(config,candidate), /保护字段/);
  }
});


test('font upload writes only the font reservation and exports the original before verification', async () => {
  const font = await readFile(new URL('../../fonts/cn_font.bin', import.meta.url));
  const port = new MockPort();
  const address = 0x024000;
  port.memory.set(font, address);
  port.memory[address + 2] ^= 1;
  const { cps, downloads } = await connected(port);
  await cps.writeFont(file('font.bin', font));
  assert.deepEqual(port.writes, [{address: address + 2, length: 1}]);
  assert.equal(port.memory[address + 2], font[2]);
  assert.equal(downloads[0][1][2], font[2] ^ 1);
  await cps.disconnect();
});

const fusionPort = marker => new MockPort({ version: 'F4HWN ' + marker, bytes: fixture(marker) });

for (const [source, target] of [['Dev0.4','Dev0.5'], ['Dev0.5','Dev0.4']]) {
  test(`restore ${source} on ${target} preserves target markers, backup and readback`, async () => {
    const from = await connected(fusionPort(source));
    await from.cps.read();
    from.cps.editChannels([1], { name: '恢复' });
    await from.cps.exportBackup();
    const archive = from.downloads.at(-1)[1];
    assert.equal(JSON.parse(archive).version, 'F4HWN ' + source);
    await assert.rejects(importImage(archive.replace('F4HWN ' + source, 'F4HWN ' + target)), /完整性/);
    await from.cps.disconnect();

    const {cps,port,storage} = await connected(fusionPort(target));
    const before = port.memory.slice();
    await cps.read();
    await cps.importBackup(file('source.json', archive));
    await cps.prepareWrite();
    await cps.write();
    assert.equal(decodeChannel(port.memory,1).name, '恢复');
    assert.deepEqual(port.memory.slice(0xa158,0xa170), before.slice(0xa158,0xa170));
    assert.deepEqual(port.memory.slice(0x10000,0x10200), before.slice(0x10000,0x10200));
    const saved = storage.getItem('fusion-cps-automatic-config-backup');
    assert.equal(JSON.parse(saved).version, port.version);
    assert.equal(decodeChannel(await importImage(saved),1).name, '中继 A');
    assert.equal(cps.state.diff.length, 0);
    await cps.disconnect();
  });
}

test('reject malformed layout, flags and locks', async () => {
  const bad = fusionPort('Dev0.5'), malformed = fusionPort('Dev0.6');
  bad.memory[0xa158] ^= 1;
  malformed.memory.fill(1,0xa160,0xa170);
  for (const port of [bad, malformed, new MockPort({locked:true})]) {
    const {cps} = await connected(port);
    assert.equal(cps.state.supported, false);
    await assert.rejects(cps.read());
    assert.equal(port.writes.length,0);
    await cps.disconnect();
  }
});

test('a newly locked device invalidates a pending write', async () => {
  const {cps,port} = await connected(fusionPort('Dev0.5'));
  await cps.read();
  cps.editChannels([1],{name:'改名'});
  await cps.prepareWrite();
  port.locked = true;
  port.memory.set(fixture().subarray(0xa160,0xa170),0xa160);
  await assert.rejects(cps.write(), /重新连接/);
  assert.equal(port.writes.length,0);
  assert.equal(cps.state.supported,false);
  await cps.disconnect();
});

test('Dev0.5 release identifiers, manifest SHA and complete bootloader transfer', async () => {
  const bin = await readFile(new URL('../../firmware/Dondji-Fusion-Dev0.5.bin',import.meta.url));
  assert.ok(bin.includes('UV-K5 Firmware, EGZUMER+F4HWN Dev0.5\r\n'));
  assert.ok(bin.includes('F4HWN Dev0.5\0'));
  const bytes = await knownFirmware(file('Fusion.bin',bin),'UV-K1');
  assert.equal(bytes.length,113720);
  const release = {hash:await sha256(bin),models:["UV-K1","UV-K6 V3"]};
  bin[32] ^= 1;
  await assert.rejects(knownFirmware(file('Fusion.bin',bin),'UV-K1',release), /SHA-256/);
  const notice = new Uint8Array(32).fill(1,0,16);
  notice.set(new TextEncoder().encode('1.01'),16);
  const pages = [];
  await programFirmware({
    wait: async () => notice,
    send: async id => assert.equal(id,0x0530),
    exchange: async (id,data) => {
      assert.equal(id,0x0519);
      assert.equal(view(data).getUint16(4,true),pages.length);
      assert.equal(view(data).getUint16(6,true),445);
      pages.push(data.slice(12));
      return data.slice(0,8).fill(0,6);
    },
  },bytes,()=>{},()=>{});
  assert.equal(pages.length,445);
  assert.deepEqual(Buffer.concat(pages).subarray(0,bytes.length),Buffer.from(bytes));
});

test('flash controller rejects tampering before handshake and programs both supplied releases', async () => {
  for (const name of ['Dondji.fusion.bin','Dondji-Fusion-Dev0.5.bin']) {
    const bytes = await readFile(new URL('../../firmware/' + name, import.meta.url));
    const port = new Loader();
    const cps = createController({ serial: mockSerial(port),storage: memoryStorage() });
    const changed = Buffer.from(bytes);
    changed[0] ^= 1;
    await assert.rejects(cps.flashFirmware(file(name,changed),'UV-K1',{hash:await sha256(bytes),models:['UV-K1']}),/SHA-256/);
    assert.equal(port.handshakes,0);
    assert.equal(port.pages.length,0);
    await cps.flashFirmware(file(name,bytes),'UV-K1');
    assert.equal(port.pages.length,445);
    assert.deepEqual(Buffer.concat(port.pages).subarray(0,bytes.length),bytes);
    assert.equal(port.readable,null);
  }
});

test('repeat writes then clone without manual reads across compatible versions',async()=>{
  const ports=[fusionPort('Dev0.4'),fusionPort('Dev0.5.1'),new MockPort({version:'Other 1.0'})];
  let index=0;
  const cps=createController({serial:{requestPort:async()=>ports[index++]},storage:memoryStorage()});
  await cps.connect();
  await cps.read();
  for (const name of ['ONE','TWO']) {
    ports[0].commands.length=0;
    cps.editChannels([1],{name});
    await cps.write();
    assert.equal(decodeChannel(ports[0].memory,1).name,name);
    assert.ok(ports[0].commands.filter(c=>c===0x51f).length<50);
  }
  for (const port of ports.slice(1)) {
    await cps.disconnect();
    assert.equal(cps.state.channels[0].name,'TWO');
    const protectedBytes=[0x10008,0xa172,0xa173,0xa150,0xa127];
    for (const offset of protectedBytes) port.memory[offset]=index+10;
    await cps.connect();
    assert.equal(cps.state.device.version,port.version);
    await cps.write();
    assert.equal(decodeChannel(port.memory,1).name,'TWO');
    for (const offset of protectedBytes) assert.equal(port.memory[offset],index+9,offset.toString(16));
    const n=port.writes.length;
    await cps.write();
    assert.equal(port.writes.length,n);
  }
  await cps.disconnect();
});

test('membership edits commit atomically and preserve membership in all lists',async()=>{
  const {cps,port} = await connected();
  await cps.read();
  assert.throws(()=>cps.updateMembership(2,[1],[1024]),/全部列表/);
  assert.equal(cps.state.diff.length,0);
  assert.equal(cps.state.channels[0].scanList,24);
  assert.equal(port.writes.length,0);
  await cps.disconnect();
});

test('offline archive writes to first connection, preserving target MDC and TX lock',async()=>{
  const {cps:source,downloads}=await connected();
  await source.read();
  source.setSetting('mdcId','1234');
  source.editChannels([1],{name:'ARCHIVE',reverse:true});
  await source.exportBackup();
  await source.disconnect();
  const port=fusionPort('Dev0.5.1');
  port.memory.set([0x56,0x78],0xa172);
  port.memory[12]|=64;
  const cps=createController({serial:mockSerial(port),storage:memoryStorage()});
  await cps.importBackup(file('offline.json',downloads.at(-1)[1]));
  await cps.connect();
  assert.ok(cps.state.cloning);
  await cps.prepareWrite();
  assert.ok(cps.state.cloning);
  assert.equal(port.writes.length,0);
  await cps.write();
  assert.deepEqual([...port.memory.slice(0xa172,0xa174)],[0x56,0x78]);
  const ch=decodeChannel(port.memory,1);
  assert.equal(ch.name,'ARCHIVE');
  assert.ok(ch.reverse && ch.txLock);
  await cps.disconnect();
});

test('touched bytes changed externally stop the write, retry reloads target only',async()=>{
  const {cps,port}=await connected();
  await cps.read();
  cps.editChannels([1],{name:'RETRY'});
  port.memory[NAME_BASE]=0x41;
  await assert.rejects(cps.write(),/已变化/);
  assert.equal(port.writes.length,0);
  assert.equal(cps.state.channels[0].name,'RETRY');
  await cps.write();
  assert.equal(decodeChannel(port.memory,1).name,'RETRY');
  await cps.disconnect();
});
