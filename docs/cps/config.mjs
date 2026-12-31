/* SPDX-License-Identifier: Apache-2.0 */
import { ascii, CHUNK, equal, hex, view } from './protocol.mjs';
import { ATTR_BASE, CHANNEL_COUNT, channelFields, clearChannel, decodeChannel, editChannel, NAME_BASE } from './channels.mjs';
import { decodeSettings, restoreSettings, settingWriteMasks } from './settings.mjs';

export const CONFIG_LAYOUT = 'fusion-dev0.4-7bc024e3';
export const CONTACT_BASE = 0x11000;
export const CALIBRATION_BASE = 0x10000;
export const CALIBRATION_SIZE = 0x200;
export const REGIONS = [
  [0x00000, 0x0886e], [0x09000, 0xe0], [0x0a000, 0x138], [0x0a148, 0xb8], [CONTACT_BASE, 0x1000],
];
const CONFIG_SIZE = CONTACT_BASE + 0x1000;
const MAGIC = new TextEncoder().encode('MDCA');
const editableFields = channelFields.filter(field => !field.readonly);
export const emptyImage = () => new Uint8Array(CONFIG_SIZE).fill(255);


// The version slot is informational. Check its encoding, not its contents.
export function matchesLayout(marker, flags, contacts) {
  const terminated = marker.length === 16 && marker.includes(0) && /^[ -~]{1,15}$/.test(ascii(marker));
  const options = flags.length === 2 && flags[0] === 0x21 && (flags[1] & 0x6f) === 0x23;
  const addressBook = contacts.length === 8 && (contacts.every(b => b === 255) ||
    (equal(contacts.subarray(0,4), MAGIC) && contacts[4] === 1 && view(contacts).getUint16(6,true) <= 400));
  return terminated && options && addressBook;
}

function validImage(image) {
  return image.length === CONFIG_SIZE && matchesLayout(image.subarray(0xa160,0xa170),
    image.subarray(0xa158,0xa15a), image.subarray(CONTACT_BASE,CONTACT_BASE+8));
}

export async function readImage(radio, progress) {
  const image = emptyImage();
  let completed = 0;
  const total = REGIONS.reduce((sum, region) => sum + region[1], 0);
  for (const [address, length] of REGIONS) {
    image.set(await radio.read(address, length, written => progress(completed + written, total)), address);
    completed += length;
  }
  if (!validImage(image)) throw new Error('设备存储布局识别失败');
  return image;
}

const b64 = bytes => btoa(Array.from(bytes, value => String.fromCharCode(value)).join(''));
export async function sha256(bytes) {
  const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return [...hash].map(value => value.toString(16).padStart(2, '0')).join('');
}

export async function exportImage(image) {
  const version = 'F4HWN ' + ascii(image.subarray(0xa160, 0xa170));
  if (!validImage(image)) throw new Error('无法识别备份来源版本');
  const regions = REGIONS.map(([address, size]) => ({ address, data: b64(image.subarray(address, address + size)) }));
  return JSON.stringify({ format: CONFIG_LAYOUT, version, created: new Date().toISOString(), sha256: await sha256(image), regions }, null, 2);
}

export async function importImage(text) {
  const archive = JSON.parse(text);
  if (archive?.format !== CONFIG_LAYOUT || typeof archive.version !== 'string' || archive.regions?.length !== REGIONS.length) {
    throw new Error('备份版本或配置布局不受支持');
  }
  const image = emptyImage();
  REGIONS.forEach(([address, size], index) => {
    const region = archive.regions[index];
    if (region?.address !== address || typeof region.data !== 'string' || region.data.length !== Math.ceil(size / 3) * 4) throw new Error('备份区域地址或长度错误');
    const data = Uint8Array.from(atob(region.data), byte => byte.charCodeAt(0));
    if (data.length !== size) throw new Error('备份区域长度错误');
    image.set(data, address);
  });
  if (await sha256(image) !== archive.sha256 || !validImage(image) ||
      archive.version !== 'F4HWN ' + ascii(image.subarray(0xa160,0xa170))) {
    throw new Error('备份完整性或设备布局校验失败');
  }
  return image;
}

