import {
  stars,
  esc,
  num,
  act,
  empty,
  field,
  title,
  note,
  form,
  pair,
  pads,
  learn,
  tab,
  modify,
  jump,
  item,
  names,
  option,
  when,
  stamp,
  meter,
  remaining,
  limited,
  reqs,
  cubic,
} from './chartkit.js'
import { outerDigits, seaName, seaChart, seaAddress, reachMix } from './reach.js'
import { underway } from './astrometry.js'
import { worldPlate } from './worldplate.js'

const nameOf = (id) => (id < 4096 ? stars[id].name : seaName(id))
const code = (p, m) => outerDigits[p] + '-' + m
const address = (f) => nameOf(f.realm) + ' ' + code(f.body, f.moon)
const live = (l) => l.flights || []
const paints = ['#8bd6fc', '#8ad6c3', '#f1c388', '#dba3ea', '#fc948e']
const swatch = (a) => paints[Math.log2(a.stats.rarity) - 2]
export function assayRows(s, lines) {
  return lines
    .map(({ ore, parts }) => {
      const a = item(s, ore)
      return `<div class="ct-luna-rock" style="--seam:${swatch(a)}"><span>R${a.stats.rarity}</span>${learn(ore, names(s, ore), 'text small')}<i><b style="width:${parts / 100}%"></b></i><strong>${(parts / 100).toFixed(2)}%</strong></div>`
    })
    .join('')
}
function report(s, f) {
  const sec = Math.ceil(Math.max(0, f.arrival - s.now()))
  return `<div class="ct-luna-report">${title(esc(address(f)), f.done ? stamp(f.arrival) : '回传中 · ' + remaining(sec))}
 ${!f.done ? meter(100 * (1 - sec / (f.arrival - f.departure))) + pair(names(s, f.tool), '预计 ' + stamp(f.arrival)) : f.samples?.length ? assayRows(s, f.samples) : note('探针偏离月面，未取得样本。', 'caution')}</div>`
}
export function moonCopy(c) {
  const { s, v, refresh } = c
  const lines = [['星系', '星系编号', '行星', '卫星', '物品', '矿种', '等级', '比例', '取样结束时间 UTC']]
  for (const f of live(s.survey.lunar))
    for (const { ore, parts } of f.samples || []) {
      const a = item(s, ore)
      lines.push([
        nameOf(f.realm),
        f.realm,
        f.body,
        f.moon,
        ore,
        a.name,
        'R' + a.stats.rarity,
        (parts / 100).toFixed(2) + '%',
        new Date(f.arrival * 1000).toISOString(),
      ])
    }
  if (lines.length === 1) return
  const data = lines.map((row) => row.join('\t')).join('\n')
  const save = (ok) => {
    v.sampleFile = ok ? '' : data
    v.sampleStatus = ok
      ? '已复制 ' + (lines.length - 1) + ' 条矿物数据。'
      : '浏览器未授权剪贴板，请手动复制下方表格。'
    refresh()
  }
  if (navigator.clipboard?.writeText)
    navigator.clipboard.writeText(data).then(
      () => save(true),
      () => save(false),
    )
  else save(false)
}
function aimCard(s, v, q, b) {
  const l = q.lunar,
    here = l.moon ? l.body + '-' + l.moon : ''
  const targets = l.orbits.flatMap((count, i) =>
    Array.from({ length: count }, (_, j) => [
      i + 1 + '-' + (j + 1),
      nameOf(q.realm) + ' ' + code(i + 1, j + 1) + (here === i + 1 + '-' + (j + 1) ? ' · 当前位置' : ''),
    ]),
  )
  if (!targets.length) return empty('当前星系未发现卫星', 'scan')
  const target = targets.find((e) => e[0] === field(v, 'moonRoute', v.toMoon || here)) || targets[0]
  const [body, moon] = target[0].split('-').map(Number)
  const blocked = s.self.docked
    ? '请先离港'
    : underway(s) || ['spool', 'jump'].includes(s.self.action)
      ? '航程尚未结束'
      : ''
  const current = here === target[0],
    aim = current && l.aligned
  const reason = blocked || (!current ? '请先到达所选卫星' : '')
  const rack = item(s, l.launcher),
    id = limited(Math.trunc(field(v, 'sample', l.inventory.findIndex((n) => n > 0) + 7172)), 7172, 7174)
  const probe = item(s, id),
    duration = Math.floor((probe.stats.scanSeconds * (100 - (l.gain || rack?.stats.surveyGain || 0))) / 100)
  const cycle = l.ready > s.now()
  const unmet = probe.need.some(([idx, rank]) => (b.ranks?.[idx] || 0) < rank)
  const why =
    reason ||
    (!rack
      ? '请先装配测样台'
      : unmet
        ? '探针所需技能尚未达到要求'
        : cycle
          ? '测样台尚未就绪'
          : !l.inventory[id - 7172]
            ? '货舱没有此探针'
            : l.gap > probe.stats.moonRange
              ? '请进入量程'
              : '')
  return `<div class="ct-card">
 ${title('月面取样', targets.length + ' 颗卫星')}
 <div class="ct-luna-route">${option(v, 'moonRoute', targets, target[0], '目标卫星')}${act('跃迁至卫星', 'moonCourse', { value: body, slot: moon }, 'primary', blocked || (current ? '已抵达' : ''))}</div>
 <canvas id="ct-lunarium" data-planet="${body}" data-moon="${moon}" aria-label="${esc(target[1])} 光学盘面"></canvas>
 ${pair('距离球心　/　量程', (current ? num(Math.round(l.gap)) : '—') + '　/　' + num(probe.stats.moonRange) + ' km')}
 ${pair('航向偏差　/　容许半角', current ? (l.angle >= 180 ? '未定向' : l.angle.toFixed(2) + '°') + '　/　' + l.width.toFixed(2) + '°' : '等待抵达', aim ? 'ct-good' : '')}
 ${pair(rack ? learn(l.launcher, names(s, l.launcher), 'text small') : '高槽 · 缺少测样台', cycle ? '循环剩余 ' + when(s, l.ready) : rack ? '已就绪' : '未装配')}
 ${form(
   '一次性探针',
   option(
     v,
     'sample',
     l.inventory.map((n, i) => [7172 + i, item(s, 7172 + i).name + ' × ' + n]),
     id,
     '选择取样探针',
   ),
 )}
 ${unmet ? note(reqs(s, b, probe.need)) : ''}
 ${pair('单发体积　/　取样耗时', cubic(probe.volume) + '　/　' + remaining(duration))}
 ${pads(act('对齐月面', 'moonAim', {}, aim ? '' : 'primary', reason || (aim ? '已对齐' : '')), act('释放探针', 'moonLaunch', { value: id, slot: aim ? 0 : 1 }, aim ? 'primary' : '', why, aim ? '' : '飞行方向偏离月面，继续会损失 1 枚探针。'), learn(id, '采购'), jump('cargo', '货舱', { product: id }), modify('勘探装配', { signalPane: 'gear', product: l.launcher || 7170 }))}
 ${why ? note(why + '。', 'caution') : !aim ? note('向月面飞行，等航向偏差落入容许半角后再发射。', 'caution') : note('方向已对准，释放将消耗 1 枚探针。')}
 </div>`
}
export function moonLabs(s, v, q, b) {
  const l = q.lunar
  if (!l) return empty('正在同步测样台', 'scan')
  const reports = live(l)
    .slice()
    .reverse()
    .sort(
      (a, b) =>
        Number(!!a.done) - Number(!!b.done) || Number(b.realm === q.realm) - Number(a.realm === q.realm),
    )
  const n = reports.filter((f) => !f.done).length
  return `<div class="ct-dual ct-moonlabs">${aimCard(s, v, q, b)}
 <div class="ct-card">${title('矿物光谱', n + ' 在途　/　' + (reports.length - n) + ' 已接收')}
 ${note('取样期间可以前往同一星系的其他卫星。停靠或跨星系将中断在途取样，已收报告保留至下线。')}
 ${pads(tab('moonCopy', '复制表格', {}, 'small', reports.some((f) => f.samples?.length) ? '' : '尚无有效的光谱'), act('清空报告', 'moonClear', {}, 'small', n === reports.length ? '暂无已完成的报告' : '', '移除本次会话中的所有已完成报告？在途探针不受影响。'), jump('stead', '设施部署', {}, 'small'))}
 ${reports.length ? note(esc(v.sampleStatus || '')) + (v.sampleFile ? `<textarea aria-label="卫星光谱表" readonly>${esc(v.sampleFile)}</textarea>` : '') + reports.map((f) => report(s, f)).join('') : empty('尚未接收光谱', 'scan', '装配逐月测样台并携带探针，跃迁至卫星、对齐月面，随后释放探针。')}
 </div></div>`
}

