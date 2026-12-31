/* SPDX-License-Identifier: Apache-2.0
 * Bootloader command sequence based on docs/js/flash.js (2026 BD1AHN).
 */
import { ascii, equal, hex, view } from './protocol.mjs';
import { fusionIdentity, sha256 } from './config.mjs';

export const FONT_ADDRESS = 0x024000;
export const LOGO_ADDRESS = 0x1ff000;
export const LOGO_LENGTH = 1032;
export const FIRMWARE_SHA256 = '5b2abcf21d3993c741534e80d1745d5b2b0c1232480ca78762a4e24376426eb6';
export const DEV05_SHA256 = 'da516622c0a1f34f4cf2b6304aa94463c5ca03927ea8efc88b09dc9cedc52aca';
const logoHeader = Uint8Array.of(0x44, 0x4f, 0x4e, 0x44, 0x4a, 0x49, 1, 0);
const fontSize = 205367;
const fontIndex = 162384;

// Configuration only. Both reference builds have the same bytes outside three
// six-byte version strings and the eleven-byte __DATE__ literal. Never use this
// comparison for programming: knownFirmware requires a digest of the entire file.
export async function verifyConfigurationBuild(file, version) {
  if (!fusionIdentity(version) || file?.size !== 113720) throw new Error('无法确认配置布局：固件长度或标识不匹配');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const marker = new TextEncoder().encode(version.slice(6));
  for (const start of [102476,106956,113110]) {
    if (!equal(bytes.subarray(start,start+6),marker)) throw new Error('所选固件与串口版本不一致');
  }
  const date = ascii(bytes.subarray(107988,107999));
  if (!/^[A-Z][a-z]{2} [ 0-3][0-9] [0-9]{4}$/.test(date)) throw new Error('固件构建日期格式错误');
  const body = new Blob([bytes.subarray(0,102476),bytes.subarray(102482,106956),
    bytes.subarray(106962,107988),bytes.subarray(107999,113110),bytes.subarray(113116)]);
  if (await sha256(await body.arrayBuffer()) !== '696ad9ac7a9e8ae47d73776e18a392bdbd11f47e04015f5b01bc2d404bb0a967') {
    throw new Error('固件程序或数据与已验证布局基线不同，无法确认兼容性');
  }
}

export async function knownFirmware(file, model) {
  if (!['UV-K1', 'UV-K5(8) V3', 'UV-K6 V3'].includes(model)) throw new Error('请先核对并选择兼容机型');
  if (file?.size !== 113720) throw new Error('固件长度与 Fusion Dev0.4 / Dev0.5 交付文件不符');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (![FIRMWARE_SHA256, DEV05_SHA256].includes(await sha256(bytes))) throw new Error('固件 SHA-256 与 Fusion Dev0.4 / Dev0.5 交付校验值不符');
  return bytes;
}

export async function programFirmware(link, image, progress, onInfo) {
  let id, version;
  for (let count = 0; count < 5; count++) {
    const data = await link.wait(0x0518, 2400);
    const reported = ascii(data.subarray(16, 32));
    if (data.length < 32 || !/^\d\.\d{1,2}$/.test(reported) || data.subarray(0, 16).every(byte => byte === 0) ||
        (id && (!equal(id, data.subarray(0, 16)) || version !== reported))) throw new Error('Bootloader 识别失败');
    id = data.slice(0, 16);
    version = reported;
  }
  onInfo(version);
  const hand = new Uint8Array(4);
  hand.set(new TextEncoder().encode(version));
  for (let i = 0; i < 3; i++) {
    const data = await link.wait(0x0518, 2400);
    if (!equal(id, data.subarray(0, 16)) || ascii(data.subarray(16, 32)) !== version) throw new Error('Bootloader 通知来源变化');
    await link.send(0x0530, hand);
  }
  const pages = Math.ceil(image.length / 256);
  const timestamp = Date.now() >>> 0;
  for (let page = 0; page < pages; page++) {
    const data = new Uint8Array(268);
    const dv = view(data);
    dv.setUint32(0, timestamp, true);
    dv.setUint16(4, page, true);
    dv.setUint16(6, pages, true);
    data.set(image.subarray(page * 256, (page + 1) * 256), 12);
    try {
      const result = await link.exchange(0x0519, data, 0x051a, 3500);
      if (result.length !== 8 || view(result).getUint32(0, true) !== timestamp || view(result).getUint16(4, true) !== page || view(result).getUint16(6, true) !== 0) {
        throw new Error(`Bootloader 未确认页 ${hex(page)}`);
      }
    } catch (cause) {
      throw new Error(`固件传输在第 ${page + 1}/${pages} 页中断。请保持设备在 Bootloader 模式，重新核对后完整刷写。`, { cause });
    }
    progress(page + 1, pages);
  }
}

