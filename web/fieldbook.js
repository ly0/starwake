import { customsModule } from './fieldtypes.js'
import { fieldStudio } from './fieldbook.studio.js'
import { signalDesk } from './fieldbook.court.js'

const by = (id) => document.getElementById(id)
const compact = matchMedia('(max-width:1080px)')
const quiet = matchMedia('(prefers-reduced-motion:reduce)')
const family = [
  ['军团设施', '主权与辖区', '导航与采收', '行星轨道'],
  ['行星基地', '指挥中心'],
  ['补给与作业', 'depot', 'tractor', 'siphon', 'pin', 'assay'],
  ['航行与干扰', 'leap', 'flare', 'quiet', 'snare', 'veil'],
  ['巡察与警戒', 'lens', 'ear', 'radio', 'proxy', 'observer'],
  ['货物保管', 'bin', 'hold', 'vault', 'log'],
]
const nodes = (id) => Array.from(by(id).querySelectorAll('button'))
function tag(name, text) {
  const node = document.createElement(name)
  if (text !== undefined) node.textContent = text
  return node
}
function button(title, current, onChoose) {
  const b = tag('button', title)
  b.type = 'button'
  b.setAttribute('aria-current', String(current))
  b.addEventListener('click', onChoose)
  return b
}
function image(id) {
  const img = tag('img')
  img.alt = ''
  img.src = portrait(id)
  return img
}
const portrait = (id) => 'art/mill/' + id + '.webp'
const groupOf = (a) => a.family || a.role
const full = (a) => [a.maker, a.label, a.serial].filter(Boolean).join(' ')
const mark = (a) =>
  a.role === 'tower'
    ? ['', '小型', '中型', '大型'][a.stats.size] + '　' + a.maker + ' ' + a.serial
    : a.family
      ? a.label.replace('指挥中心', '')
      : a.maker + ' ' + a.serial
