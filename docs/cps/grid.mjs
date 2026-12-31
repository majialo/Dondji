/* SPDX-License-Identifier: Apache-2.0 */
import { channelFields } from './channels.mjs';
import { csvRows } from './spreadsheet.mjs';

const fields = new Map(channelFields.map(f=>[f.key,f]));
const lookup = (row,key) => row?.querySelector(`[data-cell="${key}"]`);
const editable = row => [...row.querySelectorAll('[data-cell]:not([aria-readonly])')];

function clipboardValue(field, input) {
  const text = input.trim();
  if (field.type === 'checkbox') {
    if (/^(开|是|true|1)$/i.test(text)) return true;
    if (/^(关|否|false|0)$/i.test(text)) return false;
    throw new Error(field.label + '须为开或关');
  }
  if (field.options) {
    const option = field.options.find(o=>o.label.toLowerCase()===text.toLowerCase()) ??
      field.options.find(o=>String(o.value)===text);
    if (!option) throw new Error(field.label + '的选项无效');
    return option.value;
  }
  return field.key === 'name' ? input : text;
}

export function clipboardRows(text, ids, keys) {
  if (text.length > 1024 * 1024) throw new Error('粘贴数据超过 1 MiB');
  const matrix = csvRows(text,'\t',true);
  if (!matrix.length || matrix.length > ids.length) throw new Error('粘贴超出当前可见信道范围');
  const rows = [];
  matrix.forEach((cells,i)=>{
    if (cells.length > keys.length || cells.length !== matrix[0].length) throw new Error('粘贴列数不一致或超出可编辑范围');
    const patch = {};
    cells.forEach((value,j)=>{
      const key = keys[j];
      if (!value && !['name','rxTone','txTone'].includes(key)) return;
      patch[key] = clipboardValue(fields.get(key),value);
    });
    if (Object.keys(patch).length) rows.push({id:ids[i],patch});
  });
  return rows;
}

