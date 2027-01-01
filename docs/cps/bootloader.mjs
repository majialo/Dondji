/*
 * Dondji Firmware
 *
 * Copyright (c) 2026 BD1AHN
 *
 * Licensed under the Apache License, Version 2.0
 *
 * Project:
 *     叮咚鸡 (Dondji)
 *
 * Maintainer:
 *     BD1AHN
 *
 * Official Website:
 *     https://ethanyan6.github.io/Dondji/
 *
 * The Dondji name, logo, and official project identity
 * are protected separately from the source code license.
 */


// SPDX-License-Identifier: Apache-2.0
// Adapted for Fusion CPS from majialo/Dondji dev 30393dec, docs/js/flash.js.
// Per-operation streams, bounded waits, framing recovery and diagnostic logging.
import { capacity } from './releases.mjs';

const BAUDRATE = 38400;
const MSG_NOTIFY_DEV_INFO  = 0x0518;
const MSG_PROG_FW          = 0x0519;
const MSG_PROG_FW_RESP     = 0x051A;
const MSG_NOTIFY_BL_VER    = 0x0530;
const OBFUS_TBL = new Uint8Array([
  0x16, 0x6c, 0x14, 0xe6, 0x2e, 0x91, 0x0d, 0x40,
  0x21, 0x35, 0xd5, 0x40, 0x13, 0x03, 0xe9, 0x80
]);

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ========== PROTOCOL ==========
function createMessage(msgType, dataLen) {
  const msg = new Uint8Array(4 + dataLen);
  new DataView(msg.buffer).setUint16(0, msgType, true);
  new DataView(msg.buffer).setUint16(2, dataLen, true);
  return msg;
}

function makePacket(msg) {
  let msgLen = msg.length;
  if (msgLen % 2) msgLen++;
  const buf = new Uint8Array(8 + msgLen);
  const v = new DataView(buf.buffer);
  v.setUint16(0, 0xCDAB, true);
  v.setUint16(2, msgLen, true);
  for (let i = 0; i < msg.length; i++) buf[4 + i] = msg[i];
  v.setUint16(4 + msgLen, calcCRC(buf, 4, msgLen), true);
  v.setUint16(6 + msgLen, 0xBADC, true);
  obfuscate(buf, 4, 2 + msgLen);
  return buf;
}

function obfuscate(buf, off, size) {
  for (let i = 0; i < size; i++) buf[off+i] ^= OBFUS_TBL[i % 16];
}

function calcCRC(buf, off, size) {
  let CRC = 0;
  for (let i = 0; i < size; i++) {
    CRC ^= (buf[off+i] & 0xff) << 8;
    for (let j = 0; j < 8; j++)
      CRC = (CRC & 0x8000) ? ((CRC << 1) ^ 0x1021) & 0xffff : (CRC << 1) & 0xffff;
  }
  return CRC;
}

function hex(arr) { return Array.from(arr).map(b => b.toString(16).padStart(2,'0')).join(' '); }

const word = n => '0x' + n.toString(16).padStart(4,'0').toUpperCase();

// Only for the boot port. The device trailer is opaque (tools/serialtool/msg.py).
export function fetchMessage(buf, report = () => {}) {
  while (buf.length >= 2) {
    let pb = -1;
    for (let i = 0; i < buf.length - 1; i++) {
      if (buf[i] === 0xab && buf[i+1] === 0xcd) { pb = i; break; }
    }
    if (pb === -1) {
      report('无帧头 ' + hex(buf.slice(0,12)));
      buf.splice(0,buf.length - Number(buf.at(-1) === 0xab));
      return null;
    }
    if (pb) buf.splice(0,pb);
    if (buf.length < 4) return null;
    const msgLen = (buf[3] << 8) | buf[2];
    const pe = 6 + msgLen;
    if (msgLen < 4 || msgLen > 272 || (buf.length >= pe+2 && (buf[pe] !== 0xdc || buf[pe+1] !== 0xba))) {
      report('帧长度或帧尾异常 长度=' + msgLen + ' 原始=' + hex(buf.slice(0,12)));
      buf.splice(0,2);
      continue;
    }
    if (buf.length < pe+2) return null;
    const msgBuf = new Uint8Array(buf.slice(4,pe));
    obfuscate(msgBuf, 0, msgLen + 2);
    const v = new DataView(msgBuf.buffer);
    const msgType = v.getUint16(0,true);
    const data = msgBuf.slice(4,msgLen); // never count trailer bytes as payload
    const detail = '实际=' + word(msgType) + ' 帧长=' + (pe+2) + ' 内长=' + v.getUint16(2,true)
      + ' 校验字段=' + word(v.getUint16(msgLen,true)) + ' 数据='
      + hex(msgType === MSG_NOTIFY_DEV_INFO ? data.slice(16,24) : data.slice(0,8));
    buf.splice(0,pe+2);
    report(detail);
    return {msgType,data,detail};
  }
  return null;
}

