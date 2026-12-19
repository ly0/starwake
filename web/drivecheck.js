// The charge readout is an instrument. Only its explicit course button
// may replace the route. Retain one fixed origin while it is open.
import { icon, escapeHTML as esc } from './icons.js'
import { chargeAt } from './powercell.js'
import { budget, foldCost, powerTimeline } from './drivepower.js'
import { orbitOf, bearingName, separation, leg, underway } from './astrometry.js'
import { gateDest, stars, inDeep, wayAt } from './galaxy.js'
import { stopAt } from './destination.js'
import { courseFrame } from './course.js'
import { chartPasses, passLength, passName } from './bodypass.js'
import { departureTicks } from './propulsion.js'
import { holdAt } from './standby.js'
import { shipImg } from './ui.js'

export function costChip(s, entry) {
  if (!s.drives || !entry || entry.here || inDeep(entry.i) || underway(s)) return ''
  const to = entry.i,
    cost = foldCost(s, to)
  if (cost == null) return ''
  const low = s.self.energy < cost
  const label = (cost ? '折航消耗 ' + cost + ' 点电容' : '中心港返程免耗') + '，查看充能和抵达估算'
  return `<button type="button" class="dc-chip" data-flyto="energy" data-draw="${cost}" data-low="${low}" title="${label}" aria-label="${label}" aria-haspopup="dialog">
 <span>${icon('energy', 13)}${cost || '免'}</span><em>电容</em></button>`
}

const seconds = (ticks) => (ticks / 5).toFixed(1) + ' s'
const coordinates = (x, y) => x.toFixed(2) + ',' + y.toFixed(2)
export function powerPlot(plan) {
  const { hold, charged, remaining, landed, current, cost, rate, debit, end, ready } = plan
  const x = (t) => 35 + (374 * t) / end
  const y = (n) => 108 - n * 0.89
  const at = (t, v) => coordinates(x(t), y(v))
  // The continuous envelope connects quantised energy readings. A capped
  // period must draw flat rather than spread its rise over a long flight.
  const rise = (start, amount, last, final) => {
    if(plan.nonlinear) {
      let path=''
      for(let i=1,n=Math.min(60,last-start);i<n;i++){
        const t=start+(last-start)*i/n
        const v=start===debit?chargeAt(plan.after,rate,(t-start)/5):chargeAt(current+plan.fraction,rate,t/5)
        path+=' L'+at(t,v)
      }
      return path+' L'+at(last,final)
    }
    const top = start + (5 * (100 - amount)) / rate
    const plateau = final === 100 && top < last ? ' L' + at(top, 100) : ''
    return plateau + ' L' + at(last, final)
  }
  const lead = 'M' + at(0, current) + rise(0, current, hold, ready)
  const spool = 'M' + at(hold, ready) + rise(hold, ready, debit, charged)
  const flight = 'M' + at(debit, remaining) + rise(debit, remaining, end, landed)
  const area = (d, a, b) => d + ' L' + at(b, 0) + ' L' + at(a, 0) + ' Z'
  const tone = '#82deda',
    gold = '#ffbe72'
  const guide = [0, 25, 50, 75, 100]
    .map(
      (v) =>
        `<path d="M35 ${y(v)}h374" stroke="#98c8e52a" stroke-dasharray="${v % 50 ? '1 5' : '3 4'}"/>${v % 50 ? '' : `<text x="25" y="${y(v) + 4}" text-anchor="end">${v}</text>`}`,
    )
    .join('')
  const price = Math.min(389, x(debit) + 23)
  const dot = (t, v, c) =>
    `<circle cx="${x(t)}" cy="${y(v)}" r="3.4" fill="${c}" stroke="#06151f" stroke-width="1.3"/>`
  return `<svg class="dc-track" viewBox="0 0 434 138" aria-label="当前 ${current} 点，进入折航前 ${charged} 点，扣费后 ${remaining} 点，预计抵达 ${landed} 点" role="img">
   <defs><linearGradient x2="0" y2="1" id="charge-band"><stop stop-color="#58ddd4" stop-opacity=".25"/><stop offset="1" stop-color="#58ddd4" stop-opacity=".02"/></linearGradient></defs>
   ${guide}
   ${hold ? `<path d="${area(lead, 0, hold)}" fill="#f6ae4820"/><path d="${lead}" stroke="${gold}" stroke-width="2" stroke-dasharray="4 3" fill="none"/>` : ''}
   <path d="${area(spool, hold, debit)} ${area(flight, debit, end)}" fill="url(#charge-band)"/>
   <path d="${spool} ${flight}" fill="none" stroke="${tone}" stroke-width="2"/>
   <path d="M${x(debit)},15V111" stroke="#fed19266" stroke-dasharray="2 4"/>
   <path d="M${at(debit, charged)}L${at(debit, remaining)}" stroke="${gold}" stroke-width="2.4"/>
   <text x="${price}" y="${Math.min(103, y(remaining) + 14)}" fill="${gold}" text-anchor="middle">${cost ? '−' + cost : '免费'}</text>
   ${dot(0, current, hold ? gold : tone)}${dot(debit, remaining, gold)}${dot(debit, charged, tone)}${dot(end, landed, tone)}
   <text x="35" y="130">现在</text><text x="409" y="130" text-anchor="end">+${seconds(end)}</text>
 </svg>`
}