const amount = (n) => n.toLocaleString('zh-CN', { maximumFractionDigits: 3 })
const distance = (m) => (m >= 1000 ? amount(m / 1000) + ' km' : amount(m) + ' m')
function span(n) {
  for (const [d, unit] of [
    [86400, '天'],
    [3600, '小时'],
    [60, '分钟'],
  ]) {
    if (n >= d && n % d === 0) return n / d + ' ' + unit
  }
  return n ? n + ' 秒' : '立即'
}
function card(a, sendExample) {
  const { stats: q, placement: v } = a
  const retired = !a.family && !v.station && !v.life && a.role !== 'proxy'
  by('series').textContent =
    (a.family || (v.station ? '仅限站内组装' : retired ? '已退役 · 收藏交易' : '个人设施')) +
    '　/　' +
    a.id
  by('title').textContent = (a.label + ' ' + a.serial).trim()
  by('factory').textContent = a.maker + '　·　' + a.parts.length + ' 个部件'
  by('usage').textContent = v.text
  by('facts').replaceChildren()
  const section = (title, rows) => {
    const dl = tag('dl')
    for (const [name, value] of rows) {
      if (value == null || value === false) continue
      const line = tag('div')
      line.append(tag('dt', name), tag('dd', value))
      dl.append(line)
    }
    if (dl.childElementCount) by('facts').append(tag('h3', title), dl)
  }
  if (a.family) {
    const ground = a.role === 'center'
    if (a.role === 'hub') {
      signalDesk(by('facts'), sendExample)
      section('辖区中枢', [
        ['外缘半径', distance(45000)],
        ['信号半径', distance(q.radius)],
        ['进入机库', '无泊位'],
        ['接管入口', '远港设施 → 接管链'],
      ])
    }
    const customs = a.role === 'customs'
    const well = a.role === 'derrick'
    const manual=well||a.role==='passage'
    const tower = a.role === 'tower'
    section(ground ? '建造条件' : '锚定条件', [
      ['使用区域', a.zone],
      ['部署人', ground ? '殖民者' : '军团执行官'],
      ['军团年龄', !ground && '满 7 天'],
      ['锚定用时', !ground && span(v.wait)],
      ['解除锚定', manual || a.radio ? span(well?259200:2700) : tower && span(Math.floor(q.unanchor / 1000))],
      ['改造启动', customs && span(900)],
      ['委托送达', ground && '250 CR'],
      ['控制运算量', (ground || tower) && amount(q.cpu) + ' tf'],
      ['电力输出', (ground || tower) && amount(q.mw) + ' MW'],
      ['存储容量', (ground || tower) && amount(q.storage) + ' m³'],
    ])
    section('作业参数', [
      ['单位体积', amount(a.volume / 1000) + ' m³'],
      ['供能消耗', tower && amount(q.fuel) + ' 块 / 小时'],
      ['每日备料', tower && amount(q.fuel * 24) + ' 块'],
      ['包络直径', tower && distance(2 * q.rim)],
      ['护盾', tower && amount(q.shield)],
      ['装甲', tower && amount(q.armor)],
      ['结构', tower && amount(q.hp)],
      ['采收周期', well && span(q.wellCycle)],
      ['每周期耗气', well && amount(q.gasUse) + ' 单位'],
      ['井口容量', well && amount(q.wellCap) + ' m³'],
      ['服务位', q.services > 0 && String(q.services)],
      ['使用距离', a.role === 'passage' && '≤ 2,500 m'],
      ['工程规模', customs && '4 种材料 × 8'],
    ])
    if (a.radio) {
      const { service, hub, startup, fuel, rim } = a.radio
      const jammer = a.role === 'barrier'
      section('航路管制', [
        ['外缘半径', distance(rim)],
        ['信号半径', distance(q.radius)],
        ['星系名额', jammer ? '3 座 · 1 座开机' : '1 座'],
        ['内置服务', service],
        ['辖区升级', hub],
        ['开机消耗', amount(startup) + ' 块'],
        ['每小时', amount(fuel) + ' 块'],
        ['预热', jammer && span(300)],
        ['工作指示', jammer ? '琥珀扫频 → 紫光' : '灯核与内弧亮起'],
      ])
      section('自动修复', [
        ['满功率护盾', amount(q.shield*4) + ' HP'],
        ['满功率装甲', amount(q.armor*4) + ' HP'],
        ['低功率外层', amount(q.shield) + ' HP / 层'],
        ['结构', amount(q.hp) + ' HP'],
        ['全层抗性', '20%'],
        ['伤害上限', amount(q.rate) + ' HP/s'],
        ['修复用时', span(900)],
        ['暂停阈值', amount(q.rate/10) + ' HP/s'],
      ])
    }
    if(manual) section('现场远修',[
      ['外缘半径',distance(well?25000:7000)],
      ['信号半径',distance(q.radius)],
      ['满功率护盾',amount(q.shield*4)+' HP'],
      ['满功率装甲',amount(q.armor*4)+' HP'],
      ['低功率外层',amount(q.shield)+' HP / 层'],
      ['两层抗性','75%'],
      ['结构',amount(q.hp)+' HP'],
      ['强化恢复','修满护盾或装甲'],
    ])
    return
  }
  if (!retired && !v.station)
    section('部署条件', [
      ['启动时间', span(v.wait)],
      ['有效期', v.life > 0 && span(v.life)],
      ['距站或星门', a.role !== 'proxy' && '≥ ' + v.gate + ' km'],
      ['同类间隔', v.gap > 0 && '≥ ' + v.gap + ' km'],
      ['回收方式', a.role !== 'proxy' && (v.spent ? '一次性' : '允许回收')],
    ])
  section('作业参数', [
    ['单位体积', amount(a.volume / 1000) + ' m³'],
    ['存储容量', q.storage > 0 && amount(q.storage) + ' m³'],
    ['作用距离', q.reach > 0 && !retired && distance(q.reach)],
    ['牵滞范围', q.scramble > 0 && distance(q.scramble)],
    ['牵引速度', q.pull > 0 && amount(q.pull) + ' m/s'],
    ['传感强度', v.sensor > 0 && !retired && amount(v.sensor)],
  ])
  section('防护', [
    ['护盾', q.shield > 0 && amount(q.shield)],
    ['装甲', q.armor > 0 && amount(q.armor)],
    ['结构值', q.hp > 0 && amount(q.hp)],
  ])
}

let noticeTimer
function toast(text) {
  clearTimeout(noticeTimer)
  by('notice').textContent = text
  by('notice').hidden = false
  noticeTimer = setTimeout(() => {
    by('notice').hidden = true
  }, 2000)
}
function library(open) {
  const visible = compact.matches && open
  by('library').classList.toggle('active', visible)
  by('open').setAttribute('aria-expanded', String(visible))
  by('shade').hidden = !visible
  for (const el of document.querySelectorAll('main,#card,header')) el.inert = visible
  if (visible) by('query').focus()
}
by('open').onclick = () => library(true)
by('close').onclick = by('shade').onclick = () => {
  library(false)
  by('open').focus()
}
compact.addEventListener('change', () => library(false))