export function decodeContacts(image) {
  if (!equal(image.subarray(CONTACT_BASE, CONTACT_BASE + 4), MAGIC) || image[CONTACT_BASE + 4] !== 1) return [];
  const total = Math.min(400, view(image).getUint16(CONTACT_BASE + 6, true));
  const contacts = new Map();
  for (let i = 0; i < total; i++) {
    const offset = CONTACT_BASE + 16 + i * 10;
    const id = view(image).getUint16(offset).toString(16).toUpperCase().padStart(4, '0');
    const name = ascii(image.subarray(offset + 2, offset + 8)).match(/^[A-Z0-9]+/)?.[0];
    if (id !== '0000' && name && !contacts.has(id)) contacts.set(id, { id, name });
  }
  return [...contacts.values()];
}

export function encodeContacts(image, rows) {
  if (!Array.isArray(rows) || rows.length > 400) throw new Error('通讯录最多 400 项');
  const previous = image.subarray(CONTACT_BASE, CONTACT_BASE + 5);
  if (!previous.every(byte => byte === 255) && !(equal(previous.subarray(0, 4), MAGIC) && previous[4] === 1)) {
    throw new Error('通讯录版本未知，无法写入');
  }
  const seen = new Set();
  const encoder = new TextEncoder();
  const records = rows.map(row => {
    const id = String(row.id).trim().toUpperCase();
    const name = String(row.name).trim().toUpperCase();
    if (!/^[0-9A-F]{4}$/.test(id) || id === '0000' || !/^[A-Z0-9]{1,6}$/.test(name) || seen.has(id)) throw new Error(`通讯录项目格式或重复 ID：${id}`);
    seen.add(id);
    return [Number.parseInt(id, 16), encoder.encode(name)];
  });
  image.set(MAGIC, CONTACT_BASE);
  image[CONTACT_BASE + 4] = 1;
  const dv = view(image);
  records.forEach(([id, name], index) => {
    const address = CONTACT_BASE + 16 + 10 * index;
    dv.setUint16(address, id);
    image.fill(0, address + 2, address + 8);
    image.set(name, address + 2);
  });
  dv.setUint16(CONTACT_BASE + 6, records.length, true);
}

export function channelValues(channel) {
  return Object.fromEntries(editableFields.filter(field => field.key !== 'offset').map(field => [field.key, channel[field.key]]));
}

export function restoreImage(live, source, preserveIdentity = false) {
  const desired = live.slice();
  for (let id = 1; id <= CHANNEL_COUNT; id++) {
    const origin = decodeChannel(source, id);
    const target = decodeChannel(desired, id);
    const slot = (id - 1) * 16;
    const attr = ATTR_BASE + 2 * (id - 1);
    if (!equal(source.subarray(slot, slot + 16), desired.subarray(slot, slot + 16)) ||
        !equal(source.subarray(NAME_BASE + slot, NAME_BASE + slot + 15), desired.subarray(NAME_BASE + slot, NAME_BASE + slot + 15)) ||
        !equal(source.subarray(attr, attr + 2), desired.subarray(attr, attr + 2))) {
      if (origin.rx) {
        const values = channelValues(origin);
        if (target.rx) {
          // Never normalize unrelated raw fields just because reserved bits differ.
          if (values.rx === target.rx) delete values.rx;
          if (values.tx === target.tx) delete values.tx;
        }
        editChannel(desired, id, values);
      } else clearChannel(desired, id);
    }
  }
  restoreSettings(desired, source, preserveIdentity);
  const contacts = decodeContacts(source);
  if (JSON.stringify(contacts) !== JSON.stringify(decodeContacts(live))) encodeContacts(desired, contacts);
  return desired;
}

