/* SPDX-License-Identifier: Apache-2.0 */
import { decodeVfo, modulations, options, steps, VFO_BASE } from './channels.mjs';
import { view } from './protocol.mjs';

export const SETTINGS_BASE = 0xa000;
const num = (key, label, offset, min, max, fallback, extra = {}) =>
  ({ key, label, address: SETTINGS_BASE + offset, min, max, fallback, type: 'number', mask: 255, shift: 0, ...extra });
const select = (key, label, offset, choices, fallback, extra) =>
  ({ ...num(key, label, offset, 0, 255, fallback, extra), type: 'select', options: choices });
const check = (key, label, offset, mask, fallback = false, wholeByte = false, extra = {}) =>
  ({ ...num(key, label, offset, 0, 1, fallback, extra), type: 'checkbox', mask, shift: Math.log2(mask), wholeByte });
const u16 = { size: 2, mask: 65535 };
const onAorB = options(['关闭', 'A', 'B']);
const ms = (max, label) => options(Array.from({ length: max + 1 }, (_, index) => label(index)));
const sideChoices = options(['无', '照明灯', '功率', '监听', '扫描', '收音机', '1750 Hz', '键盘锁', 'A/B 切换', 'VFO/信道', '调制方式', '接收模式', '仅主频', '第二 PTT', '宽窄带', '背光', '静音', '接收音频'],
  [0, 1, 2, 3, 4, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20]);
