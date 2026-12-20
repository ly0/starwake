import { bodyName, orbitalCode, stars, gateKey, gateDest, offices } from './galaxy.js'
import { globeComparison } from './sensors.js'
import { surveyAction } from './ephemerides.js'
import { angle } from './parallax.js'
import { attach, family, kilometre, span } from './bodylinks.js'
import { icon, escapeHTML as esc } from './icons.js'
import { bearingName, orbitOf, travelTo } from './astrometry.js'

const waiting = new Set(['spool', 'cross', 'jump', 'slip'])
const address = (q) => `<b>${esc(q.name)}</b><small>${esc(q.kind)} · ${angle(q.half * 2)}</small>`
const title = (site) =>
  site.kind === 'gate'
    ? '星门'
    : site.kind === 'station'
      ? '空间站'
      : site.kind === 'landmark'
        ? '巡天台'
        : '作业区'
const dockLabel = (site) => (site.here ? '停靠' : '折航并停靠')
const actionLabel = (site) =>
  site.here
    ? '查看目标'
    : site.kind === 'gate'
      ? '只到门前'
      : site.kind === 'station'
        ? '仅折航'
        : '折航'
const control = (key, label, glyph, primary = false) =>
  `<button data-limb="${key}" ${primary ? 'class="bm-primary"' : ''}>${icon(glyph, 15)}${label}</button>`
