/* SPDX-License-Identifier: Apache-2.0 */
import { view } from './protocol.mjs';

export const CHANNEL_COUNT = 1024;
export const LIST_COUNT = 24;
export const ALL_LISTS = 25;
export const NAME_BASE = 0x4000;
export const ATTR_BASE = 0x8000;
export const VFO_BASE = 0x9000;
export const options = (labels, values = labels.map((_, index) => index)) =>
  labels.map((label, index) => ({ label, value: values[index] }));
export const modulations = options(['FM', 'AM', 'USB', 'AUTO'], [0, 1, 2, 5]);
export const steps = options(['2.5', '5', '6.25', '10', '12.5', '25', '8.33', '0.01', '0.05', '0.1', '0.25', '0.5', '1', '1.25', '9', '15', '20', '30', '50', '100', '125', '200', '250', '500'].map(khz => `${khz} kHz`));
export const powers = options(['HmL', 'HmM', 'HmH', 'L', 'M', 'H'], [1, 2, 4, 5, 6, 7]);
const toneTypes = options(['关闭', 'CTCSS', 'DCS 正码', 'DCS 反码']);
const lists = options(['关闭', ...Array.from({ length: LIST_COUNT }, (_, i) => `${i + 1}`.padStart(2, '0')), '全部']);
const bandwidths = options(['宽带', '窄带']);
const companders = options(['关闭', '发射', '接收', '收发']);
export const channelFields = [
  { key: 'name', label: '名称', type: 'text' },
  { key: 'rx', label: '接收频率 (MHz)', type: 'text' },
  { key: 'tx', label: '发射频率 (MHz)', type: 'text' },
  { key: 'offset', label: '频差 (MHz)', type: 'text', readonly: true },
  { key: 'modulation', label: '调制', type: 'select', options: modulations },
  { key: 'bandwidth', label: '带宽', type: 'select', options: bandwidths },
  { key: 'step', label: '步进', type: 'select', options: steps },
  { key: 'power', label: '功率', type: 'select', options: powers },
  { key: 'rxToneType', label: '接收亚音类型', type: 'select', options: toneTypes },
  { key: 'rxTone', label: '接收亚音值', type: 'text' },
  { key: 'txToneType', label: '发射亚音类型', type: 'select', options: toneTypes },
  { key: 'txTone', label: '发射亚音值', type: 'text' },
  { key: 'locked', label: '繁忙锁定', type: 'checkbox' },
  { key: 'txLock', label: '发射锁定', type: 'checkbox', readonly: true },
  { key: 'reverse', label: '收发反转', type: 'checkbox' },
  { key: 'scanList', label: '扫描列表', type: 'select', options: lists },
  { key: 'scanExcluded', label: '扫描排除（会话）', type: 'checkbox', readonly: true },
  { key: 'compander', label: '压扩', type: 'select', options: companders },
];

// App/dcs.c. Codes are stored as array indices, not as frequency or octal digits.
const ctcss = [670,693,719,744,770,797,825,854,885,915,948,974,1000,1035,1072,1109,1148,1188,1230,1273,
  1318,1365,1413,1462,1514,1567,1598,1622,1655,1679,1713,1738,1773,1799,1835,1862,1899,1928,1966,1995,
  2035,2065,2107,2181,2257,2291,2336,2418,2503,2541].map(tone => (tone / 10).toFixed(1));
const dcs = [0x13,0x15,0x16,0x19,0x1a,0x1e,0x23,0x27,0x29,0x2b,0x2c,0x35,0x39,0x3a,0x3b,0x3c,
  0x4c,0x4d,0x4e,0x52,0x55,0x59,0x5a,0x5c,0x63,0x65,0x6a,0x6d,0x6e,0x72,0x75,0x7a,
  0x7c,0x85,0x8a,0x93,0x95,0x96,0xa3,0xa4,0xa5,0xa6,0xa9,0xaa,0xad,0xb1,0xb3,0xb5,
  0xb6,0xb9,0xbc,0xc6,0xc9,0xcd,0xd5,0xd9,0xda,0xe3,0xe6,0xe9,0xee,0xf4,0xf5,0xf9,
  0x109,0x10a,0x10b,0x113,0x119,0x11a,0x125,0x126,0x12a,0x12c,0x12d,0x132,0x134,0x135,0x136,0x143,
  0x146,0x14e,0x153,0x156,0x15a,0x166,0x175,0x186,0x18a,0x194,0x197,0x199,0x19a,0x1ac,0x1b2,0x1b4,
  0x1c3,0x1ca,0x1d3,0x1d9,0x1da,0x1dc,0x1e3,0x1ec].map(code => code.toString(8).padStart(3, '0'));
