import { parseMHz } from './channels.mjs'
import { createGrid } from './grid.mjs'
import { compareVersions, fetchManifest, fetchFirmware, inspectFirmware, models } from './releases.mjs'
import { createController } from './controller.mjs'

const cps = createController()
const $ = selector => document.querySelector(selector)
const dialog = $('dialog')
const main = $('main')
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])
const paths = {
  device:'M5 7h14v14H5z M8 7V2 M8 10h8v4H8z M9 17h1m4 0h1',
  channels:'M4 5h16v14H4z M4 10h16M4 15h16M10 5v14',
  scans:'M12 12l6-6M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M11 12h2',
  settings:'M3 6h6m4 0h8M3 12h10m4 0h4M3 18h4m4 0h10M9 4h4v4H9zM13 10h4v4h-4zM7 16h4v4H7z',
  contacts:'M5 3h15v18H5zM3 8h4m-4 8h4M15 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M9 17a3.5 3.5 0 0 1 7 0',
  tools:'M6 6h12v12H6z M9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3M10 10h4v4h-4z',
  backup:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  read:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  write:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  plug:'M8 8V3m8 5V3M5 8h14v2a7 7 0 0 1-14 0zM12 17v4',
  log:'M3 4h18v16H3z M7 9l3 3-3 3m6 0h4',
  light:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  dark:'M20 14a9 9 0 0 1-10-11 9 9 0 1 0 10 11z',
  close:'M5 5l14 14M5 19 19 5'
}
const icon = name => paths[name] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" aria-hidden="true"><path d="${paths[name]}"/></svg>` : ''
const btn = (action, label, enabled = true, style = '', symbol = '') =>
  `<button type="button" data-action="${esc(action)}" class="${style}" ${enabled ? '' : 'disabled'}>${icon(symbol)}${esc(label)}</button>`
const option = (value, text, current) => `<option value="${esc(value)}" ${String(value) === String(current) ? 'selected' : ''}>${esc(text)}</option>`
const pages = {channels:'信道与扫描', settings:'全局与 VFO', contacts:'MDC1200 通讯录', device:'设备与维护'}
const expanded = new Set()
let page = 'device'
const positions = new Map()
let sectionIndex = 0
let contactQuery = '', previousHeader = ''
function rememberPosition() {
  const table = main.querySelector('.scroll')
  positions.set(page, [main.scrollTop, table?.scrollLeft || 0, table?.scrollTop || 0])
}
let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
try { theme = localStorage.getItem('fusion-cps-theme') || theme } catch {}
document.documentElement.dataset.theme = theme
let localError = '', logsOpen = false, submitAction, bootPreview
let query = '', usage = '', list = '', order = 'id', direction = 1
let rangeAnchor, cachedResults
const selected = new Set()
const resetSelection = () => {
  sectionIndex = 0
  grid.reset()
  positions.clear()
  contactQuery = ''
  rangeAnchor = cachedResults = null
  selected.clear()
  query = usage = list = ''
  order = 'id'
  direction = 1
}
const ready = s => !!(s.connected && s.supported)
const resourcesReady = ready
const connectButton = s => btn(s.connected ? 'disconnect' : 'connect', s.connected ? '断开连接' : '连接设备', !!(s.connected || s.canSerial), s.connected ? '' : 'primary', 'plug')
const countUsed = s => s.channels?.filter(c => c.rx).length
const countLabel = s => s.channels ? `${countUsed(s)} / ${s.channels.length} 个信道` : '未载入配置'
const panel = (title, symbol, content) => `<section class="panel"><h2>${icon(symbol)}${esc(title)}</h2>${content}</section>`
const empty = () => `<section class="panel empty"><h2>尚未载入配置</h2>
  <p>连接设备并读取配置，或从本地备份开始编辑。</p>
  <div class="row">${btn('backup-in','导入备份')}</div></section>`

function devicePage(s) {
  const device = panel('设备信息','device',`
    <dl><dt>连接状态</dt><dd>${s.connected ? s.supported ? '已连接' : '设备未通过检查' : '未连接'}</dd>
    <dt>设备型号</dt><dd>${esc(s.device?.model || '待核对')}</dd>
    <dt>固件版本</dt><dd>${esc(s.connected ? s.device?.version || '未读取' : '未连接')}</dd></dl>
    ${s.connected && s.device?.reason ? `<p class="${s.supported ? 'muted' : 'warn'}">${esc(s.device.reason)}</p>` : ''}
    ${s.capabilities.calibration ? `<div class="actions">${btn('calibration','导出校准数据',resourcesReady(s))}</div>` : ''}`)
  const backup = panel('配置备份','backup',`
    <dl><dt>配置来源</dt><dd>${esc(s.source || '尚未载入')}</dd>
    <dt>信道使用</dt><dd>${esc(countLabel(s))}</dd>
    <dt>待写入变更</dt><dd>${s.cloning ? '克隆 · 可预览目标差异' : s.channels ? s.diff.length + ' 项' : '无配置'}</dd></dl>
    <div class="actions">${btn('backup-in','导入备份',true,'','read')}${btn('backup-out','导出备份',!!s.channels,'','write')}
    ${s.hasAutomaticBackup ? btn('automatic-out','导出自动备份') : ''}</div>`)
  return `<div class="stack"><div class="grid">${device}${backup}</div>
    ${toolsPage(s)}
    <details id="help" class="panel"><summary>连接与使用帮助</summary><div class="steps">
    <div><b>连接并读取</b><p>使用写频线连接对讲机，在浏览器中选择相应的串口。</p></div>
    <div><b>备份并编辑</b><p>先导出原始备份。编辑信道、扫描列表和全局设置时，变更保留在本页。</p></div>
    <div><b>写入或克隆</b><p>写入直接生效。换机后保留当前配置，连接目标机即可写入。请保持设备供电。</p></div>
    </div>
    <p>请在 HTTPS 或 localhost 下使用支持 Web Serial 的桌面版 Chrome 或 Edge。串口被占用时，关闭其他写频软件后重试。</p>
    <p><a href="../fusion/Fusion-Dev0.4.pdf" target="_blank" rel="noopener">打开 Dev0.4 使用手册 ↗</a></p></details>
    <details id="limits" class="panel"><summary>兼容性与限制</summary>
    ${s.limitations.map(item => `<p><b>${esc(item.title)}</b> · ${esc(item.detail)}</p>`).join('')}</details>
    </div>`
}

