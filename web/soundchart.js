import {
  esc,
  num,
  go,
  when,
  stamp,
  pair,
  note,
  empty,
  title,
  stat,
  pads,
  tab,
  jump,
  modify,
  chooser,
  act,
  option,
} from './chartkit.js'
import { shelters, seaAtlas, reachKind, outerDigits, seaAddress, realmOf, reachMix } from './reach.js'
import { orbitPoint, KM_AU, orbitOf, separation } from './astrometry.js'
import { pigments } from './galaxy.js'
import { effects, skyCaption } from './fieldnotes.js'

const masses = ['未显著减弱', '不足一半', '临界 · 不足一成', '通过后坍缩']
const ages = ['稳定', '正在衰减', '不足 4 小时']
const family = (c) => (c === 7 ? '高安' : c === 8 ? '低安' : c === 9 ? '零安' : 'C' + c)
const routeHue = (c) => (c === 7 ? '#77e0b3' : c >= 8 && c <= 9 ? '#ff946f' : c >= 4 ? '#e2a0ec' : '#77cee8')
const here = (s) => seaAtlas(s.scene.sector.id, orbitOf(s))
const magnitude = (p) => Math.hypot(...p)
const subtract = (p, b) => p.map((n, i) => n - b[i])
const located = (q) => q.rows?.filter((x) => x.known) || []
const area = (q) => ''.concat(q.realm, '-', q.site)
function selected(s, v, q) {
  const f = here(s)
  if (!f) return
  const body = f.byWay.get(v.bodyWay) || f.byWay.get(q.site) || f.atlas[0]
  const { n, j, kind, way } = body,
    account = f.worlds[n - 1]
  const anchor = orbitPoint(s.scene.sector.id, q.site)
  const target = orbitPoint(s.scene.sector.id, way)
  const d = magnitude(subtract(target, anchor))
  const name = j ? '卫星' : kind === 9 ? '破碎行星' : s.products.worlds[kind - 1] + '行星'
  return { body, n, j, way, d, account, name, label: outerDigits[n] + (j ? ' · ' + j : '') }
}
function upper(s, v, q) {
  const under = here(s),
    gone = reachKind(q.site) === 11
  return `<div class="ct-top">
 <div><strong>${esc(q.name)}　·　${family(q.class)}</strong>
 <small>${gone ? '深渊内没有普通跃迁出口' : under ? (under.shattered ? '破碎星系　·　' : '') + skyCaption(q) : '虫洞过境记录归当前驾驶员所有'}</small></div>
 ${under && !gone ? chooser(v.chartMode || 'bodies', { bodies: '本地星图', ...(q.realm === 6694 ? { harbor: '深空港' } : {}), chain: '通行记录' }, 'chartMode') : ''}
 ${jump('survey', gone ? '远征现场' : '探针扫描', { signalPane: gone ? 'local' : 'scan' }, 'small')}
 ${go('map', '航标', { tab: 'bookmarks' }, 'small')}${jump('directory','航标库',{},'small')}</div>`
}
function journal(s, v, q) {
  const notes = q.passages || []
  if (!notes.length)
    return (
      empty('尚未穿越虫洞', 'hole', '在太空中用探针定位天然虫洞，靠近至 5 km 内观察和通行。') +
      pads(jump('survey', '前往扫描', { signalPane: 'scan' }, 'primary'))
    )
  const n = notes.find((n) => n.id === v.connection) || notes[0]
  const graph = mesh(q, v)
  const end = (j) => {
    const id = n.ends[j],
      url = located(q).find((row) => row.code === n.codes[j] && row.group === '虫洞')
    const local = id === q.realm
    const locks = n.polar[j] > s.now()
    return `<div class="ct-chartend">
  ${title(esc(n.names[j]), family(n.classes[j]) + '　' + esc(n.codes[j]))}
  ${pair(j === n.side ? '上次出发' : '上次抵达', local ? '当前星系' : '异地', local ? 'ct-good' : '')}
  ${pair('该侧极化', when(s, n.polar[j], '已解除'), locks ? 'ct-gold' : 'ct-good')}
  ${pads(local ? (q.hole?.id === n.id ? jump('survey', '入口详情', { signalPane: 'local' }, 'small primary') : url ? act('跃迁至虫洞', 'warp', { target: url.code }, 'primary small', s.self.docked ? '需先离港' : '') : jump('survey', '重新定位', { sig: n.codes[j], signalPane: 'scan' }, 'small')) : '', id < 4096 && q.realm < 4096 ? go('map', '规划星门航线', { item: id }, 'small') : '')}
  </div>`
  }
  return `<div class="ct-seagrid">
 <div>
 <div class="ct-starplate">
  <canvas id="sea-display" aria-label="已穿越的虫洞连接，点击连线查看两端"></canvas>
  <div class="ct-chartbar">${stat('已记录通道', num(notes.length) + ' / 64')}${stat('可见星系', num(graph.nodes.length))}${stat('显示方式', '通行关系')}</div>
 </div>
 <div class="ct-tracklist" data-key="roll">
 ${notes.map((k) => tab('set', `<small>${stamp(k.stamp)}</small><b>${esc(k.names[k.side])}　→　${esc(k.names[1 - k.side])}</b><small>${masses[k.mass]}</small>`, { connection: k.id }, 'ct-leg ' + (n.id === k.id ? 'selected' : ''))).join('')}
 </div>
 </div>
 <div class="ct-card">${title('上次观测', stamp(n.stamp))}
 ${end(0)}${end(1)}
 ${pair('通行次数', n.trips)}${pair('单舰质量上限', num(n.size) + ' kg')}
 ${pair('当时剩余质量', masses[n.mass], n.mass > 1 ? 'ct-bad' : '')}
 ${pair('当时剩余寿命', ages[n.life])}
 ${note('图中是历史连接。远端状态不会自动更新，请核对信号和返程航标。', 'caution')}
 </div></div>`
}
function orbital(s, v, q) {
  const f = here(s),
    { body, n, j, way, d, account, name, label } = selected(s, v, q)
  const host = f.byWay.get(seaAddress(n)),
    current = way === q.site
  const records = located(q)
  const list = v.layer === 'orbit' ? f.atlas.filter((a) => a.n === n) : f.atlas.filter((a) => !a.j)
  const row = (k) => {
    const chain = `${outerDigits[k.n]}${k.j ? '-' + k.j : ''}`
    const type = k.j ? '卫星' : k.kind === 9 ? '破碎' : s.products.worlds[k.kind - 1]
    const len = magnitude(
      subtract(orbitPoint(s.scene.sector.id, k.way), orbitPoint(s.scene.sector.id, q.site)),
    )
    return tab(
      'set',
      `<span style="color:${pigments[k.terrain]}">●</span><b>${chain}　${type}</b><small>${separation(len)}</small>`,
      { bodyWay: k.way },
      'ct-leg ' + (k.way === body.way ? 'selected' : ''),
    )
  }
  const wait = s.self.action === 'spool' || s.self.action === 'cross' || s.self.action === 'slip'
  return `<div class="ct-seagrid">
 <div>
 <div class="ct-starplate">
 <canvas id="sea-display" aria-label="渊海航图，点选行星或卫星，双击行星查看卫星群"></canvas>
 <div class="ct-chartbar">${stat('行星', f.worlds.length)}${stat('卫星', f.atlas.length - f.worlds.length)}${stat('已定位信号', records.length)}${stat('半径刻度', v.linear ? '等距' : '对数')}</div>
 </div>
 <div class="ct-tools">
 ${chooser(v.layer || 'system', { system: '全星系', orbit: outerDigits[n] + ' 卫星群' }, 'layer')}
 ${modify(v.linear ? '切到对数' : '切到等距', { linear: !v.linear }, 'small')}
 ${modify(v.tilt ? '俯视' : '倾斜', { tilt: !v.tilt }, 'small')}
 </div>
 ${sunInfo(q)}
 <div class="ct-card">
 ${title('已定位信号', '100%')}
 ${records.map((r) => `<div class="ct-soundrow"><b>${esc(r.code)}</b><span>${esc(r.title || r.group)}</span><small>${separation(r.distance || 0)}</small>${r.local ? jump('survey', '现场', { signalPane: 'local' }, 'small') : act('跃迁', 'warp', { target: r.code }, 'small', wait ? '航行中' : '')}</div>`).join('') || note('暂无可跃迁的坐标，使用探针定位虫洞或隐藏站点。')}
 </div>
 </div>
 <div>
 <div class="ct-card">${title(esc(q.name) + ' ' + label, esc(name))}
 <div class="ct-facts">
 ${pair('距离', separation(d))}${pair('半径', num(body.size) + ' km')}
 ${pair('母星卫星', num(account[2]))}${pair('恒星距离', separation(magnitude(host.center.slice(0, 3)) / KM_AU))}
 </div>
 ${account[2] ? formMoon(v, n, j, account[2]) : ''}
 ${pads(act(current ? '已在此轨道' : j ? '跃迁至卫星' : '跃迁至行星', 'planet', { value: n, slot: j }, 'primary', current ? '已抵达' : wait ? '航行中' : ''), account[0] === 9 ? '' : jump('planet', '行星生产', { body: n }), !f.shattered && account[0] !== 9 ? jump('stead', '部署', { planetRef: n, yardTab: 'deploy' }, 'small') : '')}
 ${
   current
     ? note(
         '航区高度 ' +
           num(
             Math.round(
               magnitude(
                 subtract(
                   body.center.slice(0, 3),
                   orbitPoint(s.scene.sector.id, way).map((x) => x * KM_AU),
                 ),
               ) - body.size,
             ),
           ) +
           ' km',
         'ct-good',
       )
     : ''
 }
 ${f.shattered ? note('破碎星系没有卫星，不可锚定永久设施。', 'caution') : ''}
 </div>
 <div class="ct-card">${title(v.layer === 'orbit' ? '卫星与母星' : '行星列表', list.length + ' 个天体')}
 <div class="ct-tracklist" data-key="sea-list-${v.layer || 'system'}">${list.map(row).join('')}</div>
 </div></div></div>`
}
function formMoon(v, n, j, total) {
  return option(
    { ...v, fields: {} },
    'seaPick',
    Array.from({ length: total + 1 }, (_, m) => [
      seaAddress(n, m),
      outerDigits[n] + (m ? ' · 卫星 ' + m : ' · 主轨道'),
    ]),
    seaAddress(n, j),
    '选择轨道',
  )
}
export function change(key, el, c) {
  if (key !== 'seaPick') return
  c.v.bodyWay = +el.value
  c.v.layer = 'orbit'
  c.refresh()
  return true
}
function harbors(s, v, q) {
  const system = s.scene.sector.id,
    anchor = orbitPoint(system, q.site)
  const missions = [
    '归航学社 · 克隆与档案',
    '航运中转 · 物资集散',
    '远洋船坞 · 舰船制造',
    '月面精炼 · 原料加工',
  ]
  const entries = shelters.slice().sort((a,b)=>Number(b.way===v.pierTarget)-Number(a.way===v.pierTarget))
    .map((o) => {
      const current = o.way === q.site,
        d = magnitude(subtract(orbitPoint(system, o.way), anchor))
      const why = s.self.docked ? '请先离港' : ''
      const open = current && s.self.docked, selected=v.pierTarget===o.way
      return `<article data-shelter="${o.slot}" class="ct-card${current||selected ? ' ct-berthed' : ''}">
 <div><img src="media/plan/port${o.hull}.webp" alt="${o.name}">
 <div>${title((selected?'目的地 · ':'')+o.code + '　' + o.name, open ? '已停靠' : current ? '本地' : separation(d))}
 <small>${missions[o.slot]}</small>
 ${pads(open ? jump('market', '本地市场', { product: 7017 }, 'primary') : act('停靠', 'shelter', { slot: o.slot, value: 1 }, 'primary', why), open ? jump('clinic', '克隆舱') : current ? tab('castoff', '离港', {}, '', why ? '' : '已离港') : act('跃迁至', 'shelter', { slot: o.slot }, '', why), modify('母星', { chartMode: 'bodies', bodyWay: seaAddress(o.world), layer: 'orbit' }, 'small'))}
 </div></div></article>`
    })
    .join('')
  return `<div class="ct-shelter">
 <div class="ct-card">${title('沉舟海　·　深空港', 'C12　/　−1.0')}
 ${note('四座公共港共享独立市场。跨港采购的物资留在出售站，货舱和船坞分站保管。')}
 ${note('前往常规星系须扫描虫洞。可在本站设置克隆。没有星门和本地警备，请留意进出港的其他舰船。', 'caution')}</div>
 <section>${entries}</section>
 ${pads(s.self.docked ? tab('castoff', '离港', {}, 'primary') : '', jump('survey', '扫描虫洞', { signalPane: 'scan' }), jump('beam', '定向扫描'), modify('通行记录', { chartMode: 'chain' }))}</div>`
}
export function render(s, v, b) {
  const q = s.survey
  if (!q || q.site !== orbitOf(s) || q.realm !== realmOf(s.scene.sector.id, q.site))
    return empty('正在核对本地星表', 'map')
  return (
    upper(s, v, q) +
    (v.seaGoal&&v.chartMode==='chain'?note('目的地　'+esc(v.seaGoal)+'　·　没有直达的星门航线。请根据通行记录和航标选择虫洞，过境前重新确认信号。','caution'):'') +
    (q.realm === 6694 && reachKind(q.site) !== 11 && v.chartMode === 'harbor'
      ? harbors(s, v, q)
      : here(s) && reachKind(q.site) !== 11 && v.chartMode !== 'chain'
        ? orbital(s, v, q)
        : journal(s, v, q))
  )
}
export function receive(c, m) {
  if (m.type !== 'survey') return
  if (m.status) c.v.problem = m.status
  if (m.done === 'shelter' || m.done === 'planet' || m.done === 'warp') c.close()
}

