import { pick, go } from './controls.js'
import { icon, escapeHTML as esc } from './icons.js'
import {
  fixedPitch,
  grades,
  wingDots,
  wingLabel,
  wingLevel,
  wingPreset,
  wingStamp,
  wingSteps,
  wingTraining,
} from './wingpatterns.js'
import { updateWingPlot } from './wingplot.js'

const short = ['集结', '球阵', '平阵', '幕墙', '箭阵', '相对']
const notes = [
  '管制分配紧凑阵位。大型舰队会留出更宽的净空。',
  '以领航舰为球心，向各个方向散开。范围为球体直径。',
  '两翼沿航向所在的水平面铺开，前后各有一列。',
  '舰队展开成垂直屏障，正面朝向航向。',
  '领航舰居前，两翼依次向后展开，尾舰留在中线。',
  '出发时记录相对领航舰的位置。所有同行舰须在领航舰 200 km 内。',
]
const spread = (q) => fixedPitch(q.shape) && (q.shape === 4 ? q.gap * 5 : q.gap * 4) > q.size
const sketch = [
  [
    [0, 0],
    [-5, -3],
    [5, -3],
    [-4, 3],
    [4, 3],
  ],
  [
    [0, 0],
    [-10, 0],
    [-5, -6],
    [5, -6],
    [10, 0],
    [5, 6],
    [-5, 6],
  ],
  [
    [0, 0],
    [-7, -4],
    [2, -4],
    [11, -4],
    [-11, 4],
    [-2, 4],
    [7, 4],
  ],
  [
    [0, 0],
    [-9, -6],
    [0, -6],
    [9, -6],
    [-9, 6],
    [0, 6],
    [9, 6],
    [-9, 0],
    [9, 0],
  ],
  [
    [0, -6],
    [-5, -1],
    [5, -1],
    [-10, 4],
    [10, 4],
  ],
  [
    [0, 0],
    [-10, 2],
    [8, -5],
    [-4, -6],
    [6, 5],
  ],
]
function mark(i) {
  return `<svg viewBox="-14 -10 28 20" width="29" height="21" aria-hidden="true">${sketch[i].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${k ? 1.45 : 2.25}" fill="${k ? 'currentColor' : '#f9cc8a'}"/>`).join('')}</svg>`
}
function requireSkill(index, label, rank, need) {
  const value = rank == null ? '…' : grades[rank]
  return go(
    'skills',
    label + ' ' + value + (need > rank ? ' → ' + grades[need] : '') + icon('right', 11),
    { tab: 'specialty', course: index },
    'text small' + (need > rank ? ' wp-short' : ''),
  )
}

export function wingOptions(s, v, q) {
  const drill = s.wingLesson
  const enable = !!s.features?.wingPlan && !s.self.pilotage && (!s.clinic || !!drill)
  const editing = !q.ref && !q.trip
  const preset =
    editing && enable
      ? wingPreset(drill ? { wingShape: drill.completed === 1 ? 5 : 4, wingSize: 20, wingGap: 2, ...v } : v)
      : (q.trip ? s.self.wing.formation : q.formation) || { shape: 0 }
  const ranks = s.brief?.wingRanks || []
  const why = editing ? wingTraining(preset, s.brief?.wingRanks) : ''
  const page = q.trip ? 'flight' : q.ref || 'draft'
  const chart =
    enable &&
    ((!s.fleet.code && !q.trip) ||
      (v.wingSheet === page ? v.wingDraw : !!drill || (!editing && preset.shape !== 0)))
  return { enable, editing, preset, ranks, why, page, chart, drill }
}

export function changeChart({ chart, page, preset }) {
  return pick(
    chart
      ? icon('orbit', 15) + '航段与名单'
      : icon('fleet', 15) + '阵型 · ' + short[preset.shape] + icon('right', 12),
    { wingSheet: page, wingDraw: !chart },
    'wp-switch small' + (preset.shape ? ' highlight' : ''),
  )
}
function choices(opt) {
  const { preset: q, ranks } = opt
  const n = q.shape,
    needed = wingLevel(q)
  const list = short
    .map((name, i) => {
      const level = i ? grades[i] : '基础'
      const label = `${mark(i)}<span>${name}</span><small>${level}</small>`
      return pick(
        label,
        { wingShape: i },
        'wp-shape' + (n === i ? ' on' : '') + (i > (ranks[0] || 0) ? ' untrained' : ''),
      )
    })
    .join('')
  const scale = (key, unit, value, label) => `<div class="wp-scale">
    <header>${label} <small>km</small></header>
    <div>${wingSteps.map((n, i) => pick(n * unit, { [key]: n * unit }, 'wp-unit' + (n * unit === value ? ' on' : '') + (i > (ranks[1] || 0) ? ' untrained' : ''))).join('')}</div>
  </div>`
  const note = spread(q) ? '所选间距较大，外侧舰船会超出设定范围。' : notes[n]
  return `<aside class="wp-tools">
    <div class="wp-set">${list}</div>
    ${q.size ? scale('wingSize', 10, q.size, n === 1 ? '球阵直径' : '展开范围') : ''}
    ${q.gap ? scale('wingGap', 1, q.gap, '舰间距') : ''}
    <div class="wp-copy${spread(q) ? ' wp-over' : ''}">${note}</div>
    <div class="wp-lessons">${opt.drill ? '<span>演练技能　阵型领航 V　·　阵列统筹 V</span>' : requireSkill(299, '阵型领航', ranks[0], n) + requireSkill(300, '阵列统筹', ranks[1], needed)}</div>
    </aside>`
}
export function wingBoard(opt, team, q) {
  const { editing, preset, why } = opt
  const commander = editing
    ? why
      ? '仅预览'
      : preset.shape === 5
        ? '同场预估'
        : preset.shape
          ? '满编预览'
          : '轻型舰示意'
    : q.trip
      ? '航行中'
      : q.countdown
        ? '阵位锁定'
        : '到达阵位'
  const title = wingLabel(preset)
  const hint =
    preset.shape === 5 ? '出发瞬间取样 · 限 200 km' : preset.shape ? '阵位按确认顺序分配' : '管制分配落点'
  return `<div class="wp-board" data-key="wing-board">
    <section class="wp-stage">
      <header><b>${title}</b><span class="${why ? 'wp-short' : ''}">${commander}</span></header>
      <div class="wp-instrument" data-key="sight" data-persist>
        <div class="wp-viewport">
          <canvas tabindex="0" role="img" aria-label="阵位图。拖动旋转，滚轮缩放，按住 Shift 拖动平移。方向键切换阵位，Home 复位"></canvas>
          <div class="wp-axis" role="group" aria-label="阵位视角">
          <button type="button" data-wp-view="free" title="复位">立体</button>
          <button type="button" data-wp-view="over">俯视</button>
          <button type="button" data-wp-view="front">正视</button></div>
        </div>
        <div class="wp-info">
          <button data-wp-step="-1" aria-label="上一阵位" type="button">‹</button>
          <span class="wp-name"></span>
          <button data-wp-step="1" aria-label="下一阵位" type="button">›</button>
          <span class="wp-bearing"></span>
        </div>
      </div>
    </section>
    ${editing ? choices(opt) : `<aside class="wp-crew"><div class="wp-brief">${esc(q.problem || hint)}</div>${team}</aside>`}
  </div>`
}
export function drawWing(s, star, leg, opt) {
  const el = document.querySelector('.wp-instrument')
  if (!el || !opt.chart) return
  const plan = opt.preset
  const points = wingDots(s, star, leg, plan)
  updateWingPlot(el, {
    points,
    plan,
    id: [leg.system, leg.from, leg.to, opt.page, wingStamp(plan)].join('/'),
  })
}