export function bodyMenu(s, { send, toast, route, select, act, open, view }) {
  const tip = document.querySelector('#body-tip')
  const root = document.querySelector('#body-menu')
  const viewport = document.querySelector('#viewport')
  const occluded = () =>
    s.tactical ||
    !s.scene ||
    !s.me ||
    !s.self ||
    s.scope?.active() ||
    s.flightRecord?.active() ||
    s.finder?.active() ||
    s.skyMenu?.visible() ||
    document.body.classList.contains('cinema') ||
    document.querySelector('dialog[open]:not(.folded)') ||
    waiting.has(s.self.action) ||
    (s.self.docked && !s.exterior)
  const valid = (hit) =>
    hit && !occluded() && hit.id === s.scene.sector.id && hit.way === orbitOf(s)
  let observation
  const beacon = () => s.trueSky && s.anchorView
  function compare() {
    if (!active) return
    const fix = s.skySensor.sample(active.id, active.way)
    if (!fix || (fix === observation && root.dataset.origin === (beacon() ? 'beacon' : 'ship')))
      return
    observation = fix
    root.dataset.origin = beacon() ? 'beacon' : 'ship'
    root.querySelector('.bm-stats').innerHTML = globeComparison(fix, active.body.key, beacon())
    const a = (beacon() ? fix.reference : fix.eye).byKey.get(active.body.key)
    if (a) root.querySelector('.bm-top > div').innerHTML = address(a)
  }
  let hint,
    active,
    rows = [],
    chosen,
    timer,
    pointer
  function refreshHint(q) {
    tip.innerHTML = `<div>${address(q)}</div><span>${beacon() ? '航标' : '本舰'}至球心　${span(q.distance)}</span><em>右键　临空导航</em>`
  }
  function place(el, x, y, gap) {
    const [left, top] = attach(x, y, el.offsetWidth, el.offsetHeight, innerWidth, innerHeight, gap)
    el.style.left = left + 'px'
    el.style.top = top + 'px'
  }
  function quiet() {
    clearTimeout(timer)
    tip.hidden = true
    hint = null
  }
  function close() {
    if (hint || timer) quiet()
    timer = null
    active = chosen = observation = null
    root.hidden = true
  }
  viewport.addEventListener('pointermove', (e) => {
    quiet()
    if (
      e.buttons ||
      !root.hidden ||
      e.pointerType !== 'mouse' ||
      e.target.closest('button') ||
      occluded()
    )
      return
    const { clientX: x, clientY: y } = e
    timer = setTimeout(() => {
      if (occluded() || !root.hidden) return
      const on = document.elementFromPoint(x, y)
      if (!on || !viewport.contains(on) || on.closest('button')) return
      const hit = view.celestial(x, y)
      if (!valid(hit)) return
      hint = hit
      pointer = { x, y }
      const q = hit.body
      refreshHint(q)
      tip.style.setProperty('--accent', q.tint)
      tip.hidden = false
      place(tip, x, y, 17)
    }, 390)
  })
  viewport.addEventListener('pointerleave', quiet)
  viewport.addEventListener('wheel', quiet, { passive: true })
  document.addEventListener(
    'pointerdown',
    (e) => {
      quiet()
      if (!root.contains(e.target)) close()
    },
    true,
  )
  window.addEventListener('blur', close)
  window.addEventListener('resize', close)
  function paint(site) {
    chosen = site
    for (const el of root.querySelectorAll('[data-choice]'))
      el.setAttribute('aria-pressed', String(+el.dataset.choice === chosen.way))
    const footer = root.querySelector('footer')
    const enabled = !(s.self.docked && chosen.here)
    footer.innerHTML = [
      site.here
        ? enabled
          ? control('height', '轨道高度', 'ruler')
          : ''
        : control('course', '航程观测', 'orbit'),
      !site.here && ['gate', 'station'].includes(site.kind)
        ? control('landing', '落点', 'tune')
        : '',
      site.kind === 'station' && enabled ? control('dock', dockLabel(site), 'dock') : '',
      control('go', actionLabel(site), site.here ? 'focus' : 'send', true),
    ].join('')
    const heading = root.querySelector('.bm-detail')
    const kind = title(chosen)
    heading.textContent = site.here
      ? '当前航区 · ' + kind
      : `${kind}　${span(site.distance)}　·　${site.time.toFixed(1)} 秒`
    root.dataset.way = String(chosen.way)
  }

  function show(e, hit) {
    if (!valid(hit)) return
    const { id, way, body: q } = hit
    rows = family(id, way, q.way, s.self.class)
    e.preventDefault()
    if (!rows.length) {
      close()
      return s.planetDesk.show(q.way)
    }
    quiet()
    active = hit
    pointer = { x: e.clientX, y: e.clientY }
    root.style.setProperty('--accent', q.tint)
    root.dataset.body = q.key
    const a = stars[id]
    const visit = surveyAction(s, q.way)
    const familyTitle = bodyName(id, a.ways[q.way][2] + 4)
    const brief = rows
      .map((r) => {
        const orbital = a.ways[r.way],
          office = offices[orbital[5]]
        const label =
          r.kind === 'landmark'
            ? '巡天台'
            : r.way && r.kind === 'station'
              ? office.name
              : bearingName(s, r.way, id) +
                (r.kind === 'beacon' ? ' · ' + orbitalCode(a, r.way) : '')
        const range = r.here ? '本地' : span(r.distance)
        return `<button data-choice="${r.way}" class="bm-${r.kind}" title="${esc(r.here ? label : label + ' · 航标距 ' + kilometre(r.distance))}">
        ${icon(r.kind === 'landmark' ? 'planet' : r.kind, 16)}
        <span>${r.code}${r.kind === 'gate' ? ' 高轨' : ''}</span><b>${esc(label)}</b>
        <em>${range}</em></button>`
      })
      .join('')
    root.innerHTML = `<div class="bm-top">${icon('planet', 26)}
      <div>${address(q)}</div>
      <button data-limb="close" aria-label="关闭轨道设施">${icon('close', 16)}</button>
    </div>
    <div class="bm-stats"></div>
    <div class="bm-transit">${control('globe',visit ? '临空导航' : '临空导航 · '+esc(q.name),'orbit',!visit)}${visit ? control('descent',visit,'lift',true) : ''}</div>
    <div class="bm-views">${control('center', '对准天体', 'focus')}${control('glass', '观测镜', 'optical')}${control('chart', '轨道图', 'planet')}</div>
    <div class="bm-heading"><span>${esc(familyTitle)} 及其卫星</span><small>航标距离</small></div>
    <div class="bm-links">${brief}</div><div class="bm-detail"></div><footer></footer>`
    observation = null
    compare()
    root.hidden = false
    paint(rows[0])
    root.scrollTop = 0
    place(root, pointer.x, pointer.y, 18)
    root.focus({ preventScroll: true })
  }
  function choose(site, focus = false) {
    if (!site) return
    paint(site)
    place(root, pointer.x, pointer.y, 18)
    if (focus) root.querySelector('[data-choice="' + chosen.way + '"]').focus()
  }
  function fire(which) {
    if (!valid(active)) return close()
    const { id, way: from, body: q } = active
    const site = chosen
    close()
    const way = site.way
    if (which === 'globe') return s.planetDesk.show(q.way)
    if (which === 'descent' && surveyAction(s, q.way)) return s.descent.open()
    if (which === 'height' && site.here) return s.vertical.command('orbital')
    if (which === 'center') return s.watch.look(q.key)
    if (which === 'glass') return s.scope.show(id, from, q.way, 'sights', q.key, !beacon())
    if (which === 'chart') {
      const exit = gateDest(stars[id], way)
      return open('map', {
        tab: 'orbits',
        system: id,
        way,
        exit,
        anchor: way === from ? null : from,
        sheet:
          exit != null
            ? 'gates'
            : site.kind === 'station'
              ? 'ports'
              : way < 5
                ? 'survey'
                : 'sights',
      })
    }
    if (which === 'landing' && !site.here) return s.approachPlan.show(way)
    if (which === 'course' && !site.here) return s.flightRecord.preview(id, from, way)
    if (which === 'dock' && site.kind === 'station')
      return travelTo(s, send, route, toast, way, true)
    if (which === 'go') {
      if (!site.here) return travelTo(s, send, route, toast, way, false)
      const code =
        site.kind === 'gate' ? gateKey(id, site.exit) : way ? 'o' + way + '-port' : 'port'
      if (!s.entities.find((e) => e.id === code)) return
      select(code)
      return act('focusTarget')
    }
  }
  root.addEventListener('contextmenu', (e) => e.preventDefault())
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b || !active) return
    if (b.dataset.choice != null) return choose(rows.find((r) => r.way === +b.dataset.choice))
    if (b.dataset.limb) fire(b.dataset.limb)
  })
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active) return
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        e.preventDefault()
        close()
        return
      }
      if (!root.contains(document.activeElement)) {
        close()
        return
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const next = rows.indexOf(chosen) + (e.key === 'ArrowDown' ? 1 : -1)
        choose(rows[(next + rows.length) % rows.length], true)
        e.preventDefault()
      }
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow'))
        e.stopImmediatePropagation()
      else close()
    },
    true,
  )
  let last = 0
  function frame(t) {
    if (active && !valid(active)) close()
    if (active) compare()
    if (hint && t > last + 0.14) {
      last = t
      const next = valid(hint) && view.celestial(pointer.x, pointer.y)
      if (!next || next.body.key !== hint.body.key) quiet()
      else if (next.body !== hint.body) {
        hint = next
        refreshHint(next.body)
        place(tip, pointer.x, pointer.y, 17)
      }
    }
  }
  return { frame, show, close }
}
