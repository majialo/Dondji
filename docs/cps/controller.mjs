/* SPDX-License-Identifier: Apache-2.0 */
import { Radio, SerialLink } from './protocol.mjs';
import { ALL_LISTS, CHANNEL_COUNT, LIST_COUNT, channelFields, clearChannel, decodeChannel, editChannel } from './channels.mjs';
import { decodeSettings, editSetting } from './settings.mjs';
import { CALIBRATION_BASE, CALIBRATION_SIZE, CONTACT_BASE, channelValues, configurationPlan, decodeContacts, deltaChunks, encodeContacts, exportImage, importImage,
  matchesLayout, previewDiff, readImage, restoreImage, verifyAndWrite } from './config.mjs';
import { channelRows, contactRows, spreadsheet, writeCsv } from './spreadsheet.mjs';
import { FONT_ADDRESS, LOGO_ADDRESS, LOGO_LENGTH, imageToLogo, knownFirmware, loadFont, logoPreview, programFirmware } from './resources.mjs';

const BACKUP_KEY = 'fusion-cps-automatic-config-backup';
const LISTS_KEY = 'fusion-cps-scan-list-labels';
const modelName = '需核对机身标签';
const limitations = [
  { title: '设备识别', detail: '按串口协议、构建选项与存储结构识别设备。版本仅供参考。串口无法核对机身型号，请核对机身标签。' },
  { title: '卫星多普勒与 NOAA SAME', detail: '该固件的参数、接收状态及事件记录由设备端处理。当前 UART 命令没有相应设置或调试数据接口，请在设备上操作。' },
  { title: '设备保护', detail: '配置恢复仅应用已映射的用户设置和信道内容。普通写频保留射频校准、设备专属数据、发射保护和保留位。新建信道继承目标槽位的发射锁。校准可单独导出。' },
  { title: '真机验收', detail: 'K1 与 K5(8)/K6 V3 的串口读写、重启持久性、刷机及资源写入待真机验收。' },
];