// Relax the diagram with springs between actual recorded neighbours. This
// chart describes connectivity, unlike the physical chart drawn below.
function mesh(q, v) {
  const stamp = q.realm + '/' + q.passages.map((n) => n.id).join()
  if (v.chain?.stamp === stamp) return v.chain
  const bank = new Map()
  function add(e, k) {
    const id = e.ends[k]
    if (!bank.has(id)) {
      const n = bank.size,
        a = n * 2.39996,
        r = 0.21 * Math.sqrt(n + 1)
      bank.set(id, { id, name: e.names[k], category: e.classes[k], x: r * Math.cos(a), y: r * Math.sin(a) })
    }
    return bank.get(id)
  }
  const links = q.passages.map((e) => ({ left: add(e, 0), right: add(e, 1), e }))
  const nodes = [...bank.values()]
  for (let j = 0; j < 140; j++) {
    for (const n of nodes) {
      n.dx = -n.x * 0.06
      n.dy = -n.y * 0.06
    }
    function force(a, b, pull) {
      const x = b.x - a.x,
        y = b.y - a.y,
        r = Math.max(0.001, Math.hypot(x, y))
      const mul = (pull ? (r - 0.61) * 0.19 : -0.041 / (0.04 + r * r)) / r
      a.dx += x * mul
      a.dy += y * mul
      b.dx -= x * mul
      b.dy -= y * mul
    }
    nodes.forEach((a, i) => {
      for (let k = 0; k < i; k++) force(a, nodes[k], false)
    })
    for (const t of links) force(t.left, t.right, true)
    for (const n of nodes) {
      n.x += n.dx * 0.3
      n.y += n.dy * 0.3
    }
  }
  return (v.chain = { stamp, nodes, links })
}
function board(canvas, q, v, key) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight,
    d = Math.min(devicePixelRatio || 1, 2)
  if (!width || !height) return
  const stamp = [
    width,
    height,
    d,
    area(q),
    v.chartMode,
    v.layer,
    v.linear,
    v.tilt,
    v.bodyWay,
    v.connection,
    key,
  ].join()
  if (stamp === canvas._fingerprint) return
  canvas._fingerprint = stamp
  canvas.width = width * d
  canvas.height = height * d
  const g = canvas.getContext('2d')
  g.scale(d, d)
  const cx = width / 2,
    cy = height / 2
  function mark(x, y, r, fill, line, k = 1) {
    g.beginPath()
    g.ellipse(x, y, r, Math.max(0.16, k * r), 0, 0, Math.PI * 2)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (line) {
      g.strokeStyle = line
      g.stroke()
    }
  }
  function glow(x, y, r, hue) {
    const f = g.createRadialGradient(x, y, 0, x, y, r)
    f.addColorStop(0, hue)
    f.addColorStop(1, 'transparent')
    g.fillStyle = f
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  function path(a, b, color, dashed = false, lw = 1) {
    g.beginPath()
    g.setLineDash(dashed ? [4, 4] : [])
    g.moveTo(...a)
    g.lineTo(...b)
    g.lineWidth = lw
    g.strokeStyle = color
    g.stroke()
    g.setLineDash([])
    g.lineWidth = 1
  }
  const blocks = []
  function text(name, x, y, tint, bold = false) {
    g.font = (bold ? '600 12px' : '11px') + ' system-ui'
    const w = g.measureText(name).width
    x = Math.min(width - w - 4, Math.max(4, x))
    y = Math.max(15, Math.min(height - 9, y))
    if (!bold && blocks.some(([a, b, c]) => x < a + c + 3 && x + w + 3 > a && Math.abs(y - b) < 14)) return
    blocks.push([x, y, w])
    g.fillStyle = '#040e1bbf'
    g.fillRect(x - 2, y - 12, w + 4, 16)
    g.fillStyle = tint
    g.fillText(name, x, y)
  }
  const dots = []
  g.fillStyle = '#030915'
  g.fillRect(0, 0, width, height)
  glow(width * 0.64, height * 0.53, width * 0.8, '#223e61ad')
  glow(width * 0.32, height * 0.29, width * 0.56, '#50436472')
  for (let i = 0; i < width * 1.67; i++) {
    const t = reachMix(q.realm, i),
      x = (width * (t & 65535)) / 65535,
      y = (height * (t >>> 16)) / 65535
    g.fillStyle = i % 11 ? '#a3d2ff45' : '#ffe7c999'
    g.fillRect(x, y, 1, 1)
  }
  return { g, width, height, cx, cy, mark, glow, path, text, dots }
}
function connections(screen, q, v) {
  const { width: w, height: h, mark, glow, path, text, dots } = screen
  const { nodes, links } = mesh(q, v)
  const n = v.connection || q.passages[0].id
  const range = (key, size, padding) => {
    const vals = nodes.map((z) => z[key]),
      lo = Math.min(...vals),
      dx = Math.max(0.0001, Math.max(...vals) - lo)
    return (z) => ((z[key] - lo) / dx) * (size - 2 * padding) + padding
  }
  const x = range('x', w, Math.min(w * 0.16, 80)),
    y = range('y', h, 51)
  for (const { left: a, right: b, e } of links) {
    const on = e.id === n,
      r = e.mass === 3 ? '#f68474' : on ? '#f6d19b' : '#86c9ecb0'
    path([x(a), y(a)], [x(b), y(b)], r, !!(e.mass === 3 || e.life === 2), on ? 2 : 1)
    const cx = (x(a) + x(b)) / 2,
      cy = (y(a) + y(b)) / 2
    mark(cx, cy, on ? 5 : 3, '#06132a', r)
    if (on) text(e.codes[e.side], cx + 9, cy - 3, r, true)
    dots.push([cx, cy, { connection: e.id }])
  }
  for (const k of nodes) {
    const active = k.id === q.realm,
      tone = routeHue(k.category)
    glow(x(k), y(k), active ? 30 : 19, tone + '9d')
    if (active) mark(x(k), y(k), 12, null, tone)
    mark(x(k), y(k), 5, tone, '#ebf9ff')
    text(family(k.category) + ' ' + k.name, x(k) - 29, y(k) + 24, tone, active)
    dots.push([x(k), y(k), { connection: links.find((t) => t.left === k || t.right === k).e.id }])
  }
}

