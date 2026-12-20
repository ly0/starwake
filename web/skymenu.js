import { surveyAction } from './ephemerides.js'
import { stationIssue } from './stationpass.js'
import {isolated,archiveStar} from './reach.js'
import {placeWheel} from './placewheel.js'
import { groups, regions, gradeTint, gateWay, starNumber } from './galaxy.js'
import { counterpart } from './flightstrip.js'
import { flightDistance } from './course.js'
import { orbitOf, needsCharge, foldCost, separation, KM_AU } from './astrometry.js'
import { icon, escapeHTML as esc } from './icons.js'
import { indexView, indexFacts, indexTabs } from './skyindex.js'
import { attach } from './bodylinks.js'
import { standbySeconds } from './standby.js'
import { measurable, berthAddress, localPorts, dockLabel, dockIssue, warpIssue, standMenu, standKM, berthHint } from './citadel.js'

const tabs = ['星门', '空间站', '行星', '测绘', '星座']
const transit = new Set(['cross', 'spool', 'jump', 'slip'])
const grade = (n) =>
  n == null ? '' : '<small style="color:' + gradeTint(n) + '">' + n.toFixed(1) + '</small>'
const action = (op, glyph, name, cls = '', off = false) =>
  `<button type="button" data-sky-op="${op}" class="${cls}"${op === 'citadelDock' || op === 'citadelWarp' ? ' title="' + berthHint(name) + '"' : ''} ${off ? 'disabled' : ''}>${icon(glyph, 15)}<span>${name}</span></button>`
const nameOf = (r) => (r.kind === 'port' && r.id ? r.base + ' ' + r.name : r.name)
const tabFor = (r) =>
  ({ port: 'ports', gate: 'gates', body: 'planets', beacon: 'beacons', star: 'stars' })[r.kind]