const tones = [[''], ctcss, dcs, dcs];
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');
const bandStarts = [1800000, 10800000, 13700000, 17400000, 35000000, 40000000, 47000000];
const validFrequency = hz10 => hz10 >= bandStarts[0] && hz10 <= 130000000 && (hz10 < 63000000 || hz10 >= 76000000);
const displayMHz = value => (value / 100000).toFixed(5);

export function parseMHz(text, signed = false) {
  const input = String(text).trim();
  if (!(signed ? /^[+-]?\d{1,4}(\.\d{1,5})?$/ : /^\d{1,4}(\.\d{1,5})?$/).test(input)) {
    throw new Error('频率须为 MHz，最多 5 位小数（10 Hz 精度）');
  }
  const [whole, decimal = ''] = input.replace(/^[+-]/, '').split('.');
  return (input.startsWith('-') ? -1 : 1) * (Number(whole) * 100000 + Number(decimal.padEnd(5, '0')));
}

export function encodeName(name) {
  if (typeof name !== 'string' || !/^[\x20-\x7e\u4000-\uffff]*$/u.test(name) || /[\ud800-\udfff]/u.test(name)) {
    throw new Error('信道名称仅支持可打印 ASCII 与固件三字节 UTF-8 字符');
  }
  const bytes = encoder.encode(name);
  if (bytes.length > 15) throw new Error('信道名称最多 15 个 UTF-8 字节');
  return bytes;
}

export function decodeName(bytes) {
  const end = bytes.findIndex(byte => byte === 0 || byte === 0xff);
  return decoder.decode(bytes.subarray(0, end < 0 ? 15 : end));
}

function readRecord(bytes, attribute, name = '') {
  const dv = view(bytes);
  const frequency = dv.getUint32(0, true);
  const used = (attribute & 7) < 7 && frequency !== 0xffffffff;
  const shift = bytes[11] & 15;
  const storedOffset = dv.getUint32(4, true);
  const offset = (shift === 1 ? 1 : shift === 2 ? -1 : 0) * (storedOffset < 100000000 ? storedOffset : 1000000);
  const rxType = (bytes[10] & 15) < 4 ? bytes[10] & 15 : 0;
  const txType = (bytes[10] >> 4) < 4 ? bytes[10] >> 4 : 0;
  const flags = bytes[12] === 255 ? 0x44 : bytes[12];
  const mod = bytes[11] >> 4;
  return {
    name: used ? name : '', rx: used ? displayMHz(frequency) : '', tx: used ? displayMHz(frequency + offset) : '',
    offset: used ? displayMHz(offset) : '', modulation: modulations.some(x => x.value === mod) ? mod : 0,
    bandwidth: (flags >> 1) & 1, step: bytes[14] < steps.length ? bytes[14] : 4,
    power: [1, 1, 2, 2, 4, 5, 6, 7][(flags >> 2) & 7],
    rxToneType: rxType, rxTone: tones[rxType][bytes[8]] ?? tones[rxType][0],
    txToneType: txType, txTone: tones[txType][bytes[9]] ?? tones[txType][0],
    locked: Boolean(flags & 32), txLock: Boolean(flags & 64), reverse: Boolean(flags & 1),
    scanList: used && (attribute >> 8) <= ALL_LISTS ? attribute >> 8 : 0,
    scanExcluded: used && Boolean(attribute & 128), compander: used ? (attribute >> 3) & 3 : 0,
  };
}

function locations(id) {
  if (!Number.isInteger(id) || id < 1 || id > CHANNEL_COUNT) throw new Error(`信道编号超出范围：${id}`);
  return [(id - 1) * 16, ATTR_BASE + (id - 1) * 2];
}

export function decodeChannel(image, id) {
  const [address, attr] = locations(id);
  const name = decodeName(image.subarray(NAME_BASE + address, NAME_BASE + address + 15));
  return { id, ...readRecord(image.subarray(address, address + 16), view(image).getUint16(attr, true), name) };
}

function normalize(field, input) {
  if (field.type === 'checkbox') {
    if (input === true || input === 'true' || input === '1') return true;
    if (input === false || input === 'false' || input === '0') return false;
    throw new Error(`${field.label}须为开或关`);
  }
  if (field.type === 'select') {
    const option = field.options.find(option => String(option.value) === String(input));
    if (!option) throw new Error(`${field.label}的选项无效`);
    return option.value;
  }
  if (typeof input !== 'string' && typeof input !== 'number') throw new Error(`${field.label}格式错误`);
  return String(input);
}

function setBits(bytes, offset, mask, value) {
  bytes[offset] = (bytes[offset] & ~mask) | (value & mask);
}