function inputField(field, value, id, batch = false) {
  const {key, type, label, min, max, options, readonly} = field
  const props = `id="${id}" data-field="${esc(key)}" ${readonly || batch ? 'disabled' : ''}`
  const control = type === 'select'
    ? `<select ${props}>${options.map(o => option(o.value,o.label,value)).join('')}</select>`
    : `<input type="${type}" ${props} value="${esc(value)}" ${type === 'checkbox' && value ? 'checked' : ''}
      ${type === 'number' ? 'required step="any"' : ''} ${min != null ? 'min="' + esc(min) + '"' : ''} ${max != null ? 'max="' + esc(max) + '"' : ''}>`
  const toggle = batch ? `<input type="checkbox" data-activate="${id}" aria-label="批量修改${esc(label)}">` : ''
  return `<div class="field"><div class="row">${toggle}<label for="${id}">${esc(label)}${readonly ? '（只读）' : ''}</label></div>${control}</div>`
}
function fieldValue(input, descriptor) {
  if (input.type === 'checkbox') return input.checked
  if (descriptor.options) return descriptor.options.find(o => String(o.value) === input.value)?.value
  return input.value
}
function contactsPage(s) {
  if (!s.contacts) return empty()
  return `<section class="panel table-panel">
    <div class="toolbar row"><input type="search" id="contact-query" aria-label="搜索联系人" placeholder="搜索 MDC ID 或名称" value="${esc(contactQuery)}">
      <b id="contact-count"></b>
      <div class="spacer"></div>${btn('contacts-in','导入 CSV')}${btn('contacts-out','导出 CSV',!!s.contacts.length)}
      ${btn('add-contact','添加联系人',true,'primary')}</div>
    <p class="toolbar">通讯录随配置一起保存。点击顶栏「写入设备」后生效。</p>
    <div class="scroll"><table><thead><tr><th>MDC ID</th><th>名称</th><th>操作</th></tr></thead>
      <tbody>${s.contacts.map((contact,index) => `<tr><td class="mono">${esc(contact.id)}</td><td>${esc(contact.name)}</td>
        <td>${btn('contact-' + index,'编辑',true,'link')}${btn('remove-' + index,'移除',true,'flat')}</td></tr>`).join('')}</tbody>
    </table>${s.contacts.length ? '' : '<p class="empty">通讯录为空，可添加联系人或导入 CSV 文件。</p>'}</div>
    </section>`
}
function filterContacts() {
  const key = contactQuery.trim().toLowerCase()
  const rows = main.querySelectorAll('tbody tr')
  let count = 0
  for (const row of rows) {
    row.hidden = ![row.cells[0],row.cells[1]].some(cell => cell.textContent.toLowerCase().includes(key))
    if (!row.hidden) count++
  }
  $('#contact-count').textContent = `${count} / ${rows.length} 人`
}

function editContact(contacts, index = contacts.length) {
  const contact = contacts[index]
  modal(contact ? '编辑联系人' : '添加联系人',`
    <div class="fields">
    <div class="field"><label for="contact-id">MDC ID · 4 位十六进制</label>
      <input id="contact-id" value="${esc(contact?.id)}" required pattern="[0-9A-Fa-f]{4}" maxlength="4" autocomplete="off"></div>
    <div class="field"><label for="contact-name">名称 · 1 至 6 位英文字母或数字</label>
      <input id="contact-name" value="${esc(contact?.name)}" required pattern="[0-9A-Za-z]{1,6}" maxlength="6" autocomplete="off"></div>
    </div><small>英文字母将自动转换为大写。</small>`, '应用到配置',() => {
      const id = $('#contact-id').value.toUpperCase()
      const name = $('#contact-name').value.toUpperCase()
      if (contacts.some((c,i) => i !== index && c.id === id)) throw Error('该 MDC ID 已存在。')
      const updated = [...contacts]
      updated[index] = {id,name}
      return cps.setContacts(updated)
    })
}

function settingsPage(s) {
  if (!s.settings) return empty()
  return `<div class="settings-layout">
    <div id="groups" role="group" aria-label="定位设置">${s.settings.map((g,i) =>
      `<button data-group="${i}">${esc(g.label)}</button>`).join('')}</div>
    <div class="stack">${s.settings.map((group,i) => panel(group.label,'',`
    <div class="fields">${group.fields.map((f,j) => inputField(f,f.value,`s${i}-${j}`)).join('')}</div>`)).join('')}</div></div>`
}

