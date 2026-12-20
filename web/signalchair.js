import { item, esc, num, dots, grade } from './chartkit.js'
import { metres } from './dropdata.js'

export const signalRack = (r) => r?.mount >= 5350 && r.mount <= 5362
import { receiverNames } from './receiverbands.js'
export const beamRead = (t, r) => t?.projections?.find((x) => x.slot === r.slot)
const short = (a) => a?.name.replace('城防脚本 · ', '').replace('定频', '') || ''
const pct = (n) => dots(n * 100, n < 0.01 ? 3 : 1) + '%'
const paired = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`
const seconds = (n) => dots(n / 1000, 1) + ' s'
const positive = (n) => (n > 0 ? '+' : '') + dots(n, 1) + '%'

export function projectionNote(a) {
  const k = a.stats
  switch (a.role) {
    case 'jammer':
      return '每轮进行一次命中判定。干扰成功后，目标仍能锁定干扰源。未装脚本时四种频段强度相同。'
    case 'interdict':
      return (
        '无脚本时阻止跃迁。装入近距扰频脚本后还能切断微型跃迁推进器与微跳，作用距离降至 ' +
        metres(k.reach * 0.3) +
        '。'
      )
    case 'dampen':
      return '降低锁定距离和扫描分辨率。新范围外的目标会立即失锁。'
    case 'illuminate':
      return '放大信号半径，缩短友军的锁定时间并改善武器命中效果。'
    case 'web':
      return '压低航速上限，目标依惯性减速。连续投射仍需等待 ' + seconds(k.recastMS) + ' 冷却。'
    case 'distort':
      return '同时压低炮台射程、追踪能力及导弹射程和伤害应用。'
  }
  return ''
}

export function transmitLabel(r, src) {
  const b = r.beam
  if (!b) return ''
  const lead = b.hit ? '投射中' : '干扰未命中'
  return lead + ' · ' + (src.get(b.target)?.name || '港外目标') + ' · ' + seconds(b.leftMS)
}

function effect(a, r) {
  if (!r || r.block) return '—'
  if (r.role === 'jammer') return pct(r.chance)
  if (a.role === 'interdict') return r.power + ' 点'
  return (a.role === 'illuminate' ? '+' : '−') + pct(r.power * 0.01)
}

function trace(k, r, t, v) {
  const limit = Math.max(r?.reach || k.reach, v.spec.distance)
  const reach = r?.reach || k.reach
  const x = (n) => (5 + 224 * Math.min(1, n / limit)).toFixed(2)
  const y = (n) =>
    (38 - 33 * (n <= reach ? 1 : k.lossM ? 2 ** -(((n - reach) / k.lossM) ** 2) : 0)).toFixed(2)
  const points = [`5 5`, `${x(reach)} 5`]
  if (k.lossM)
    for (let i = 1; i <= 64; i++) {
      const d = reach + ((limit - reach) * i) / 64
      points.push(x(d) + ' ' + y(d))
    }
  else points.push(`${x(reach)} 38`, `229 38`)
  return `<svg viewBox="0 0 234 42" role="img" aria-label="距离与投射保留比例"><path d="M5 5H229M5 21.5H229M5 38H229" fill="none" stroke="#85b4df38" stroke-dasharray="2 3"/>
 <path d="M${points.join('L')}V38H5Z" fill="#6dcbdc1f" /><path d="M${points.join('L')}" stroke="#8bd8e9" stroke-width="1.4" fill="none"/>
 ${t ? `<path d="M${x(t.range)} 2V41" stroke="#f1b577"/><circle cx="${x(t.range)}" cy="${y(t.range)}" r="3.2" fill="#ffcd92"/>` : ''}</svg>`
}

function codeBay(v, r, t, a, q, b, options, control) {
  if (!a.stats.family) return ''
  const lock = r.target ? '请先停止连续投射' : r.next || r.loading ? '请等待设备周期结束' : ''
  const cards = options
    .map((m) => {
      const n = v.stock?.[m.id] || 0
      const match = t?.channel && m.stats.tune === t.channel
      return control(
        'charge',
        `<img src="/art/mill/${m.art}.webp" alt=""><span>${esc(short(m))}${match ? '<i>匹配</i>' : ''}</span><b>${num(n)}</b>`,
        '',
        b === m ? 'installed' : '',
        `data-item="${m.id}" data-key="a${m.id}" aria-pressed="${m === q}" title="${esc(m.name)} · 储罐余量 ${num(n)}"`,
      )
    })
    .join('')
  const why =
    lock ||
    r.block ||
    (!q ? '请选择脚本' : b === q ? '已装入' : !v.stock?.[q.id] ? '公共储罐中没有此脚本' : '')
  return `<h3>可复用脚本<small>${b ? '在用 · ' + esc(short(b)) : a.role === 'jammer' ? '全频工作' : '远距模式'}</small></h3><div class="bp-bay phase-codes${options.length > 1 ? ' quad' : ''}">${cards}</div>
 <div class="bp-buttons">${control('load', b === q ? '已装入' : b ? '切换脚本' : '装入脚本', why)}${control('unload', '退回储罐', lock || (!b ? '未装脚本' : ''))}</div>`
}

function graph(v, t, a, b, k, sol) {
  if (a.role !== 'jammer')
    return `<div class="phase-lines">${trace(k, sol, t, v)}<small>0 km<span>${t ? '目标 ' + metres(t.range) : '投射距离'}</span>${metres(v.spec.distance)}</small></div>`
  const bars = receiverNames.slice(1).map((name, i) => {
    const strength =
      k.jamPower * (b ? 1 + (b.stats.tune === i + 1 ? b.stats.channelPct : b.stats.sidePct) * 0.01 : 1)
    return `<div class="${t?.channel === i + 1 ? 'current' : ''}"><b>${dots(strength, 1)}</b><em><i style="height:${(strength * 50) / k.jamPower}%"></i></em><span>${name}</span></div>`
  })
  return `<div class="phase-scope" aria-label="最佳范围内各频段的干扰强度">${bars.join('')}</div>`
}

import { projectionFigures } from './stationoptics.js'

export function signalPanel(s, v, a, r, choice, t, src, options, control) {
  const b = item(s, r.clip.charge),
    q = item(s, choice),
    k = projectionFigures(a, v.spec),
    sol = beamRead(t, r)
  const band = receiverNames[t?.channel]
  const name = {
    jammer: '成功率',
    interdict: '扰断强度',
    illuminate: '信号半径',
    web: '速度上限',
    dampen: '锁定能力',
    distort: '炮台效能',
  }[a.role]
  const stats =
    paired(k.lossM ? '最佳' : '上限', metres(sol?.reach || k.reach * (b?.stats.cutDrive ? 0.3 : 1))) +
    paired(k.lossM ? '失准' : '冷却', k.lossM ? metres(k.lossM) : seconds(k.recastMS)) +
    paired('每轮', num(r.cost) + ' GJ') +
    paired(
      '电子系统',
      ['web', 'jammer', 'interdict'].includes(a.role) ? grade[v.spec.electronic || 0] : '不适用',
    )
  const u = sol && !sol.block ? sol.scale : 1
  const extra =
    a.role === 'distort'
      ? `<div class="bp-facts phase-extra">${[
          ['炮台射程', 'optimalPct'],
          ['失准', 'falloffPct'],
          ['追踪', 'trackingPct'],
          ['飞行时间', 'flightPct'],
          ['弹速', 'velocityPct'],
          ['爆炸半径', 'blastSizePct'],
          ['扩散速度', 'blastSpeedPct'],
        ]
          .map(([label, key]) => paired(label, positive(k[key] * u)))
          .join('')}</div>`
      : ''
  const lead = transmitLabel(r, src) || r.block || (r.next ? '下轮可用 · ' + seconds(r.next) : '')
  const note =
    t?.reason ||
    sol?.block ||
    (!sol
      ? '锁定目标后显示效果'
      : a.role === 'jammer'
        ? band + ' · ' + dots(t.strength, 1) + '　干扰 ' + dots(sol.power, 1)
        : sol.role === 'shackle'
          ? '近距扰频 · 切断微跳'
          : metres(t.range) + '　' + name)
  return `<section class="phase-console" data-key="signal-${r.mount}">
 <div class="bp-mount"><img src="/art/mill/${a.art}.webp" alt=""><div><small>中槽　${seconds(k.cycleMS)} / 轮</small><strong>${esc(a.name.replace(/^[^·]*· /, ''))}</strong><small class="phase-run">${esc(lead || '建筑电子战')}</small></div></div>
 <div class="phase-eval"><span>${esc(note)}</span><b title="${name}">${effect(a, sol)}</b></div>
 ${graph(v, t, a, b, k, sol)}
 ${codeBay(v, r, t, a, q, b, options, control)}
 <div class="bp-facts">${stats}</div>${extra}<div class="bp-explain">${projectionNote(a)}</div></section>`
}
