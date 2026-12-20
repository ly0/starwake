import { icon } from './icons.js'

const labels = { approach: '进港', brake: '制动', via: '绕行', clear: '避让', handoff: '待泊' }

// The bridge displays range to the actual berth throughout a detour. A
// sideways slide or a turn can give a negative closing speed. Never
// present the scalar speedometer reading as a radial speed.
export function approachReading(helm) {
  const { point, closing, ticks, phase } = helm.berth
  const d = Math.hypot(...point.map((n, i) => n - helm.position[i])) / 1000
  const rate = Math.abs(closing) / 1000
  const away = closing < -50
  const label = helm.berth.lead ? '对正' : labels[phase] || '进港'
  const range = d >= 1000 ? (d / 1000).toFixed(d < 10000 ? 2 : 1) + ' km' : d.toFixed(d < 10 ? 1 : 0) + ' m'
  const radial = (away ? '−' : '') + rate.toFixed(rate < 10 ? 1 : 0) + ' m/s'
  const time = ticks ? (ticks / 5).toFixed(1) + ' s' : ''
  return { label, range, radial, time, away }
}

export function berthBar(hasLens) {
  return `<div class="berth-bar">
    <div class="apron-call" aria-live="polite">${icon('dock', 16)}<b></b></div>
    <span class="apron-distance" title="距泊位"></span>
    <span class="apron-rate" title="沿泊位方向的接近速度，负数表示正在远离"></span>
    <span class="apron-clock" title="当前制动计划还需的时间，改变推力后重新计算"></span>
    ${hasLens ? `<button type="button" data-act="berthCamera" aria-pressed="false" title="进港镜头 · 转动或缩放视角即可退出" aria-label="进港镜头">${icon('focus', 15)}<span>镜头</span></button>` : ''}
    <button type="button" data-act="stop" aria-label="中止进港" title="中止进港，收油滑行 [Space]">中止</button>
  </div>`
}

function show(node, value) {
  if (node.textContent !== value) node.textContent = value
}

export function syncBerth(node, s, view) {
  const bar = node.querySelector('.berth-bar')
  const helm = s.self?.helm
  if (!bar || !helm?.berth) return
  const { label, range, radial, time, away } = approachReading(helm)
  const name = s.entities.find((e) => e.id === s.self.target)?.name || '空间站'
  if (bar.dataset.phase !== helm.berth.phase) bar.dataset.phase = helm.berth.phase
  const pier = s.self.pier?.berth
  if (pier) bar.dataset.pier = String(pier)
  else delete bar.dataset.pier
  show(bar.querySelector('b'), pier ? String(pier).padStart(2, '0') + ' · ' + label : label)
  show(bar.querySelector('.apron-distance'), range)
  show(bar.querySelector('.apron-rate'), radial)
  show(bar.querySelector('.apron-clock'), time)
  bar.toggleAttribute('data-timed', !!time)
  bar.toggleAttribute('data-away', away)
  bar.title =
    name + (pier ? ' · ' + pier + ' 号港道' : '') + ' · 距泊位 ' + range + ' · 接近速度 ' + radial + (time ? ' · 预计 ' + time + ' 后停靠' : '')
  const lens = bar.querySelector('[data-act=berthCamera]')
  if (lens) lens.setAttribute('aria-pressed', String(!!view.berthCamera()))
}