export function editChannel(image, id, patch) {
  const [address, attr] = locations(id);
  const before = decodeChannel(image, id);
  const record = image.slice(address, address + 16);
  const attributes = image.slice(attr, attr + 2);
  const next = {};
  const newChannel = !before.rx;
  for (const [key, value] of Object.entries(patch)) {
    const field = channelFields.find(field => field.key === key);
    if (!field || (field.readonly && key !== 'offset')) throw new Error(`不可修改信道字段：${key}`);
    const normalized = normalize(field, value);
    if (normalized !== before[key] || newChannel || key === 'tx' || key === 'offset') next[key] = normalized;
  }
  if (!Object.keys(next).length) return;
  if (!before.rx && !next.rx) throw new Error('空信道须先填写接收频率');
  if (newChannel) {
    setBits(record, 11, 0xff, 0);
    setBits(record, 12, 0x3f, 0x04);
    setBits(record, 10, 0xff, 0);
    record[8] = record[9] = 0;
    record[14] = 4;
    setBits(attributes, 0, 0x18, 0);
    attributes[1] = 0;
  }
  if (next.rx !== undefined || next.tx !== undefined || next.offset !== undefined) {
    const rx = parseMHz(next.rx ?? before.rx);
    if (!validFrequency(rx)) throw new Error('接收频率超出 Fusion 接收范围（18–<630 或 760–1300 MHz）');
    // Legacy imports alone may supply a signed offset. Otherwise RX and TX are independent endpoints.
    const offset = next.offset ? parseMHz(next.offset, true) : 0;
    const tx = next.tx ? parseMHz(next.tx) : next.offset ? rx + offset : before.tx ? parseMHz(before.tx) : rx;
    if (next.tx && next.offset && tx - rx !== offset) throw new Error('发射频率与频差不一致');
    if (!validFrequency(tx) || Math.abs(tx - rx) >= 100000000) throw new Error('发射频率或频差超出存储范围');
    const dv = view(record);
    dv.setUint32(0, rx, true);
    dv.setUint32(4, Math.abs(tx - rx), true);
    setBits(record, 11, 15, tx === rx ? 0 : tx > rx ? 1 : 2);
    if (next.rx !== undefined) setBits(attributes, 0, 7, bandStarts.findLastIndex(start => rx >= start));
  }
  const changeFlags = ['power', 'bandwidth', 'locked', 'reverse'].some(key => key in next);
  if (changeFlags && record[12] === 255) record[12] = 0xc4;
  for (const [key, target, offset, mask, shift] of [
    ['modulation', record, 11, 240, 4], ['bandwidth', record, 12, 2, 1], ['power', record, 12, 28, 2],
    ['locked', record, 12, 32, 5], ['reverse', record, 12, 1, 0], ['step', record, 14, 255, 0],
    ['scanList', attributes, 1, 255, 0], ['compander', attributes, 0, 24, 3],
  ]) {
    if (key in next) setBits(target, offset, mask, next[key] << shift);
  }
  if (changeFlags && record[12] === 255) throw new Error('当前保留位及发射锁与所选功率、带宽、反转和繁忙锁构成固件的空值标记');
  for (const [side, shift] of [['rx', 0], ['tx', 4]]) {
    const typeKey = `${side}ToneType`;
    const valueKey = `${side}Tone`;
    if (!(typeKey in next) && !(valueKey in next)) continue;
    const type = next[typeKey] ?? before[typeKey];
    let tone = String(next[valueKey] ?? (typeKey in next ? '' : before[valueKey])).trim();
    if (type && !tone && typeKey in next && !(valueKey in next)) tone = tones[type][0];
    if (type === 1 && tone && /^\d{2,3}(\.\d)?$/.test(tone)) tone = Number(tone).toFixed(1);
    if (type >= 2 && tone && /^[0-7]{1,3}$/.test(tone)) tone = tone.padStart(3, '0');
    const index = type === 0 ? 0 : tones[type].indexOf(tone);
    if (index < 0) throw new Error(`${side === 'rx' ? '接收' : '发射'}亚音值无效`);
    record[8 + shift / 4] = index;
    setBits(record, 10, 15 << shift, type << shift);
  }
  if (next.name !== undefined || newChannel) {
    const bytes = encodeName(next.name ?? '');
    // Byte 15 is beyond the 15-byte name field. Preserve it on edits.
    image.fill(0, NAME_BASE + address, NAME_BASE + address + 15);
    image.set(bytes, NAME_BASE + address);
  }
  image.set(record, address);
  image.set(attributes, attr);
}

export function clearChannel(image, id) {
  const [, attr] = locations(id);
  // The firmware uses band 7 for an empty entry. Keep the rest for recovery.
  if (decodeChannel(image, id).rx) image[attr] |= 7;
}

export function decodeVfo(image, slot) {
  const address = VFO_BASE + slot * 16;
  return readRecord(image.subarray(address, address + 16), Math.floor(slot / 2));
}
