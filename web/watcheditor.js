import { icon, escapeHTML as esc, kinds, color, dist } from './icons.js'
import { good, contactStyle, paintContactIcon } from './ui.js'
import { changeOrder, fieldHeaders, paintReadings, paintShading } from './watchcells.js'
import {
  limit,
  tabLimit,
  tabShortcut,
  patterns as corePatterns,
  securityPattern,
  identityPattern,
  extraFields,
  allKinds,
  groups,
  byField,
  fieldInfo,
  getPlan,
  decodePlan,
  encodePlan,
  watchMatch,
} from './watchplan.js'

import { reorderReadings } from './overviewfilters.js'

const tabs = { shelf: '方案', types: '筛选', fields: '数据列', marks: '标记', preview: '预览' }
const patterns = [...corePatterns, securityPattern, identityPattern]
const pictures = ['hulls/0', 'ore', 'hulls/10', 'plan/port3', 'hulls/9', 'hulls/213']
const captions = ['监测舰船变速', '矿脉与矿带', '运输与巡防', '站点与星门', '追缉对象与交战许可','舰级、舰型与全长']
const options = {
  interest: [
    ['all', '不限'],
    ['police', '治安'],
    ['lawful', '可交战'],
    ['incoming', '对我行动'],
  ],
  shading: [
    ['none', '无'],
    ['identity', '身份'],
    ['permit', '许可'],
    ['incoming', '对我行动'],
  ],
  relation: [
    ['all', '全部'],
    ['fleet', '仅同队'],
    ['outside', '仅非队友'],
  ],
  destination: [
    ['none', '不显示'],
    ['ports', '空间站与星门'],
    ['belts', '矿带'],
  ],
  marks: [
    ['normal', '常规', '沿用当前飞行视图的标记规则'],
    ['match', '跟随筛选', '保留列表中的目标和关键标记'],
    ['focus', '只看关键', '保留选中、锁定、航线和交战目标'],
  ],
}
const segmented = (key, arr) =>
  `<div class="watch-switch">${arr.map(([id, text, desc]) => `<button type="button" data-pref="${key}" data-value="${id}"><b>${text}</b>${desc ? '<small>' + desc + '</small>' : ''}</button>`).join('')}</div>`
const check = (key, label) =>
  `<label class="watch-checkbox"><input type="checkbox" data-pref="${key}"/>${label}</label>`
const tabEntries = Object.entries(tabs)
  .map(([id, label]) => `<button type="button" data-section="${id}">${label}</button>`)
  .join('')

