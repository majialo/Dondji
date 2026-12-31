/* SPDX-License-Identifier: Apache-2.0
 * Serial framing and commands based on App/app/uart.c (2025 muzkr, 2023 Dual Tachyon)
 * and docs/js/flash.js (2026 BD1AHN), under the Apache License, Version 2.0.
 */

export const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
export const equal = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
export const hex = value => `0x${value.toString(16).toUpperCase().padStart(6, '0')}`;
export const ascii = bytes => new TextDecoder().decode(bytes.slice(0, bytes.indexOf(0) < 0 ? bytes.length : bytes.indexOf(0)));
const wireMask = Uint8Array.of(0x16, 0x6c, 0x14, 0xe6, 0x2e, 0x91, 0x0d, 0x40, 0x21, 0x35, 0xd5, 0x40, 0x13, 0x03, 0xe9, 0x80);
const command = { version: 0x0514, read: 0x051f, write: 0x0521, reboot: 0x05dd };
export const CHUNK = 120;

export function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc;
}

export function packet(id, data = new Uint8Array(), reply = false) {
  const length = 4 + data.length + (reply ? 0 : data.length % 2);
  const frame = new Uint8Array(length + 8);
  const dv = view(frame);
  dv.setUint16(0, 0xcdab, true);
  dv.setUint16(2, length, true);
  dv.setUint16(4, id, true);
  dv.setUint16(6, data.length, true);
  frame.set(data, 8);
  dv.setUint16(4 + length, reply ? 0xffff : crc16(frame.subarray(4, 4 + length)), true);
  dv.setUint16(6 + length, 0xbadc, true);
  for (let i = 0; i < length + 2; i++) frame[4 + i] ^= wireMask[i % 16];
  return frame;
}

export class Framer {
  constructor({ reply = true } = {}) {
    this.reply = reply;
    this.buffer = new Uint8Array();
  }

  push(chunk) {
    const bytes = new Uint8Array(this.buffer.length + chunk.length);
    bytes.set(this.buffer);
    bytes.set(chunk, this.buffer.length);
    const results = [];
    let pos = 0;
    while (pos + 1 < bytes.length) {
      if (bytes[pos] !== 0xab || bytes[pos + 1] !== 0xcd) {
        pos++;
        continue;
      }
      if (pos + 4 > bytes.length) break;
      const size = bytes[pos + 2] | (bytes[pos + 3] << 8);
      if (size < 4 || size > 272) {
        results.push({ error: '串口帧长度错误' });
        pos += 2;
        continue;
      }
      if (pos + size + 8 > bytes.length) break;
      const end = pos + size + 6;
      if (bytes[end] !== 0xdc || bytes[end + 1] !== 0xba) {
        results.push({ error: '串口帧结束标记错误' });
        pos += 2;
        continue;
      }
      const body = bytes.slice(pos + 4, end);
      pos = end + 2;
      for (let i = 0; i < body.length; i++) body[i] ^= wireMask[i % 16];
      const dv = view(body);
      const length = dv.getUint16(2, true);
      const received = dv.getUint16(size, true);
      if ((this.reply ? length !== size - 4 : length + length % 2 !== size - 4)) {
        results.push({ error: '串口消息长度错误' });
      } else if (received !== crc16(body.subarray(0, size)) && !(this.reply && received === 0xffff)) {
        results.push({ error: '串口 CRC 或回复校验标记错误' });
      } else {
        results.push({ id: dv.getUint16(0, true), data: body.slice(4, 4 + length), crc: received !== 0xffff });
      }
    }
    this.buffer = bytes.slice(pos);
    return results;
  }
}

export class SerialLink {
  constructor(port, onDisconnect, onWarning) {
    this.port = port;
    this.onDisconnect = onDisconnect;
    this.onWarning = onWarning;
    this.parser = new Framer();
  }

  async open() {
    await this.port.open({ baudRate: 38400, dataBits: 8, stopBits: 1, parity: 'none', flowControl: 'none' });
    try {
      this.reader = this.port.readable.getReader();
      this.writer = this.port.writable.getWriter();
      this.active = true;
      this.loop = this.receive();
    } catch (error) {
      this.reader?.releaseLock();
      await this.port.close().catch(() => {});
      throw error;
    }
  }