export async function loadFont(file) {
  if (file?.size !== fontSize) throw new Error('字库大小不匹配，需为 Fusion 字库 v2');
  const data = new Uint8Array(await file.arrayBuffer());
  const dv = view(data);
  if (data[fontSize - 1] !== 2 || data.slice(0, 4).every(x => x === 0xff)) throw new Error('字库版本或点阵无效');
  let previous = 0;
  const indices = new Set();
  const codePoints = new Set();
  for (let item = 0; item < 6766; item++) {
    const address = fontIndex + 4 * item;
    const index = dv.getUint16(address, true);
    const codePoint = dv.getUint16(address + 2, true);
    if (codePoint <= previous || index >= 6766 || indices.has(index)) throw new Error('字库索引无效');
    previous = codePoint;
    indices.add(index);
    codePoints.add(codePoint);
  }
  // Pinyin records contain a syllable, an 8-bit count, and big-endian Unicode values.
  let pos = 189448;
  for (let i = 0; i < 402; i++) {
    const length = data[pos++];
    if (!length || length > 6 || pos + length + 1 > fontSize - 1) throw new Error('字库拼音索引无效');
    pos += length;
    const count = data[pos++];
    for (let n = 0; n < count; n++, pos += 2) {
      if (pos + 2 > fontSize - 1 || !codePoints.has(dv.getUint16(pos))) throw new Error('字库拼音字符索引无效');
    }
    if (pos > fontSize - 1) throw new Error('字库拼音索引无效');
  }
  if (pos !== fontSize - 1) throw new Error('字库拼音索引长度不符');
  return data;
}

export function logoFromPixels(pixels, threshold = 128, invert = false) {
  if (pixels.length !== 128 * 64 * 4) throw new Error('开机画面须为 128×64 像素');
  const bytes = new Uint8Array(LOGO_LENGTH);
  bytes.set(logoHeader);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
    const i = 4 * (y * 128 + x);
    const dark = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2] < threshold;
    if (dark !== invert) bytes[8 + (y >> 3) * 128 + x] |= 1 << (y & 7);
  }
  return bytes;
}

export function validLogo(bytes) {
  return bytes.length === LOGO_LENGTH && equal(bytes.subarray(0, 4), logoHeader.subarray(0, 4));
}

function canvas128() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  return canvas;
}

export async function imageToLogo(file) {
  if (!file || file.size > 10 * 1024 * 1024 || !/^image\/(png|jpeg|bmp|x-ms-bmp)$/.test(file.type)) throw new Error('请选择 10 MiB 以内的 PNG、JPEG 或 BMP 图片');
  const bitmap = await createImageBitmap(file);
  try {
    const ctx = canvas128().getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 128, 64);
    const scale = Math.min(128 / bitmap.width, 64 / bitmap.height);
    const width = bitmap.width * scale, height = bitmap.height * scale;
    ctx.drawImage(bitmap, (128 - width) / 2, (64 - height) / 2, width, height);
    return logoFromPixels(ctx.getImageData(0, 0, 128, 64).data);
  } finally { bitmap.close(); }
}

export function logoPreview(bytes) {
  if (!validLogo(bytes)) throw new Error('设备中没有可读取的开机画面');
  const canvas = canvas128();
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e3ebd9';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#202b23';
  for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
    if (bytes[8 + (y >> 3) * 128 + x] & (1 << (y & 7))) ctx.fillRect(x, y, 1, 1);
  }
  return { url: canvas.toDataURL('image/png') };
}