function body() {
  return `<header class="watch-top">
 <span>${icon('overview', 20)}</span><strong id="watch-title">总览方案</strong>
 <small id="watch-region"></small>
 <button type="button" data-edit="close" aria-label="关闭" title="取消并关闭 [Esc]">${icon('close', 19)}</button>
 </header>
 <div class="watch-main">
 <section id="watch-shelf">
 <h3>起始方案</h3>
 <div id="watch-patterns">${patterns.map((t, i) => `<button data-pattern="${i}" type="button"><span>${pictures[i] === 'ore' ? good(0) : `<img alt="" src="media/${pictures[i]}.webp"/>`}</span><b>${t.name}</b><small>${captions[i]}</small></button>`).join('')}</div>
 <h3>我的方案 <small id="watch-cap"></small></h3>
 <div id="watch-saved"></div>
 <div class="watch-share">
 <button type="button" data-edit="read" title="读取本地的方案文件">${icon('dock', 15)} 导入</button>
 <input id="watch-import" type="file" accept="application/json,.json" hidden/>
 <button type="button" data-edit="write" title="只导出当前方案的设置">${icon('undock', 15)} 导出</button></div>
 <button class="os-entry" data-edit="identify" type="button" title="舰级图例与同尺对照">${icon('p:carrier',15)}舰型识别</button>
 <button class="os-entry" data-edit="share" type="button" title="分享已保存的方案、导出整套总览和恢复备份">${icon('watchWindows',15)}分享与备份</button>
 </section>
 <section id="watch-settings">
 <div class="watch-name"><label for="watch-name">名称</label><input id="watch-name" spellcheck="false" maxlength="20" autocomplete="off" placeholder="输入 1 到 10 个字"/>
 <button type="button" data-edit="copy">复制</button>
 <button type="button" data-edit="delete">删除</button></div>
 <div id="watch-pages">${tabEntries}</div>
 <div id="watch-body">
 <section id="watch-types">
 <h3>本地对象 <button type="button" data-edit="select-all">全选</button><button type="button" data-edit="clear">清空</button></h3>
 <label class="watch-search">${icon('search',14)}<input type="search" id="watch-search" maxlength="32" autocomplete="off" aria-label="查找本地对象类型" placeholder="查找对象或分组，例如星门"/><small id="watch-found"></small></label>
 <div id="watch-groups">${groups.map(([name, types], i) => `<div><button class="watch-category" type="button" data-category="${i}" title="切换整组">${name}</button>${types.map((type) => `<button data-pick="${type}" type="button" style="--glyph:${color[type]}">${icon(type, 14)}<span>${kinds[type]}</span></button>`).join('')}</div>`).join('')}</div>
 <h3>玩家关系 <small>仅对玩家舰船生效</small></h3>
 ${segmented('relation', options.relation)}
 <h3>交战状态 <small>与上方类型、玩家关系同时生效</small></h3>
 ${segmented('interest', options.interest)}
 <p class="watch-rule-note" id="watch-conditions"></p>
 <h3>最远距离 <small>单位 km，0 表示不限</small></h3>
 <div id="watch-radius">${segmented('range', [
   [0, '不限'],
   [10, '10'],
   [25, '25'],
   [50, '50'],
 ])}<input id="watch-range" aria-label="最远距离，公里" type="number" min="0" max="500" step="1" inputmode="numeric"></div>
 <div id="watch-toggles">${check('showDocked', '显示停靠舰船')}${check('keepLocks', '保留已锁定目标')}</div>
 </section>`
}

function further() {
  return `<section id="watch-columns">
 <h3>所选数据列 <small>保留 1 到 4 列，可调整次序</small></h3>
 <div id="watch-order"></div>
 <div id="watch-available">${extraFields.map(([key, , label, , unit]) => `<button type="button" data-field="${key}" title="${fieldInfo[key].hint}"><i></i>${label} <small>${unit}</small></button>`).join('')}</div>
 <h3>默认排序 <small>飞行时点击列名也可切换</small></h3>
 <div id="watch-rank"><select aria-label="默认排序列"></select><button type="button" data-edit="direction"></button></div>
 <p id="watch-unit"></p>
 </section>
 <section id="watch-marks">
 <h3>空间标记</h3>
 ${segmented('marks', options.marks)}
 <p>标记只控制视野中的图标。飞船、航迹、雷达和目标锁定不受影响。</p>
 <h3>总览底色</h3>
 ${segmented('shading', options.shading)}
 <p>只更改底色。身份文字与锁定、攻击提示始终独立显示。许可底色中，蓝色表示受保护，绿色表示允许交战，青色表示双边许可。</p>
 <h3>远方折航航点</h3>
 ${segmented('destination', options.destination)}
 <p>远方航点单列在本地对象下方，用实际距离与预计折航时长显示。它们不受本地距离筛选影响，也不能锁定。</p>
 </section></div>
 </section>
 <section id="watch-preview">
 <header><strong>航区实况</strong><small id="watch-count"></small></header>
 <canvas width="640" height="278" aria-label="本舰周边目标的水平投影"></canvas>
 <div class="watch-grid" id="watch-example"></div>
 <div id="watch-samples"></div>
 <p>按住 Ctrl 或 ⌘ 固定行位，点选目标锁定。松开后恢复排序。</p>
 </section>
 </div>
 <footer><output id="watch-status" role="status"></output><button type="button" data-edit="close">取消</button><button type="button" data-edit="commit">${icon('check', 16)}保存并使用</button></footer>`
}

