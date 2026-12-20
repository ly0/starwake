import { northY } from './gridnorth.js'
import { altitude, crossRadius } from './spatial.js'
import { speedForecast } from './speedforecast.js'
import { step } from './propulsion.js'
import { escapeHTML as esc, icon, dist } from './icons.js'
import { cmd, fly } from './controls.js'

// Only the owner's authenticated snapshot carries these figures. Public
// effects are lossy, and the same short local site id can recur in another
// system. Never infer points or an award from a visual or a client timer.
export function reading(s) {
  const b = s.self?.claim
  if (!b || b.site !== s.scene?.rift?.id || b.system !== s.scene?.sector?.id) return null
  return b
}

// The sphere is centred at the station. The plane through the centre,
// ship and velocity is an exact section, including in vertical flight.
// X follows the current velocity; Y is the closest line-of-flight radius.
export function returnPath(d, m, me, b) {
  if (!d || !b || !me || m.docked || ['cross', 'slip'].includes(m.action) || b.state === 'transit') return null
  const sweep = speedForecast(d, { ...m, action: 'idle' }, me, 0, undefined, undefined, true)
  if (!sweep) return null
  const p = b.offset.map((v) => v * 0.001)
  const v = m.helm?.motion || [0, 0, 0]
  const speed = Math.hypot(...v)
  const x = speed ? p.reduce((u, k, i) => u + k * v[i], 0) / speed : 0
  const y = speed ? Math.hypot(...p.map((u, i) => u - (x * v[i]) / speed)) : Math.hypot(...p)
  const start = sweep.course[0]
  // Contact invalidates the remaining forecast, including the contact
  // sample: landing on a wall changes both velocity and path mid-tick.
  const points = sweep.course.slice(0, sweep.cut ? -1 : undefined).map((q, i) => {
    const travel = Math.hypot(q.x - start.x, q.y - start.y, q.z - start.z) * 1000
    return { x: x + travel, y, range: Math.hypot(x + travel, y), tick: i }
  })
  return { points, cut: sweep.cut, speed: speed * 0.001, lit: sweep.remaining }
}

// Time refers to the first *simulated tick* on the other side. Keep a
// ten-centimetre uncertainty band for fixed point rounding and an idle
// stop tick. A just-grazing path should not promise safe re-entry.
export function transition(path, b, limit = 30000) {
  if (!path || path.speed < 0.5) return null
  const outside = b.range > limit
  for (const p of path.points.slice(1)) {
    const gap = p.range - limit
    if (Math.abs(gap) <= 0.1) return { tick: p.tick, edge: '临界' }
    if (outside !== gap > 0) return { tick: p.tick, edge: outside ? '回到圈内' : '越界' }
  }
  return null
}

const metres = (n) =>
  Math.abs(n) < 1000 ? Math.round(Math.abs(n)) + ' m' : (Math.abs(n) / 1000).toFixed(2) + ' km'
const ticks = (n) => (n * step).toFixed(1) + ' s'
const actionLabel = (b) =>
  ({
    short: '还差 ' + (24 - b.points) + ' 点',
    ready: '当前达标',
    outside: '已越界',
    dock: '请先离港',
    transit: '转场中',
  })[b.state]
const margin = (n, edge) => (n === edge ? '位于边界' : (n > edge ? '超出 ' : '余 ') + metres(n - edge))
const forecast = (s, b) => returnPath(s.brief?.stats?.drive, s.self, s.me, b)
const level = (b) => Math.min(100, (b.points * 100) / 24).toFixed(2)

