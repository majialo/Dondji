/* SPDX-License-Identifier: Apache-2.0 */
import { channelFields, parseMHz } from './channels.mjs';

const fields = channelFields.filter(field => !field.readonly && field.key !== 'offset');
const columns = ['id', ...fields.map(field => field.key)];
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
let excel;

export function loadExcel() {
  if (globalThis.ExcelJS) return Promise.resolve(globalThis.ExcelJS);
  excel ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/exceljs-4.4.0.min.js', import.meta.url);
    script.onload = () => resolve(globalThis.ExcelJS);
    script.onerror = () => reject(new Error('本地 Excel 模块加载失败'));
    document.head.append(script);
  }).catch(error => { excel = undefined; throw error; });
  return excel;
}

export function csvRows(text, separator = ',', preserveRows = false) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  let closed = false;
  const input = text.replace(/^\ufeff/, '');
  function cell() { row.push(value); value = ''; closed = false; }
  function line() { cell(); if (preserveRows || row.some(item => item.trim() !== '')) rows.push(row); row = []; }
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (input[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === separator) cell();
    else if (c === '\r' || c === '\n') {
      line();
      if (c === '\r' && input[i + 1] === '\n') i++;
    } else if (c === '"' && !value && !closed) quoted = true;
    else {
      if (closed || c === '"') throw new Error('CSV 引号或分隔符无效');
      value += c;
    }
  }
  if (quoted) throw new Error('CSV 中有未闭合的引号');
  if (!preserveRows || value || row.length || closed) line();
  return rows;
}

function csvCell(value) {
  let text = String(value ?? '');
  // Keep text fields inert when opening CSV in a spreadsheet program.
  if (/^\s*['=+@-]/.test(text) && !/^[+-]?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
const undoCsvText = text => /^'\s*['=+@-]/.test(text) ? text.slice(1) : text;
export const writeCsv = rows => `\ufeff${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`;

async function readRows(file) {
  if (!file || file.size > 4 * 1024 * 1024) throw new Error('表格文件超过 4 MiB');
  if (/\.csv$/i.test(file.name)) return csvRows(await file.text());
  if (!/\.xlsx$/i.test(file.name)) throw new Error('请选择 CSV 或 XLSX 文件');
  const { Workbook } = await loadExcel();
  const book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount > 1025 || sheet.columnCount > 40) throw new Error('工作表不存在或尺寸超出支持范围');
  const rows = [];
  sheet.eachRow(row => rows.push(Array.from({ length: sheet.columnCount }, (_, i) => {
    const value = row.getCell(i + 1).value;
    if (value === null) return '';
    if (!['string', 'number', 'boolean'].includes(typeof value)) throw new Error('Excel 仅支持文本、数字或布尔值；请将公式转换为值');
    return String(value);
  })));
  return rows;
}

const legacyHead = ['信道号','接收频率_MHz','功率','接收数字亚音','接收模拟亚音','发射数字亚音','发射模拟亚音','频差方向','频差频率_MHz','调制模式','步进','信道列表','信道名'];
function legacyTone(row, side, dcsIndex, ctcssIndex) {
  const digital = (row[dcsIndex] ?? '').trim().toUpperCase();
  const analog = (row[ctcssIndex] ?? '').trim().replace(/\s*Hz$/i, '');
  const match = /^D?(\d{3})([NI])?$/.exec(digital);
  if (match) return { [`${side}ToneType`]: match[2] === 'I' ? 3 : 2, [`${side}Tone`]: match[1] };
  if (analog && !/^(OFF|关闭|0)$/i.test(analog)) return { [`${side}ToneType`]: 1, [`${side}Tone`]: analog };
  return { [`${side}ToneType`]: 0, [`${side}Tone`]: '' };
}

function legacyPatch(row) {
  const powerCodes = new Map([['LOW 1',1],['LOW 2',2],['LOW 3',2],['LOW 4',4],['LOW 5',5],['MID',6],['HIGH',7],['HML',1],['HMM',2],['HMH',4],['L',5],['M',6],['H',7],['请选择功率',1],['SELECT POWER',1],['',1]]);
  const power = powerCodes.get((row[2] ?? '').trim().toUpperCase());
  const modulation = ({ FM: 0, AM: 1, USB: 2, AUTO: 5, '': 0 })[(row[9] ?? '').trim().toUpperCase()];
  const step = fields.find(field => field.key === 'step').options.find(option => Number.parseFloat(option.label) === Number.parseFloat(row[10]));
  const direction = undoCsvText((row[7] ?? '').trim());
  const sign = /^[-−–—2]$/.test(direction) ? '-' : /^[+1]$/.test(direction) ? '+' : '';
  const offset = sign && row[8] ? sign + row[8] : '0';
  const list = (row[11] ?? '').trim().toUpperCase().replace(/^列表\s*/, '');
  const scanList = /^(OFF|关闭|不参与|无|)$/.test(list) ? 0 : /^(ALL|全部)$/.test(list) ? 25 : Number(list);
  if (power === undefined || modulation === undefined || (row[10] && !step) || !Number.isInteger(scanList)) throw new Error('旧版信道表包含未识别的枚举');
  parseMHz(offset, true);
  return { name: undoCsvText(row[12] ?? ''), rx: row[1], power, offset, modulation, step: step?.value ?? 4, scanList,
    ...legacyTone(row, 'rx', 3, 4), ...legacyTone(row, 'tx', 5, 6) };
}

export async function channelRows(file) {
  const [header, ...rows] = await readRows(file);
  if (!header || rows.length > 1024) throw new Error('信道表为空或超过 1024 行');
  const legacy = legacyHead.every((name, i) => header[i] === name);
  if (!legacy && (header[0] !== 'id' || !header.includes('rx') || new Set(header).size !== header.length || header.some(key => !columns.includes(key)))) {
    throw new Error('信道表头不受支持。可从本软件导出模板。');
  }
  const seen = new Set();
  return rows.map(row => {
    const id = /^\d{1,4}$/.test(row[0]) ? Number(row[0]) : NaN;
    if (!Number.isInteger(id) || id < 1 || id > 1024 || seen.has(id)) throw new Error(`信道编号无效或重复：${row[0]}`);
    seen.add(id);
    if (legacy) return { id, patch: legacyPatch(row) };
    const patch = Object.fromEntries(header.slice(1).map((key, i) => [key, key === 'name' ? undoCsvText(row[i + 1] ?? '') : row[i + 1] ?? '']));
    return { id, patch };
  });
}

export async function spreadsheet(channels, format) {
  const rows = [columns, ...channels.filter(row => row.rx).map(row => columns.map(key => row[key]))];
  if (format === 'csv') return new Blob([writeCsv(rows)], { type: 'text/csv;charset=utf-8' });
  if (format !== 'xlsx') throw new Error('不支持的导出格式');
  const { Workbook } = await loadExcel();
  const book = new Workbook();
  const sheet = book.addWorksheet('信道');
  sheet.addRows(rows);
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  return new Blob([await book.xlsx.writeBuffer()], { type: mime });
}

export async function contactRows(file) {
  if (!/\.csv$/i.test(file.name) || file.size > 65536) throw new Error('通讯录需为 64 KiB 以内的 CSV');
  const [header, ...rows] = csvRows(await file.text());
  if (!header || !/^(id|mdc_id)$/i.test(header[0] ?? '') || header.length !== 2 || rows.some(row => row.length !== 2)) throw new Error('通讯录需要 ID、名称两列');
  return rows.map(([id, name]) => ({ id, name }));
}