// Orthographic contact plot. Scale the X/Y projection to the farthest
// matching return, but use the original 3D samples for range and sorting.
function plot(canvas, s, rows) {
  if (!canvas.offsetWidth || !s.me) return
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 640, 278)
  let radius = 10
  for (const e of rows) radius = Math.max(radius, Math.ceil(e.distance / 10) * 10)
  ctx.save()
  ctx.translate(320, 138)
  ctx.scale(2, 2)
  const range = radius + ' km'
  ctx.strokeStyle = '#608eab4a'
  ctx.lineWidth = 0.55
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath()
    ctx.ellipse(0, 0, i * 29, i * 14, 0, 0, 2 * Math.PI)
    ctx.stroke()
  }
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(126 * Math.cos(a), 63 * Math.sin(a))
    ctx.stroke()
  }
  ctx.fillStyle = '#89a9c2'
  ctx.font = '10px system-ui'
  ctx.fillText(range, -147, 58)
  ctx.fillText('N', -3, -59)
  const k = 112 / radius
  for (const e of rows) {
    const x = (e.x - s.me.x) * k,
      y = (e.y - s.me.y) * k * 0.5
    const z = y - ((e.z || 0) - (s.me.z || 0)) * k * 0.4
    ctx.fillStyle = color[e.kind] || '#b0cadd'
    ctx.strokeStyle = ctx.fillStyle
    ctx.globalAlpha = 0.45
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x, z)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.arc(x, z, 2.2, 0, 2 * Math.PI)
    ctx.fill()
    if (s.pinned?.(e.id) || s.selected === e.id) ctx.strokeRect(x - 4, z - 4, 8, 8)
  }
  ctx.fillStyle = '#e6fafc'
  ctx.beginPath()
  ctx.moveTo(0, -5)
  ctx.lineTo(4, 4)
  ctx.lineTo(0, 2)
  ctx.lineTo(-4, 4)
  ctx.fill()
  ctx.restore()
}