export function claimStrip(s) {
  const b = reading(s)
  if (!b || b.state === 'dock' || b.state === 'transit') return ''
  const coast = forecast(s, b),
    edge = transition(coast, b)
  const repair = transition(coast, b, 26000)
  const equipped = s.brief?.stats?.abilities & 8
  const tag = edge
    ? '收油' + edge.edge + ' ' + ticks(edge.tick)
    : coast?.cut
      ? '收油将' + coast.cut
      : b.state === 'outside'
        ? '需返回 ' + metres(b.range - 30000)
        : equipped && repair && repair.edge === '越界'
          ? '收油出修复区 ' + ticks(repair.tick)
          : b.range >= 27000
            ? '圈内余 ' + metres(30000 - b.range)
            : actionLabel(b)
  const warning = !!edge || b.state === 'outside' || coast?.cut || (equipped && repair?.edge === '越界'),
    active = b.state === 'ready' && !warning
  const hint = `个人贡献 ${b.points}，含修复 ${b.repairs}。离观测站 ${b.range} m，结算圈 ${margin(b.range, 30000)}。打开滑行预报与支援。`
  return `<button type="button" class="claim-strip${warning ? ' close-limit' : active ? ' in-band' : ''}" data-page="scan" data-tab="rift" data-key="read-band" title="${hint}" aria-label="${hint}" data-state="${b.state}">
 <b>${icon('fleet', 13)}贡献 ${b.points}<small> / 24</small></b><span>距站 ${metres(b.range)}</span><strong>${tag}</strong>
 <i style="width:${level(b)}%"></i></button>`
}

// This section contains the velocity and site centre. Do not plot
// every pilot. Plot equal distances at equal scale, even near the edge.
function sectionPlot(path) {
  const points = path?.points
  if (!points?.length) return ''
  const home = points[0],
    last = points.at(-1)
  const factor = 115 / Math.max(32000, home.range, last.range)
  const n = (v) => (v * factor).toFixed(3)
  const markers = points.filter((q) => q.tick > 0 && q.tick % 5 === 0 && q.tick < last.tick)
  const direction = path.speed >= 0.5
  const outside = last.range > 30000
  const x = n(home.x),
    end = n(last.x),
    y = n(home.y)
  const trail = direction
    ? `<line x1="${x}" y1="${y}" x2="${end}" y2="${y}" stroke="#b3ebff" stroke-width="2" />
   ${markers.map((k) => `<circle cx="${n(k.x)}" cy="${y}" r="2" fill="#bfedff"/>`).join('')}
   <circle cx="${end}" cy="${y}" r="4" fill="#0b1520" stroke="${path.cut || outside ? '#ff9970' : '#a1e7c6'}" stroke-width="1.8"/>`
    : ''
  return `<svg class="claim-orbit" viewBox="-132 -132 264 264" role="img" aria-label="经过本舰和观测站的剖面。两圈半径二十六和三十公里。${direction ? '右侧为当前速度方向。' : '本舰已停稳。'}">
 <g stroke="#638ca3" stroke-opacity=".35" stroke-width=".8" fill="none">
 <path d="M-120 0 H120 M0 -120 V120 M-84 -84 L84 84 M-84 84 L84 -84" stroke-dasharray="2 4"/>
 <circle r="${n(10000)}"/><circle r="${n(20000)}"/><circle r="${n(30000)}" stroke-opacity=".9" stroke="#e8bc77" fill="#efc374" fill-opacity=".055" />
 <circle r="${n(26000)}" stroke-opacity=".9" stroke="#74bddd" stroke-dasharray="5 3" fill="#0b283d" fill-opacity=".67"/>
 <circle r="${n(30000)}" stroke="#f6c788" pathLength="120" stroke-dasharray=".2 .8" stroke-width="4" stroke-opacity=".42"/>
 </g>
 <g stroke="#ecbd8c"><circle r="5" fill="#251d20"/><path d="M0 -10 V-3 M0 3 V10 M-10 0 H-3 M3 0 H10"/></g>
 <g transform="scale(1 -1)">
 <path d="M0 0 L${x} ${y}" stroke="#b2c6d0" opacity=".58" stroke-dasharray="2 3"/>${trail}
 <circle cx="${x}" cy="${y}" r="10" fill="#7accff" fill-opacity=".17"/>
 <path transform="translate(${x} ${y})" d="${direction ? 'M-6 -6 L8 0 L-6 6 L-3 0Z' : 'M0 -6 L6 0 L0 6 L-6 0Z'}" fill="#c4f5ff" stroke="#072332"/>
 </g>
 </svg>`
}
export function claimScope(s) {
  const b = reading(s)
  if (!b) return ''
  const path = forecast(s, b),
    end = path?.points.at(-1)
  const next = transition(path, b)
  const cue = next
    ? `${ticks(next.tick)} ${next.edge}`
    : path?.cut
      ? '预报止于' + path.cut
      : end
        ? path.speed < 0.5
          ? '无余速'
          : margin(end.range, 30000)
        : '暂无航迹'
  const labels = `<div class="claim-measure"><span>修复区 · 26 km</span><b>${margin(b.range, 26000)}</b></div>
 <div class="claim-measure main"><span>结算区 · 30 km</span><b>${margin(b.range, 30000)}</b></div>
 <div class="claim-measure prediction${next?.edge === '越界' || path?.cut || (!next && end?.range > 30000) ? ' high' : ''}"><span>${next ? '收油后' : path?.cut ? '收油试算' : '收油 6 秒'}</span><b>${cue}</b></div>`
  return `<div class="claim-scope" data-key="claim-scope">
 <header><small>失联观测站　/　我的贡献</small>
 <div><b>${b.points}<small> / 24</small></b><strong data-state="${b.state}">${actionLabel(b)}</strong></div>
 <div class="claim-score"><i style="width:${level(b)}%"></i></div>
 <div><span>有效伤害　${b.points - b.repairs}</span><span>护盾修复　${b.repairs}</span></div></header>
 <div class="claim-slice">${sectionPlot(path)}<div class="claim-gauges">
 <div class="claim-measure"><span>当前站距</span><b>${b.range.toLocaleString('zh-CN')} m</b></div>
 ${labels}</div></div>
 <footer>${path?.speed >= 0.5 ? '向右为滑行方向，光点相隔 1 秒。' : '两圈以观测站为中心。'}收油试算计入惯性和增压余时，未计延迟和其他舰船的挤碰。</footer>
 </div>`
}