function specimen(s, q, n, m) {
  if (q.realm >= 4096) {
    const chart = seaChart(q.realm, q.worlds || s.scene.sector.family?.bodies)
    const i = chart?.byCode.get(seaAddress(n, m))
    if (i) return [{ ...chart, star: stars[chart.observer].star }, i]
  } else {
    const star = stars[q.realm]
    for (let j = 5 + star.planets, k = 0; j < 5 + star.bodies.length; j++) {
      const p = star.ways[j]
      if (p[2] === n && p[3] > 0 && ++k === m) return [star, j]
    }
  }
  return []
}
// The illustrated disc is a sunlit reference view. The gauge at bottom
// measures a real scalar separation, not an invented left-right vector.
export function lunarGlass(s, el) {
  const q = s.survey,
    l = q?.lunar
  if (!el || !l) return
  const w = el.clientWidth,
    h = el.clientHeight,
    d = Math.min(2, devicePixelRatio || 1)
  if (!w || !h) return
  const n = +el.dataset.planet,
    m = +el.dataset.moon
  const here = l.body === n && l.moon === m
  const ink = here ? (l.aligned ? '#8cffd2' : '#f1bb83') : '#8ad6fb'
  const tag = [
    w,
    h,
    d,
    q.realm,
    n,
    m,
    here,
    l.aligned,
    Math.round(l.angle * 20),
    Math.round(l.width * 20),
  ].join('/')
  if (el._print === tag && el.width === Math.round(w * d)) return
  el._print = tag
  el.width = Math.round(w * d)
  el.height = Math.round(h * d)
  const g = el.getContext('2d')
  g.scale(d, d)
  const x = w * 0.5,
    y = h * 0.46,
    r = Math.min(h * 0.343, w * 0.25)
  const [star, i] = specimen(s, q, n, m)
  const light = g.createRadialGradient(x - r * 0.6, y - r * 0.55, 0, x, y, w * 0.79)
  light.addColorStop(0, '#516273')
  light.addColorStop(0.25, '#163041')
  light.addColorStop(0.66, '#071322')
  light.addColorStop(1, '#040914')
  g.fillStyle = light
  g.fillRect(0, 0, w, h)
  for (let j = 0; j < w; j++) {
    g.fillStyle = 'rgba(193,222,250,' + (j % 17 === 0 ? 0.9 : 0.1 + (j % 10) / 22) + ')'
    g.fillRect(reachMix(q.realm, j) % w, reachMix(n + m, j + 113) % h, j % 15 ? 0.8 : 1.45, 1)
  }
  let ready = false
  if (star) {
    const [sx, sy, sz] = star.bodies[i - 5]
    const angle = Math.atan2(-sy, -sx) + 1.27
    const tilt = Math.atan2(-sz, Math.hypot(sx, sy)) - 0.43
    const ax = Math.cos(angle),
      ay = Math.sin(angle),
      cp = Math.cos(tilt),
      sp = Math.sin(tilt)
    const view = { right: [-ay, ax, 0], down: [sp * ax, sp * ay, -cp], toward: [cp * ax, cp * ay, sp] }
    ready = worldPlate(
      g,
      star,
      i,
      view,
      x,
      y,
      r,
      w,
      h,
      () => {
        if (el.isConnected) {
          el._print = null
          lunarGlass(s, el)
        }
      },
      false,
    )
  }
  if (!ready) {
    const relief = g.createRadialGradient(x - r * 0.49, y - r * 0.6, 0, x, y, r)
    relief.addColorStop(0, '#a3b0ba')
    relief.addColorStop(0.62, '#3e5263')
    relief.addColorStop(1, '#071023')
    g.fillStyle = relief
    g.beginPath()
    g.arc(x, y, r, 0, 2 * Math.PI)
    g.fill()
  }
  function line(x1, y1, x2, y2, col) {
    g.beginPath()
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
    g.strokeStyle = col
    g.stroke()
  }
  for (let j = 0; j < 120; j++) {
    const a = (j * Math.PI) / 60
    const dx = Math.cos(a),
      dy = Math.sin(a)
    const from = r + 7,
      to = from + (j % 10 === 0 ? 8 : j % 5 === 0 ? 5 : 2)
    line(x + from * dx, y + from * dy, x + to * dx, y + to * dy, j % 10 ? ink + '69' : ink)
  }
  g.font = 'bold 12px monospace'
  g.fillStyle = '#e0f0ff'
  g.fillText(code(n, m), 12, 20)
  g.textAlign = 'right'
  g.fillStyle = ink
  g.fillText(here ? (l.aligned ? '已对齐' : '待对齐') : '轨道预览', w - 12, 20)
  g.textAlign = 'left'
  g.font = '11px monospace'
  if (star && w > 325) g.fillText('R ' + num(Math.round(star.bodies[i - 5][3])) + ' km', 12, h - 35)
  if (here) {
    const edge = h - 13,
      span = w - 28
    const scale = (v) => 14 + span * limited(v / Math.max(l.width * 3, 1), 0, 1)
    line(14, edge, w - 14, edge, '#729ab79d')
    for (let j = 0; j <= 30; j++)
      line(14 + (j * span) / 30, edge, 14 + (j * span) / 30, edge - (j % 5 ? 2 : 5), '#aacbde8e')
    g.fillStyle = '#69ffcd55'
    g.fillRect(14, edge - 4, scale(l.width) - 14, 5)
    g.fillStyle = ink
    const k = scale(l.angle)
    g.beginPath()
    g.moveTo(k, edge - 2)
    g.lineTo(k - 4, edge - 10)
    g.lineTo(k + 4, edge - 10)
    g.fill()
  }
}
