/* SPDX-License-Identifier: Apache-2.0 */
import { equal, view } from './protocol.mjs';
export { knownFirmware } from './releases.mjs';

export const FONT_ADDRESS = 0x024000;
export const LOGO_ADDRESS = 0x1ff000;
export const LOGO_LENGTH = 1032;
const logoHeader = Uint8Array.of(0x44, 0x4f, 0x4e, 0x44, 0x4a, 0x49, 1, 0);
const fontSize = 205367;
const fontIndex = 162384;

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