export function claimCrew(s) {
  const b = reading(s)
  if (!b || ['dock', 'transit'].includes(b.state)) return ''
  const m = s.self
  const roster = new Set(s.fleet?.members?.map((p) => p.id))
  const available = s.entities.filter(
    (q) =>
      q.kind === 'player' &&
      q.id !== s.id &&
      !q.docked &&
      q.action !== 'cross' &&
      Number.isFinite(q.distance) &&
      (q.distance <= 46 || roster.has(q.id)),
  )
  if (!available.length) return ''
  available.sort((a, b) => Number(roster.has(b.id)) - Number(roster.has(a.id)) || a.id.localeCompare(b.id))
  const linked = (s.brief?.stats?.abilities & 8) !== 0
  const cooldown = m.cd?.[2] || 0
  const closest = available.filter((q) => q.id === s.selected || roster.has(q.id) || q.distance <= 16)
  const options = (closest.length ? closest : available).slice(0, 6)
  const focus = available.find((q) => q.id === s.selected)
  if (focus && !options.includes(focus)) options[options.length - 1] = focus
  const row = (q) => {
    const fixing = m.sensors?.link === q.id && m.sensors.tracks.find((t) => t.id === q.id)
    const why = fixing
      ? '锁定 ' + (fixing.left / 5).toFixed(1) + ' s'
      : !linked
        ? '未装配'
        : q.distance > 16.018
          ? '超出 16 km'
          : cooldown
            ? '充能 ' + ticks(cooldown)
            : m.energy < 22
              ? '需 22 电容'
              : ''
    const info = roster.has(q.id) ? '同队' : '本地'
    return `<div class="claim-ally" data-key="link-${esc(q.id)}">
 <div><b>${esc(q.name)}</b><small>${info} · ${dist(q.distance)}</small></div>
 <span>${icon('shield', 13)}${q.shield || 0}<small>舰体 ${q.hp}/${q.maxHp}</small></span>
 ${fly('', '选中', q.id, 'small')}
 ${cmd(why || '投射护盾', { op: 'activate', item: 3, target: q.id }, 'small primary', why, { 'help-target': q.id })}</div>`
  }
  const tip = !linked
    ? '琉璃塔自带护盾投射能力。也可使用相应设备。'
    : `锁定后投射，最远 16 km，消耗 22 电容，冷却 6 秒。${b.range > 26000 ? '此处修复不计贡献。' : '修复已参战的飞行员才计入贡献。'}`
  return `<div class="claim-crew"><header>协同支援 <small>${options.length} / ${available.length}</small></header>${options.map(row).join('')}<small>${tip}</small></div>`
}