export async function programFirmware(port, firmwareData, progress, log, delay = sleep) {
  const pageCount = Math.ceil(firmwareData.length / 256);
  if (!(firmwareData instanceof Uint8Array) || !pageCount || pageCount * 256 > capacity)
    throw new Error('固件页超出应用区容量');
  let reader, writer, reading, opened = false, isReading = false, failure;
  let readBuffer = [], stage, last, expected, aborted = false;
  function enter(name, type) {
    stage = name;
    expected = type;
    last = '';
    log(name);
    progress(0,pageCount,name);
  }
  function diagnostic() {
    const pending = readBuffer.length ? ' 残留=' + readBuffer.length + ' B ' + hex(readBuffer.slice(0,8)) : '';
    return (expected ? ' 预期=' + word(expected) + (expected===MSG_PROG_FW_RESP?' 至少8字节应答':' 设备通知') : '')
      + (last ? ' ' + last : '') + pending;
  }
  function next() {
    if (failure) throw failure;
    return fetchMessage(readBuffer, text=>{last=text;});
  }
  async function readLoop() {
    try {
      while (isReading) {
        const { value, done } = await reader.read();
        if (done) throw new Error('串口已断开');
        if (value?.length) {
          if (readBuffer.length + value.length > 65536) throw new Error('串口接收缓冲溢出');
          for (const byte of value) readBuffer.push(byte);
        }
      }
    } catch(e) { if (isReading) failure = e; }
  }
  async function bounded(operation, ms, message) {
    let timer;
    try {
      await Promise.race([operation,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error(message)),ms);
      })]);
    } finally { clearTimeout(timer); }
  }
  async function sendMessage(msg) {
    if (failure) throw failure;
    await bounded(writer.write(makePacket(msg)),3500,'串口发送超时');
  }
  async function waitForDeviceInfo() {
    let acc = 0, lastTs = 0;
    for (let t = 0; t < 500; t++) {
      await delay(10);
      const msg = next();
      if (!msg || msg.msgType !== MSG_NOTIFY_DEV_INFO || msg.data.length < 17) continue;
      const now = Date.now();
      if (lastTs > 0) {
        const dt = now - lastTs;
        if (dt >= 5 && dt <= 1000) { acc++; if (acc >= 5) {
          const uid = msg.data.slice(0, 16);
          let blEnd = -1;
          for (let i = 16; i < 32; i++) { if (msg.data[i] === 0) { blEnd = i; break; } }
          if (blEnd === -1) blEnd = 32;
          const blVer = new TextDecoder().decode(msg.data.slice(16, blEnd));
          if (!blVer) throw new Error('设备通知缺少引导版本');
          return { uid, blVersion: blVer };
        }} else { acc = 0; }
      }
      lastTs = now;
    }
    throw new Error('超时：未检测到设备');
  }

  async function handshake(blVersion) {
    let acc = 0;
    for (let poll=0; acc<3; poll++) {
      if (poll>=100) throw new Error('握手超时，已发送 ' + acc + '/3');
      await delay(50);
      const msg = next();
      if (msg && msg.msgType === MSG_NOTIFY_DEV_INFO && msg.data.length >= 17) {
        const m = createMessage(MSG_NOTIFY_BL_VER, 4);
        const b = new TextEncoder().encode(blVersion.substring(0, 4));
        for (let i = 0; i < Math.min(b.length, 4); i++) m[4+i] = b[i];
        await sendMessage(m);
        acc++;
        await delay(50);
      }
    }
    await delay(200);
    readBuffer = [];
  }
  try {
    enter('打开刷机串口 · 38400');
    await port.open({ baudRate: BAUDRATE });
    opened = true;
    reader = port.readable.getReader();
    writer = port.writable.getWriter();
    isReading = true;
    reading = readLoop();
    await delay(500);
    readBuffer = [];
    enter('等待 Bootloader',MSG_NOTIFY_DEV_INFO);
    await delay(1000);
    const dev = await waitForDeviceInfo();
    log('Bootloader 识别 · ' + dev.blVersion + diagnostic());
    enter('Bootloader 握手 · 3 次 0x0530',MSG_NOTIFY_DEV_INFO);
    await handshake(dev.blVersion);
    enter('固件传输 · ' + pageCount + ' 页',MSG_PROG_FW_RESP);
    const ts = Date.now() & 0xffffffff;
    let page = 0, retry = 0;
    while (page < pageCount) {
      stage = '分块写入应答 · 第 ' + (page+1) + '/' + pageCount + ' 页';
      last = '';
      const msg = createMessage(MSG_PROG_FW, 268);
      const v = new DataView(msg.buffer);
      v.setUint32(4, ts, true);
      v.setUint16(8, page, true);
      v.setUint16(10, pageCount, true);
      const off = page * 256;
      const len = Math.min(256, firmwareData.length - off);
      for (let i = 0; i < len; i++) msg[16+i] = firmwareData[off+i];
      await sendMessage(msg);
      let ok = false, reason = '超时';
      for (let i = 0; i < 300 && !ok; i++) {
        await delay(10);
        const resp = next();
        if (!resp || resp.msgType === MSG_NOTIFY_DEV_INFO) continue;
        if (resp.msgType === MSG_PROG_FW_RESP) {
          if (resp.data.length < 8) { reason = '应答截断'; continue; }
          const rv = new DataView(resp.data.buffer);
          const rp = rv.getUint16(4, true);
          const err = rv.getUint16(6, true);
          if (rp !== page) { reason = '页索引不符 ' + rp + '/' + page; continue; }
          if (err !== 0) { reason = '设备错误状态 ' + word(err); break; }
          ok = true;
        }
      }
      if (ok) {
        page++;
        retry = 0;
        if (page===1 || page%20===0 || page===pageCount) log(stage + diagnostic(),'success');
        progress(page,pageCount,'固件传输');
      } else {
        // Original increments twice for a NAK. Count each failed attempt once.
        if (++retry > 3) throw new Error(reason + '，已重试 3 次');
        log(stage + ' · ' + reason + ' 重试 ' + retry + '/3' + diagnostic(),'warn');
        readBuffer = [];
      }
    }
    log('刷写完成 · Bootloader 已确认全部页面。请重启设备并重新连接核对固件版本。','success');
  } catch (cause) {
    aborted = true;
    throw new Error('刷写失败 · ' + stage + ' · ' + cause.message + diagnostic());
  } finally {
    isReading = false;
    // A stalled USB write must not block error reporting indefinitely.
    async function cleanup(action, label) {
      try { await bounded(action(),1500,label + '超时'); }
      catch (e) { log(label + ' · ' + e.message,'warn'); }
    }
    if (reader) {
      await cleanup(async()=>{ await reader.cancel(); await reading; },'停止读取');
      reader.releaseLock();
    }
    if (writer) {
      await cleanup(()=>aborted ? writer.abort() : writer.close(),'停止写入');
      writer.releaseLock();
    }
    if (opened) await cleanup(()=>port.close(),'关闭刷机串口');
  }
}
