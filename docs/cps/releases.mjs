/* SPDX-License-Identifier: Apache-2.0 */
import { sha256 } from './config.mjs';
import { view } from './protocol.mjs';

export const repository = 'https://raw.githubusercontent.com/majialo/Dondji/dev/firmware/';
export const capacity = 118 * 1024; // Core/py32f071xb.ld: application begins at 0x08002800
export const models = ['UV-K1','UV-K5(8) V3','UV-K6 V3'];
const versionPattern = /^Dev(\d+)\.(\d+)(?:\.(\d+))?$/;
const numbers = version => versionPattern.exec(version)?.slice(1).map(n => Number(n ?? 0));
export function compareVersions(a,b) {
  const x = numbers(a), y = numbers(b);
  if (!x || !y) return null;
  return x[0]-y[0] || x[1]-y[1] || x[2]-y[2];
}

function parseModels(text) {
  const result = new Set();
  for (const part of text.split(/[,，]/).map(s=>s.trim())) {
    if (part === 'UV-K5(8)/K6 V3') {
      result.add('UV-K5(8) V3');
      result.add('UV-K6 V3');
    } else if (models.includes(part)) result.add(part);
    else throw new Error(`清单机型无法识别：${part}`);
  }
  return [...result];
}

export function parseManifest(text) {
  const lines = text.replace(/^\ufeff/,'').split(/\r?\n/).map(line=>line.trim());
  const cells = line => line.slice(1,-1).split('|').map(s=>s.trim());
  const table = lines.findIndex(line => line.startsWith('|') && cells(line).join('|') === 'Version|File|SHA-256|Commit|Date|Models');
  const divider = lines[table+1] || '';
  if (table < 0 || !/^\|(?:\s*:?-{3,}:?\s*\|){6}$/.test(divider)) throw new Error('固件清单表头或分隔行错误');
  const releases = [], seen = new Set(), files = new Set();
  let i = table+2;
  for (; i<lines.length && lines[i] && !lines[i].startsWith('#'); i++) {
    const row = cells(lines[i]);
    const [version,file,hash,commit,date,modelText] = row;
    const parts = numbers(version);
    if (!/^\|.*\|$/.test(lines[i]) || row.length !== 6 || !parts?.every(Number.isSafeInteger) ||
        !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.bin$/i.test(file) || file.includes('..') ||
        !/^[a-f0-9]{64}$/i.test(hash) || !/^[a-f0-9]{40}$/i.test(commit) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0,10) !== date || seen.has(parts.join('.')) || files.has(file)) {
      throw new Error(`固件清单第 ${i+1} 行格式错误或重复`);
    }
    seen.add(parts.join('.'));
    files.add(file);
    releases.push({version,file,hash:hash.toLowerCase(),commit,date,models:parseModels(modelText)});
  }
  if (!releases.length) throw new Error('固件清单为空');
  const notes = new Map();
  let section;
  for (const line of lines.slice(i)) {
    if (/^#{1,3}\s/.test(line)) {
      section = /^##\s+(Dev\d+\.\d+(?:\.\d+)?)$/.exec(line)?.[1];
      if (section) {
        if (notes.has(section)) throw new Error('固件说明标题重复');
        notes.set(section,[]);
      }
    } else if (section && line && !line.startsWith('[下载 ')) {
      notes.get(section).push(line.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*/g,'').replace(/^- /,'• '));
    }
  }
  for (const entry of releases) {
    entry.notes = notes.get(entry.version)?.join('\n');
    if (!entry.notes) throw new Error(`缺少 ${entry.version} 更新说明`);
  }
  return releases.sort((a,b)=>compareVersions(b.version,a.version));
}

async function fetchBytes(name,limit) {
  const url = new URL(encodeURIComponent(name),repository);
  url.searchParams.set('refresh',String(Date.now()));
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),20000);
  try {
    const response = await fetch(url,{mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
    if (!response.ok) throw new Error(`获取 ${name} 失败（HTTP ${response.status}）`);
    if (+response.headers.get('content-length') > limit) throw new Error('下载超过容量限制');
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) { await reader.cancel(); throw new Error('下载超过容量限制'); }
      chunks.push(value);
    }
    return new Blob(chunks);
  } catch (error) {
    if (controller.signal.aborted) throw new Error('GitHub 请求超时，请重试');
    if (error instanceof TypeError) throw new Error('无法访问 GitHub，请检查网络或跨域访问限制后重试');
    throw error;
  } finally { clearTimeout(timer); }
}

export async function fetchManifest() {
  return parseManifest(await (await fetchBytes('README.md',2*1024*1024)).text());
}

export async function inspectFirmware(file,release) {
  if (!file || file.size < 64 || file.size > capacity) throw new Error('固件长度超出应用区容量（118 KiB）');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = await sha256(bytes);
  if (release && hash !== release.hash) throw new Error('固件 SHA-256 与发布清单不符');
  const dv = view(bytes);
  const stack = dv.getUint32(0,true), reset = dv.getUint32(4,true);
  if (bytes.length !== file.size || stack <= 0x20000000 || stack > 0x20004000 || stack % 8 ||
      !(reset & 1) || reset < 0x08002801 || reset >= 0x08002800 + bytes.length) {
    throw new Error('固件初始栈或复位向量不符合 PY32F071 应用布局');
  }
  return {bytes,hash};
}

export async function fetchFirmware(release) {
  const blob = await fetchBytes(release.file,capacity);
  const file = new File([blob],release.file,{type:'application/octet-stream'});
  await inspectFirmware(file,release);
  return file;
}

export async function knownFirmware(file, model, release) {
  if (!models.includes(model) || (release && !release.models.includes(model))) throw new Error('请先核对并选择兼容机型');
  return (await inspectFirmware(file,release)).bytes;
}