export function skyMenu(s, { directory, panel, toast, act,send }) {
  const root = document.getElementById('sky-menu')
  const trigger = document.getElementById('sky-index')
  const places=placeWheel(s,root,{panel,send,act,close,place,toast})
  const location = document.querySelector('.location')
  const q = (k) => root.querySelector('.sk-' + k)
  let available = indexTabs
  let origin,
    home,
    model,
    tab,
    host,
    rows,
    active,
    wasDocked,
    returnTo,
    byName = false,
    pinned = false,
    pointer
  const blocked = () =>
    !s.scene ||
    !s.self ||
    !document.querySelector('#disconnected').hidden ||
    s.scope?.active() ||
    s.flightRecord?.active() ||
    s.finder?.active() ||
    s.soundings?.current() ||
    s.approachPlan?.active() ||
    s.longwave?.active() ||
    document.body.classList.contains('cinema') ||
    !!document.querySelector('dialog[open]:not(.folded)') ||
    transit.has(s.self.action)
  const valid = () =>
    !blocked() &&
    s.scene.sector.id === origin &&
    orbitOf(s) === home &&
    !!s.self.docked === wasDocked
  const comparing = () => pinned && tab !== 'stars'
  function close(restore = false) {
    if (root.hidden) return
    places.dismiss()
    root.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    if (restore && returnTo?.isConnected) returnTo.focus({ preventScroll: true })
  }
  function sync() {
    if (!root.hidden && !valid()) close()
  }
  function place() {
    if (root.hidden) return
    const pad = innerWidth < 550 ? 5 : 8
    const w = root.offsetWidth,
      h = root.offsetHeight
    const [x, y] = attach(pointer.x, pointer.y, w, h, innerWidth, innerHeight, 6)
    const small = innerWidth < 550
    root.style.left = (small ? (innerWidth - w) / 2 : x) + 'px'
    root.style.top = (small ? innerHeight - h - pad : y) + 'px'
  }
  const enable = (op, glyph, name, primary = false, blocked = false) =>
    action(op, glyph, name, primary ? 'sk-main' : '', blocked)
  function controls(r) {
    if (r.site) {
      if (comparing()) return enable('reset', 'location', '回到本舰', true)
      const site = r.site
      return (
        (wasDocked ? '' : enable('citadelDock', 'dock', dockLabel(s, site), true, !!dockIssue(s, site))) +
        (!r.here && !wasDocked ? enable('citadelWarp', 'send', '仅折航', false, !!warpIssue(s, site)) : '') +
        enable('citadelVisit', 'habitat', '设施') +
        (measurable(s, site) ? enable('citadelScale', 'ruler', '同尺') : '') +
        (site.owner ? enable('citadelRename', 'tune', '改名') : '')
      )
    }
    if (r.kind === 'star') {
      const target = r.path?.length > 0
      return (
        (target ? enable('first', 'gate', r.way != null ? '直达门' : '首跳星门') : '') +
        enable('system', 'planet', '星系轨道') +
        enable('planner', 'map', target ? '预览航线' : '星图', true)
      )
    }
    const orbit = enable('chart', 'planet', '轨道图')
    if (comparing())
      return (
        orbit +
        (r.here ? '' : enable('pin', 'ruler', '从此测距')) +
        enable('reset', 'location', '回到本舰', true)
      )
    if (r.kind === 'family' || r.kind === 'body') {
      const visit = surveyAction(s, r.id)
      const globe = orbit + enable('globe', 'planet', '临空导航')
      const open = visit ? enable('descent', 'lift', visit, true) : ''
      if (r.kind === 'family') return globe + open + enable('children', 'orbit', '展开行星与卫星', !visit)
      return globe + open + (r.here
        ? enable('depart', 'scan', '探测', true)
        : enable('course', 'optical', '航程') + enable('warp', 'send', '作业区', !visit, needsCharge(s, r.id)))
    }
    const issue = r.kind === 'port' ? stationIssue(s, r.id) : ''
    const charge = !r.here && needsCharge(s, r.id)
    const dock = wasDocked ? '离港后' : ''
    if (r.here) {
      if (r.kind === 'gate')
        return orbit + enable('watch', 'radar', '动态') + enable('depart', 'gate', '过门', true)
      if (r.kind === 'port')
        return (
          orbit +
          (wasDocked
            ? enable('depart', 'market', '市场', true)
            : enable('depart', 'dock', issue ? '不可停靠' : '停靠', true, !!issue))
        )
      return orbit + enable('depart', 'scan', r.kind === 'beacon' ? '作业' : '探测', true)
    }
    if (r.kind === 'gate' || r.kind === 'port') {
      const gate = r.kind === 'gate'
      return (
        orbit +
        enable('landing', 'tune', '落点') +
        (s.wayGlass?.available() ? enable('tele', 'optical', '长焦') : '') +
        enable(
          'depart',
          gate ? 'gate' : 'dock',
          gate ? '折航并过门' : issue ? '不可停靠' : '折航并停靠',
          false,
          charge || !!issue,
        ) +
        enable('warp', 'send', gate ? '只到门前' : '只到站外', true, charge)
      )
    }
    return (
      orbit +
      enable('course', 'optical', '航程观测') +
      enable('warp', 'send', dock + '折航', true, charge)
    )
  }
  function nearest(r) {
    if (!['port', 'gate'].includes(r.kind) || comparing()) return null
    return counterpart(origin, r.id)
  }
  function link(r) {
    if (r.site && !comparing() && !r.here && !wasDocked) return standMenu(s, r.site, 'sky-op')
    const next = nearest(r)
    if (!next) return ''
    const other = model.all[next.other]
    const what = next.gate ? '最近星门' : '最近空间站'
    return (
      '<button class="sk-next" data-sky-op="opposite" title="从' +
      esc(nameOf(r)) +
      '测距">' +
      icon('ruler', 14) +
      '<span>' +
      what +
      '　' +
      esc(nameOf(other)) +
      '</span><em>' +
      esc(separation(next.au)) +
      '</em>' +
      icon('right', 13) +
      '</button>'
    )
  }
  function localRange() {
    if (!active?.here || !['gate', 'port'].includes(active.kind) || comparing()) return
    const el = q('readout').querySelector('em')
    const gate = active.kind === 'gate'
    const obj = s.entities.find((e) => e.kind === (gate ? 'gate' : 'station'))
    const text = wasDocked
      ? '已停靠'
      : obj && Number.isFinite(obj.distance)
        ? (gate ? '本舰距门 ' : '本舰距站 ') + flightDistance(obj.distance)
        : '当前航区'
    if (el.textContent !== text) el.textContent = text
  }
  function detail() {
    const r = active
    if (!r) return
    const move = !r.here && r.kind !== 'star' && !comparing() && r.kind !== 'family'
    const visit = (r.kind === 'body' || r.kind === 'family') && !comparing() && surveyAction(s, r.id)
    const title = nameOf(r)
    const facts = r.site
      ? [r.sub, r.site.banner, dockIssue(s, r.site) || r.site.status].filter(Boolean)
      : indexFacts(model, r)
    if (visit) facts[0] = '作业区距此 ' + r.text
    const time = visit ? '已抵达临空航标' : move
      ? '折航 ' + r.time.toFixed(1) + ' 秒'
      : r.kind === 'star'
        ? r.path.length + ' 跳'
        : r.here
          ? '起点'
          : r.kind === 'family'
            ? '行星与卫星'
            : '比较距离'
    if (r.here && !comparing() && (r.kind === 'port' || r.kind === 'gate'))
      facts[0] = r.kind === 'port' ? '停靠 1 km' : '过门 2.5 km'
    const info = facts.join('　·　')
    q('detail').innerHTML =
      `<div class="sk-readout"><b style="color:${r.color}">${esc(title)}</b><em>${esc(time)}</em></div>
  <div class="sk-description" title="${esc(info)}">${facts.map((f) => '<span>' + esc(f) + '</span>').join('')}</div>
  ${link(r)}
  <div class="sk-buttons">${controls(r)}</div>`
    localRange()
    chargeStatus()
  }
  function chargeStatus() {
    if (!active || comparing() || active.site || active.here || active.kind === 'star' || active.kind === 'family')
      return
    const low = needsCharge(s, active.id)
    const visit = active.kind === 'body' && surveyAction(s, active.id)
    const value = q('readout').querySelector('em')
    if (Boolean(value.dataset.low) === low) return
    if (low) value.dataset.low = '1'
    else delete value.dataset.low
    value.textContent = visit ? '已抵达临空航标' : low
      ? '等待电容 ' + foldCost(s, active.id)
      : '折航 ' + active.time.toFixed(1) + ' 秒'
    for (const b of q('buttons').querySelectorAll('[data-sky-op=warp],[data-sky-op=depart]'))
      b.disabled = low
  }
  function choose(r, focus = false, scroll = false) {
    if (!r) return
    active = r
    const button = q('list').querySelector(r.site ? '[data-sk-berth="' + r.site.id + '"]' : '[data-sk-row="' + r.id + '"]')
    for (const b of q('list').querySelectorAll('[data-sk-row]')) {
      b.tabIndex = b === button ? 0 : -1
      const pin = b.parentElement.querySelector('[data-sk-anchor]')
      if (pin) pin.tabIndex = b.tabIndex
      b.setAttribute('aria-pressed', String(b === button))
    }
    if (focus) button.focus({ preventScroll: true })
    else if (!root.contains(document.activeElement)) root.focus({ preventScroll: true })
    if (focus || scroll) button.scrollIntoView({ block: 'nearest' })
    detail()
  }
  function populate(selectId = null, focus = false) {
    const a = model.a
    const group = tab === 'stars'
    const compare = comparing()
    const base = group ? a.name : model.all[model.from] ? nameOf(model.all[model.from]) : '深空坐标'
    root.classList.toggle('sk-comparing', compare)
    const ports = localPorts(s)
    available = ports.length ? ['gates', 'ports', 'citadels', 'planets', 'beacons', 'stars'] : indexTabs
    if (tab === 'citadels' && !ports.length) tab = 'ports'
    const count = (k) => k === 'citadels' ? ports.length : model.entries(k).length
    q('tabs').innerHTML = available
      .map(
        (key) =>
          `<button type="button" data-sk-tab="${key}" aria-pressed="${key === tab}">${key === 'citadels' ? '城塞' : tabs[indexTabs.indexOf(key)]} <small>${count(key)}</small></button>`,
      )
      .join('')
    const top =
      host != null
        ? `<button data-sky-op="back" title="回到全部行星">${icon('left', 13)}${esc(model.all[host].base)} 系</button>`
        : ''
    const originLabel = group ? '主星' : compare ? '量距' : '从'
    const orbital = tab === 'planets'
    const sortLabel = orbital ? '轨道序号' : '名称'
    q('ruler').innerHTML =
      top +
      `<span title="${esc(base)}">${originLabel}　<b>${esc(base)}</b></span>` +
      (compare ? action('reset', 'location', '本舰') : '') +
      `<button data-sky-op="sort" title="${byName ? '按三维直距排列' : '按' + sortLabel + '排列'}">${byName ? sortLabel : group ? '主星间距' : '航标距离'}${icon('down', 13)}</button>`
    rows = tab === 'citadels'
      ? ports.map((site) => {
          const x = berthAddress(s, site, model.from)
          return {
            site, id: x.i, name: site.name, sub: x.extra, kind: 'citadel', glyph: x.glyph,
            color: x.tone, d: x.d * KM_AU, here: x.here, text: x.distance, time: standbySeconds(s, x.i, x.seconds),
          }
        })
      : [...model.entries(tab, host)]
    if (byName && orbital) {
      // Under a parent put that planet first, followed by the numbered
      // moons and the other facilities belonging to the same family.
      const priority = (r) => (r.kind === 'family' || r.id === host ? -1 : a.ways[r.id][3] || 99)
      rows.sort((a, b) => priority(a) - priority(b) || a.id - b.id)
    } else if (byName)
      rows.sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'zh-CN', { numeric: true }))
    else rows.sort((a, b) => a.d - b.d || a.id - b.id)
    const max = Math.max(1e-8, ...rows.map((r) => r.d))
    q('list').innerHTML = rows
      .map((r) => {
        const label = r.name
        const where = group
          ? r.here
            ? groups[a.group].name
            : r.sub + (r.path.length > 1 ? ' · ' + r.path.length + ' 跳' : '')
          : r.sub
        const range = r.here ? (group ? '本星系' : compare ? '起点' : '当前航区') : r.text
        const mark =
          r.kind === 'family' ? icon('right', 14) : group ? '' : r.here ? icon('location', 14) : ''
        const anchor =
          !group && !r.site && r.kind !== 'family' && !r.here
            ? `<button class="sk-pin" data-sk-anchor="${r.id}" aria-label="从${esc(nameOf(r))}测距" title="从${esc(nameOf(r))}测距">${icon('ruler', 15)}</button>`
            : ''
        return `<div class="sk-site" style="--spot:${r.color};--fraction:${(r.d / max) * 100}%">
   <button type="button" data-sk-row="${r.id}"${r.site ? ' data-sk-berth="' + r.site.id + '"' : ''} data-kind="${r.kind}" title="${esc(label + '　' + where + '　' + range)}">
    <i>${icon(r.glyph, 19)}</i><span><b>${esc(label)}${grade(r.security)}</b><small>${esc(where)}</small></span>
    <em>${esc(range)}</em><i class="sk-tail">${mark}</i>
    <span class="sk-meter" aria-hidden="true"></span>
   </button>${anchor}</div>`
      })
      .join('')
    q('list').scrollTop = 0
    const first =
      rows.find((r) => r.id === selectId && r.site && r.site.id === active?.site?.id) ||
      rows.find((r) => r.id === selectId) ||
      (tab === 'planets' ? rows[0] : rows.find((r) => !r.here)) ||
      rows[0]
    choose(first, focus, selectId != null)
  }

  function page(key, id = null, family = null, focus = false) {
    tab = key
    host = family
    byName = key === 'planets'
    populate(id, focus)
  }
  function measure(id, fixed = true, focus = false) {
    if (tab === 'stars' || (!model.all[id] && id !== home)) return
    pinned = fixed
    model = indexView(origin, id, s.self.class)
    // Keep the other endpoint in view when reversing a measurement.
    populate(id === active.id ? null : active.id, focus)
  }
  function show(e, keyboard = false, initial = null) {
    if (blocked()) return false
    e.preventDefault()
    document.querySelector('#context').hidden = true
    s.bodyMenu?.close?.()
    origin = s.scene.sector.id
    home = orbitOf(s)
    wasDocked = !!s.self.docked
    pinned = false
    const rect = trigger.getBoundingClientRect()
    pointer =
      e.clientX || e.clientY
        ? { x: e.clientX, y: e.clientY }
        : { x: rect.left, y: rect.bottom + 45 }
    returnTo = document.activeElement
    places.dismiss()
    if(isolated(home)){
     root.hidden=false
     trigger.setAttribute('aria-expanded','true')
     places.open('bodies')
     return true
    }
    model = indexView(origin, home, s.self.class)
    const a = model.a
    q('area').innerHTML =
      `<button data-sky-op="here" title="查看本星系轨道"><strong>${esc(a.name)} ${grade(a.security)}</strong></button>
    <div class="sk-path"><button data-sky-op="region" title="查看所属星域">${esc(regions[a.region].name)}</button> / <button data-sky-op="map" title="在星图中查看星座">${esc(groups[a.group].name)}</button> <small>${starNumber(a.id)}</small>${a.id===archiveStar?'<button data-sky-op="consulate" title="查看云海交换所 · 边卫馆与考古馆">交换所</button>':''}</div>`
    root.hidden = false
    trigger.setAttribute('aria-expanded', 'true')
    if (initial != null && ['gate', 'port'].includes(model.all[initial]?.kind))
      page(model.all[initial].kind === 'gate' ? 'gates' : 'ports', initial)
    else page(model.all[home]?.kind === 'gate' ? 'ports' : 'gates')
    place()
    if (keyboard) choose(active, true)
    else root.focus({ preventScroll: true })
    return true
  }
  function select(row, focus) {
    if (row.kind === 'family') return page('planets', row.id, row.id, focus)
    choose(row, focus)
  }
  function run(op, keyboard = false) {
    if (op === 'close') return close(true)
    if (!valid()) return close()
    const r = active
    if (op === 'sort') {
      byName = !byName
      return populate(r.id, keyboard)
    }
    if (op === 'back') return page('planets', host, null, keyboard)
    if (op === 'children') return select(r, keyboard)
    if (op === 'pin') return measure(r.id, true, keyboard)
    if (op === 'reset') return measure(home, false, keyboard)
    if (op === 'opposite') {
      const next = nearest(r)
      if (!next) return
      pinned = true
      model = indexView(origin, r.id, s.self.class)
      const other = model.all[next.other]
      return page(tabFor(other), other.id, null, keyboard)
    }
    if (op === 'first' && r.kind === 'star' && r.path.length) {
      // A preview of a multihop path must not be labelled a direct gate.
      pinned = false
      model = indexView(origin, home, s.self.class)
      return page('gates', gateWay(origin, r.path[0]), null, keyboard)
    }
    close()
    const km = standKM(op)
    if (km && r.site && !comparing()) return act('citadelWarp', r.site.id, km)
    if (r.site && !comparing() && ['citadelDock', 'citadelVisit', 'citadelWarp', 'citadelRename', 'citadelPlot', 'citadelScale'].includes(op))
      return act(op, r.site.id)
    if (op === 'globe') return s.planetDesk.show(r.id)
    if (op === 'descent' && surveyAction(s, r.id)) return s.descent.open()
    if (op === 'here') return panel.open('map', { tab: 'orbits', system: origin, way: home })
    if (op === 'map' || op === 'region')
      return panel.open('map', {
        tab: 'planner',
        item: origin,
        scope: op === 'map' ? 'group' : 'region',
      })
    if (op === 'planner' && r.kind === 'star')
      return panel.open('map', { tab: 'planner', item: r.id })
    if (op === 'system' && r.kind === 'star')
      return panel.open('map', { tab: 'orbits', system: r.id, way: r.id === origin ? home : 0 })
    if (r.kind === 'star') return
    if (op === 'chart')
      return panel.open('map', {
        tab: 'orbits',
        system: origin,
        way: r.id,
        sheet: { gate: 'gates', port: 'ports', beacon: 'survey' }[r.kind] || 'sights',
        exit: r.exit ?? null,
        ...(r.id !== model.from ? { anchor: model.from } : {}),
      })
    if (comparing() || r.kind === 'family') return
    if (op === 'watch') return act('gateWatch')
    if (op === 'tele') return s.wayGlass?.track(origin, r.id)
    if (['warp', 'depart', 'course', 'landing'].includes(op)) directory.at(r.id, op)
  }
  trigger.addEventListener('click', (e) => {
    e.stopPropagation()
    if (root.hidden) {
      if (!show(e, e.detail === 0) && s.self && transit.has(s.self.action))
        toast('抵达后可重新选择航点')
    } else close(true)
  })
  location.addEventListener('contextmenu', (e) => show(e))
  root.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    if (!valid()) return close()
    const data = e.target.closest('[data-sk-row]')?.dataset
    const id = data?.skRow
    const row = data?.skBerth ? rows.find((r) => r.site?.id === Number(data.skBerth)) : rows.find((r) => r.id === Number(id))
    if (row?.site) return choose(row, true)
    if (
      id != null &&
      active &&
      tab !== 'stars' &&
      rows.find((r) => r.id === +id)?.kind !== 'family'
    )
      measure(+id)
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    e.stopPropagation()
    if (!valid()) return close()
    const d = b.dataset
    const keyboard = e.detail === 0
    if(d.skyOp==='places')return places.open('marks')
    if(d.skyOp==='consulate'&&origin===archiveStar){
      close()
      return act('barterVisit')
    }
    if (d.skTab) return page(d.skTab, null, null, keyboard)
    if (d.skAnchor != null) return measure(+d.skAnchor, true, keyboard)
    if (d.skRow != null)
      return select(
        d.skBerth ? rows.find((r) => r.site?.id === +d.skBerth) : rows.find((r) => r.id === +d.skRow),
        keyboard,
      )
    if (d.site && active?.site?.id !== Number(d.site)) return close()
    if (d.skyOp) run(d.skyOp, keyboard)
  })
  window.addEventListener('resize', place)
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!root.hidden && !root.contains(e.target) && !trigger.contains(e.target)) close()
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return
      if (root.hidden) {
        if (
          (e.key === 'ContextMenu' || (e.shiftKey && e.code === 'F10')) &&
          !e.target.closest?.('input,textarea,select,[contenteditable]') &&
          show(e, true)
        )
          e.stopImmediatePropagation()
        return
      }
      if(places.selected())return places.key(e)
      const k = e.key
      if (k === 'Escape' || k === 'Backspace') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (host != null) page('planets', host, null, true)
        else close(true)
        return
      }
      if (!root.contains(document.activeElement)) {
        close()
        return
      }
      if (k === 'Tab' || k === 'Enter' || k === ' ') {
        e.stopImmediatePropagation()
        if (
          k === 'Enter' &&
          (e.repeat ||
            (document.activeElement.matches('[data-sk-row]') && active?.kind !== 'family'))
        ) {
          // On a keyboard the first confirmation moves to the command bar.
          // Repeated keydown events must never initiate a flight.
          e.preventDefault()
          if (!e.repeat) q('buttons').querySelector('button:enabled')?.focus()
          return
        }
        if (k === 'Tab')
          requestAnimationFrame(() => {
            if (!root.contains(document.activeElement)) close()
          })
        return
      }
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        const i = available.indexOf(tab)
        page(
          available[(i + (k === 'ArrowLeft' ? -1 : 1) + available.length) % available.length],
          null,
          null,
          true,
        )
      } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(k)) {
        const idx = rows.indexOf(active) + (k === 'ArrowUp' ? -1 : 1)
        choose(
          rows[
            k === 'Home' ? 0 : k === 'End' ? rows.length - 1 : (idx + rows.length) % rows.length
          ],
          true,
        )
      } else {
        if (!['Shift', 'Control', 'Alt', 'Meta'].includes(k)) close()
        return
      }
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    true,
  )
  function tick() {
    if (root.hidden) return
    sync()
    if (!root.hidden) {
      if(places.selected())return places.update()
      localRange()
      chargeStatus()
    }
  }
  return { show, close, sync: tick, visible: () => !root.hidden }
}