const scanResume = ms(104, i => i === 0 ? '停止扫描' : i <= 80 ? `载波 · ${i / 4} 秒` : `超时 · ${(i - 80) * 5} 秒`);
const channelOptions = options(['关闭 / 未设置', ...Array.from({ length: 1024 }, (_, i) => `CH ${String(i + 1).padStart(4, '0')}`)], [65535, ...Array.from({ length: 1024 }, (_, i) => i)]);
const ro = { readonly: true };
const groups = [
  ['接收与工作路', [
    num('squelch', '静噪等级', 1, 0, 9, 1),
    select('dualWatch', '双守基准路', 12, onAorB, 1),
    select('crossBand', '交叉收发基准路', 10, onAorB, 0),
    select('mainVfo', '主频路', 0xc3, options(['A', 'B']), 0),
    select('narrower', '窄带滤波器', 14, options(['窄带', '超窄带']), 0, { mask: 2, shift: 1 }),
    num('timeout', '发射超时固件档位', 2, 5, 179, 11, ro),
  ]],
  ['显示及电源', [
    select('channelDisplay', '信道显示方式', 9, options(['频率', '信道号', '名称', '名称与频率']), 3),
    select('batterySave', '省电比率', 11, options(['关闭', '1:1', '1:2', '1:3', '1:4', '1:5']), 4),
    select('batteryDisplay', '电池显示', 0x157, options(['图标', '电压', '百分比']), 2, { mask: 12, shift: 2 }),
    select('batteryType', '电池类型（设备参数）', 0xc4, options(['1600 mAh K5', '2200 mAh K5', '3500 mAh K5', '1400 mAh K1', '2500 mAh K1']), 0, ro),
    num('backlightMax', '背光最大亮度', 8, 1, 10, 10, { mask: 15 }),
    num('backlightMin', '背光最低亮度', 8, 0, 9, 0, { mask: 240, shift: 4, decode: (value, image) => value < Math.min(image[0xa008] & 15, 10) ? value : 0 }),
    select('backlightTime', '背光时长', 13, ms(61, i => i === 0 ? '关闭' : i === 61 ? '常亮' : `${i * 5} 秒`), 12),
    select('backlightActivity', '收发激活背光', 0x157, options(['关闭', '发射', '接收', '收发']), 0, { mask: 192, shift: 6 }),
    num('contrast', 'LCD 对比度', 0x15d, 1, 15, 10, { mask: 15 }),
    check('rxTxTimer', '收发计时显示', 0x15c, 1),
    num('powerOff', '自动关机（分钟，0 为关闭）', 0x15c, 0, 120, 60, { mask: 254, shift: 1 }),
    select('spectrum', '频谱模式', 0x14b, options(['简易', '专家']), 0, { mask: 1 }),
  ]],
  ['声音', [
    check('beep', '按键音', 0xa8, 1),
    check('bootSound', '开机音效', 0x174, 1, true),
    num('mic', '麦克风增益档位', 7, 0, 8, 4),
    select('micBar', '麦克风音量显示', 0x157, options(['关闭', '弹出']), 0, { mask: 48, shift: 4, decode: value => Number(value !== 0) }),
    select('audioFm', 'FM 接收音频', 0, options(['FLAT', 'CLEAN', 'MID', 'BOOST', 'MAX']), 0, { mask: 15 }),
    select('audioAm', 'AM 接收音频', 0, options(['SHARP', 'STOCK', 'OPEN']), 0, { mask: 240, shift: 4 }),
    check('tailTone', '消尾音', 14, 1),
    num('repeaterTail', '中继消尾音档位', 0xc2, 0, 10, 0),
  ]],
  ['按键', [
    check('keyLock', '当前键盘锁', 4, 1, false, true, ro),
    check('lockPtt', '键盘锁同时锁定 PTT', 0x15d, 32, false, false, ro),
    select('autoLock', '自动键盘锁', 0xae, ms(40, i => i ? `${i * 15} 秒` : '关闭'), 0),
    select('side1Short', '上侧键短按', 0xa9, sideChoices, 3),
    select('side1Long', '上侧键长按', 0xaa, sideChoices, 0),
    select('side2Short', '下侧键短按', 0xab, sideChoices, 4),
    select('side2Long', '下侧键长按', 0xac, sideChoices, 0),
    select('menuLong', '菜单键长按', 0xa8, sideChoices.filter(x => x.value !== 16), 0, { mask: 254, shift: 1 }),
  ]],
  ['扫描及呼叫', [
    select('defaultList', '当前扫描列表', 0x130, options([...Array.from({length: 24}, (_, i) => `列表 ${i + 1}`), '全部'], Array.from({length: 25}, (_, i) => i + 1)), 1, { mask: 127 }),
    check('priority', '优先扫描', 0x130, 128),
    select('priorityOne', '优先信道 1', 0x131, channelOptions, 65535, u16),
    select('priorityTwo', '优先信道 2', 0x133, channelOptions, 65535, u16),
    select('callChannel', '一键呼叫信道', 0x135, channelOptions, 65535, u16),
    select('scanResume', '扫描恢复档位', 0xad, scanResume, 14),
  ]],
  ['信令', [
    check('dtmfLive', 'DTMF 实时解码', 0x157, 2),
    check('mdcRx', 'MDC1200 接收 ID', 0x8e, 1, false, true),
    { ...num('mdcId', 'MDC1200 发射 ID（四位十六进制）', 0x172, 0, 65534, 0, u16), type: 'text', hexId: true, bigEndian: true },
    select('roger', '发射结束音', 0xc1, options(['关闭', 'Roger', 'MDC', '自定义 1', '自定义 2', '自定义 3'], [0, 1, 2, 4, 5, 6]), 0),
  ]],
  ['FM 收音机', [
    num('fmTuned', '当前频率（0.1 MHz）', 0x20, 760, 1080, 760, u16),
    num('fmSelected', '记忆位置（0–47）', 0x22, 0, 47, 0),
    check('fmMemory', '收音机记忆模式', 0x23, 1),
    ...Array.from({ length: 48 }, (_, index) => num(`fmPreset${index}`, `广播预设 ${index + 1}（0.1 MHz，0 清除）`, 0x28 + 2 * index, 0, 1080, 0,
      { ...u16, decode: value => value === 65535 ? 0 : value, encode: value => value === 0 ? 65535 : value, valid: value => value === 0 || value >= 760 })),
  ]],
];
for (let band = 0; band < 7; band++) {
  const bandLabel = ['18–108', '108–137', '137–174', '174–350', '350–400', '400–470', '470–1300'][band];
  const fields = [];
  for (let side = 0; side < 2; side++) {
    const slot = 2 * band + side;
    const address = VFO_BASE + slot * 16;
    const prefix = side ? 'B 路' : 'A 路';
    fields.push({ ...select(`vfoStep${slot}`, `${prefix}步进`, 0, steps, 4), address: address + 14, vfo: slot });
    fields.push({ ...select(`vfoMode${slot}`, `${prefix}调制`, 0, modulations, 0, { mask: 240, shift: 4 }), address: address + 11, vfo: slot });
  }
  groups.push([`VFO ${bandLabel} MHz`, fields]);
}
const descriptors = groups.flatMap(([, fields]) => fields);

function rawValue(image, field) {
  if (field.size === 2) return view(image).getUint16(field.address, !field.bigEndian);
  return image[field.address];
}