async function start() {
  const roster = await fetch('fieldbook.json').then((r) => r.json())
  const layouts = [...new Set(roster.filter((a) => a.role === 'tower').map(groupOf))]
  if (layouts.length) family.splice(1, 0, ['轨月控制塔', ...layouts])
  const records = new Map(roster.map((a) => [a.id, a]))
  const groups = new Map(
    family.flatMap(([, ...roles]) =>
      roles.map((role) => [role, roster.filter((a) => groupOf(a) === role)]),
    ),
  )
  const modes = ['model', 'parts', 'compare']
  const angles = ['orbit', 'side', 'top', 'front']
  let active,
    kit = [],
    pending,
    studio,
    key = '',
    axis = 'orbit',
    revision = 0
  const options = { mode: 'model', part: 0, only: false, spread: 0.82, ink: false, run: !quiet.matches }
  let issue = false
  function path() {
    const base = [active.id, options.bare ? 'frame' : options.mode, axis, +options.ink]
    if (options.mode === 'parts')
      base.push(options.part, +options.only, Math.round(options.spread * 100))
    while (
      options.mode !== 'parts' &&
      base.length > 1 &&
      (base.at(-1) === 0 || base.at(-1) === 'orbit' || base.at(-1) === 'model')
    )
      base.pop()
    return '#' + base.join('/')
  }
  function remember() {
    const hash = path()
    if (location.hash !== hash) history.replaceState(null, '', hash)
  }
  function display(axisName, zoom) {
    axis = axisName
    for (const btn of nodes('axes')) btn.setAttribute('aria-pressed', String(btn.dataset.axis === axis))
    by('pose').textContent =
      { orbit: '透视', side: '侧视', top: '俯视', front: '正视' }[axis] + '　× ' + zoom.toFixed(2)
    remember()
  }
  function pick(id, part) {
    if (options.mode === 'compare') return select(records.get(id), 'compare')
    if (part && options.mode === 'model') select(active, 'parts', part)
    else setPart(part)
  }
  function labels(rects) {
    const box = by('captions')
    box.replaceChildren()
    if (kit.length <= 1 || rects.length !== kit.length) return
    for (const [i, r] of rects.entries()) {
      const a = kit[i],
        slot = tag('div')
      slot.className = 'caption'
      Object.assign(slot.style, {
        left: r.x + 'px',
        top: r.y + 'px',
        width: r.w + 'px',
        height: r.h + 'px',
      })
      const label =
        a.role === 'tower' ? a.label.slice(0, 2) + ' · Ø ' + distance(a.stats.rim * 2) : mark(a)
      const b = button(label, a === active, () => select(a, 'compare'))
      b.dataset.id = a.id
      b.title =
        a.role === 'tower'
          ? full(a) + ' · 同比例 · 每小时消耗 ' + a.stats.fuel + ' 块燃料'
          : '查看 ' + full(a) + ' 的参数'
      slot.append(b)
      box.append(slot)
    }
  }
  function list(reveal) {
    const group = by('list')
    const text = by('query').value.trim().toLowerCase().split(/\s+/)
    const fragment = document.createDocumentFragment()
    let total = 0,
      current
    for (const [name, ...roles] of family) {
      let show = false
      for (const role of roles) {
        const hits = groups
          .get(role)
          .filter((a) =>
            text.every((t) =>
              [full(a), a.id, a.family || '', ...a.parts].join(' ').toLowerCase().includes(t),
            ),
          )
        if (!hits.length) continue
        if (!show) fragment.append(tag('h3', name))
        show = true
        total += hits.length
        const best = hits.includes(active) ? active : hits[0]
        const btn = button('', best === active, () => {
          by('query').value = ''
          library(false)
          select(best, options.mode === 'compare' && groups.get(role).length > 1 ? 'compare' : 'model')
        })
        btn.dataset.id = best.id
        btn.append(
          image(best.id),
          tag('span', hits.length === 1 && text[0] ? full(best) : best.family || best.label),
          tag('b', hits.length),
        )
        if (best === active) current = btn
        fragment.append(btn)
      }
    }
    by('count').textContent = total + ' 款'
    if (!total) fragment.append(tag('p', '没有匹配的设施'))
    group.replaceChildren(fragment)
    if (reveal && current) current.scrollIntoView({ block: 'nearest' })
    else if (!reveal) group.scrollTop = 0
  }
  function hardwareError(message) {
    issue = true
    pins.hidden = true
    key = ''
    by('fallback').hidden = false
    by('fallbackImage').src = portrait(active.id)
    by('issue').textContent = message
    by('status').hidden = by('canvas').hidden = by('rack').hidden = true
    by('captions').replaceChildren()
    for (const button of document.querySelectorAll('main nav button,main footer button'))
      button.disabled = true
  }
  function toggle() {
    const before = options.bare === true
    by('conversion').hidden = active.id !== 6834 || options.mode !== 'model'
    if (active.id === 6834) {
      by('frame').setAttribute('aria-pressed', String(before))
      by('office').setAttribute('aria-pressed', String(!before))
      const count = active.parts.filter((p) => !before || !customsModule(p)).length
      by('factory').textContent = active.maker + '　·　' + count + ' 个部件'
    }
    by('play').disabled = before || options.mode === 'parts'
    by('stage').dataset.ink = String(options.ink)
    by('ink').setAttribute('aria-pressed', String(options.ink))
    const pause = options.run ? '暂停运动' : '恢复运动'
    by('play').setAttribute('aria-label', pause)
    by('play').title = pause
    by('play')
      .querySelector('path')
      .setAttribute('d', options.run ? 'M6 3v14M14 3v14' : 'M5 3v14l11-7z')
    by('solo').setAttribute('aria-pressed', String(options.only))
    by('solo').disabled = !options.part
    by('solo').textContent = options.only ? '全部显示' : '单独显示'
    by('part').value = options.part
    by('separation').value = String(Math.round(options.spread * 100))
    by('separation').disabled = options.only
    identify()
    studio?.update(options)
    remember()
  }
  const pins = by('pins')
  function identify() {
    const show = options.mode === 'parts' && !options.only
    pins.hidden = !show
    if (!show) return
    if (pins.dataset.model !== String(active.id)) {
      pins.dataset.model = active.id
      pins.replaceChildren(
        ...active.parts.map((name, i) => {
          const line = tag('div')
          const b = button('', false, () => setPart(i + 1 === options.part ? 0 : i + 1))
          b.append(tag('b', String(i + 1).padStart(2, '0')), tag('span', name))
          b.title = name
          b.setAttribute('aria-label', name)
          line.append(tag('i'), b)
          return line
        }),
      )
    }
    for (const [j, b] of nodes('pins').entries())
      b.setAttribute('aria-current', String(options.part === j + 1))
  }
  function leader(points, w, h) {
    if (pins.hidden || points.length !== pins.childElementCount) return
    const thin = w < 594
    pins.classList.toggle('narrow', thin)
    const edge = thin ? 9 : 17
    const low = thin ? 24 : 37
    const high = h - (thin ? 40 : 61)
    const split = Math.floor(points.length / 2)
    points.sort((a, b) => a.x - b.x)
    for (const right of [false, true]) {
      const side = (right ? points.slice(split) : points.slice(0, split)).sort((a, b) => a.y - b.y)
      const gap = Math.min(34, (high - low) / Math.max(1, side.length - 1))
      let next = low
      for (const [j, p] of side.entries()) {
        const node = pins.children[p.i - 1]
        const visible = p.x > 0 && p.x < w && p.y > 0 && p.y < h
        node.hidden = !visible
        if (!visible) continue
        const y = Math.max(next, Math.min(p.y, high - (side.length - 1 - j) * gap))
        next = y + gap
        const x = right ? w - edge : edge
        node.classList.toggle('right', right)
        node.style.transform = 'translate(' + x + 'px,' + y + 'px)'
        const bar = node.firstElementChild
        bar.style.width = Math.hypot(p.y - y, p.x - x) + 'px'
        bar.style.transform = 'rotate(' + Math.atan2(p.y - y, p.x - x) + 'rad)'
      }
    }
  }
  function setPart(index) {
    options.part = Number.isInteger(index) && active.parts[index - 1] ? index : 0
    if (!options.part) options.only = false
    toggle()
  }
  function select(a, mode, part = 0, only = false, view = null, bare = false) {
    const prev = active
    active = a
    const variants = groups.get(groupOf(a))
    options.bare = bare && a.id === 6834 && mode === 'model'
    if (mode === 'compare' && variants.length === 1) mode = 'model'
    options.mode = mode
    options.only = !!only
    kit = mode === 'compare' ? variants : [a]
    document.title = full(a) + ' · 设施图鉴 · 星潮'
    by('number').textContent = 'SW / ' + a.id
    by('canvas').setAttribute('aria-label', full(a) + '。拖动旋转，滚轮缩放，双击复位。')
    by('rack').hidden = mode !== 'parts'
    by('canvas').hidden = false
    by('fallback').hidden = true
    for (const b of nodes('modes')) {
      b.setAttribute('aria-pressed', String(mode === b.dataset.mode))
      b.disabled = b.dataset.mode === 'compare' && variants.length < 2
    }
    for (const b of document.querySelectorAll('footer button'))
      b.disabled = b.id === 'play' && mode === 'parts'
    const compare = mode === 'compare'
    document.querySelector('.stamp').hidden = compare
    by('variants').replaceChildren(
      ...variants.map((d) => {
        const b = button('', a === d, () => select(d, options.mode))
        b.append(image(d.id), tag('span', mark(d)))
        b.dataset.id = d.id
        b.title = full(d)
        return b
      }),
    )
    by('variants').hidden = variants.length < 2
    by('part').replaceChildren(...['全部部件', ...a.parts].map((name, i) => new Option(name, String(i))))
    if (prev !== a) {
      card(a, (example) => {
        options.example = example
        studio?.update(options)
      })
      list(true)
      by('card').scrollTop = 0
    }
    setPart(part)
    if (!studio) {
      try {
        studio = fieldStudio(by('canvas'), pick, display, labels, leader)
      } catch {
        return hardwareError('无法启用三维显示，当前为预览图')
      }
      studio.update(options)
    }
    const next = kit.map((d) => d.id).join(',')
    if (key === next && !issue) {
      for (const btn of nodes('captions'))
        btn.setAttribute('aria-current', String(+btn.dataset.id === a.id))
      if (view) studio.pointAt(view)
      return
    }
    key = next
    issue = false
    pending?.abort()
    const ctrl = new AbortController()
    pending = ctrl
    const id = ++revision
    by('status').textContent = '正在载入模型…'
    by('status').hidden = false
    by('captions').replaceChildren()
    const keep = prev?.role === active.role
    const restore = view || (keep && axis !== 'orbit' ? axis : null)
    studio
      .show(kit, ctrl.signal, keep)
      .then(() => {
        if (id !== revision) return
        if (restore) studio.pointAt(restore)
        by('status').hidden = true
        remember()
      })
      .catch(() => {
        if (id === revision && !ctrl.signal.aborted) hardwareError('未能读取三维模型，当前为预览图')
      })
  }
  function route() {
    const [id, mode, view, ink, part, only, spread] = location.hash.slice(1).split('/')
    const target = records.get(+id) || records.get(5005)
    options.ink = ink === '1'
    options.spread =
      spread !== undefined && Number.isFinite(+spread) ? Math.max(0, Math.min(100, +spread)) / 100 : 0.82
    select(
      target,
      modes.includes(mode) ? mode : 'model',
      mode === 'parts' ? +part : 0,
      only === '1',
      angles.includes(view) ? view : 'orbit',
      mode === 'frame',
    )
  }
  by('frame').onclick = () => select(active, 'model', 0, false, null, true)
  by('office').onclick = () => select(active, 'model')
  by('query').oninput = () => list(false)
  for (const b of nodes('modes')) b.onclick = () => select(active, b.dataset.mode)
  for (const b of nodes('axes')) b.onclick = () => studio.pointAt(b.dataset.axis)
  by('play').onclick = () => {
    options.run = !options.run
    toggle()
  }
  by('reset').onclick = () => studio.pointAt()
  by('part').onchange = () => setPart(+by('part').value)
  by('solo').onclick = () => {
    options.only = !options.only
    toggle()
  }
  by('separation').oninput = () => {
    options.spread = +by('separation').value / 100
    toggle()
  }
  by('ink').onclick = () => {
    options.ink = !options.ink
    toggle()
  }
  by('retry').onclick = () => select(active, options.mode, options.part, options.only, axis)
  by('share').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      toast('链接已复制')
    } catch {
      toast('可从地址栏复制链接')
    }
  }
  if (location.protocol === 'file:') by('share').hidden = true
  window.addEventListener('hashchange', route)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && compact.matches && by('library').classList.contains('active')) {
      library(false)
      by('open').focus()
      return
    }
    if (e.target === by('query') && e.key === 'Enter') {
      by('list').querySelector('button')?.click()
      return
    }
    if (e.key === '/' && !e.altKey && !e.metaKey && !e.ctrlKey && e.target !== by('query')) {
      e.preventDefault()
      library(true)
      by('query').focus()
    }
  })
  route()
}
start().catch(() => {
  by('status').hidden = false
  by('status').textContent = '目录未载入，请刷新页面重试'
})
