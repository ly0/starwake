import { oreCaption, moonColor } from './moonore.js'
import { icon, num, dist } from './icons.js'
import { capacity } from './ui.js'
import { oreTones, ordinaryDraw, highDraw } from './oreplan.js'

const done = { quota: '已备齐', full: '货舱已满', empty: '已采空' }
const powerTitle = (n) =>
  '高功率每轮多采约一半，消耗 ' +
  highDraw * n +
  ' 电容。常规消耗 ' +
  ordinaryDraw * n +
  '。余量不足一轮时按实际需要结算。'
export function workStrip(m) {
  const result = m.mining?.result
  return `<div class="work-strip">
    <button type="button" class="work-info" data-act="assay" aria-label="打开测矿仪" title="测矿仪 · 数量与电容预报 [Shift+M]">
      ${icon('asteroid', 16)}<b></b><span></span><small></small>${icon('down', 11)}
    </button>
    ${
      result
        ? `<button type="button" data-act="dock" title="返回当前航区的空间站，若无则回中心港 [5]">${icon('dock', 14)}返港</button>`
        : `<button type="button" data-act="miningPower" aria-label="切换采集功率" aria-pressed="false" title="${powerTitle(m.mining?.miners || 1)}">${icon('energy', 13)}<em>常规</em></button>
    <button type="button" data-act="stop">停止采集</button>`
    }
    <i></i>
  </div>`
}
function set(el, value) {
  if (el && el.textContent !== value) el.textContent = value
}
export function syncStrip(node, s, targets) {
  const strip = node.querySelector('.work-strip')
  const m = s.self,
    job = m.mining
  if (!strip || !job) return
  const { item, held, last, goal, high, result, wait = 0 } = job
  const name = job.lunar
    ? oreCaption(s, job.lunar)
    : job.stone
      ? '虹析岩'
      : s.catalog?.goods[item]?.name || '矿脉'
  const rock = s.entities.find((e) => e.id === job.target)
  const scan = targets.track(job.target)
  const load = num(held) + (goal ? ' / ' + num(goal) : '')
  const active = m.sensors?.extracting
  const phase = result
    ? done[result]
    : active
      ? last
        ? '+' + last + ' 份'
        : '采集中'
      : scan?.left
        ? targets.countdown(scan)
        : rock?.distance > 2
          ? '接近 ' + dist(rock.distance) + ' / 2 km'
          : '等待采矿器'
  const info = strip.querySelector('.work-info')
  set(info.querySelector('b'), name)
  set(info.querySelector('span'), phase)
  set(info.querySelector('small'), result ? '舰内 ' + load : goal ? '备料 ' + load : '货舱 ' + capacity(m))
  info.style.setProperty('--mineral', job.lunar ? moonColor(job.lunar) : oreTones[item])
  const power = strip.querySelector('[data-act=miningPower]')
  if (power) {
    power.setAttribute('aria-pressed', String(!!high))
    set(power.querySelector('em'), high ? '高功率' : '常规')
  }
  const cycle = strip.querySelector('i')
  cycle.style.transform = 'scaleX(' + (result ? 1 : active ? 1 - wait / 5 : 0) + ')'
  cycle.style.backgroundColor = high ? '#ffbc71' : '#7ae2e1'
  const stop = strip.querySelector('[data-act=stop]')
  set(stop, active ? '停止采集' : '取消采矿')
  info.title = name + ' ' + load + ' 份 · 货舱 ' + capacity(m) + ' · 测矿仪 [Shift+M]'
}

export function oreLink() {
  return `<button type="button" class="ore-link" data-act="assay" aria-keyshortcuts="Shift+M"
    aria-controls="assay" title="测矿仪 · 按量开采或为蓝图备料 [Shift+M]">${icon('scan', 15)}测矿仪</button>`
}