export function previewDiff(baseline, edited) {
  const changes = [];
  const add = (label, before, after) => { if (before !== after) changes.push({ label, before, after }); };
  for (let id = 1; id <= CHANNEL_COUNT; id++) {
    const before = decodeChannel(baseline, id);
    const after = decodeChannel(edited, id);
    if (!before.rx && !after.rx) continue;
    if (Boolean(before.rx) !== Boolean(after.rx)) {
      const summarize = channel => channel.rx ? `${channel.name || '无名称'} · RX ${channel.rx} / TX ${channel.tx}` : '空信道';
      add(`CH ${id}`, summarize(before), summarize(after));
    }
    if (!after.rx) continue;
    for (const field of editableFields) {
      const show = value => field.options?.find(option => option.value === value)?.label ?? (typeof value === 'boolean' ? (value ? '开' : '关') : value);
      if (before.rx) add(`CH ${id} · ${field.label}`, show(before[field.key]), show(after[field.key]));
      else if (!['name', 'rx', 'tx'].includes(field.key)) add(`CH ${id} · ${field.label}`, '—', show(after[field.key]));
    }
  }
  const previousGroups = decodeSettings(baseline);
  const nextGroups = decodeSettings(edited);
  nextGroups.forEach((group, index) => group.fields.forEach((field, fieldIndex) => {
    const prior = previousGroups[index].fields[fieldIndex];
    const label = value => field.options?.find(option => option.value === value)?.label ?? (typeof value === 'boolean' ? (value ? '开' : '关') : value);
    add(`${group.label} · ${field.label}`, label(prior.value), label(field.value));
  }));
  const originalContacts = new Map(decodeContacts(baseline).map(row => [row.id, row.name]));
  const newContacts = new Map(decodeContacts(edited).map(row => [row.id, row.name]));
  for (const id of new Set([...originalContacts.keys(), ...newContacts.keys()])) {
    add(`MDC1200 · ${id}`, originalContacts.get(id) ?? '—', newContacts.get(id) ?? '—');
  }
  return changes;
}

const recordMasks = [255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0x3f, 0, 255, 0];

function permittedConfigBits(address) {
  if (address < NAME_BASE) return recordMasks[address % 16];
  if (address < ATTR_BASE) return address % 16 < 15 ? 255 : 0;
  if (address < ATTR_BASE + 2 * CHANNEL_COUNT) return address % 2 ? 255 : 0x1f;
  if (address >= CONTACT_BASE && address < CONTACT_BASE + 0x1000) {
    const offset = address - CONTACT_BASE;
    if (offset < 16) return offset < 5 || offset === 6 || offset === 7 ? 255 : 0;
    return offset < 4016 && (offset - 16) % 10 < 8 ? 255 : 0;
  }
  return settingWriteMasks.get(address) ?? 0;
}

export function configurationPlan(baseline, edited) {
  if (baseline.length !== CONFIG_SIZE || edited.length !== CONFIG_SIZE) throw new Error('配置映像大小无效');
  for (let address = 0; address < CONFIG_SIZE; address++) {
    if ((baseline[address] ^ edited[address]) & ~permittedConfigBits(address)) {
      throw new Error(`写入范围包含保护字段：${hex(address)}`);
    }
  }
  return deltaChunks(baseline, edited);
}

export function deltaChunks(baseline, edited, offset = 0) {
  if (baseline.length !== edited.length) throw new Error('备份与写入的数据长度不同');
  const changes = [];
  for (let index = 0; index < edited.length;) {
    if (baseline[index] === edited[index]) {
      index++;
      continue;
    }
    const first = index;
    do { index++; } while (index < edited.length && index - first < CHUNK && (offset + index) % 4096 !== 0 && baseline[index] !== edited[index]);
    changes.push({ address: offset + first, data: edited.slice(first, index), before: baseline.slice(first, index) });
  }
  return changes;
}

export async function verifyAndWrite(radio, changes, onProgress) {
  for (const { address, data, before } of changes) {
    if (!equal(before, await radio.readChunk(address, data.length))) throw new Error(`设备数据已变化：${hex(address)}。请重试写入。`);
  }
  let completed = 0;
  for (const { address, data } of changes) {
    try {
      await radio.writeChunk(address, data);
      onProgress(++completed, changes.length);
    } catch (cause) {
      throw new Error(`写入中断。已校验 ${completed}/${changes.length} 块，${hex(address)} 状态未知。设备数据可能只写入了一部分，请检查连接后重试。`, { cause });
    }
  }
  for (const { address, data } of changes) {
    if (!equal(data, await radio.readChunk(address, data.length))) throw new Error(`写入后复核不一致：${hex(address)}。请重新读取设备。`);
  }
}
