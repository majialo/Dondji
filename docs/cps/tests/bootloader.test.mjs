/* SPDX-License-Identifier: Apache-2.0 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMessage, programFirmware } from '../bootloader.mjs';
import { capacity } from '../releases.mjs';
import { Framer, packet, view } from '../protocol.mjs';

// Golden frames from dev 30393dec docs/js/flash.js makePacket, not the CPS encoder.
const ack = Buffer.from('abcd0c000c691ce62e910d402135d54044eadcba','hex');
const hand = Buffer.from('abcd0800266910e678a23d714be1dcba','hex');
function trailer(value) {
  const bytes = Buffer.from(ack);
  bytes.writeUInt16LE(value ^ 0x0313,16);
  return bytes;
}
test('boot-only opaque trailers, ordinary serial remains strict',()=>{
  for (const value of [0xe957,0xffff,0,0x1234,0x55aa]) {
    const bytes=trailer(value);
    const result=fetchMessage([...bytes]);
    assert.equal(result.msgType,0x51a);
    assert.equal(result.data.length,8);
    assert.ok(result.detail.includes(value.toString(16).toUpperCase().padStart(4,'0')));
    const [normal]=new Framer().push(bytes);
    if (value===0xe957 || value===0xffff) assert.equal(normal.id,0x51a);
    else assert.match(normal.error,/CRC/);
  }
});
test('every split, noisy split sync, concatenated frames, invalid size/footer, truncated frame',()=>{
  for(let i=0;i<ack.length;i++){
    const b=[...ack.subarray(0,i)];
    assert.equal(fetchMessage(b),null);
    b.push(...ack.subarray(i),...ack);
    assert.equal(fetchMessage(b).msgType,0x51a);
    assert.equal(fetchMessage(b).msgType,0x51a);
    assert.equal(b.length,0);
  }
  const buf=[0,1,2,3,4,5,6,7,0xab];
  assert.equal(fetchMessage(buf),null);
  buf.push(0xcd,0xff,0xff,...ack.subarray(0,-1),0,...ack);
  assert.equal(fetchMessage(buf).msgType,0x51a);
  assert.equal(buf.length,0);
});

// Run the original poll schedule on a virtual clock, including the stream read loop.
function fixture(t,respond,{count=9}={}) {
  let now=10000, rx, closed=false;
  t.mock.method(Date,'now',()=>now);
  const writes=[], logs=[], waits=[];
  const notice=new Uint8Array(32).fill(1,0,16);
  notice.set(Buffer.from('V301-test'),16);
  const info=packet(0x518,notice,true);
  const port={
    async open(options){
      assert.equal(options.baudRate,38400);
      this.readable=new ReadableStream({start(controller){rx=controller}});
      this.writable=new WritableStream({write(bytes){
        writes.push(Buffer.from(bytes));
        if(writes.length<=3) assert.deepEqual(Buffer.from(bytes),hand);
        else respond(rx,writes.length-3);
      }});
    },
    async close(){closed=true}
  };
  const delay=async ms=>{
    now+=ms;
    waits.push(ms);
    if(ms===500) rx.enqueue(ack); // stale pre-open data
    if(ms===1000) rx.enqueue(Buffer.concat([...Array(count).fill(info),...(count>=9?[ack]:[])]));
    await Promise.resolve();
  };
  const run=()=>programFirmware(port,new Uint8Array(200),()=>{},s=>logs.push(s),delay);
  t.after(()=>assert.ok(closed && !port.readable.locked && !port.writable.locked));
  return {run,writes,logs,waits};
}
test('stock handshake timings, ignore stale page and notification, retry NAK and timeout with identical bytes',async t=>{
  const {run,writes,logs,waits}=fixture(t,(rx,n)=>{
    if(n===1) return;
    const frame=trailer(0);
    if(n===2) frame[14]^=5;
    const stale=Buffer.from(ack);
    stale[12]^=1;
    rx.enqueue(Buffer.concat([stale,frame]));
  });
  await run();
  assert.deepEqual(waits.slice(0,15),[500,1000,...Array(6).fill(10),...Array(6).fill(50),200]);
  assert.equal(writes.length,6);
  assert.deepEqual(writes[3],writes[4]);
  assert.deepEqual(writes[3],writes[5]);
  assert.ok(logs.some(m=>m.includes('重试 2/3')));
});
for(const [label,offset,pattern] of [
  ['wrong type',4,/实际=0x051B/],['wrong page',12,/页索引不符/],
  ['error status',14,/错误状态 0x0001/],['missing reply',-1,/超时/],
  ['truncated reply',-2,/残留=15/],['short payload',-3,/应答截断/]
]) test(label+' never advances page',async t=>{
  const {run,writes}=fixture(t,rx=>{
    const frame=trailer(0x1234);
    if(offset>=0) {frame[offset]^=1;rx.enqueue(frame)}
    if(offset===-2) rx.enqueue(frame.subarray(0,15));
    if(offset===-3) rx.enqueue(packet(0x51a,new Uint8Array(6),true));
  });
  await assert.rejects(run(),e=>{
    assert.match(e.message,/分块写入应答.*已重试 3 次.*预期=0x051A/);
    assert.match(e.message,pattern);
    return true;
  });
  assert.equal(writes.length,7);
});
for(const count of [0,6]) test('bounded '+(count?'handshake':'discovery')+' timeout',async t=>{
  const {run,writes}=fixture(t,()=>{},{count});
  await assert.rejects(run(),count?/握手超时/:/未检测到设备/);
  assert.equal(writes.length,0);
});
test('no port open for empty or oversized transfer',async()=>{
  for(const n of [0,capacity+1]) await assert.rejects(programFirmware({},new Uint8Array(n)),/容量/);
});
test('disconnect during page transfer identifies the stage and releases locks',async t=>{
  const {run,writes}=fixture(t,rx=>rx.error(new Error('USB disconnected')));
  await assert.rejects(run(),/刷写失败.*分块写入应答.*USB disconnected.*0x051A/);
  assert.equal(writes.length,4);
});
