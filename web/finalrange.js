import { citadel as portCard, warpIssue } from './citadel.js'
import { gridOf } from './galaxy.js'
import { fortLanding } from './fortlanding.js'
import { servicePlan } from './clearray.js'
import { rim } from './spatial.js'
import { adjustedLeg, glide, rangeLabel } from './propulsion.js'
import { hostWay } from './orbitaddress.js'
import { maxArrivalKM } from './flightbounds.js'
import { finalApproach, approachTime, sideName } from './approachplan.js'
import { arrivalArchive } from './landings.js'
import { landingOptics } from './arrivaloptics.js'
import { drawArrival } from './arrivalplot.js'
import { bearingName, foldCost, leg, orbitOf, separation, travelTo, underway, KM_AU } from './astrometry.js'
import { icon, escapeHTML as esc } from './icons.js'
import { orbitalCode, stars, bodyName, gateDest } from './galaxy.js'

export function finalRange(s, { send, route, toast, act }) {
  const root = document.querySelector('#approach-plan')
  let plan, from, hull, docked, km, closeParent, forecast, extra, exit, drift
  let scope = null
  const receipts = arrivalArchive()
  const wide = matchMedia('(min-width:1036px) and (min-height:525px)')
  wide.addEventListener('change', () => {
    if (root.open && plan && !scope) expandSky(wide.matches)
  })
  const $ = (key) => root.querySelector(key)
  function close() {
    if (root.open) root.close()
    receipts.cancel()
    // A transient menu may disappear before the native dialog can restore
    // focus. Don't keep a detached range button swallowing flight keys.
    if (root.contains(document.activeElement)) document.activeElement.blur()
    scope?.dispose()
    scope = null
    forecast?.close()
    forecast = null
    root.replaceChildren()
    root.classList.remove('fp-expanded')
    km = undefined
    plan = null
    closeParent = null
  }
  function draw() {
    if (!plan || !root.open || !Number.isInteger(km)) return
    if (scope) return scope.draw(km)
    drawArrival($('canvas'), servicePlan(plan, km), km, s, draw)
  }
  function invalid() {
    return (
      !s.me ||
      !s.self ||
      !s.scene ||
      !plan ||
      (scope && !scope.matches(portCard(s, plan.ref))) ||
      s.scene.sector.id !== plan.id ||
      orbitOf(s) !== from ||
      s.self.class !== hull ||
      !!s.self.docked !== docked ||
      underway(s) ||
      s.self.action === 'spool' ||
      s.self.action === 'jump'
    )
  }
  function sync() {
    if (s.self) receipts.observe(s.self)
    if (!root.open) return
    if (invalid()) return close()
    const fee = foldCost(s, plan.to)
    const issue = scope ? warpIssue(s, portCard(s, plan.ref)) : ''
    const ready = !issue && s.self.energy >= fee
    $('[data-begin]').disabled = !ready
    $('.fp-cost').textContent = issue || (ready
      ? plan.to
        ? '电容 ' + fee
        : '归港免耗'
      : '电容 ' + s.self.energy + ' / ' + fee)
    $('.fp-cost').classList.toggle('pending', !ready)
  }
  function change(n) {
    if (!plan || !Number.isInteger(n)) return
    km = Math.min(plan.max, Math.max(plan.min, n))
    if (scope) return scope.change(km)
    $('input').value = km
    $('output').textContent = km + ' km'
    $('output').title=(plan.datum?'距门体外缘 ':'距停靠信标 ')+km+' km，中心距 '+(km+plan.rim).toFixed(3)+' km'+(plan.vessel?'，本舰半径 '+Math.round(1000*plan.vessel)+' m':'')
    root.dataset.range = km
    root.dataset.lane = plan.lane
    const actual = servicePlan(plan, km)
    const center = km + actual.rim
    const vertical = actual.dz * center
    root.dataset.adjusted = String(!!actual.adjusted)
    const height = Math.abs(vertical) < 0.005 ? '0.00' : (vertical > 0 ? '+' : '') + vertical.toFixed(2)
    $('.fp-side-data [data-run]').textContent = (actual.run * center).toFixed(2) + ' km'
    $('.fp-side-data [data-height]').textContent = height + ' km'
    $('.fp-side-data [data-run]').dataset.kmValue = actual.run * center
    $('.fp-side-data [data-height]').dataset.kmValue = vertical
    $('.fp-side-label').textContent =
      plan.lane === 0
        ? '引航分配'
        : plan.lane === 1
          ? '朝向出发地'
          : plan.lane === 2
            ? '航标正上方'
            : plan.lane === 3
              ? '航标正下方'
              : plan.gate
                ? '朝向返程门'
                : stars[plan.id].ways[plan.to][3]
                  ? '朝向卫星'
                  : '朝向行星'
    if (actual.adjusted) $('.fp-side-label').textContent = plan.side + ' · 避让'
    for (const el of root.querySelectorAll('[data-km]'))
      el.setAttribute('aria-pressed', String(+el.dataset.km === km))
    $('[data-less]').disabled = km <= plan.min
    $('[data-more]').disabled = km >= plan.max
    const { left, seconds } = approachTime(plan, km, s.self.maxSpeed, s.brief?.stats?.drive, exit)
    const port = !plan.gate
    const inside = !left
    const boundary = plan.limit + ' km'
    const mode = plan.command
    const status = $('.fp-remaining')
    status.innerHTML = inside
      ? `已在${mode}范围内　<b>${port?"减速后申请":"可申请过门"}</b>`
      : `还需接近 <b>${left} km</b>　约 ${seconds.toFixed(1)} 秒`
    const coasting=drift ? '退出 '+Number(exit.toFixed(1))+' m/s · 预计滑行 '+rangeLabel(drift.metres) : '退出后逐步减速'
    status.title = mode + '范围 ' + boundary + '。按退出后立即接近估算，未计入停靠减速。'+coasting+(drift?'，约 '+drift.time.toFixed(1)+' 秒停稳。':'')
    status.dataset.exit=exit
    status.dataset.glide=drift ? Math.round(drift.metres) : ''
    const warning = stars[plan.id].security < 0.5
    $('.fp-hint').textContent = warning
      ? port
        ? '低安星系 · 非法交战时站区哨卫会还击'
        : '低安星系 · 折航抵达无离门保护'
      : actual.adjusted
        ? '已避开设施 · '+(drift?'预计滑行 '+rangeLabel(drift.metres):'退出后减速')
        : coasting+(port?' · 不自动停靠':' · 不自动过门')
    $('.fp-hint').classList.toggle('pending', warning)
    $('[data-begin] span').textContent = (docked ? '离港并折航' : '折航') + ' · ' + km + ' km'
    forecast?.set(km)
    draw()
  }
  function expandSky(enable) {
    const pane = $('.fp-prediction')
    pane.hidden = !enable
    root.classList.toggle('fp-expanded', enable)
    $('[data-fp-toggle]').setAttribute('aria-pressed', String(enable))
    forecast?.refresh()
    draw()
  }
  function refreshLane(lane) {
    if (!plan) return
    if (lane !== plan.lane) {
      const next = finalApproach(plan.id, plan.to, s.id, s.catalog, from, lane, rim(s.me))
      if (!next) return
      plan = next
    }
    const previous = forecast?.result()
    forecast?.close()
    forecast = landingOptics($('.fp-prediction'), plan, from, s, change, extra, previous)
    $('[data-fp-toggle] b').textContent = forecast.count ? forecast.count + ' 项变化' : ''
    const bar = $('input')
    bar.max = plan.max
    for (const btn of root.querySelectorAll('[data-fp-side]')) {
      btn.setAttribute('aria-pressed', String(+btn.dataset.fpSide === plan.lane))
    }
    for (const btn of root.querySelectorAll('[data-km]')) {
      btn.disabled = +btn.dataset.km > plan.max
      btn.title = btn.disabled ? '本方向最多 ' + plan.max + ' km' : ''
    }
    const bound = $('[data-bound]')
    bound.textContent = plan.max < maxArrivalKM ? '上限 ' + plan.max + ' km' : ''
    bound.hidden = plan.max === maxArrivalKM
    change(km ?? 10)
  }
  function citadel(site) {
    if (!site || !s.self || !s.me || !s.scene || root.open || document.querySelector('dialog[open]:not(.folded)')) return
    const issue = warpIssue(s, site)
    if (issue) return toast(issue)
    if (s.self.action === 'spool') return toast('请先取消当前校准', false)
    s.finder?.close()
    from = orbitOf(s)
    hull = s.self.class
    docked = !!s.self.docked
    plan = { id: s.scene.sector.id, ref: site.id, to: gridOf(site.port), min: 10, max: maxArrivalKM }
    scope = fortLanding(root, s, site, plan)
    root.showModal()
    root.scrollTop = 0
    change(30)
    sync()
  }
  function show(to, parent, starTarget) {
    if (!s.self || !s.me || !s.catalog || !s.scene) return
    if (underway(s) || ['spool', 'jump'].includes(s.self.action))
      return toast('当前正在航行，请先完成或取消航行', false)
    if (root.open || (!parent && document.querySelector('dialog[open]:not(.folded)'))) return
    const id = s.scene.sector.id
    from = orbitOf(s)
    if (from === to) return toast('已在本地，请直接接近或保持距离', false)
    plan = finalApproach(id, to, s.id, s.catalog, from, 0, rim(s.me))
    extra = starTarget
    if (!plan) return toast('仅空间站和星门可选折航落点', false)
    s.finder?.close()
    closeParent = parent
    hull = s.self.class
    docked = !!s.self.docked
    const drive=s.brief?.stats?.drive
    const { time, au, inbound } = adjustedLeg(leg(id, from, to, hull, null, drive),drive)
    exit=inbound?.exit || 0
    drift=drive && exit ? glide(drive,exit) : null
    const star = stars[id]
    const aimed = plan.gate
      ? stars[gateDest(star, to)].name + ' 的返程星门'
      : bodyName(id, hostWay(star, to)) + ' 球心'
    const sides = [
      '按星港分配的平面航道进入',
      '朝向出发地 · ' + bearingName(s, from),
      '在目的航标的正上方',
      '在目的航标的正下方',
      '朝向' + aimed,
    ]
    const whole = Math.round(au * KM_AU).toLocaleString('en-US')
    root.dataset.way = to
    root.dataset.kind = plan.hub.kind
    root.innerHTML = `<div class="fp-heading">${icon('tune', 16)}选择落点<span></span>
      <button data-fp-toggle aria-pressed="false" title="查看或收起所选落点的预期星空">${icon('optical', 14)}落点视野<b></b></button>
      <button data-dismiss title="关闭 [Esc]" aria-label="关闭">${icon('close', 16)}</button></div>
    <div class="fp-plot"><div class="fp-leg">${icon(plan.hub.kind, 29)}
      <div><small>${esc(star.name)}　${esc(orbitalCode(star, from))}　→　${esc(orbitalCode(star, to))}</small>
      <b>${esc(bearingName(s, to))}</b></div>
      <div title="航标间距 ${whole} km"><small>航标间距 · ${time.toFixed(1)} 秒</small><strong>${separation(au)}</strong></div>
    </div>
    <canvas class="fp-lane"></canvas>
    <div class="fp-prediction" hidden></div>
    <div class="fp-controls">
    <div class="fp-sides" role="group" aria-label="落点方向">${sides.map((t, i) => `<button data-fp-side="${i}" title="${esc(t)}" aria-label="${sideName(i, plan.gate)} · ${esc(t)}">${sideName(i, plan.gate)}</button>`).join('')}</div>
    <div class="fp-side-data" aria-live="polite"><b class="fp-side-label"></b><span>水平 <strong data-run></strong></span><span>高度 <strong data-height></strong></span><span data-bound hidden></span></div>
    <div class="fp-reading"><span>距${plan.target}</span><output aria-live="polite"></output>
    <small><i></i>${plan.command}范围　${plan.limit} km</small></div>
    <div class="fp-slide"><button data-less title="缩短 1 km" aria-label="缩短 1 km">−</button>
      <input type="range" min="${plan.min}" max="${plan.max}" step="1" aria-label="落点距离（公里）" autofocus>
      <button data-more title="增加 1 km" aria-label="增加 1 km">+</button></div>
    <div class="fp-options${maxArrivalKM > 40 ? ' fp-extended' : ''}">${[plan.min, 5, 10, 20, 30, 40, ...(maxArrivalKM > 40 ? [50, 70, 100] : [])].map((n) => `<button data-km="${n}" aria-label="${n} 公里">${n}<span> km</span></button>`).join('')}</div>
    <div class="fp-state"><span class="fp-remaining"></span><span class="fp-cost"></span></div>
    </div></div>
    <div class="fp-actions"><span class="fp-hint"></span>
      <button data-dismiss>取消</button><button data-begin>${icon('send', 16)}<span></span></button></div>`
    root.showModal()
    root.scrollTop = 0
    refreshLane(0)
    expandSky(wide.matches || starTarget != null)
    sync()
  }
  root.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  root.addEventListener('keydown', (e) => {
    if (root.open) e.stopPropagation()
  })
  root.addEventListener('input', (e) => {
    if (e.target.matches('input')) change(+e.target.value)
  })
  root.addEventListener('click', (e) => {
    e.stopPropagation()
    if (!plan) return
    const btn = e.target.closest('button')
    if (!btn) {
      if (e.target === root) {
        const rect = root.getBoundingClientRect()
        if (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        )
          close()
      }
      return
    }
    const d = btn.dataset
    if ('fpToggle' in d) return expandSky($('.fp-prediction').hidden)
    if ('dismiss' in d) return close()
    if ('fpSide' in d && +d.fpSide !== plan.lane) return refreshLane(+d.fpSide)
    if ('km' in d) return change(+d.km)
    if ('less' in d) return change(km - 1)
    if ('more' in d) return change(km + 1)
    if ('begin' in d) {
      if (invalid()) {
        close()
        return toast('当前航点已改变，请重新选择', false)
      }
      if (scope) {
        const ref = plan.ref, range = km
        sync()
        if (!scope || btn.disabled) return
        close()
        return act('citadelWarp', ref, range)
      }
      const to = plan.to,
        range = km,
        leave = closeParent,
        record = forecast?.result(),
        w = plan,
        source = from
      close()
      leave?.()
      if (record) receipts.set(w, source, range, record)
      return travelTo(s, send, route, toast, to, false, range, w.lane)
    }
  })
  new ResizeObserver(draw).observe(root)
  function inspect(id) {
    const sample = receipts.get(id)
    if (!sample) return toast('该次折航没有可用的落点记录', false)
    if (s.scope.active() || s.flightRecord.active() || document.querySelector('dialog[open]:not(.folded)'))
      return
    s.scope.receipt(sample)
  }
  return { show, citadel, close, sync, active: () => root.open, inspect, land: receipts.land }
}