// Keep the normal three local contact slots near the action. Once the
// pilot is far beyond them use that same space for one manual order.
export function homeStrip(s) {
  const b = reading(s)
  if (s.nearArray || !b || b.state !== 'outside' || s.self.docked || ['cross', 'slip'].includes(s.self.action))
    return ''
  const onWay = s.self.action === 'approach' && s.self.target === b.site
  const hint = onWay
    ? '正在接近原观测站，空格收油。'
    : '改为接近失联观测站，替换当前自动航线。保留总览筛选和所选目标。'
  return `<button class="claim-return" type="button" data-key="claim-home" data-home-site="${esc(b.site)}" data-home-system="${b.system}" title="${hint}" ${onWay ? 'disabled' : ''}>${icon('approach', 15)}${onWay ? '正在返回观测站' : '接近观测站'}<span>${onWay ? '空格收油' : '返回结算圈'}</span></button>`
}

export function flyHome(s, d, { route, send, toast }) {
  const b = reading(s)
  if (
    !b ||
    b.site !== d.homeSite ||
    b.system !== Number(d.homeSystem) ||
    b.state !== 'outside' ||
    s.nearArray ||
    s.self.docked ||
    ['cross', 'slip'].includes(s.self.action) ||
    (s.self.action === 'approach' && s.self.target === b.site) ||
    !s.entities.some((e) => e.kind === 'breach' && e.id === b.site)
  )
    return toast('航行状态已变化，请查看最新站距。', false)
  route.interrupt()
  return send('approach', { target: b.site })
}

// The tactical chart is horizontal at the rendered ship's altitude.
// Clip to the grid, keep the station registered to its public marker and
// let a circle disappear entirely when the plane misses its sphere.
export function bandRings(ctx, s, me, cx, cy, k, halfGrid) {
  const b = reading(s)
  if (!b || ['dock', 'transit'].includes(b.state) || s.self.docked || s.self.action === 'cross') return
  const site = s.entities.find((e) => e.id === b.site && e.kind === 'breach')
  if (!site) return
  const z = altitude(me, site)
  const outer = crossRadius(30, z),
    inner = crossRadius(26, z)
  if (!(outer > 0)) return
  ctx.save()
  const span = halfGrid * k
  ctx.beginPath()
  ctx.rect(cx - span, cy - span, span * 2, span * 2)
  ctx.clip()
  ctx.translate(cx + site.x * k, northY(cy, site.y, k))
  const ring = (R, colour, dashed) => {
    if (!(R > 0)) return
    const r = R * k
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, 2 * Math.PI)
    ctx.fillStyle = colour + '0b'
    ctx.fill()
    ctx.setLineDash(dashed ? [4, 4] : [])
    ctx.strokeStyle = colour + 'b0'
    ctx.lineWidth = 1.1
    ctx.stroke()
    if (!dashed && r > 33) {
      ctx.setLineDash([])
      ctx.beginPath()
      for (let i = 0; i < 32; i++) {
        const a = (Math.PI * i) / 16,
          t = i % 4 ? 2 : 5
        ctx.moveTo(Math.cos(a) * (r - t), Math.sin(a) * (r - t))
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      ctx.stroke()
    }
  }
  ring(outer, '#ffcc89', false)
  ring(inner, '#7bc8ff', true)
  ctx.restore()
}