function orbits(screen, s, v, q) {
  const { height, g, cx, cy, path, mark, text, glow, dots } = screen
  const f = here(s),
    selectedBody = selected(s, v, q)
  const { body, n } = selectedBody
  const system = s.scene.sector.id,
    near = v.layer === 'orbit'
  const origin = near ? orbitPoint(system, seaAddress(n)) : [0, 0, 0]
  const list = f.atlas.filter((a) => (near ? a.n === n : !a.j))
  const radius = Math.max(15, Math.min(cx - 17, cy - 21)),
    tilt = v.tilt ? 0.65 : 1
  const point = (a) => subtract(orbitPoint(system, a.way), origin)
  const signals = near ? [] : located(q)
  const me = subtract(orbitPoint(system, q.site), origin)
  const focus = near ? 500000 / KM_AU : 0.1
  const full = Math.max(
    ...list.map((k) => magnitude(point(k))),
    ...signals.map((k) => magnitude(k.point) / 1000),
    near ? 0.001 : magnitude(me),
  )
  const howFar = (r) => (v.linear ? r / full : Math.log1p(r / focus) / Math.log1p(full / focus))
  function xy(p, limit = 1) {
    const r = magnitude(p)
    const l = Math.min(limit, howFar(r)) * radius
    const az = Math.atan2(p[1], p[0])
    return [cx + l * Math.cos(az), cy - tilt * l * Math.sin(az)]
  }
  for (let j = 0; j < 12; j++) {
    const a = (Math.PI * j) / 6
    path([cx, cy], [cx + radius * Math.cos(a), cy + radius * Math.sin(a) * tilt], '#639abc28', true)
  }
  for (const k of list) {
    const r = magnitude(point(k))
    if (r > 0) mark(cx, cy, howFar(r) * radius, null, k.way === body.way ? '#65cceeab' : '#7eacc24d', tilt)
  }
  if (!near) {
    glow(cx, cy, 34, '#ffba7190')
    glow(cx, cy, 18, '#ffdf928e')
    mark(cx, cy, 4.6, '#fff7cd', '#ffbd6777')
  }
  const labels = []
  for (const k of list) {
    const [x, y] = xy(point(k))
    const on = body.way === k.way || (!near && k.n === n)
    const color = pigments[k.terrain] || '#afc1dc'
    const r = near && !k.j ? 12 : Math.min(6, 2 + Math.sqrt(k.size) * 0.014)
    if (on) {
      glow(x, y, 28, '#65e2ff77')
      mark(x, y, r + 6, null, '#96ddff')
    }
    mark(x, y, r, color, '#cce9eb')
    dots.push([x, y, { bodyWay: k.way }])
    labels.push([
      outerDigits[k.n] + (k.j ? '-' + k.j : ''),
      x + r + 3,
      y - r - 2,
      on ? '#ecfbff' : '#c1d5e7',
      on,
    ])
  }
  for (const k of signals) {
    if (k.local) continue
    const [x, y] = xy(k.point.map((n) => n / 1000))
    g.save()
    g.translate(x, y)
    g.rotate(0.7854)
    g.fillStyle = '#79dda9'
    g.fillRect(-3, -3, 6, 6)
    g.restore()
    labels.push([k.code, x + 6, y - 4, '#92e5bc', false])
    dots.push([x, y, { sig: k.code }])
  }
  const pt = xy(me)
  const adjacent = howFar(magnitude(me)) <= 1
  const [tx, ty] = xy(point(body))
  if (adjacent && magnitude(subtract(point(body), me)) > 0.000001) path(pt, [tx, ty], '#f3d197a8', true)
  if (adjacent) {
    const [x, y] = pt
    mark(x, y, 10, null, '#8ed8ff')
    path([x - 14, y], [x - 6, y], '#aae9ff')
    path([x + 6, y], [x + 14, y], '#aae9ff')
    labels.push(['本舰', x - 12, y + 23, '#80e4fc', true])
  }
  for (const line of labels.sort((a, b) => +b[4] - +a[4])) text(...line)
  text(near ? outerDigits[n] + '　近轨道' : q.name, 11, 22, '#a7d1ea', true)
  text('半径 ' + separation(full), 11, height - 13, '#929fb2')
}
export function after(c) {
  const { s, v } = c,
    canvas = document.querySelector('#sea-display'),
    q = s.survey
  if (!canvas || (!q?.site && q?.site !== 0) || q.site !== orbitOf(s)) return
  const under = here(s) && reachKind(q.site) !== 11 && v.chartMode !== 'chain'
  const key = under
    ? located(q)
        .map((r) => r.code)
        .join()
    : q.passages?.map((z) => z.id + '-' + z.trips).join()
  const screen = board(canvas, q, v, key)
  if (!screen) return
  if (under) orbits(screen, s, v, q)
  else if (q.passages?.length) connections(screen, q, v)
  function locate(e) {
    const a = canvas.getBoundingClientRect(),
      x = e.clientX - a.left,
      y = e.clientY - a.top
    const dist = (k) => Math.hypot(k[0] - x, k[1] - y)
    return screen.dots.filter((k) => dist(k) <= 20).sort((a, b) => dist(a) - dist(b))[0]?.[2]
  }
  canvas.onclick = (e) => {
    const t = locate(e)
    if (!t) return
    if (t.sig) return c.open('scan', { tab: 'signal', signalPane: 'scan', sig: t.sig }, true)
    Object.assign(v, t)
    c.refresh()
  }
  canvas.ondblclick = (e) => {
    const t = locate(e)
    if (!t?.bodyWay) return
    v.bodyWay = t.bodyWay
    v.layer = 'orbit'
    c.refresh()
  }
}

