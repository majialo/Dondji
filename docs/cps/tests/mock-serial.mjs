/* SPDX-License-Identifier: Apache-2.0 */
import { Framer, packet, view } from '../protocol.mjs';
import { editChannel } from '../channels.mjs';
import { encodeContacts, REGIONS } from '../config.mjs';

export function fixture(marker = 'Dev0.4') {
  const bytes = new Uint8Array(0x200000).fill(255);
  const encoder = new TextEncoder();
  bytes.set(encoder.encode(marker + '\0'), 0xa160);
  bytes.set([0x21, 0x23], 0xa158);
  bytes.set([0, 1, 11, 0, 0, 0, 0, 4, 0x2a, 3, 0, 4, 1, 12, 0, 8], 0xa000);
  bytes[0xa0c3] = 0;
  bytes[0xa157] = 0x09;
  bytes[0xa130] = 1;
  bytes[0x10008] = 0x6a;
  for (let address = 0x8000; address < 0x880e; address += 2) view(bytes).setUint16(address, 7, true);
  bytes.set(encoder.encode('LOC\0'), 0x880e + 23 * 4);
  editChannel(bytes, 1, { name: '中继 A', rx: '145.52667', tx: '144.92667', power: 5, scanList: 24 });
  editChannel(bytes, 1024, { name: '测试末位', rx: '760.00001', scanList: 25 });
  encodeContacts(bytes, [{ id: '1A2B', name: 'TEST1' }]);
  return bytes;
}

export class MockPort {
  constructor({ bytes = fixture(), version = 'F4HWN Dev0.4', locked = false } = {}) {
    this.memory = bytes;
    this.version = version;
    this.locked = locked;
    this.frames = new Framer({ reply: false });
    this.writes = [];
    this.commands = [];
    this.disconnectOnWrite = 0;
    this.corruptReadAt = null;
    this.corruptNextReply = false;
    this.dropNext = false;
  }

  async open(options) {
    if (options.baudRate !== 38400) throw new Error('incorrect serial speed');
    this.readable = new ReadableStream({ start: controller => { this.rx = controller; } });
    this.writable = new WritableStream({ write: bytes => {
      for (const frame of this.frames.push(bytes)) {
        if (frame.error) throw new Error(frame.error);
        this.accept(frame);
      }
    } });
  }

  async close() { this.readable = this.writable = null; }

  deliver(id, data) {
    if (this.dropNext) { this.dropNext = false; return; }
    const reply = packet(id, data, true);
    // The boot port does not promise the radio application's FFFF sentinel.
    if (this.trailer !== undefined) view(reply).setUint16(reply.length-4,
      view(reply).getUint16(reply.length-4,true) ^ 0xffff ^ this.trailer,true);
    if (this.corruptNextReply) { reply[reply.length - 4] ^= 0x10; this.corruptNextReply = false; }
    this.rx.enqueue(reply.slice(0, 1));
    this.rx.enqueue(reply.slice(1, 7));
    this.rx.enqueue(reply.slice(7));
  }

  accept({ id, data }) {
    const request = view(data);
    this.commands.push(id);
    if (id === 0x0514) {
      this.timestamp = request.getUint32(0, true);
      const reply = new Uint8Array(36);
      reply.set(new TextEncoder().encode(this.version));
      reply[17] = Number(this.locked);
      this.deliver(0x0515, reply);
      return;
    }
    if (![0x051f, 0x0521].includes(id)) throw new Error(`unexpected command ${id}`);
    const address = request.getUint32(0, true);
    const length = request.getUint16(4, true);
    if (length > 120 || request.getUint32(8, true) !== this.timestamp) throw new Error('invalid session or transfer size');
    const response = new Uint8Array(8 + (id === 0x051f ? length : 0));
    view(response).setUint32(0, address, true);
    if (id === 0x051f) {
      view(response).setUint16(4, length, true);
      response.set(this.memory.subarray(address, address + length), 8);
      if (this.corruptReadAt === address) response[8] ^= 1;
      this.deliver(0x0520, response);
    } else {
      this.memory.set(data.subarray(12, 12 + length), address);
      this.writes.push({ address, length });
      if (this.disconnectOnWrite === this.writes.length) this.rx.error(new Error('模拟拔出线缆'));
      else this.deliver(0x0522, response);
    }
  }
}

export function mockSerial(port) { return { requestPort: async () => port }; }
export function memoryStorage() {
  const entries = new Map();
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
}
export function assertConfigRanges(address, length) {
  return REGIONS.some(([base, size]) => address >= base && address + length <= base + size);
}

export class Loader extends MockPort {
  pages = [];
  handshakes = 0;
  trailer = 0x1234;
  async open(options) {
    await super.open(options);
    this.pages = [];
    this.handshakes = 0;
    const notice = new Uint8Array(32).fill(1,0,16);
    notice.set(new TextEncoder().encode('1.01'),16);
    this.timer = setInterval(() => this.deliver(0x0518,notice), 10);
  }
  accept({id,data}) {
    if (id === 0x0530) {
      if (String.fromCharCode(...data)!=='1.01') throw Error('wrong boot version');
      if (++this.handshakes === 3) clearInterval(this.timer);
      return;
    }
    if (id!==0x0519) throw Error("unexpected page");
    if (this.handshakes!==3) throw Error("missing handshake");
    if (view(data).getUint16(4,true)!==this.pages.length) throw Error("page order");
    if (data.length!==268 || data.slice(8,12).some(Boolean)) throw Error('bad page layout');
    this.pageCount = view(data).getUint16(6,true);
    if (this.pageCount<=this.pages.length) throw Error('page outside image');
    this.pages.push(data.slice(12));
    this.deliver(0x051a,data.slice(0,8).fill(0,6).fill(0,0,4));
  }
  async close() {
    clearInterval(this.timer);
    await super.close();
  }
}