export function watchEditor(s, { library, apply }) {
  const node = document.createElement('dialog')
  node.id = 'watch-editor'
  node.setAttribute('aria-labelledby', 'watch-title')
  document.body.append(node)
  const find = (q) => node.querySelector(q),
    many = (q) => [...node.querySelectorAll(q)]
  let plan,
    index = -1,
    pattern = -1,
    remove = false,
    loaded = false,
    sequence = 0
  const narrow = matchMedia('(max-width:839px)')
  function begin() {
    if (loaded) return
    loaded = true
    node.innerHTML = body() + further()
    reorderReadings(find('#watch-example'),()=>plan,sync,matchMedia('(min-width:900px)'))
    node.addEventListener('click', action)
    node.addEventListener('input', onInput)
    node.addEventListener('change', onFile)
    node.addEventListener('cancel', () => ++sequence)
    narrow.addEventListener('change', () => {
      if (!node.open) return
      show(narrow.matches ? 'shelf' : 'types')
      sync()
    })
  }
  function show(key) {
    node.dataset.section = key
    for (const b of many('[data-section]')) b.setAttribute('aria-pressed', String(b.dataset.section === key))
    find('#watch-body').scrollTop = 0
    if (key === 'preview') tick()
  }
  function unique(name) {
    const occupied = (n) => library.plans.some((q) => q.name === n)
    if (!occupied(name)) return name
    const base = [...name].slice(0, 8).join('')
    for (let i = 2; i <= tabLimit + 1; i++) if (!occupied(base + i)) return base + i
  }
  function load(p, i = -1, t = -1) {
    sequence++
    index = i
    pattern = t
    plan = getPlan(p)
    if (i < 0) plan.name = unique(plan.name)
    find('#watch-name').value = plan.name
    find('#watch-search').value = ''
    filterTypes()
    remove = false
    show(narrow.matches ? 'shelf' : 'types')
    sync()
  }
  function open(i) {
    begin()
    const list = library.plans
    find('#watch-cap').textContent = list.length + ' / ' + tabLimit
    find('#watch-saved').innerHTML = list.length
      ? list
          .map(
            (p, j) =>
              `<button type="button" data-stored="${j}" title="${esc(p.name)}"><b>${esc(p.name)}</b><small>${tabShortcut(j)}</small></button>`,
          )
          .join('')
      : '<p>保存后可在总览里一键切换。</p>'
    if (list[i]) load(list[i], i)
    else load(patterns[0], -1, 0)
    node.showModal()
    find(index >= 0 ? '[data-stored="' + index + '"]' : '[data-pattern="0"]').focus({ preventScroll: true })
    tick()
  }
  function close() {
    sequence++
    if (node.open) node.close()
  }
  function tick() {
    if (!node.open || !s.scene || !s.me) return
    const region = find('#watch-region')
    const label = s.scene.sector.name
    if (region.textContent !== label) region.textContent = label
    const rows = s.entities.filter((e) => watchMatch(plan, s, e)).sort(byField(plan, s))
    const match = rows.length + ' 个本地对象'
    if (find('#watch-count').textContent !== match) find('#watch-count').textContent = match
    if (narrow.matches && node.dataset.section !== 'preview') return
    plot(find('canvas'), s, rows)
    const box = find('#watch-samples')
    if (!rows.length) {
      if (!box.querySelector('p')) box.innerHTML = '<p>没有符合条件的本地对象。</p>'
      return
    }
    if (box.querySelector('p')) box.replaceChildren()
    while (box.children.length > rows.length) box.lastElementChild.remove()
    for (const [i, e] of rows.entries()) {
      let row = box.children[i]
      if (!row) {
        row = document.createElement('div')
        row.className = 'watch-grid'
        row.innerHTML = '<i></i><span class="sample-name"></span><span></span><span class="readings"></span>'
        box.append(row)
      }
      const [glyph, name, range, cells] = row.children
      const mark = contactStyle(s,e)
      paintContactIcon(glyph,mark,14)
      const title = e.name + (mark.vessel ? ' · ' + mark.vessel.label : '')
      if (row.title !== title) {
        row.dataset.target = e.id
        row.title = title
        name.textContent = e.name
      }
      const text = e.docked ? '已停靠' : dist(e.distance)
      if (range.textContent !== text) range.textContent = text
      paintShading(row, plan, s, e)
      paintReadings(cells, plan, s, e)
    }
  }
  function issue(message) {
    const out = find('#watch-status')
    out.classList.toggle('problem', !!message)
    out.textContent =
      message ||
      [index < 0 ? '新方案' : '编辑中', plan.types.length + ' 类', plan.fields.length + ' 列'].join(' · ')
  }
  function invalid() {
    const title = plan.name.trim()
    if (!title || [...title].length > 10) return '名称需为 1 到 10 个字'
    if (!plan.types.length) return '请选择至少一类本地对象'
    if (!Number.isInteger(plan.range) || plan.range < 0 || plan.range > 500) return '距离需为 0 到 500 的整数'
    if (!getPlan(plan)) return '请检查方案参数和名称'
    if (library.plans.some((p, j) => j !== index && p.name === title)) return '已有同名方案，请换一个名称'
    if (index < 0 && library.plans.length >= tabLimit) return '最多 ' + tabLimit + ' 个方案，请先移除一项'
    return ''
  }
  function status() {
    const problem = invalid()
    find('[data-edit="commit"]').disabled = !!problem
    find('[data-edit="copy"]').disabled = index < 0 || !getPlan(plan) || library.plans.length >= tabLimit
    find('[data-edit="write"]').disabled = !getPlan(plan)
    const del = find('[data-edit="delete"]')
    del.disabled = index < 0
    del.textContent = remove ? '确认删除' : '删除'
    del.classList.toggle('confirm', remove)
    issue(problem)
  }
  function sync() {
    for (const b of many('button[data-pref]')) {
      const key = b.dataset.pref
      const value = plan[key] ?? (key === 'interest' ? 'all' : 'none')
      b.setAttribute('aria-pressed', String(String(value) === b.dataset.value))
    }
    find('#watch-conditions').textContent = {
      all: '按目标类型与玩家关系显示，适用于普通航行。',
      police: '保留巡防和执法单位、被追踪者、敌舰、公开标记、双边许可和对本舰行动的目标。',
      lawful: '仅列出本舰当前可合法交战的舰船。锁定和距离条件仍需单独满足。',
      incoming: '只看已锁定、正在追踪或攻击本舰的目标，以及在途信号的来源。',
    }[plan.interest || 'all']
    for (const c of many('input[data-pref]')) c.checked = plan[c.dataset.pref]
    for (const b of many('[data-pattern]'))
      b.setAttribute('aria-pressed', String(pattern === Number(b.dataset.pattern)))
    for (const b of many('[data-stored]'))
      b.setAttribute('aria-pressed', String(index === Number(b.dataset.stored)))
    for (const b of many('[data-pick]'))
      b.setAttribute('aria-pressed', String(plan.types.includes(b.dataset.pick)))
    for (const b of many('[data-category]')) {
      const types = visibleTypes(+b.dataset.category)
      const count = types.filter((key) => plan.types.includes(key)).length
      b.setAttribute('aria-pressed', count === types.length ? 'true' : count ? 'mixed' : 'false')
    }
    if (document.activeElement !== find('#watch-range'))
      find('#watch-range').value = Number.isFinite(plan.range) ? plan.range : ''
    renderFields()
    status()
    tick()
  }

  function renderFields() {
    const codes = plan.fields
    const tag = codes.join(',')
    for (const b of many('[data-field]')) {
      const position = codes.indexOf(b.dataset.field)
      b.setAttribute('aria-pressed', String(position !== -1))
      b.querySelector('i').textContent = position < 0 ? '+' : position + 1
      b.disabled = position >= 0 && codes.length === 1
    }
    if (node.dataset.fields !== tag) {
      node.dataset.fields = tag
      node.dataset.columns = codes.length
      node.style.setProperty('--watch-cols', codes.length)
      find('#watch-samples').replaceChildren()
      find('#watch-order').innerHTML = codes
        .map((key, i) => {
          const text = fieldInfo[key].label
          return `<div><button type="button" data-left="${i}" aria-label="左移${text}" ${i ? '' : 'disabled'}>${icon('left', 13)}</button>
       <b title="${text}">${fieldInfo[key].short}</b><button type="button" data-right="${i}" aria-label="右移${text}" ${i === codes.length - 1 ? 'disabled' : ''}>${icon('right', 13)}</button></div>`
        })
        .join('')
      find('#watch-rank select').innerHTML = ['distance', 'name', ...codes]
        .map((key) => `<option value="${key}">${fieldInfo[key].label}</option>`)
        .join('')
    }
    find('#watch-rank select').value = plan.sort
    find('[data-edit="direction"]').textContent = plan.ascending ? '↑ 升序' : '↓ 降序'
    find('#watch-unit').textContent = fieldInfo[plan.sort].title
    const example = find('#watch-example')
    const text = fieldHeaders(plan)
    if (example._text !== text) {
      example.innerHTML = text
      example._text = text
    }
  }
  function visibleTypes(index) {
    return groups[index][1].filter(key=>!find('[data-pick="' + key + '"]').hidden)
  }
  function filterTypes() {
    const query = find('#watch-search').value.trim().toLowerCase()
    let count=0
    for (const b of many('[data-category]')) {
      const [group,types] = groups[+b.dataset.category]
      for (const type of types) {
        const target = find('[data-pick="' + type + '"]')
        target.hidden = !!query && !(group + ' ' + type + ' ' + kinds[type]).toLowerCase().includes(query)
        if (!target.hidden) count++
      }
      b.parentElement.hidden = !visibleTypes(+b.dataset.category).length
      b.title = query ? '切换组内匹配项' : '切换整组'
    }
    find('#watch-found').textContent = query ? count + ' 项' : ''
    for (const op of ['select-all','clear']) {
      const target = find('[data-edit="'+op+'"]')
      target.disabled = count === 0
      target.title = query ? '只影响搜索结果' : '全部本地对象'
    }
  }
  function onInput(ev) {
    if (ev.isComposing) return
    const b = ev.target
    remove = false
    if (b.id === 'watch-search') {
      filterTypes()
      return sync()
    }
    if (b.id === 'watch-name') {
      plan.name = b.value
      return status()
    }
    if (b.id === 'watch-range') plan.range = b.valueAsNumber
    else if (b.type === 'checkbox') plan[b.dataset.pref] = b.checked
    else if (b.matches('#watch-rank select')) plan.sort = b.value
    else return
    sync()
  }
  async function onFile(ev) {
    const input = ev.target
    if (input.id !== 'watch-import') return
    const file = input.files?.[0]
    if (!file) return
    const read = ++sequence
    input.value = ''
    let q
    try {
      if (file.size <= 8192) q = decodePlan(await file.text())
    } catch {}
    if (read !== sequence || !node.open) return
    if (!q) return issue('无法读取，请使用星潮导出的方案文件')
    load(q)
    if (narrow.matches) show('types')
    issue(invalid() || '已载入预览，保存后生效')
  }
  function action(ev) {
    const b = ev.target.closest('button')
    if (!b) return
    const d = b.dataset
    if (d.edit === 'close') return close()
    if (d.edit === 'identify') return s.overviewDesk?.guide.open()
    if (d.edit === 'share') return s.overviewDesk?.share.open(index < 0 ? undefined : index)
    sequence++
    if (d.edit !== 'delete') remove = false
    if (d.pattern != null || d.stored != null) {
      if (d.pattern != null) load(patterns[+d.pattern], -1, +d.pattern)
      else load(library.plans[+d.stored], +d.stored)
      if (narrow.matches) show('types')
      return
    }
    if (d.section) {
      show(d.section)
      return status()
    }
    if (d.pref) plan[d.pref] = d.pref === 'range' ? +d.value : d.value
    if (d.pick || d.category != null) {
      const keys = d.pick ? [d.pick] : visibleTypes(+d.category)
      const all = keys.every((k) => plan.types.includes(k))
      plan.types = all ? plan.types.filter((k) => !keys.includes(k)) : [...new Set([...plan.types, ...keys])]
    }
    if (d.field) {
      const col = d.field
      if (plan.fields.includes(col)) {
        if (plan.fields.length === 1) return
        plan.fields = plan.fields.filter((k) => k !== col)
        if (plan.sort === col) {
          plan.sort = 'distance'
          plan.ascending = true
        }
      } else {
        if (plan.fields.length === limit) return issue('最多 4 列，请先取消一列')
        plan.fields.push(col)
      }
    }
    if (d.left != null || d.right != null) {
      const from = +(d.left ?? d.right)
      const to = from + (d.left != null ? -1 : 1)
      if (to < 0 || to >= plan.fields.length) return
      const [field] = plan.fields.splice(from, 1)
      plan.fields.splice(to, 0, field)
      sync()
      find('[data-field="' + field + '"]').focus({ preventScroll: true })
      return
    }
    if (d.order) changeOrder(plan, d.order)
    switch (d.edit) {
      case 'delete': {
        if (index < 0) return
        if (!remove) {
          remove = true
          status()
          return issue('再按一次，移除「' + library.plans[index].name + '」')
        }
        close()
        const active = library.active
        return apply(
          library.plans.filter((q, j) => j !== index),
          index === active ? -1 : active > index ? active - 1 : active,
        )
      }
      case 'commit': {
        if (invalid()) return issue(invalid())
        const updated = library.plans.slice()
        const next = index < 0 ? updated.length : index
        updated[next] = getPlan(plan)
        close()
        return apply(updated, next)
      }
      case 'select-all':
      case 'clear': {
        const view = new Set(groups.flatMap((_,i)=>visibleTypes(i)))
        plan.types = allKinds.filter(t=>view.has(t) ? d.edit==='select-all' : plan.types.includes(t))
        break
      }
      case 'direction':
        plan.ascending = !plan.ascending
        break
      case 'copy':
        load(plan)
        if (narrow.matches) show('types')
        find('#watch-name').select()
        return
      case 'read':
        find('#watch-import').click()
        return
      case 'write': {
        const file = new Blob([encodePlan(plan)], { type: 'application/json' })
        const a = document.createElement('a')
        a.download = 'starwake-overview.json'
        a.href = URL.createObjectURL(file)
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10000)
        return
      }
    }
    sync()
  }
  // Keep Space, Enter and flight shortcuts inside the native modal. Do
  // not prevent default keyboard activation, text input, Tab or Escape.
  for (const type of ['keydown', 'keyup'])
    window.addEventListener(
      type,
      (ev) => {
        if (node.open) ev.stopImmediatePropagation()
      },
      true,
    )
  return { open, tick, close }
}