const stat = (title, attr) => `<div><small>${title}</small><b data-dc="${attr}"></b></div>`
export function driveCheck(s, { route, open, toast }) {
  const root = document.querySelector('#drive-check')
  const q = (k) => root.querySelector('[data-dc="' + k + '"]')
  let active = null,
    signature = ''
  function close() {
    active = null
    signature = ''
    if (root.open) root.close()
  }
  function changed() {
    return (
      !active ||
      !s.self ||
      !s.scene ||
      !s.drives ||
      s.scene.sector.id !== active.id ||
      orbitOf(s) !== active.from ||
      !!s.self.docked !== active.docked ||
      (s.self.class || 0) !== active.hull ||
      underway(s) ||
      s.self.action === 'spool' ||
      s.self.action === 'jump' ||
      s.fleet?.wing?.countdown
    )
  }
  function sync() {
    if (!root.open) return
    if (changed()) return close()
    const { to, trip, docked } = active
    const warm = 13 - departureTicks(s, to === holdAt(s))
    const energy = budget(s, to)
    const hash = [energy.current, energy.cost, energy.rate, energy.nonlinear, energy.fraction, warm].join('/')
    if (hash === signature) return
    signature = hash
    const m = powerTimeline(energy, trip.time, warm)
    root.dataset.short = String(m.short > 0)
    root.dataset.draw = m.cost
    root.dataset.warm = warm
    for (const k of ['current', 'remaining', 'landed']) q(k).textContent = m[k]
    q('cost').textContent = m.cost ? '−' + m.cost : '免耗'
    q('time').textContent = seconds(m.end)
    q('graph').innerHTML = powerPlot(m)
    q('rate').textContent = m.nonlinear?'峰值 '+m.rate+' GJ/s':'充能 ' + m.rate + ' 点/秒'
    q('hold').textContent = m.hold ? '约 ' + seconds(m.hold) : '无需等待'
    q('spool').textContent = seconds(m.spool)
    q('flight').textContent = seconds(m.flight)
    q('goText').textContent = (docked ? '离港并' : '') + (m.short ? '充能后折航' : '折航到航标')
  }

  function show(to) {
    if (
      root.open ||
      document.querySelector('dialog[open]:not(.folded)') ||
      !s.drives ||
      !s.self ||
      !s.scene
    )
      return
    const id = s.scene.sector.id,
      from = orbitOf(s),
      a = stars[id],
      hull = s.self.class || 0
    if (!Number.isInteger(to) || !wayAt(a, to) || inDeep(to) || to === from) return
    active = { id, from, to, hull, docked: !!s.self.docked, trip: leg(id, from, to, hull, null, s.brief?.stats?.drive) }
    if (changed()) {
      close()
      return toast('结束当前航程后再查看电容')
    }
    const unit = s.catalog.hulls[hull]
    const gate = gateDest(a, to) != null,
      port = !!a.ways[to][5]
    const cuts = chartPasses(courseFrame(a, from, to), active.trip)
    const summary = cuts.map((c) => passName(a, c.way) + ' ' + passLength(c.span)).join('、')
    const passage = cuts.length
      ? `<button type="button" data-dc="pass" title="${esc(summary)}，按航标直线推算。查看截面 [B]" aria-haspopup="dialog">${icon('orbit', 14)}天体截面 ${cuts.length === 1 ? passLength(cuts[0].span) : cuts.length + ' 处'} ${icon('right', 13)}</button>`
      : ''
    const arrival = gate ? '只到门前，不穿门。' : port ? '只到站外，不停靠。' : '在航标处停船。'
    root.innerHTML = `<form method="dialog">
      <header>${icon('energy', 17)}<strong>折航电容</strong><small data-dc="rate"></small>
      <button type="submit" title="关闭 [Esc]" aria-label="关闭电容估算">${icon('close', 18)}</button></header>
      <article>
       <div class="dc-heading">
        <small>${esc(a.name)}　·　${esc(unit.name)}　${esc(unit.family)}</small>
        <h2>${esc(bearingName(s, from, id))} ${icon('right', 18)} ${esc(bearingName(s, to, id))}</h2>
        <div><strong>${separation(active.trip.au)}</strong>预计 <b data-dc="time"></b></div>
        ${shipImg(hull)}
       </div>
       <section class="dc-stats">${stat('当前', 'current')}${stat('折航消耗', 'cost')}${stat('扣费后', 'remaining')}${stat('抵达预计', 'landed')}</section>
       <div data-dc="graph"></div>
       <section class="dc-times">${stat('出发前充能', 'hold')}${stat('校准', 'spool')}${stat('航行', 'flight')}</section>
       <p>${to === 0 ? '中心港提供返程电力。' : '校准结束时扣费。'}${arrival}估算仅计本段，按当前舰型持续充能${active.docked ? '，离港时间另计' : ''}。${passage}</p>
       <footer>
        <button type="button" data-dc="map">${icon('map', 15)}轨道图</button>
        <button type="button" data-dc="commit">${icon('send', 15)}<span data-dc="goText"></span></button>
       </footer>
      </article>
    </form>`
    root.dataset.way = to
    root.showModal()
    sync()
  }
  root.addEventListener('click', (e) => {
    if (!active) return
    if (e.target === root) return close()
    const action = e.target.closest('button')?.dataset.dc
    if (!action) return
    if (changed()) return close()
    const { id, from, to, hull, docked } = active
    close()
    if (action === 'pass') {
      return s.flightRecord.preview(id, from, to, () => {
        if (
          !s.self ||
          !s.scene ||
          s.scene.sector.id !== id ||
          orbitOf(s) !== from ||
          (s.self.class || 0) !== hull ||
          !!s.self.docked !== docked
        )
          return
        show(to)
        if (root.open) q('pass')?.focus()
      })
    }
    if (action === 'commit') return route.start([], true, stopAt(to))
    if (action === 'map') {
      const a = stars[id],
        exit = gateDest(a, to)
      open('map', {
        tab: 'orbits',
        anchor: from,
        way: to,
        system: id,
        exit,
        sheet: exit != null ? 'gates' : a.ways[to][5] ? 'ports' : to < 5 ? 'survey' : 'sights',
      })
    }
  })
  root.addEventListener('keydown', (e) => {
    if (e.isComposing || e.repeat || e.metaKey || e.altKey || e.ctrlKey || e.key.toLowerCase() !== 'b')
      return
    const pass = q('pass')
    if (!pass) return
    e.preventDefault()
    e.stopPropagation()
    pass.click()
  })
  root.addEventListener('close', () => {
    if (!root.open) close()
  })
  return { show, close, sync, active: () => root.open }
}