// Only mount one editor, even for a fully populated 1,024-row document.
export function createGrid(main,cps,refresh,report) {
  let active, committing = false;
  const pendingNames = new Map();
  const rowFor = id => main.querySelector(`tr[data-id="${id}"]`);
  const valueOf = input => input.type==='checkbox' ? input.checked : input.value;
  function close() {
    if (!active) return;
    const {td,old} = active;
    active = null;
    td.classList.remove('editing');
    td.innerHTML = old;
  }
  function apply(rows) {
    committing = true;
    try {
      for (const {id,patch} of rows) {
        if (pendingNames.has(id) && patch.rx && !('name' in patch)) patch.name = pendingNames.get(id);
      }
      cps.editRows(rows);
      close();
      for (const {id} of rows) pendingNames.delete(id);
      refresh(rows.map(r=>r.id));
      report('');
      return true;
    } catch (error) {
      report(error.message);
      active?.input.focus({preventScroll:true});
      return false;
    } finally { committing = false; }
  }
  function finish() {
    if (!active || committing) return true;
    const {input,id,key,initial,td} = active;
    const value = valueOf(input);
    if (value===initial) { close(); return true; }
    if (key === 'name' && !cps.state.channels[id-1].rx) {
      if (value) pendingNames.set(id,value);
      else pendingNames.delete(id);
      close();
      td.textContent = value || '空信道';
      td.classList.toggle('pending',!!value);
      report(value ? `信道 ${id}：请输入接收频率以建立信道` : '');
      return true;
    }
    return apply([{id,patch:{[key]:value}}]);
  }

  function start(td) {
    if (!td || td.hasAttribute('aria-readonly') || td===active?.td || !finish()) return;
    const key = td.dataset.cell, field = fields.get(key);
    const id = +td.closest('tr').dataset.id;
    const channel = cps.state.channels[id-1];
    const input = document.createElement(field.options ? 'select' : 'input');
    if (field.options) {
      for (const o of field.options) input.add(new Option(o.label,o.value));
      input.value = channel[key];
    } else {
      input.type = field.type;
      if (field.type==='checkbox') input.checked = channel[key];
      else input.value = key==='name' && pendingNames.has(id) ? pendingNames.get(id) : channel[key];
    }
    input.setAttribute('aria-label',`信道 ${id} · ${field.label}`);
    active = {input,td,id,key,initial:valueOf(input),old:td.innerHTML};
    td.classList.add('editing');
    td.replaceChildren(input);
    input.focus({preventScroll:true});
    if (input.type==='text') input.select();
    const viewport = td.closest('.scroll');
    const box = td.getBoundingClientRect();
    const edge = td.parentElement.cells[2].getBoundingClientRect().right;
    const right = viewport.getBoundingClientRect().left + viewport.clientWidth;
    if (td.cellIndex>2 && box.left<edge) viewport.scrollLeft += box.left-edge;
    else if (box.right>right) viewport.scrollLeft += box.right-right;
    const top = main.querySelector('#channels th').getBoundingClientRect().bottom;
    const bottom = viewport.getBoundingClientRect().top + viewport.clientHeight;
    if (box.top<top) viewport.scrollTop += box.top-top;
    else if (box.bottom>bottom) viewport.scrollTop += box.bottom-bottom;
  }

  function paste(event) {
    if (!active) return;
    const text = event.clipboardData.getData('text/plain');
    if (!/[\t\n\r]/.test(text) && active.input.type==='text') return;
    event.preventDefault();
    const {td,id,key} = active;
    const row = td.parentElement, cells = editable(row);
    const ids = Array.from(row.parentElement.rows).slice(row.sectionRowIndex).map(r=>+r.dataset.id);
    try {
      const rows = clipboardRows(text,ids,cells.slice(cells.indexOf(td)).map(c=>c.dataset.cell));
      if (rows.length && apply(rows)) lookup(rowFor(id),key)?.focus({preventScroll:true});
    } catch (e) { report(e.message); }
  }

  main.addEventListener('click',event=>{
    const td = event.target.closest('[data-cell]');
    if (!td || event.target.closest('input,select')) return;
    start(td);
    if (active?.td===td && active.input.type==='checkbox') active.input.click();
  });
  main.addEventListener('change',event=>{
    if (event.target===active?.input && event.target.type!=='text') {
      const {td} = active;
      if (finish()) td.focus({preventScroll:true});
    }
  });
  main.addEventListener('focusout',event=>{
    if (event.target===active?.input) finish();
  });
  main.addEventListener('paste',paste);
  main.addEventListener('keydown',event=>{
    const td = event.target.closest('[data-cell]');
    if (!td || event.isComposing) return;
    event.stopPropagation();
    const {key,shiftKey} = event;
    if (!active && ['Enter','F2',' '].includes(key)) { event.preventDefault(); start(td); return; }
    if (key==='Escape') { event.preventDefault(); close(); report(''); td.focus({preventScroll:true}); return; }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Tab','Enter'].includes(key)) return;
    event.preventDefault();
    const row = td.parentElement, cells = editable(row);
    let x = cells.indexOf(td), y = row.sectionRowIndex;
    if (key==='Tab') {
      x += shiftKey ? -1 : 1;
      if (x<0) { x=cells.length-1; y--; }
      if (x===cells.length) { x=0; y++; }
    } else if (key==='ArrowLeft') x--;
    else if (key==='ArrowRight') x++;
    else y += key==='ArrowUp' || (key==='Enter' && shiftKey) ? -1 : 1;
    const next = row.parentElement.rows[y];
    const dest = next && editable(next)[x];
    if (!finish()) return;
    if (dest) start(dest);
    else td.focus({preventScroll:true});
  });
  return {
    get committing() { return committing; },
    get dirty() { return pendingNames.size || (active && valueOf(active.input)!==active.initial); },
    valid() {
      if (!finish()) return false;
      if (!pendingNames.size) return true;
      const id = pendingNames.keys().next().value;
      report(`信道 ${id} 缺少接收频率，请补齐或清空暂存名称`);
      start(lookup(rowFor(id),'rx'));
      return false;
    },
    restore() {
      if (active && !active.input.isConnected) active = null;
      for (const [id,name] of pendingNames) {
        const td = lookup(rowFor(id),'name');
        if (td) { td.textContent=name; td.classList.add('pending'); }
      }
    },
    reset() { close(); pendingNames.clear(); }
  };
}