  async receive() {
    let message = '串口连接已中断';
    try {
      while (this.active) {
        const { value, done } = await this.reader.read();
        if (done) break;
        for (const frame of this.parser.push(value)) {
          if (frame.error) this.onWarning?.(frame.error);
          const pending = this.pending;
          if (pending && (frame.error || pending.id === frame.id)) {
            if (frame.error) pending.finish(new Error(frame.error));
            else pending.finish(null, frame.data);
          }
        }
      }
    } catch (error) {
      message = `串口连接中断：${error.message}`;
    } finally {
      if (this.active) {
        this.active = false;
        this.pending?.finish(new Error(message));
        this.onDisconnect?.(message);
      }
    }
  }

  wait(id, timeout = 2000) {
    if (!this.active || this.pending) throw new Error('串口未连接或正在处理其他命令');
    return new Promise((resolve, reject) => {
      const finish = (error, result) => {
        clearTimeout(timer);
        this.pending = null;
        if (error) reject(error);
        else resolve(result);
      };
      const timer = setTimeout(() => finish(new Error(`等待串口回复 ${hex(id)} 超时`)), timeout);
      this.pending = { id, finish };
    });
  }

  async send(id, data) {
    if (!this.active) throw new Error('串口未连接');
    await this.writer.write(packet(id, data));
  }

  async exchange(id, data, response, timeout) {
    const result = this.wait(response, timeout);
    const pending = this.pending;
    this.send(id, data).catch(error => {
      if (this.pending === pending) pending.finish(error);
    });
    return result;
  }

  close() {
    this.closing ??= this.finishClose();
    return this.closing;
  }

  async finishClose() {
    this.active = false;
    this.pending?.finish(new Error('串口已断开'));
    await this.reader?.cancel().catch(() => {});
    await this.loop;
    this.reader?.releaseLock();
    // Abort a pending write before returning the port to the chooser.
    await this.writer?.abort().catch(() => {});
    this.writer?.releaseLock();
    await this.port.close().catch(() => {});
  }
}

export class Radio {
  constructor(link) {
    this.link = link;
  }

  async identify() {
    const payload = new Uint8Array(4);
    this.timestamp = Date.now() >>> 0;
    view(payload).setUint32(0, this.timestamp, true);
    const data = await this.link.exchange(command.version, payload, 0x0515);
    const version = ascii(data.subarray(0, 16));
    if (data.length < 16 || !/^[\x20-\x7e]{1,16}$/.test(version)) throw new Error('无效的设备版本回复');
    return { version, customKey: data[16] !== 0, locked: data[17] !== 0, standardReply: data.length === 36 };
  }

  request(address, size, bytes) {
    if (!Number.isInteger(address) || !Number.isInteger(size) || address < 0 || size < 1 || size > CHUNK || address + size > 0x200000) {
      throw new Error(`SPI 范围无效：${hex(address)}，长度 ${size}`);
    }
    const data = new Uint8Array(12 + (bytes?.length ?? 0));
    const dv = view(data);
    dv.setUint32(0, address, true);
    dv.setUint16(4, size, true);
    dv.setUint32(8, this.timestamp, true);
    if (bytes) data.set(bytes, 12);
    return data;
  }

  async readChunk(address, size) {
    const data = await this.link.exchange(command.read, this.request(address, size), 0x0520);
    if (data.length !== size + 8 || view(data).getUint32(0, true) !== address || view(data).getUint16(4, true) !== size) {
      throw new Error(`SPI 读回地址或长度错误：${hex(address)}`);
    }
    return data.slice(8);
  }

  async read(address, size, progress = () => {}) {
    const bytes = new Uint8Array(size);
    for (let offset = 0; offset < size; offset += CHUNK) {
      const part = await this.readChunk(address + offset, Math.min(CHUNK, size - offset));
      bytes.set(part, offset);
      progress(offset + part.length);
    }
    return bytes;
  }

  async writeChunk(address, bytes) {
    const data = await this.link.exchange(command.write, this.request(address, bytes.length, bytes), 0x0522, 3500);
    if (data.length !== 8 || view(data).getUint32(0, true) !== address || view(data).getUint16(4, true) !== 0) {
      throw new Error(`SPI 写入确认错误：${hex(address)}`);
    }
    if (!equal(bytes, await this.readChunk(address, bytes.length))) {
      throw new Error(`SPI 读回不一致：${hex(address)}`);
    }
  }

  reboot() {
    return this.link.send(command.reboot);
  }
}