function saveFile(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function browserStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function createController({ serial = globalThis.navigator?.serial, storage = browserStorage(), download = saveFile } = {}) {
  const state = {
    connected: false, supported: false, source: null, device: null, busy: null, error: null,
    channels: null, settings: null, contacts: null, scanLists: [], diff: [], canWrite: false,
    canSerial: Boolean(serial), logs: [], channelFields, limitations,
    capabilities: { firmware: true, font: true, bootImage: true, calibration: true, excel: true },
    hasAutomaticBackup: false,
  };
  const listeners = new Set();
  let scanNames = {}, image, original, radio, portLink, target, picture, pendingReconnect;
  // The editable document outlives the port. Never carry a target baseline across sessions.
  let preserveIdentity = true, cloning = false;
  function forgetTarget() {
    target = null;
    cloning = true;
    preserveIdentity = true;
  }
  try {
    const names = JSON.parse(storage?.getItem(LISTS_KEY) || '{}');
    if (names && typeof names === 'object') scanNames = names;
    state.hasAutomaticBackup = Boolean(storage?.getItem(BACKUP_KEY));
  } catch { /* Browser storage may be blocked. */ }

  function publish() {
    state.cloning = Boolean(image && state.connected && state.supported && cloning);
    state.canWrite = Boolean(state.connected && state.supported && image);
    for (const fn of listeners) fn(state);
  }

  function subscribe(fn) {
    listeners.add(fn);
    fn(state);
    return () => listeners.delete(fn);
  }

  function log(message, level = 'info') {
    state.logs = [...state.logs.slice(-199), { time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), level, message }];
  }

  function setImage(next, baseline = original) {
    image = next;
    original = baseline;
    state.channels = Array.from({ length: CHANNEL_COUNT }, (_, index) => decodeChannel(image, index + 1));
    state.settings = decodeSettings(image);
    state.contacts = decodeContacts(image);
    state.diff = previewDiff(original, image);
    updateLists();
  }

  function updateLists() {
    const counts = Array(LIST_COUNT + 2).fill(0);
    for (const channel of state.channels ?? []) if (channel.rx && !channel.scanExcluded) counts[channel.scanList]++;
    state.scanLists = Array.from({ length: LIST_COUNT }, (_, index) => {
      const id = index + 1;
      const raw = image?.subarray(0x880e + 4 * index, 0x8812 + 4 * index);
      const stored = raw ? new TextDecoder().decode(raw).match(/^[\x20-\x7e]+/)?.[0].trim() : '';
      const name = typeof scanNames[id] === 'string' ? scanNames[id] : stored || `列表 ${id}`;
      return { id, name, count: counts[id] + counts[ALL_LISTS] };
    });
  }

  async function run(label, action) {
    if (state.busy) throw new Error('请等待当前操作结束');
    state.error = null;
    state.busy = { label, done: 0, total: 0 };
    publish();
    try {
      return await action((done, total, phase = label) => {
        if (state.busy.label === phase && done !== total && done - state.busy.done < Math.max(1, Math.floor(total / 80))) return;
        state.busy = { label: phase, done, total };
        publish();
      });
    } catch (error) {
      state.error = error.message;
      log(error.cause ? `${error.message} ${error.cause.message}` : error.message, 'error');
      throw error;
    } finally {
      state.busy = null;
      publish();
    }
  }

  function mutate(action) {
    if (state.busy) throw new Error('请等待当前操作结束');
    try {
      if (!image) throw new Error('请先读取设备或导入配置备份');
      state.error = null;
      const next = image.slice();
      action(next);
      setImage(next);
    } catch (error) {
      state.error = error.message;
      log(error.message, 'error');
      throw error;
    } finally { publish(); }
  }

  async function openLink() {
    if (!serial) throw new Error('当前浏览器或页面地址不支持 Web Serial');
    // requestPort must run in the originating user interaction.
    const port = await serial.requestPort();
    await pendingReconnect;
    const link = new SerialLink(port, message => {
      if (portLink !== link) return;
      state.connected = state.supported = false;
      forgetTarget();
      radio = portLink = null;
      state.error = message;
      log(message, 'error');
      pendingReconnect = link.close();
      publish();
    }, message => log(message, 'warn'));
    await link.open();
    portLink = link;
    return link;
  }

  async function closeLink() {
    const link = portLink;
    state.connected = state.supported = false;
    forgetTarget();
    portLink = radio = null;
    if (link) await link.close();
    await pendingReconnect;
    pendingReconnect = null;
  }

  function requireDevice() {
    if (!state.connected || !state.supported || !radio) throw new Error('请连接经过兼容性检查的 Fusion 设备');
    return radio;
  }

  async function refreshSession() {
    const device = requireDevice();
    const found = await device.identify();
    if (found.locked || found.customKey || !found.standardReply || !await validLayout(device)) {
      state.supported = false;
      forgetTarget();
      throw new Error('设备协议、锁定状态或配置布局异常，请重新连接');
    }
    state.device.version = found.version;
    return device;
  }

  async function validLayout(device) {
    const flags = await device.readChunk(0xa158, 2);
    const marker = await device.readChunk(0xa160, 16);
    const contacts = await device.readChunk(CONTACT_BASE, 8);
    return matchesLayout(marker, flags, contacts);
  }

  async function planWrite(progress) {
    const device = await refreshSession();
    if (!image) throw new Error('请先载入配置');
    // An imported or cloned document is projected onto the target's own protected fields.
    // Subsequent edits reuse this session's verified image; no full pre-write comparison.
    if (!target) target = await readImage(device, (n,total) => progress(n,total,'获取目标机保护数据和备份'));
    const desired = restoreImage(target, image, preserveIdentity);
    const changes = configurationPlan(target, desired);
    return {device,desired,changes};
  }

  async function retainBackup(bytes) {
    if (!storage) throw new Error('浏览器本地存储不可用，无法保存写入前备份');
    const archive = await exportImage(bytes);
    storage.setItem(BACKUP_KEY, archive);
    if (storage.getItem(BACKUP_KEY) !== archive) throw new Error('无法确认写入前备份');
    state.hasAutomaticBackup = true;
    log('已保存写入前配置备份，可在设备与维护中导出');
  }

  async function writeResource(address, target, progress) {
    const device = await refreshSession();
    const before = await device.read(address, target.length, done => progress(done, target.length, '备份设备资源'));
    if (!storage) throw new Error('浏览器本地存储不可用，无法保存资源写入前备份');
    const backupName = `fusion-cps-resource-${address.toString(16)}`;
    const backup = btoa(Array.from(before, byte => String.fromCharCode(byte)).join(''));
    storage.setItem(backupName, backup);
    // Verify and download the byte-for-byte backup before the first write.
    if (storage.getItem(backupName) !== backup) throw new Error('未能保存资源备份');
    download(`${backupName}-before.bin`, before, 'application/octet-stream');
    await verifyAndWrite(device, deltaChunks(before, target, address), (done, total) => progress(done, total, '写入并校验资源'));
    log('资源已写入并通过逐块读回校验。请使用设备电源开关重启。', 'success');
  }

  return {
    state, subscribe,
    connect: () => run('连接设备', async () => {
      if (portLink) throw new Error('设备已经连接');
      state.device = null;
      try {
        radio = new Radio(await openLink());
        const found = await radio.identify();
        const device = { version: found.version, model: modelName, reason: '' };
        state.device = device;
        if (!found.standardReply) device.reason = '设备回复结构不匹配，仅显示设备信息。';
        else if (found.locked || found.customKey) device.reason = '设备已锁定或启用了自定义访问密钥。';
        else {
          state.supported = await validLayout(radio);
          device.reason = state.supported ? '通信及存储结构检查通过。' : '构建选项或配置存储结构不匹配。';
        }
        if (!portLink?.active) throw new Error('设备连接已断开');
        state.connected = true;
        log(`${device.version} · ${device.reason}`, state.supported ? 'success' : 'warn');
      } catch (error) {
        await closeLink();
        throw error;
      }
    }),
    disconnect: () => run('断开设备', async () => { await closeLink(); log('串口已断开'); }),
    read: () => run('读取设备配置', async progress => {
      const device = await refreshSession();
      const read = await readImage(device, progress);
      cloning = false;
      target = read;
      preserveIdentity = false;
      state.source = `设备 · ${state.device.version}`;
      setImage(read, read);
      log(`读取完成，已检查 ${CHANNEL_COUNT} 个信道槽位`, 'success');
    }),
    editChannels(ids, patch) { mutate(next => { for (const id of new Set(ids)) editChannel(next, id, patch); }); },
    editRows(rows) {
      mutate(next => {
        for (const {id,patch} of rows) {
          try { editChannel(next,id,patch); }
          catch (cause) { throw new Error(`信道 ${id}：${cause.message}`); }
        }
      });
    },
    copyChannel(from, to) { mutate(next => {
      const channel = decodeChannel(next, from);
      if (!channel.rx) throw new Error('源信道没有配置');
      editChannel(next, to, channelValues(channel));
    }); },
    moveChannel(from, to) { mutate(next => {
      const first = decodeChannel(next, from);
      const second = decodeChannel(next, to);
      if (second.rx) editChannel(next, from, channelValues(second));
      else clearChannel(next, from);
      if (first.rx) editChannel(next, to, channelValues(first));
      else clearChannel(next, to);
    }); },
    clearChannels(ids) { mutate(next => { for (const id of new Set(ids)) clearChannel(next, id); }); },
    updateMembership(id, add, remove) {
      mutate(next => {
        if (!Number.isInteger(id) || id < 1 || id > LIST_COUNT) throw new Error('扫描列表编号无效');
        for (const [channels, destination] of [[add,id],[remove,0]]) {
          for (const channel of channels) {
            const current = decodeChannel(next, channel);
            if (!current.rx || current.scanList === ALL_LISTS) throw new Error('不能移动空信道或全部列表成员');
            if (!destination && current.scanList !== id) throw new Error('信道已不在当前列表');
            editChannel(next, channel, { scanList: destination });
          }
        }
      });
    },
    renameScanList(id, name) {
      const label = String(name).trim();
      if (!Number.isInteger(id) || id < 1 || id > LIST_COUNT || !label || label.length > 40) throw new Error('列表名称须为 1 至 40 个字符');
      const updated = { ...scanNames, [id]: label };
      if (!storage) throw new Error('浏览器本地存储不可用，无法保存列表名称');
      storage.setItem(LISTS_KEY, JSON.stringify(updated));
      scanNames = updated;
      state.error = null;
      updateLists();
      publish();
    },
    setSetting(key, value) {
      mutate(next => editSetting(next, key, value));
      if (key === 'mdcId' && target) preserveIdentity = false;
    },
    setContacts(rows) { mutate(next => encodeContacts(next, rows)); },
    importContacts: file => run('导入通讯录', async () => {
      if (!image) throw new Error('请先读取设备或导入配置备份');
      const next = image.slice();
      encodeContacts(next, await contactRows(file));
      setImage(next);
      log(`已载入 ${state.contacts.length} 个联系人`, 'success');
    }),
    exportContacts: () => run('导出通讯录', async () => {
      if (!state.contacts) throw new Error('请先载入配置');
      download('Fusion-MDC1200.csv', writeCsv([['id','name'], ...state.contacts.map(row => [row.id,row.name])]), 'text/csv;charset=utf-8');
    }),
    importChannels: file => run('导入信道表格', async () => {
      if (!image) throw new Error('请先读取设备或导入配置备份');
      const rows = await channelRows(file);
      const next = image.slice();
      for (const { id, patch } of rows) {
        try { editChannel(next, id, patch); } catch (cause) { throw new Error(`信道 ${id}：${cause.message}`); }
      }
      setImage(next);
      log(`已载入 ${rows.length} 个信道`, 'success');
    }),
    exportChannels: format => run('导出信道表格', async () => {
      if (!state.channels) throw new Error('请先载入配置');
      download(`Fusion-信道.${format}`, await spreadsheet(state.channels, format));
    }),
    exportBackup: () => run('导出配置备份', async () => {
      if (!image) throw new Error('请先载入配置');
      download('Fusion-配置.fusion.json', await exportImage(image), 'application/json');
    }),
    exportAutomaticBackup: () => run('导出写入前备份', async () => {
      const backup = storage?.getItem(BACKUP_KEY);
      if (!backup) throw new Error('没有可导出的自动备份');
      await importImage(backup);
      download('Fusion-写入前配置.fusion.json', backup, 'application/json');
    }),
    importBackup: file => run('导入配置备份', async () => {
      if (file?.size > 256 * 1024 || !file) throw new Error('请选择 256 KiB 以内的 Fusion 配置 JSON');
      const imported = await importImage(await file.text());
      if (target && state.connected) {
        preserveIdentity = true;
        setImage(restoreImage(target, imported, true),target);
        state.source = '设备 · 已暂存备份恢复';
      } else {
        cloning = preserveIdentity = true;
        setImage(imported, imported);
        state.source = `本地备份 · ${file.name}`;
      }
      log('配置备份通过完整性检查', 'success');
    }),
    exportCalibration: () => run('读取校准备份', async progress => {
      const device = await refreshSession();
      const bytes = await device.read(CALIBRATION_BASE, CALIBRATION_SIZE, done => progress(done, CALIBRATION_SIZE));
      download('Fusion-校准-0x010000.dat', bytes, 'application/octet-stream');
      log('已读取 512 字节独立校准数据', 'success');
    }),
    prepareWrite: () => run('生成写入预览', async progress => {
      const {desired} = await planWrite(progress);
      return previewDiff(target,desired);
    }),
    write: () => run('写入配置', async progress => {
      const {device,desired,changes} = await planWrite(progress);
      try {
        if (changes.length) {
          await retainBackup(target);
          await verifyAndWrite(device, changes, (done,total) => progress(done,total,'写入并校验配置'));
        }
        target = desired;
        cloning = false;
        // No channel changed in the editor. Keep the grid and selection mounted.
        original = image;
        state.diff = [];
        log(changes.length ? `写入完成，${changes.length} 个数据块读回一致。` : '目标机配置无需更改。','success');
      } catch (error) {
        forgetTarget();
        throw error;
      }
    }),
    flashFirmware: (file, model, release) => run('刷写 Fusion 固件', async progress => {
      if (portLink) throw new Error('请先断开普通串口连接，再进入 Bootloader 模式');
      try {
        const link = await openLink();
        const bytes = await knownFirmware(file, model, release);
        await programFirmware(link, bytes, progress, version => log(`已检测 Bootloader ${version}；用户确认机型 ${model}`));
        log('Bootloader 已确认全部页面。请重启设备并重新连接核对固件版本。', 'success');
      } finally { await closeLink(); }
    }),
    writeFont: file => run('校验并写入中文字库', async progress => writeResource(FONT_ADDRESS, await loadFont(file), progress)),
    previewBootImage: file => run('转换开机画面', async () => {
      picture = null;
      picture = await imageToLogo(file);
      return logoPreview(picture);
    }),
    readBootImage: () => run('读取开机画面', async progress => {
      const device = await refreshSession();
      return logoPreview(await device.read(LOGO_ADDRESS, LOGO_LENGTH, done => progress(done, LOGO_LENGTH)));
    }),
    writeBootImage: () => run('写入开机画面', async progress => {
      if (!picture) throw new Error('请先转换并预览图片');
      await writeResource(LOGO_ADDRESS, picture, progress);
    }),
  };
}