function display(field, value) {
  if (field?.type === 'checkbox') return value ? '开' : '关'
  return field?.options?.find(o => String(o.value) === String(value))?.label ?? value
}
const collator = new Intl.Collator('zh-CN',{numeric:true})
function filtered(s) {
  const term = query.trim().toLowerCase()
  const items = s.channels.filter(c =>
    (!term || [c.id,c.name,c.rx,c.tx].some(v => String(v).toLowerCase().includes(term))) &&
    (!usage || Boolean(c.rx) === (usage === 'used')) &&
    (!list || c.rx && (Number(c.scanList) === Number(list) || Number(list) >= 1 && Number(list) <= 24 && Number(c.scanList) === 25)))
  return items.sort((a,b) => {
    const x = a[order], y = b[order]
    return direction * (order !== 'name' && Number.isFinite(+x) && Number.isFinite(+y) ? +x - +y : collator.compare(String(x),String(y)))
  })
}
function selectionBar(visible = selected.size) {
  const n = selected.size
  if (!n) return ''
  return `<span>已选 ${n} 项${visible < n ? `（含筛选外 ${n-visible} 项）` : ''}</span>${btn('edit',n > 1 ? '批量编辑' : '编辑',n > 0)}${btn('copy','复制到…',n === 1)}
    ${btn('swap','交换信道内容',n === 1 || n === 2)}
    ${btn('clear','清空信道',n > 0)}${btn('deselect','取消选择',n > 0,'link')}`
}
let hideOffset = false
const grid = createGrid(main,cps,ids => {
  if (cachedResults && !query && !usage && !list && order==='id') cachedResults.channels = cps.state.channels
  else cachedResults = null
  for (const id of ids) {
    const row = main.querySelector(`tr[data-id="${id}"]`)
    if (!row) continue
    const channel = cps.state.channels[id-1]
    for (const td of row.querySelectorAll('[data-cell]')) {
      const field = cps.state.channelFields.find(f=>f.key===td.dataset.cell)
      td.classList.remove('pending')
      td.innerHTML = cellText(channel,field)
    }
  }
  for (const group of cps.state.scanLists) {
    const entry = $(`#filter-list option[value="${group.id}"]`)
    if (entry) entry.textContent = `${group.id} · ${group.name} (${group.count})`
  }
  const count = $('.scan-context span')
  if (count) count.textContent = scanSummary(cps.state)
}, message => {
  localError = message
  $('#alerts').innerHTML = message ? `<div class="error" role="alert">${esc(message)}</div>` : ''
})
function scanSummary(s) {
  const group = s.scanLists.find(g=>g.id===+list)
  const members = s.channels.filter(c=>c.rx && [group.id,25].includes(+c.scanList))
  return `共 ${members.length} 个信道，${group.count} 个参与扫描`
}
function cellText(c,f) {
  if (!c.rx) return f.key==='name' ? '<small>空信道</small>' : ''
  if (f.key==='offset' && +c.offset>0) return '+' + esc(c.offset)
  if (f.type==='checkbox') return c[f.key] ? '☑ 开' : '☐ 关'
  return esc(display(f,c[f.key]))
}
function channelTable(s) {
  const rows = filtered(s)
  const columns = s.channelFields.filter(f => f.key !== 'id' && !(hideOffset && f.key==='offset'))
  if (list) {
    const rank = key => key === 'name' ? 0 : ['scanList','scanExcluded'].includes(key) ? 1 : 2
    columns.sort((a,b) => rank(a.key) - rank(b.key))
  }
  const header = f => `<th aria-sort="${order !== f.key ? 'none' : direction === 1 ? 'ascending' : 'descending'}">${btn('sort-' + f.key,f.label + (order === f.key ? direction === 1 ? ' ↑' : ' ↓' : ''),true,'flat')}</th>`
  return `<div class="scroll"><table id="channels"><thead><tr>
    <th><input type="checkbox" aria-label="选择所有筛选结果" id="select-all" ${rows.length ? '' : 'disabled'}></th>
    ${header({key:'id',label:'编号'})}${columns.map(header).join('')}</tr></thead>
    <tbody>${rows.map(c => `<tr data-id="${c.id}" class="${selected.has(c.id) ? 'selected' : ''}">
      <td><input aria-label="选择信道 ${c.id}" type="checkbox" data-select="${c.id}" ${selected.has(c.id) ? 'checked' : ''}></td>
      <td>${btn('edit-' + c.id,String(c.id).padStart(3,'0'),true,'link mono')}</td>
      ${columns.map(f => `<td data-cell="${f.key}" ${f.readonly ? 'aria-readonly="true"' : 'tabindex="-1"'} class="${['rx','tx','offset'].includes(f.key) ? 'mono' : ''}">${cellText(c,f)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${rows.length ? '' : '<p class="empty">没有符合条件的信道</p>'}</div>
    <div class="toolbar row"><small>显示 ${rows.length} / ${s.channels.length} 个信道</small><small class="spacer">单击编辑 · Tab 横移 · Enter 下移 · Esc 取消 · 编号打开详情</small></div>`
}
// The controller replaces the channel array on every configuration edit.
// Inline edits patch the default grid directly. Filtered and sorted grids rebuild on the next render.
function mountResults(s) {
  const container = $('#results')
  if (!container) return
  const key = JSON.stringify([order,direction,list,usage,query,hideOffset])
  if (cachedResults?.channels === s.channels && cachedResults.key === key) {
    container.replaceWith(cachedResults.node)
  } else {
    container.innerHTML = channelTable(s)
    cachedResults = {key,channels:s.channels,node:container}
  }
}
function updateSelection() {
  const all = $('#select-all')
  if (!all) return
  const rows = main.querySelectorAll('[data-select]')
  let checked = 0
  for (const checkbox of rows) {
    const active = selected.has(+checkbox.dataset.select)
    if (checkbox.checked !== active) checkbox.checked = active
    checkbox.closest('tr').classList.toggle('selected',active)
    if (checkbox.checked) checked++
  }
  all.checked = checked > 0 && checked === rows.length
  all.indeterminate = checked > 0 && checked < rows.length
  $('#selection').innerHTML = selectionBar(checked)
}
function channelsPage(s) {
  if (!s.channels) return empty()
  const group = s.scanLists.find(g => g.id === +list)
  const groups = [{id:0,name:'关闭'},...s.scanLists,{id:25,name:'全部列表'}]
  return `<section class="panel table-panel">
    <div class="row toolbar"><input type="search" id="query" aria-label="搜索信道" placeholder="/ 搜索编号、名称或频率" value="${esc(query)}">
    <select id="usage" aria-label="使用状态">${option('','全部信道',usage)}${option('used','已使用',usage)}${option('empty','空信道',usage)}</select>
    <select id="filter-list" aria-label="扫描列表">${option('','扫描列表 · 不限',list)}${groups.map(g => option(g.id,`${g.id} · ${g.name}${g.count == null ? '' : ' (' + g.count + ')'}`,list)).join('')}</select>
    ${btn('reset','重置筛选',Boolean(query || list || usage),'link')}
    <label class="spacer"><input type="checkbox" id="offset-visible" ${hideOffset ? '' : 'checked'}>显示频差</label></div>
    ${group ? `<div class="row toolbar scan-context">${icon('scans')}
      <span>${scanSummary(s)}</span>
      ${btn('rename','重命名')}${btn('members','管理成员',true,'primary')}</div>` : ''}
    <div class="row toolbar" id="selection">${selectionBar()}</div>
    <div id="results"></div></section>`
}
let releases = [], chosen = '', fetching = false, releaseStatus = ''
const currentRelease = () => releases.find(r=>r.version===chosen)
function releasePanel(s) {
  const item = currentRelease()
  const current = s.connected && s.device?.version.match(/Dev[0-9.]+/)?.[0]
  const update = current && item && compareVersions(releases[0].version,current)>0
  const flashable = !s.connected && s.canSerial && s.capabilities.firmware && !fetching
  return panel('固件升级','tools',`
    <div class="row">${btn('releases',fetching ? '获取中…' : '获取固件列表',!fetching)}
      ${item ? `<select id="release" aria-label="发布版本" ${fetching ? 'disabled' : ''}>${releases.map((r,i)=>option(r.version,r.version+(i===0?' · 最新':''),chosen)).join('')}</select>` : ''}
      ${update ? `<span class="ok">可更新至 ${esc(releases[0].version)}</span>` : ''}</div>
    ${item ? `<div class="release-info"><b>${esc(item.version)} · ${esc(item.date)}</b>
      <small>${esc(item.models.join(' / '))} · ${esc(item.commit.slice(0,8))}</small>
      <p id="release-notes">${esc(item.notes)}</p><small>SHA-256 · ${esc(item.hash)}</small></div>` : ''}
    ${releaseStatus ? `<div role="status">${esc(releaseStatus)}</div>` : ''}
    <div class="actions">${item ? btn('download-release','下载所选固件',!fetching)+btn('flash-release','刷写所选固件',flashable,'primary') : ''}
    ${s.capabilities.firmware ? btn('flash','本地 BIN…',flashable) : ''}</div>
    <small>${s.connected ? '刷写前请在顶栏断开连接。' : ''}请先备份配置并核对机身标签，进入 Bootloader 后再选择串口。升级期间禁止断电。</small>`)
}

async function loadRelease(action) {
  if (fetching) return
  const item = currentRelease()
  const loading = action==='releases'
  fetching = true
  releaseStatus = loading ? '正在读取 GitHub 发布清单…' : '正在下载并校验固件…'
  render(cps.state)
  try {
    if (loading) {
      releases = await fetchManifest()
      chosen = releases[0].version
      releaseStatus = ''
    } else {
      const file = await fetchFirmware(item)
      if (action==='download-release') {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(file)
        link.download = item.file
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      } else if (page==='device' && !dialog.open && !cps.state.connected && !cps.state.busy) {
        await firmware(file,item)
      }
      releaseStatus = `${item.version} SHA-256 校验通过`
    }
  } catch (error) {
    if (loading) { releases = []; chosen = '' }
    releaseStatus = error.message
  } finally {
    fetching = false
    if (page==='device') render(cps.state)
  }
}
function toolsPage(s) {
  const {font,bootImage} = s.capabilities
  const upgrade = releasePanel(s)
  const fonts = panel('中文字库','backup',`
    <p>请确认设备与字库兼容，写入时保持连接。</p>
    <div class="actions"><a href="../fonts/cn_font.bin" download>下载中文字库</a>
    ${font ? btn('font','选择字库…',resourcesReady(s)) : '<small>当前不可写入</small>'}</div>`)
  const boot = bootImage ? panel('开机画面','device',`
    <p>单色画面 · 128 × 64 像素</p>
    ${bootPreview ? `<img class="boot" src="${esc(bootPreview.url)}" alt="开机画面预览">` : ''}
    <div class="actions">${btn('boot-read','读取画面',resourcesReady(s))}${btn('boot-preview','选择图片…')}
    ${btn('boot-write','写入画面',resourcesReady(s) && !!bootPreview?.local,'primary')}</div>`) : ''
  return `<div class="grid maintenance">${upgrade}<div class="stack">${fonts}${boot}</div></div>`
}

// Preserve focus and ongoing pointer clicks when a setting is committed on blur.
function syncSettings(s) {
  if (page !== 'settings' || !s.settings || !main.querySelector('.fields')) return false
  const fields = s.settings.flatMap(group => group.fields)
  const inputs = main.querySelectorAll('[data-field]')
  if (inputs.length !== fields.length || fields.some((f,i) => f.key !== inputs[i].dataset.field)) return false
  inputs.forEach((input,i) => {
    const field = fields[i]
    if (input.dataset.draft && !input.validity.valid) return
    if (field.type === 'checkbox') input.checked = !!field.value
    else if (String(field.value) !== input.value) input.value = field.value ?? ''
    input.disabled = !!field.readonly
  })
  return true
}

const views = {device:devicePage, channels:channelsPage, contacts:contactsPage, settings:settingsPage}
function render(s) {
  const nav = $('nav')
  if (!nav.childElementCount) {
    nav.innerHTML = Object.entries(pages).map(([key,label]) =>
      `<button aria-label="${label}" data-action="page-${key}">${icon(key)}${label}</button>`).join('')
  }
  nav.querySelector('[aria-current]')?.removeAttribute('aria-current')
  nav.querySelector(`[data-action="page-${page}"]`).setAttribute('aria-current','page')
  if (main.dataset.page === page) rememberPosition()
  main.dataset.page = page
  const connected = s.connected ? s.supported ? 'ok' : 'warn' : 'muted'
  const nextTheme = theme === 'light' ? 'dark' : 'light'
  const header = `<span class="status ${connected}">${s.connected ? s.supported ? '已连接' : '未验证' : '未连接'}</span>
    <span class="muted truncate">${esc(s.connected ? s.device?.version || '' : '')}</span>
    <div class="spacer"></div>${connectButton(s)}
    ${btn('read','读取配置',ready(s),'','read')}${btn('prepare','差异预览',false)}${btn('write','写入设备',false,'primary','write')}
    <button class="flat" data-action="theme" aria-label="切换到${nextTheme === 'dark' ? '深' : '浅'}色模式">${icon(nextTheme)}</button>`
  if (previousHeader !== header) {
    $('header').innerHTML = header
    previousHeader = header
  }
  const prepare = $('header [data-action=prepare]')
  prepare.disabled = !s.canWrite
  $('header [data-action=write]').disabled = !s.canWrite
  $('header [data-action=write]').textContent = s.cloning ? '写入设备（克隆）' : '写入设备'
  const busy = s.busy
  const error = localError || s.error
  const progress = busy ? `<div class="row" role="status">${esc(busy.label)}
    <progress ${busy.total ? `max="${busy.total}" value="${busy.done}"` : ''}></progress>
    ${busy.total ? Math.round(100 * busy.done / busy.total) + '%' : ''}</div>` : ''
  const notice = !s.canSerial ? '<div class="warn">当前环境无法访问串口。请使用 HTTPS 或 localhost，并在桌面版 Chrome 或 Edge 中打开。</div>' : ''
  $('#alerts').innerHTML = progress || (error ? `<div class="error" role="alert">${esc(error)}</div>` : notice)
  $('header').inert = main.inert = $('nav').inert = !!busy
  if (dialog.open) {
    $('#dialog-status').innerHTML = progress || esc(error)
    $('dialog fieldset').disabled = !!busy
    $('dialog button[type=submit]').disabled = !!busy
    $('dialog button[data-action=cancel]').disabled = !!busy
  }
  if (!busy && !grid.committing && !syncSettings(s)) {
    const [top,x,y] = positions.get(page) || [0,0,0]
    const files = page === 'channels' && s.channels ? `<div class="actions">
      ${btn('channels-in','导入文件')}${btn('csv','导出 CSV')}${s.capabilities.excel ? btn('xlsx','导出 Excel') : ''}</div>` : ''
    main.innerHTML = `<div class="title"><h1>${pages[page]}</h1>${files}</div>${views[page](s)}`
    for (const details of main.querySelectorAll('details')) details.open = expanded.has(details.id)
    mountResults(s)
    grid.restore()
    if ($('#contact-query')) filterContacts()
    main.scrollTop = top
    $('main .scroll')?.scrollTo(x,y)
    updateSelection()
    syncSection()
  }
  const last = s.logs.at(-1)
  $('footer').innerHTML = `<div class="row">${btn('logs',`操作日志 (${s.logs.length}) ${logsOpen ? '⌄' : '⌃'}`,true,'flat','log')}
    <span class="truncate muted">${esc(last?.message)}</span>
    <strong role="status" class="spacer ${s.diff.length ? 'warn' : 'muted'}">${s.diff.length ? s.diff.length + ' 项变更' : s.cloning ? '待克隆' : s.channels ? '无变更' : '未载入配置'}</strong></div>
    ${logsOpen ? `<div id="logs">${btn('copy-log','复制日志',!busy,'flat')}${s.logs.map(l => `<div class="${esc(l.level)}"><time>${esc(l.time)}</time><span>${esc(l.message)}</span></div>`).join('') || '暂无操作记录'}</div>` : ''}`
  if (logsOpen) $('#logs').scrollTop = $('#logs').scrollHeight
}

function modal(title, content, submit, action, dangerous = false) {
  submitAction = action
  dialog.innerHTML = `<form><h2 id="dialog-title">${esc(title)}</h2>
    <fieldset class="dialog-content stack">${content}</fieldset>
    <div class="error" id="dialog-status" role="alert"></div>
    <div class="row"><div class="spacer"></div>${btn('cancel','取消')}
    <button type="submit" class="${dangerous ? 'danger' : 'primary'}">${esc(submit)}</button></div></form>`
  dialog.showModal()
}
function confirmChange(title, message, action) {
  modal(title,`<p>${esc(message)}</p>`,'确认',action,true)
}
async function run(action) {
  localError = ''
  try {
    return await action()
  } catch (error) {
    localError = error.message || String(error)
    render(cps.state)
  }
}
function choose(accept, callback) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.onchange = () => input.files.length && run(() => callback(input.files[0]))
  input.click()
}
function replaceConfig(action) {
  const apply = async () => {
    await action()
    if (!cps.state.error) {
      resetSelection()
      main.scrollTop = 0
      main.querySelector('.scroll')?.scrollTo(0,0)
      main.querySelectorAll('[data-draft]').forEach(input => delete input.dataset.draft)
    }
    render(cps.state)
  }
  if (cps.state.channels) confirmChange('替换当前配置','此操作将替换本页的配置和未写入的更改。请先导出备份。',apply)
  else return apply()
}
function edit(ids) {
  const s = cps.state
  const first = s.channels.find(c => c.id === ids[0])
  const batch = ids.length > 1
  const fields = s.channelFields.filter(f => f.key !== 'id' && (!batch || !f.readonly))
  const initial = new Map()
  const info = batch ? `<p>仅修改勾选的字段。初始值来自信道 ${first.id}。目标编号为 ${ids.join('、')}。</p>` : ''
  modal(batch ? `批量编辑 · ${ids.length} 个信道` : `编辑信道 ${first.id}`, `
    ${info}<div class="fields">${fields.map((f,i) => inputField(f,first[f.key],`c${i}`,batch)).join('')}</div>
    <p>频率单位 MHz，频差由收发频率自动计算。CTCSS 示例为 67.0，DCS 示例为 023。</p>`,
    '应用到配置',async () => {
      const patch = {}
      fields.forEach((f,i) => {
        const input = $('#c' + i)
        if (input.disabled) return
        const value = fieldValue(input,f)
        if (batch || value !== initial.get(f.key)) patch[f.key] = value
      })
      if (!Object.keys(patch).length) throw Error('请先选择并修改字段。')
      await cps.editChannels(ids,patch)
    })
  fields.forEach((f,i) => initial.set(f.key,fieldValue($('#c' + i),f)))
  if (!batch) {
    const rx = $('dialog [data-field=rx]'), tx = $('dialog [data-field=tx]')
    const offset = $('dialog [data-field=offset]')
    const update = () => {
      try {
        const delta = parseMHz(tx.value || (first.tx || rx.value)) - parseMHz(rx.value)
        offset.value = (delta>0 ? '+' : '') + (delta/100000).toFixed(5)
      } catch { offset.value = '' }
    }
    rx.oninput = tx.oninput = update
    update()
  }
}
async function previewWrite() {
  const diff = await cps.prepareWrite()
  modal('写入预览',`
    <p>${esc(cps.state.device.version)} · 目标机可编辑字段共 ${diff.length} 项变更</p>
    <div class="scroll"><table><thead><tr><th>项目</th><th>目标机</th><th>写入值</th></tr></thead>
    <tbody>${diff.map(d => `<tr><td>${esc(d.label)}</td><td>${esc(d.before)}</td><td>${esc(d.after)}</td></tr>`).join('')}</tbody></table></div>`,
    '写入设备',() => cps.write(),true)
}
async function firmware(file,release) {
  const {hash} = await inspectFirmware(file,release)
  const compatible = release?.models ?? models
  modal('确认固件升级',`
    <p>${esc(file.name)} · ${file.size} 字节</p>
    <p class="mono">SHA-256 · ${esc(hash)}</p>
    <p>${release ? '已匹配发布清单' : '本地文件未匹配发布清单，请自行核对来源及摘要。'}</p>
    <label>机身型号<select id="model" required><option value="">请选择机身标签上的型号</option>${compatible.map(m => option(m,m)).join('')}</select></label>
    <p class="warn">串口无法自动核对机身型号。型号或固件错误、升级中断均可能导致设备无法启动。</p>
    <label><input type="checkbox" required>我已核对机型和固件，设备已进入 Bootloader 模式。</label>`,
    '选择串口并升级',() => cps.flashFirmware(file,$('#model').value,release),true)
}
function manageMembers(s, listId) {
  const active = s.channels.filter(c => c.rx)
  const member = c => +c.scanList === listId || +c.scanList === 25
  modal('管理扫描列表 ' + listId, `
    <p>勾选会将信道从原列表移入本列表。取消勾选会关闭该信道的扫描。参与全部列表的信道请在信道表中修改。</p>
    <div class="row"><input type="search" id="member-query" aria-label="搜索成员" placeholder="搜索编号、名称或频率">
      <label><input type="checkbox" id="members-only">仅看已选</label><output id="member-count"></output></div>
    <div class="scroll" id="member-rows">${active.map(c => `<label class="toolbar">
      <input id="member-${c.id}" type="checkbox" ${member(c) ? 'checked' : ''} ${+c.scanList === 25 ? 'disabled' : ''}>
      ${c.id} · ${esc(c.name)} · ${esc(c.rx)} MHz
      <small class="spacer">${+c.scanList === 25 ? '全部列表' : +c.scanList ? '列表 ' + esc(c.scanList) : '关闭'}</small></label>`).join('') || '没有可用信道'}</div>`,
    '应用到配置',async () => {
      const add = [], remove = []
      for (const c of active) {
        const checked = $('#member-' + c.id).checked
        if (checked !== member(c)) (checked ? add : remove).push(c.id)
      }
      if (add.length || remove.length) cps.updateMembership(listId,add,remove)
    })
  filterMembers()
}

function filterMembers() {
  const term = $('#member-query').value.trim().toLowerCase()
  let total = 0, visible = 0
  for (const row of dialog.querySelectorAll('#member-rows label')) {
    const checked = row.querySelector('input').checked
    if (checked) total++
    row.hidden = ($('#members-only').checked && !checked) || !row.textContent.toLowerCase().includes(term)
    if (!row.hidden) visible++
  }
  $('#member-count').textContent = `显示 ${visible} · 已选 ${total}`
}

function navigate(next, push = true) {
  if (!Object.hasOwn(pages,next) || next === page) return
  const invalid = main.querySelector('[data-draft]:invalid')
  if (invalid) {
    if (!push) history.pushState({workspace:page},'')
    invalid.reportValidity()
    return
  }
  rememberPosition()
  page = next
  if (push) history.pushState({workspace:page},'')
  render(cps.state)
  $('nav [aria-current]').focus({preventScroll:true})
}

history.replaceState({workspace:page},'')
window.addEventListener('popstate',event => {
  if (dialog.open || cps.state.busy || !grid.valid()) {
    history.pushState({workspace:page},'')
    if (!cps.state.busy) dialog.close()
    return
  }
  navigate(event.state?.workspace,false)
})

function syncSection() {
  if (!$('#groups')) return
  const panels = [...main.querySelectorAll('.panel')]
  const edge = main.querySelector('.title').getBoundingClientRect().bottom + 22
  // Several final groups can be visible together at the scroll limit.
  const atEnd = main.scrollTop + main.clientHeight >= main.scrollHeight - 1
  const current = panels[sectionIndex]?.getBoundingClientRect()
  if (!atEnd || !current || current.top < edge - 26) {
    sectionIndex = Math.max(0,panels.findLastIndex(panel => panel.getBoundingClientRect().top <= edge))
  }
  for (const button of main.querySelectorAll('[data-group]')) {
    button.setAttribute('aria-pressed',String(+button.dataset.group === sectionIndex))
  }
}
function jumpTo(index) {
  sectionIndex = index
  const target = main.querySelectorAll('.panel')[index]
  target.scrollIntoView({block:'start'})
  syncSection()
  target.querySelector('h2').tabIndex = -1
  target.querySelector('h2').focus({preventScroll:true})
}
main.addEventListener('scroll',syncSection)
main.addEventListener('toggle',event => {
  const details = event.target
  if (details.matches('details') && details.isConnected) {
    if (details.open) expanded.add(details.id)
    else expanded.delete(details.id)
  }
},true)

async function handle(action) {
  const s = cps.state
  const ids = [...selected]
  const group = s.scanLists.find(g => g.id === +list)
  if (action.startsWith('contact-')) return editContact(s.contacts,+action.slice(8))
  if (action.startsWith('remove-')) {
    const index = +action.slice(7)
    const contact = s.contacts[index]
    return confirmChange('移除联系人',`确认从通讯录移除 ${contact.id} · ${contact.name}？`,
      () => cps.setContacts(s.contacts.filter((_,i) => i !== index)))
  }
  if (action.startsWith('page-')) return navigate(action.slice(5))
  if (action.startsWith('edit-')) {
    edit([+action.slice(5)])
    dialog.addEventListener('close',() => {
      main.querySelector(`[data-action="${action}"]`)?.focus({preventScroll:true})
    },{once:true})
    return
  }
  if (action.startsWith('sort-')) {
    const key = action.slice(5)
    direction = order === key ? -direction : 1
    order = key
    render(s)
    $('#results .scroll').scrollTop = 0
    return
  }
  switch (action) {
    case 'theme':
      theme = theme === 'dark' ? 'light' : 'dark'
      document.documentElement.dataset.theme = theme
      try { localStorage.setItem('fusion-cps-theme',theme) } catch {}
      break
    case 'copy-log':
      await navigator.clipboard.writeText(s.logs.map(l=>l.time+' '+l.message).join('\n'))
      $('[data-action=copy-log]').textContent = '已复制'
      return
    case 'logs': logsOpen = !logsOpen; break
    case 'cancel': dialog.close(); break
    case 'connect': return cps.connect()
    case 'disconnect': return cps.disconnect()
    case 'read': return replaceConfig(() => cps.read())
    case 'prepare': return previewWrite()
    case 'write': return cps.write()
    case 'backup-in': return choose('.json',file => replaceConfig(() => cps.importBackup(file)))
    case 'automatic-out': return cps.exportAutomaticBackup()
    case 'backup-out': return cps.exportBackup()
    case 'calibration': return cps.exportCalibration()
    case 'channels-in':
      return choose(s.capabilities.excel ? '.csv,.xlsx' : '.csv',file =>
        confirmChange('导入信道',`从 ${file.name} 导入信道，已有数据可能被覆盖。建议先导出备份。`,async () => {
          await cps.importChannels(file)
          if (!cps.state.error) resetSelection()
        }))
    case 'csv': case 'xlsx': return cps.exportChannels(action)
    case 'reset': query = usage = list = ''; $('#results .scroll').scrollTo(0,0); break
    case 'deselect': rangeAnchor = null; selected.clear(); return updateSelection()
    case 'edit': return edit(ids)
    case 'add-contact': return editContact(s.contacts)
    case 'contacts-out': return cps.exportContacts()
    case 'contacts-in': return choose('.csv',file =>
      confirmChange('导入通讯录',`导入 ${file.name} 可能覆盖现有联系人。请先导出 CSV 备份。`,() => cps.importContacts(file)))
    case 'swap':
      return modal('交换信道内容',`
        <label>将信道 ${ids[0]} 与以下信道交换
          <input id="swap-target" type="number" min="1" max="${s.channels.length}" value="${ids[1] ?? ''}" required>
        </label>
        <p>两条信道的配置将互换，发射锁定状态保留在原槽位。可通过「差异预览」核对交换结果。</p>`,
        '确认交换',() => {
          const to = +$('#swap-target').value
          if (ids[0] === to) throw Error('请选择不同的目标信道。')
          return cps.moveChannel(ids[0],to)
        })
    case 'copy':
      return modal('复制信道 ' + ids[0],`
        <label>目标编号<input type="number" min="1" max="${s.channels.length}" id="destination" required></label>
        <p>目标信道如有配置将被覆盖。</p>`,'确认复制',() => {
          const to = +$('#destination').value
          if (ids[0] === to) throw Error('请选择不同的目标信道。')
          return cps.copyChannel(ids[0],to)
        })
    case 'clear': return confirmChange('清空所选信道',`将清空 ${ids.length} 个信道的配置。目标编号为 ${ids.join('、')}。`,async () => {
      await cps.clearChannels(ids)
      if (!cps.state.error) selected.clear()
    })
    case 'rename':
      return modal('重命名本地列表 ' + group.id,`<label>列表名称<input id="rename" value="${esc(group.name)}" required></label>`,
        '保存名称',() => cps.renameScanList(group.id,$('#rename').value))
    case 'members': return manageMembers(s,group.id)
    case 'releases': case 'download-release': case 'flash-release': return loadRelease(action)
    case 'flash': return choose('.bin',file => firmware(file,releases.find(r=>r.file===file.name)))
    case 'font': return choose('.bin',file =>
      confirmChange('确认写入字库',`将使用 ${file.name} 覆盖设备字库。请确认文件与设备匹配，并保持供电与连接。`,() => cps.writeFont(file)))
    case 'boot-preview': return choose('image/png,image/jpeg,image/bmp',async file => {
      bootPreview = null
      const result = await cps.previewBootImage(file)
      if (result?.url) bootPreview = {...result,local:true}
      render(cps.state)
    })
    case 'boot-read': bootPreview = await cps.readBootImage(); break
    case 'boot-write': return confirmChange('确认写入开机画面','将用当前预览替换设备开机画面。请保持供电与连接。',() => cps.writeBootImage())
  }
  render(cps.state)
}

document.addEventListener('click',event => {
  if (event.target.matches('[data-group]')) return jumpTo(+event.target.dataset.group)
  const action = event.target.closest('[data-action]')?.dataset.action
  if (action && !dialog.open && !grid.valid()) return
  if (['read','prepare','write'].includes(action) && main.querySelector('[data-draft]:invalid')) {
    main.querySelector('[data-draft]:invalid').reportValidity()
    return
  }
  if (action) run(() => handle(action))
})
// Ranges follow the visible sort order. Hidden selections are never implicit targets.
function selectRange(target, checked) {
  const boxes = [...main.querySelectorAll('[data-select]')]
  const start = boxes.findIndex(box => +box.dataset.select === rangeAnchor)
  const end = boxes.indexOf(target)
  if (start < 0 || end < 0) return
  for (const box of boxes.slice(Math.min(start,end),Math.max(start,end)+1)) {
    if (checked) selected.add(+box.dataset.select)
    else selected.delete(+box.dataset.select)
  }
}

main.addEventListener('click',event => {
  const box = event.target.closest('[data-select]')
  if (!box) return
  if (event.shiftKey) selectRange(box,box.checked)
  rangeAnchor = +box.dataset.select
})

document.addEventListener('keydown',event => {
  if (dialog.open || cps.state.busy || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
  const key = event.key
  if (key === '/' && !event.target.matches('input:not([type=checkbox]),select,textarea')) {
    const search = main.querySelector('input[type=search]')
    if (search) {
      event.preventDefault()
      search.select()
      search.focus()
    }
    return
  }
  if (page !== 'channels') return
  const row = event.target.closest('tr[data-id]')
  if (!row && event.target.id === 'query' && ['ArrowDown','Enter'].includes(key)) {
    event.preventDefault()
    $('#channels tbody button')?.focus()
    return
  }
  if (!row) return
  const box = row.querySelector('[data-select]')
  if (key === ' ' || key === 'Enter' || key === 'F2') {
    event.preventDefault()
    if (event.repeat) return
    if (key === ' ') box.click()
    else row.querySelector('button').click()
    return
  }
  const rows = row.parentElement.rows
  const step = Math.max(1,Math.floor($('#results .scroll').clientHeight / row.offsetHeight)-2)
  const index = row.sectionRowIndex
  const destinations = {Home:0, End:rows.length-1, ArrowUp:index-1, ArrowDown:index+1, PageUp:index-step, PageDown:index+step}
  if (!Object.hasOwn(destinations,key)) return
  event.preventDefault()
  const next = rows[Math.min(rows.length-1,Math.max(0,destinations[key]))]
  if (event.shiftKey) {
    rangeAnchor = +row.dataset.id
    selectRange(next.querySelector('[data-select]'),true)
    updateSelection()
  }
  next.querySelector('button').focus({preventScroll:true})
  const viewport = $('#results .scroll')
  const top = $('#channels thead th').getBoundingClientRect().bottom
  const bottom = viewport.getBoundingClientRect().top + viewport.clientHeight
  const rect = next.getBoundingClientRect()
  if (rect.top < top) viewport.scrollTop += rect.top - top
  else if (rect.bottom > bottom) viewport.scrollTop += rect.bottom - bottom
})

main.addEventListener('input',event => {
  if (event.target.dataset.field) event.target.dataset.draft = 'true'
  if (event.target.id === 'contact-query') {
    contactQuery = event.target.value
    main.querySelector('.scroll').scrollTop = 0
    return filterContacts()
  }
  if (event.target.id !== 'query') return
  query = event.target.value
  $('[data-action=reset]').disabled = !(query || list || usage)
  mountResults(cps.state)
  $('#results .scroll').scrollTop = 0
  updateSelection()
})
main.addEventListener('change',event => {
  const input = event.target
  const s = cps.state
  if (input.id==='release') {
    chosen = input.value
    releaseStatus = ''
    return render(s)
  }
  if (input.id==='offset-visible') {
    hideOffset = !input.checked
    return render(s)
  }
  if (input.dataset.select) {
    if (input.checked) selected.add(+input.dataset.select)
    else selected.delete(+input.dataset.select)
    return updateSelection()
  }
  if (input.id === 'select-all') {
    for (const c of filtered(s)) {
      if (input.checked) selected.add(c.id)
      else selected.delete(c.id)
    }
    return updateSelection()
  }
  if (input.dataset.field) {
    if (!input.reportValidity()) return
    delete input.dataset.draft
    const field = s.settings.flatMap(group => group.fields).find(f => f.key === input.dataset.field)
    return run(() => cps.setSetting(field.key,fieldValue(input,field)))
  }
  if (input.id === 'usage') usage = input.value
  else if (input.id === 'filter-list') list = input.value
  else return
  $('#results .scroll').scrollTo(0,0)
  render(s)
})
dialog.addEventListener('input',event => {
  if (event.target.matches('#member-query,#members-only,#member-rows input')) filterMembers()
})
dialog.addEventListener('change',event => {
  const toggle = event.target
  if (toggle.dataset.activate) $('#' + toggle.dataset.activate).disabled = !toggle.checked
})
dialog.addEventListener('cancel',event => {
  if (cps.state.busy) event.preventDefault()
})
dialog.addEventListener('submit',event => {
  event.preventDefault()
  if (cps.state.busy) return
  run(async () => {
    await submitAction()
    if (!cps.state.error) dialog.close()
    render(cps.state)
  })
})
window.addEventListener('beforeunload',event => {
  if (grid.dirty || cps.state.busy || cps.state.diff.length || main.querySelector('[data-draft]')) {
    event.preventDefault()
    event.returnValue = true
  }
})
cps.subscribe(render)