function getSetting(image, field) {
  const raw = rawValue(image, field);
  const value = (raw & field.mask) >>> field.shift;
  if (field.type === 'checkbox') return field.wholeByte ? raw === 1 : Boolean(value);
  const decoded = field.decode ? field.decode(value, image) : value;
  if (field.type === 'select') return field.options.some(option => option.value === decoded) ? decoded : field.fallback;
  const result = decoded >= field.min && decoded <= field.max && (!field.valid || field.valid(decoded)) ? decoded : field.fallback;
  return field.hexId ? result.toString(16).toUpperCase().padStart(4, '0') : result;
}

export function decodeSettings(image) {
  return groups.map(([label, fields]) => ({ label, fields: fields.map(field => ({
    key: field.key, label: field.label, type: field.type, options: field.options, min: field.min, max: field.max,
    readonly: field.readonly || (field.vfo !== undefined && !decodeVfo(image, field.vfo).rx), value: getSetting(image, field),
  })) }));
}

function writeSetting(image, field, value) {
  if (field.size === 2) view(image).setUint16(field.address, value, !field.bigEndian);
  else if (field.wholeByte) image[field.address] = value;
  else image[field.address] = (image[field.address] & ~field.mask) | ((value << field.shift) & field.mask);
}

export function editSetting(image, key, input) {
  const field = descriptors.find(field => field.key === key);
  if (!field || field.readonly || (field.vfo !== undefined && !decodeVfo(image, field.vfo).rx)) throw new Error(`不可修改设置：${key}`);
  let value;
  if (field.type === 'checkbox') {
    if (typeof input !== 'boolean') throw new Error('开关值无效');
    value = Number(input);
  } else if (field.hexId) {
    if (!/^[0-9A-Fa-f]{4}$/.test(input)) throw new Error('请输入四位十六进制 ID（0000 为关闭）');
    value = Number.parseInt(input, 16);
  } else {
    value = /^\d+$/.test(String(input)) ? Number(input) : NaN;
  }
  if (!Number.isInteger(value) || value < field.min || value > field.max || (field.valid && !field.valid(value)) ||
      (field.type === 'select' && !field.options.some(option => option.value === value))) throw new Error(`${field.label}的值超出范围`);
  // Firmware requires min < max and pairs dual PTT side-key actions.
  if ((key === 'backlightMin' && value >= (image[0xa008] & 15)) || (key === 'backlightMax' && value <= (image[0xa008] >> 4) && (image[0xa008] >> 4) < 10)) {
    throw new Error('最低背光亮度必须低于最大亮度');
  }
  writeSetting(image, field, field.encode ? field.encode(value) : value);
  if (key === 'defaultList') image[0xa00f] = (image[0xa00f] & 7) | (value << 3);
  if (/^side[12]/.test(key)) {
    const short = key[4] === '1' ? 0xa0a9 : 0xa0ab;
    const paired = field.address === short ? short + 1 : short;
    if (value === 16) {
      image[short] = image[short + 1] = 16;
      const other = short === 0xa0a9 ? 0xa0ab : 0xa0a9;
      for (let address = other; address < other + 2; address++) if (image[address] === 16) image[address] = 0;
    } else if (image[paired] === 16) image[paired] = value;
  }
}

export function restoreSettings(target, source, preserveIdentity = false) {
  const low = descriptors.find(field => field.key === 'backlightMin');
  const high = descriptors.find(field => field.key === 'backlightMax');
  const lowValue = getSetting(source, low);
  const highValue = getSetting(source, high);
  if (lowValue !== getSetting(target, low) || highValue !== getSetting(target, high)) {
    // Lower the minimum first so either direction of a valid brightness change can be restored.
    writeSetting(target, low, lowValue);
    writeSetting(target, high, highValue);
  }
  for (const field of descriptors) {
    if (field === low || field === high || field.readonly || (preserveIdentity && field.key === 'mdcId')) continue;
    if (field.vfo !== undefined && (!decodeVfo(target, field.vfo).rx || !decodeVfo(source, field.vfo).rx)) continue;
    const value = getSetting(source, field);
    if (value === getSetting(target, field)) continue;
    // Restore only user-editable values, never unused bits or raw invalid enums.
    editSetting(target, field.key, value);
  }
}

export const settingWriteMasks = new Map([[0xa00f, 0xf8]]);
for (const field of descriptors) {
  if (field.readonly) continue;
  const mask = field.wholeByte ? 255 : field.mask & 255;
  settingWriteMasks.set(field.address, (settingWriteMasks.get(field.address) ?? 0) | mask);
  if (field.size === 2) settingWriteMasks.set(field.address + 1, 255);
}
