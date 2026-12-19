import { icon, num } from './icons.js'
import { herePort } from './galaxy.js'
import { cradle } from './pier.js'
import { liftSite, liftRun, liftPose } from './liftmotion.js'

const pad = (n) => String(n).padStart(2, '0')
const clock = (seconds) => pad(Math.floor(seconds / 60)) + ':' + pad(Math.floor(seconds % 60))
const phases = {
  idle: '空载待命',
  return: '空车返程',
  done: '装卸完毕',
  rail: '横移',
  ship: '舰腹升降',
  vault: '仓井升降',
}
function stage(p) {
  if (p.phase === 'grab' || p.phase === 'release')
    return (p.phase === 'grab') !== p.loading ? '夹紧' : '移交'
  return phases[p.phase]
}
function write(el, value) {
  if (el.textContent !== value) el.textContent = value
}

// A private receipt drives only the viewer. Seeking, playing or changing
// lenses never sends another transfer or delays access to the goods.
export function liftDesk(s, { view, act, cue }) {
  const root = document.createElement('section')
  root.id = 'liftDesk'
  root.hidden = true
  root.setAttribute('aria-label', '货梯回放')
  root.innerHTML = `<div class="lift-heading">
    <span class="lift-emblem">${icon('lift', 25)}</span>
    <span><b>泊位货梯</b><small></small></span>
    <output></output>
    <button data-hoist="store" type="button" title="随舰货舱" aria-label="随舰货舱">${icon('cargo', 16)}<span>货舱</span></button>
    <button data-hoist="wide" type="button" title="切换全景和跟随镜头" aria-label="全景">${icon('focus', 16)}<span>全景</span></button>
    <button data-hoist="close" type="button" title="返回舰台 [Esc]" aria-label="返回舰台">${icon('close', 18)}</button>
  </div>
  <div class="lift-caption">
    <div class="lift-line"><strong></strong><span></span><b></b></div>
    <div class="lift-track">
      <button type="button" data-hoist="play"></button>
      <span class="lift-time"></span>
      <label><input type="range" min="0" max="1" value="0" step="0.01" aria-label="装卸回放进度"><i></i></label>
      <span class="lift-end"></span>
      <button type="button" data-hoist="rate" title="切换回放速度">1×</button>
    </div>
  </div>`
  document.body.append(root)
  const q = (sel) => root.querySelector(sel)
  const heading = q('.lift-heading b'),
    sub = q('.lift-heading small'),
    counter = q('.lift-heading output')
  const route = q('.lift-line strong'),
    name = q('.lift-line span'),
    status = q('.lift-line b')
  const play = q('[data-hoist=play]'),
    rate = q('[data-hoist=rate]'),
    lens = q('[data-hoist=wide]')
  const timeline = q('.lift-track'),
    slider = q('input'),
    end = q('.lift-end'),
    ticks = q('i'),
    time = q('.lift-time')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const pose = {}
  let manifest,
    run,
    wide = false,
    running = false,
    speed = 1,
    elapsed = 0,
    previous,
    phase,
    stamp,
    button
  const can = () => !!(view.available && s.features?.stores && s.self?.docked && s.scene && s.catalog)
  function valid() {
    return (
      can() &&
      manifest &&
      manifest.owner === s.id &&
      manifest.port === herePort(s) &&
      manifest.hull === (s.self.class || 0)
    )
  }
  function active() {
    return s.pierView === 'lift' && can() && !s.exterior && !s.tactical
  }
  function clear() {
    run = manifest = previous = phase = stamp = null
    running = false
    if (s.pierView === 'lift') s.pierView = 'ship'
    root.hidden = true
    for (const el of [heading, sub, counter, route, name, status, time, end]) el.textContent = ''
    name.removeAttribute('title')
    slider.removeAttribute('aria-valuetext')
    slider.max = 1
    slider.value = 0
    pose.pallet = null
    ticks.replaceChildren()
    document.body.classList.remove('lift-view')
  }
  function sync() {
    if ((manifest && !valid()) || (run && (!can() || run.site.id !== (s.self.class || 0)))) return clear()
    const show = active()
    if (show === !root.hidden) return
    root.hidden = !show
    document.body.classList.toggle('lift-view', show)
    previous = null
    if (!show) {
      running = false
      run = null
    } else start()
  }
  function controls() {
    const label = running ? '暂停' : elapsed >= run.total ? '重播' : '播放'
    if (label !== button) {
      button = label
      play.title = label
      play.setAttribute('aria-label', label)
      play.innerHTML = icon(running ? 'pause' : label === '重播' ? 'reset' : 'play', 17)
    }
    lens.title = wide ? '切换为跟箱镜头' : '切换为全景镜头'
    write(lens.lastElementChild, wide ? '跟箱' : '全景')
    lens.setAttribute('aria-label', lens.lastElementChild.textContent)
    write(rate, speed + '×')
  }
  function start() {
    const id = s.self.class || 0
    const site = liftSite(id, cradle(id, s.catalog))
    const lines = valid() ? manifest.lines : []
    run = liftRun(site, lines)
    wide = !run.total
    running = !!run.total && !reduced.matches
    speed = 1
    elapsed = 0
    phase = previous = stamp = null
    const hull = s.catalog.hulls[id].name
    write(heading, '泊位货梯  K-' + pad(id + 1))
    write(sub, hull + '　·　' + (run.total ? '本次装卸回放' : '待装卸'))
    timeline.hidden = !run.total
    slider.max = String(Math.ceil(run.total * 100) / 100 || 1)
    write(end, clock(run.total))
    ticks.replaceChildren()
    for (const trip of run.trips.slice(1)) {
      const mark = document.createElement('em')
      mark.style.left = (100 * trip.start) / run.total + '%'
      ticks.append(mark)
    }
    counter.title = '本次装卸已经入账，回放不会再次移动货物'
    controls()
    update()
  }
  function update() {
    liftPose(run, elapsed, pose)
    const p = pose.pallet
    const key = pose.index + '-' + pose.phase
    if (stamp !== key) {
      stamp = key
      if (!run.total) {
        write(counter, '')
        name.removeAttribute('title')
        write(route, '空载')
        write(name, '在货舱装船或存入本港，查看本次装卸回放')
        write(status, '')
      } else {
        const pos = p?.index ?? run.trips[pose.index + 1]?.pallet?.index ?? 0
        write(counter, '箱 ' + pad(pos + 1) + ' / ' + pad(run.pallets.length))
        write(route, pose.loading ? '本港 → 货舱' : '货舱 → 本港')
        const list = p?.items.map((j) => s.catalog.goods[j.item].name + ' × ' + num(j.units)).join('　')
        write(name, p ? list + '　·　' + num(p.units) + ' m³' : '取下一箱')
        name.title = name.textContent
        write(status, stage(pose))
      }
      root.dataset.phase = pose.phase
      root.dataset.trip = String(pose.index)
      root.classList.toggle('lift-loading', pose.loading)
    }
    if (run.total) {
      write(time, clock(pose.time))
      slider.value = pose.time >= run.total ? slider.max : String(pose.time)
      slider.style.setProperty('--done', ((pose.time / run.total) * 100).toFixed(2) + '%')
      slider.setAttribute('aria-valuetext', time.textContent + '　' + status.textContent)
    }
  }
  function record(m, order) {
    if (!m.docked || !can() || m.port !== herePort(s) || m.class !== (s.self.class || 0)) return
    manifest = {
      owner: s.id,
      port: m.port,
      hull: m.class,
      lines: order.stow.lines.map(({ move, item }) => ({ move, item })),
    }
    if (active()) {
      if (innerWidth < 900) s.stow.minimize()
      start()
    }
  }
  function open() {
    if (!can()) return
    if (innerWidth < 900) s.stow.minimize()
    sync()
    if (!run || (run.total && elapsed >= run.total)) start()
  }
  function frame(t) {
    if (!active()) return null
    if (!run) sync()
    if (!run) return null
    if (running && !document.hidden && previous != null) {
      elapsed = Math.min(run.total, elapsed + Math.max(0, Math.min(0.25, t - previous)) * speed)
      if (elapsed >= run.total) {
        running = false
        controls()
      }
      update()
      if (phase !== pose.phase) {
        phase = pose.phase
        if (phase === 'grab' || phase === 'release' || phase === 'done') cue('cargoClasp')
        else if (phase === 'rail' || phase === 'vault' || phase === 'ship') cue('cargoGlide')
      }
    }
    previous = document.hidden ? null : t
    const gap = document.documentElement.classList.contains('hold-along')
      ? parseFloat(document.documentElement.style.getPropertyValue('--hold-span')) || 0
      : 0
    return { run, pose, wide, gap }
  }
  root.addEventListener('click', (e) => {
    e.stopPropagation()
    const op = e.target.closest('button')?.dataset.hoist
    if (!op || !run) return
    if (op === 'close') return act('bay-ship')
    if (op === 'store') return s.stow.forLift()
    if (op === 'wide') {
      wide = !wide
      s.pierSeq++
    }
    if (op === 'rate') speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 0.5 : 1
    if (op === 'play' && run.total) {
      if (elapsed >= run.total) elapsed = 0
      running = !running
      previous = null
      update()
    }
    controls()
  })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || (e.target === slider && e.key !== 'Escape'))
      e.stopPropagation()
  })
  slider.addEventListener('input', () => {
    if (!run) return
    running = false
    elapsed = Math.max(0, Math.min(run.total, slider.valueAsNumber))
    update()
    phase = pose.phase
    controls()
  })
  document.addEventListener('visibilitychange', () => {
    previous = null
  })
  window.addEventListener('resize', () => {
    if (active() && innerWidth < 900) s.stow.minimize()
  })
  return { can, active, record, clear, sync, open, frame }
}