function sunInfo(q) {
  const u = q.magnitude
  if (!u) return ''
  const k = q.effect,
    d = u / 2
  const facets = [
    [],
    [
      ['护盾上限', u],
      ['电容回充时间', -d],
      ['信号半径', u],
      ['船体受损', d],
    ],
    [
      ['亚光速航速', u],
      ['目标锁定距离', u],
      ['惯性系数', d],
      ['牵滞强度', -d],
    ],
    [
      ['舰船输出', u],
      ['目标锁定距离', -d],
      ['跟踪效率', -d],
    ],
    [
      ['远程援护', u],
      ['设备可用电容', u],
      ['本地维修', -d],
      ['电容回充时间', d],
    ],
    [
      ['超载加成', u],
      ['过热损耗', d],
    ],
    [
      ['船体上限', u],
      ['轻型舰输出', 2 * u],
      ['信号半径', -d],
      ['护盾受损', d],
    ],
  ]
  const label = effects[k].split(' · ')[0]
  return `<div class="ct-card ct-sky-note">${title(esc(label), tab('seeSun', '观察伴星', {}, 'small'))}<div class="ct-facts">${facets[k].map(([tag, n]) => pair(tag, (n >= 0 ? '+' : '') + n + '%')).join('')}</div>${note('天象作用于驾驶员的舰船，离开星系后解除。')}</div>`
}
export function action(cmd, x, c) {
  if (cmd === 'seeSun') return c.act('seeSun')
}
