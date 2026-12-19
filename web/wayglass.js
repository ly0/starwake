import {
  compareGlass,
  glassIndex,
  glassPoint,
  glassClusters,
  flyLabel,
  rimPoint,
} from './glassfield.js'
import { carrierLens, scaleRow } from './carrierlens.js'
import { orbitOf, needsCharge, foldCost, underway } from './astrometry.js'
import { icon, escapeHTML as esc } from './icons.js'

// Only directions cross into the scene. No facility is added to the
// active grid, to targeting or to the server list of interactive entities.
export function wayGlass(s, { directory, view, toast, makeSpace, act, panel }) {
  const $ = (q) => document.querySelector(q)
  const root = $('#way-glass'),
    trigger = $('[data-act=wayGlass]')
  const control = (op, shape, name, tip, primary = false) =>
    `<button type="button" data-glass="${op}" aria-label="${tip || name}" title="${tip || name}" class="${primary ? 'wg-go' : ''}">${shape ? icon(shape, 16) : ''}${name ? `<span>${name}</span>` : ''}</button>`
  root.innerHTML = `<div class="wg-points"></div><section class="wg-shelf">
 <div class="wg-handle"><span>远距航标</span><button type="button" data-glass="tele" aria-pressed="false" title="舰外长焦 [↑] · 滚轮调倍率">长焦</button>
 <button data-glass="gates">星门 <small></small></button>
 <button data-glass="ports">空间站 <small></small></button>
 <button data-glass="all">全部</button>
 ${control('exit', 'close', '', '收起远距航标 [Esc]')}</div>
 <div class="wg-target">
 ${control('prev', 'left', '', '上一个航标 [←]')}
 <button type="button" data-glass="list" title="在星系速查中展开" aria-label="展开目标详情"></button>
 ${control('next', 'right', '', '下一个航标 [→]')}</div>
 <div class="wg-delta" hidden></div>
 ${scaleRow}<div class="wg-commands">
 ${control('center', 'focus', '对准', '镜头对准 [↓]')}
 ${control('lens', 'optical', '观测', '用天体观测镜放大航标所在区域 [/]')}
 ${control('map', 'ruler', '测距', '打开两点轨道图')}
 ${control('drop', 'tune', '落点', '预览折航落点')}
 ${control('warp', 'slip', '只到门前', '只到门前', true)}
 </div><button class="wg-link" data-glass="together" aria-expanded="false" hidden></button><div class="wg-compare" hidden></div></section>`
  const sheet = root.querySelector('.wg-shelf'),
    points = root.querySelector('.wg-points')
  const button = (op) => root.querySelector('[data-glass="' + op + '"]')
  const target = button('list'),
    warp = button('warp')
  const layer = document.createElement('canvas')
  points.append(layer)
  const ink = layer.getContext('2d')
  const link = button('together'),
    comparison = sheet.querySelector('.wg-compare')
  let aligned = null,
    stackKey = '',
    stackField,
    stackRows = []
  const nodes = new Map()
  function clearGroup() {
    link.hidden = true
    link.setAttribute('aria-expanded', 'false')
    comparison.hidden = true
    comparison.replaceChildren()
    aligned = null
    stackKey = ''
    stackField = null
    stackRows = []
  }
  function stackAt(field, members) {
    if (!comparison.hidden) return
    const others = members && members.length > 1 ? members.map((q) => q.i) : null
    if (!others) {
      if (aligned) clearGroup()
      return
    }
    const code = current.i + '/' + others.join('/')
    if (stackKey === code && field === stackField) return
    stackKey = code
    stackField = field
    aligned = compareGlass(field, index, current.i, others)
    if (!aligned) return clearGroup()
    stackRows = others
    const text = `${others.length} 处同向 · ${others.length > 2 ? '最远' : '相'}距 ${aligned.largest}`
    if (link.title !== text) {
      link.innerHTML = icon('ruler', 14) + text + icon('right', 12)
      link.title = text
    }
    link.hidden = false
  }
  function showStack() {
    if (!aligned) return
    const { origin, rows, range } = aligned
    const eye = s.trueSky && s.anchorView ? '航标' : '本舰'
    comparison.innerHTML = `<div class="wg-row-head"><span>同向航标 · ${rows.length + 1} 处</span>${control('back', 'left', '返回')}</div>
    <div class="wg-sample"><span>${eye}至${esc(origin.name)}</span><b>${range}</b></div>
    <div class="wg-pairs">${rows
      .map(
        (r) => `<div class="wg-pair">
    <button data-glass="switch" data-glass-peer="${r.i}" title="改看${esc(r.name)}">
    ${icon(r.glyph, 16)}<span><b>${esc(r.name)}</b><small>${eye}直距 ${r.range}</small></span></button>
    <button data-glass="pair" data-glass-peer="${r.i}" title="测量${esc(origin.name)}到${esc(r.name)}">
    <span><b>相距 ${r.span}</b><small>夹角 ${r.angle}</small></span>${icon('ruler', 15)}</button>
    </div>`,
      )
      .join('')}</div>`
    comparison.hidden = false
    link.setAttribute('aria-expanded', 'true')
    comparison.querySelector('[data-glass=back]').focus({ preventScroll: true })
  }
  function returnGroup() {
    comparison.hidden = true
    link.setAttribute('aria-expanded', 'false')
  }
  let on = false,
    index,
    sights,
    kind,
    current,
    selected,
    orientation,
    dirty = true,
    restore = false
  let geometry,
    drawKey = '',
    headerKey = '',
    measureAt = 0
  const tele = carrierLens(root, () => {
    dirty = true
  })
  let request = null
  function track(id, i) {
    if (id !== s.scene?.sector.id || i === orbitOf(s)) return
    if (!on) toggle()
    if (!on) return
    request = { id, i, from: orbitOf(s) }
  }
  const shown = () => on && !root.hidden
  const hide = () => {
    tele.set(0)
    root.hidden = true
    dirty = true
  }
  function close() {
    clearGroup()
    request = null
    on = false
    hide()
    current = selected = orientation = null
    trigger.setAttribute('aria-pressed', 'false')
    if (restore && s.self?.docked && s.exterior) act('exterior')
    restore = false
  }
  function toggle() {
    if (on) return close()
    if (!s.self || !s.scene) return
    if (!view.available) return act('directory')
    if (underway(s)) return toast('抵达后可查看远距航标', false)
    if (s.tactical) view.mode(false)
    if (document.body.classList.contains('cinema')) act('hide')
    s.finder?.close(false)
    s.skyMenu?.close()
    s.bodyMenu?.close()
    s.soundings?.close()
    s.vertical?.close()
    if (s.self.docked && !s.exterior) {
      restore = true
      act('exterior')
    }
    makeSpace()
    trigger.setAttribute('aria-pressed', 'true')
    index = sights = null
    on = true
    dirty = true
  }
  function present() {
    return !!(
      s.self &&
      s.scene &&
      !s.tactical &&
      !underway(s) &&
      !s.finder?.active() &&
      !s.soundings?.current() &&
      !s.scope?.active() &&
      !s.flightRecord?.active() &&
      !s.approachPlan?.active() &&
      !s.longwave?.active() &&
      !s.skyMenu?.visible() &&
      !(s.self.docked && !s.exterior) &&
      !document.body.classList.contains('cinema') &&
      !$('#dialog').matches('[open]:not(.folded)') &&
      $('#disconnected').hidden
    )
  }
  function valid() {
    return (
      shown() &&
      present() &&
      index?.id === s.scene.sector.id &&
      index.from === orbitOf(s) &&
      current &&
      selected?.i === current.i
    )
  }
  // Reuse the last complete frame between key events. This keeps ↓ after
  // a filter/arrow change aimed at the new address, even on slow GPUs.
  function select(row) {
    current = row
    selected =
      row && sights && sights.id === index.id && sights.from === index.from
        ? sights.points.get(row.i)
        : null
    headerKey = ''
    if (selected) header(selected)
  }
  function setKind(next, wanted) {
    clearGroup()
    kind = index[next]?.length ? next : 'all'
    const list = index[kind]
    select(list.find((r) => r.i === wanted) || list[0])
    orientation = null
  }
  // Only explicit overview clicks steer an open finder. A new scene
  // snapshot must never undo a manual choice made with the arrow keys.
  function follow() {
    if (!on || !valid()) return
    const row = index.byWay.get(directory.address(index.id))
    if (row) setKind(index[kind].includes(row) ? kind : row.port ? 'ports' : 'gates', row.i)
  }
  function sync(field) {
    const { id, way } = field,
      hull = s.self.class || 0
    if (index && id === index.id && way === index.from && hull === index.hull) return
    index = glassIndex(id, way, hull)
    const goal = s.route?.selected()
    const row =
      index.byWay.get(directory.address(id)) ||
      index.all.find(
        (r) =>
          goal &&
          (r.port ? (r.i ? 'o' + r.i + '-' : '') + 'port' : 'o' + r.i + '-gate-' + r.dest) === goal,
      )
    setKind(row ? 'all' : index.preferred, row?.i)
    for (const node of nodes.values()) node.remove()
    nodes.clear()
    dirty = true
  }
  function header(p) {
    const low = needsCharge(s, current.i)
    const count = index[kind].indexOf(current)
    const key = [
      index.id,
      index.from,
      kind,
      count,
      p.covered,
      p.label,
      low,
      index.hull,
      s.anchorView,
      s.trueSky,
    ].join(',')
    if (headerKey === key) return
    headerKey = key
    for (const key of ['all', 'ports', 'gates']) {
      const b = button(key)
      b.setAttribute('aria-pressed', String(kind === key))
      if (key !== 'all') b.querySelector('small').textContent = index[key].length
      b.disabled = !index[key].length
    }
    const n = index[kind].length
    button('prev').disabled = button('next').disabled = n <= 1
    const ship = s.trueSky && s.anchorView ? '航标' : '本舰'
    const detail = sheet.querySelector('.wg-delta')
    detail.hidden = p.label === current.distance
    if (!detail.hidden)
      detail.innerHTML = `<span>折航航标间距</span> <strong>${current.distance}</strong>`
    const mode = p.covered
      ? `<em>${esc(p.covered)} 遮挡</em>`
      : `${current.site} · ${current.time.toFixed(1)} s`
    target.innerHTML = `<i>${icon(current.glyph, 21)}</i>
    <span class="wg-name"><b>${esc(current.name)}</b><small>${mode}</small></span>
    <span class="wg-range"><b>${p.label}</b><small>${ship}直距 · ${count + 1} / ${n}</small></span>`
    target.title = `${esc(current.name)} · ${current.site} · ${ship}至目标 ${p.label} · 两航标相距 ${current.distance} · 展开星系速查`
    const lens = button('lens')
    lens.title = p.covered
      ? '查看遮挡' + current.name + '的' + p.covered + ' [/]'
      : '从' + ship + '放大观测' + current.name + ' [/]'
    lens.setAttribute('aria-label', lens.title)
    warp.disabled = low
    const title = current.port ? '折航并停靠' : '只到门前'
    warp.querySelector('span').textContent = low ? '电容不足' : title
    warp.title = low
      ? '需要 ' + foldCost(s, current.i) + ' 点电容'
      : current.port
        ? '折航至目标空间站并停靠'
        : '折航至星门外，不穿门'
    warp.setAttribute('aria-label', title)
    root.style.setProperty('--wg-tint', current.color)
    root.dataset.origin = index.id + '/' + index.from
    root.dataset.way = current.i
    root.dataset.kind = kind
    root.dataset.covered = p.covered ? 'yes' : 'no'
    dirty = true
  }
  function area(w, h) {
    const r = sheet.getBoundingClientRect()
    const large = w >= 900
    const overview = $('#overview').getBoundingClientRect(),
      leftPad = large ? Math.max(86, Math.min(296, w * 0.21)) : 15
    const margin = large ? Math.max(26, w - overview.left + 18) : 16
    const x0 = leftPad + 12,
      x1 = Math.max(x0 + 96, w - margin - 14)
    const reserve = h < 520 ? 68 : h < 740 ? 105 : 136
    const low = r.y > h * 0.5
    const side = r.x < 20 && w >= 552 && h < 541
    const y0 =
        low || side ? Math.max(111, Math.min(176, h * 0.213)) : Math.min(h * 0.63, r.bottom + 22),
      y1 = low ? Math.max(y0 + 45, r.y - 22) : Math.max(y0 + 42, h - reserve)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (Math.round(w * dpr) !== layer.width || Math.round(h * dpr) !== layer.height) {
      layer.width = Math.round(w * dpr)
      layer.height = Math.round(h * dpr)
      ink.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const box = { left: side ? Math.max(x0, r.right + 17) : x0, right: x1, top: y0, bottom: y1 }
    const fixed = []
    for (const q of [
      '#mission',
      '#radio',
      '#gateWatch',
      '#itinerary',
      '#banner',
      '#toasts',
      '#inclination',
      '.vitals',
      '.vitals .stats',
      '#equipment',
      '.viewtools',
      '.radar',
    ]) {
      const o = $(q)?.getBoundingClientRect()
      if (o?.width && o.height) fixed.push({ x: o.x, y: o.y, w: o.width, h: o.height })
    }
    return { box, fixed, w, h }
  }
  function mount(i) {
    if (nodes.has(i)) return nodes.get(i)
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'wg-site'
    b.dataset.wgWay = i
    const r = index.byWay.get(i)
    b.style.setProperty('--col', r.color)
    b.innerHTML = `<i>${icon(r.glyph, 15)}</i><u></u><strong></strong><span></span>`
    b.tag = b.querySelector('span')
    b.badge = b.querySelector('strong')
    b.arrow = b.querySelector('u')
    nodes.set(i, b)
    points.append(b)
    return b
  }
  function place(group, hot, rim, labels, box, compact) {
    const q = group.head,
      i = q.i,
      r = index.byWay.get(i),
      pt = rim || q
    const b = mount(i)
    b.hidden = false
    b.style.transform = `translate3d(${pt.x.toFixed(2)}px,${pt.y.toFixed(2)}px,0)`
    b.classList.toggle('wg-active', hot)
    b.classList.toggle('wg-hidden', !!q.covered)
    b.classList.toggle('wg-rim', !!rim)
    if (rim) b.arrow.style.transform = `rotate(${rim.angle}rad) translateX(14px)`
    const multiple = group.members.length > 1
    b.stack = group.members.map((p) => p.i)
    const badge = multiple ? '+' + (group.members.length - 1) : ''
    if (b.badge.textContent !== badge) b.badge.textContent = badge
    const note = q.covered ? '遮挡' : rim ? '转向' : ''
    const key = [q.label, note, b.stack.join(',')].join('/')
    if (key !== b.word) {
      b.word = key
      b.tag.innerHTML = `<b>${esc(r.name)}</b><small>${q.label}${note ? ' · ' + note : ''}</small>`
      const info = multiple ? ' · 重合 ' + group.members.length + ' 处，点击切换' : ''
      b.title = `${r.site} ${r.name} · ${q.label} ${note}${info}`
      b.setAttribute('aria-label', b.title)
    }
    const width = compact ? 106 : 127
    const label = flyLabel({ head: pt }, labels, box, width, 40, hot && tele.active())
    b.tag.hidden = !label
    if (label) {
      b.tag.style.transform = `translate(${label.x - pt.x}px,${label.y - pt.y}px)`
      ink.beginPath()
      ink.strokeStyle = r.color + (hot ? 'c4' : '83')
      ink.lineWidth = 1
      const dx = label.leadX - pt.x,
        dy = label.leadY - pt.y,
        d = Math.hypot(dx, dy) || 1
      ink.moveTo(pt.x + (dx * 12) / d, pt.y + (dy * 12) / d)
      ink.lineTo(label.leadX, label.leadY)
      ink.stroke()
    }
  }

  function draw(camera, w, h, local) {
    if (!on) return
    // Entering the berth ends this session. The next toggle in the hangar
    // opens the exterior directly, even after an automatic docking leg.
    if (s.self?.docked && !s.exterior) return close()
    if (!s.self?.docked) restore = false
    if (!camera.signalsAt || camera.inside || !present()) {
      if (!root.hidden) hide()
      return
    }
    const { field, project } = camera.signalsAt
    sync(field)
    if (request) {
      const { id, i, from } = request
      request = null
      if (index.id === id && index.from === from && index.byWay.has(i)) {
        setKind(index.byWay.get(i).port ? 'ports' : 'gates', i)
        tele.open()
      }
    }
    const points = new Map(
      index.all.map((r) => [r.i, glassPoint(field.byKey.get('w' + r.i), project)]),
    )
    sights = { id: index.id, from: index.from, points }
    const options = index[kind].map((r) => points.get(r.i))
    const p = points.get(current.i)
    if (!p) return hide()
    selected = p
    if (root.hidden) root.hidden = false
    header(p)
    const t = performance.now()
    if (dirty || w !== geometry?.w || h !== geometry?.h || t > measureAt) {
      geometry = area(w, h)
      measureAt = t + 390
      dirty = false
    }
    const { box, fixed } = geometry
    const edge = rimPoint(p, box, w, h)
    const groups = glassClusters(options, p.i, box, w < 900 ? 36 : 30)
    stackAt(field, edge ? null : groups[0]?.members)
    const visible = new Set()
    const reserve = [...fixed]
    for (const l of local) {
      if (
        !l.back &&
        l.x >= box.left - 110 &&
        l.x <= box.right + 20 &&
        l.y >= box.top - 20 &&
        l.y <= box.bottom + 20
      )
        reserve.push({ x: l.x - 10, y: l.y - 10, w: l.important ? 98 : 20, h: 22 })
    }
    if (edge) groups.unshift({ head: p, members: [p] })
    for (const group of groups) {
      const spot = group.head === p && edge ? edge : group.head
      reserve.push({ x: spot.x - 11, y: spot.y - 11, w: 22, h: 22 })
    }
    ink.clearRect(0, 0, w, h)
    tele.measure(ink, box, reserve, p.i)
    for (const g of groups) {
      const q = g.head,
        hot = q === p
      if (!hot && edge && Math.hypot(edge.x - q.x, edge.y - q.y) < 36) continue
      visible.add(q.i)
      place(g, hot, hot ? edge : null, reserve, box, w < 900)
    }
    for (const [i, b] of nodes) {
      if (visible.has(i) || b.hidden) continue
      b.hidden = true
      b.classList.remove('wg-active')
    }
    const key = (edge ? 'rim' : 'sky') + '/' + p.angle.toFixed(2)
    if (key !== drawKey) {
      root.dataset.pin = edge ? 'rim' : 'sky'
      root.dataset.offaxis = p.angle.toFixed(2)
      drawKey = key
    }
    const tray = button('center')
    if (orientation !== !!edge) tray.classList.toggle('wg-away', !!edge)
    orientation = !!edge
  }
  function move(step) {
    clearGroup()
    const rows = index[kind],
      n = rows.length
    select(rows[(rows.indexOf(current) + step + n) % n])
  }
  function center() {
    if (!valid()) return
    // Moving the camera never calls the helm or changes the selected
    // station/gate in combat. Both scenic and true-sky cameras work.
    if (s.trueSky) return directory.at(current.i, 'locateSky')
    view.sight({ yaw: selected.yaw, latitude: selected.latitude })
  }
  function observe() {
    if (!valid()) return false
    const ship = !(s.trueSky && s.anchorView)
    s.scope.beacon(index.id, index.from, current.i, ship)
    return true
  }
  function chooseSpot(b, cycle = true) {
    const options = b.stack
    if (!options?.length) return
    // The chosen head always sorts to the front of a stack. Cycle in
    // stable catalogue order so a triple projection reaches the third pin.
    const order = index[kind].filter((r) => options.includes(r.i))
    const next =
      cycle && options.length > 1 && options[0] === current.i
        ? order[(order.indexOf(current) + 1) % order.length].i
        : options[0]
    clearGroup()
    select(index.byWay.get(next))
  }
  function inspect(e) {
    if (!index || !current) return
    s.skyMenu.show(e, false, current.i)
  }
  function command(op, e) {
    if (op === 'exit') return close()
    if (!valid()) return
    if (['all', 'ports', 'gates'].includes(op)) return setKind(op, current.i)
    if (op === 'next' || op === 'prev') return move(op === 'prev' ? -1 : 1)
    if (op === 'back') return returnGroup()
    if (op === 'together') return showStack()
    if (op === 'pair' || op === 'switch') {
      const i = Number(e.target.closest('button').dataset.glassPeer)
      if (!stackRows.includes(i) || !aligned || i === current.i) return
      if (op === 'pair')
        return panel.open('map', {
          tab: 'orbits',
          system: index.id,
          way: i,
          anchor: current.i,
          sheet: index.byWay.get(i).port ? 'ports' : 'gates',
        })
      const next = compareGlass(stackField, index, i, stackRows)
      if (!next) return
      select(next.origin)
      stackKey = ''
      aligned = next
      return showStack()
    }
    if (op === 'list') return inspect(e)
    if (op === 'tele') return tele.toggle()
    if (op === 'power') return tele.set(Number(e.target.closest('button').dataset.power))
    if (op === 'center') {
      tele.set(0)
      return center()
    }
    if (op === 'lens') return observe()
    if (op === 'drop') return directory.at(current.i, 'landing')
    if (op === 'map')
      return panel.open('map', {
        tab: 'orbits',
        system: index.id,
        way: current.i,
        anchor: index.from,
        sheet: current.port ? 'ports' : 'gates',
      })
    if (op === 'warp') {
      const way = current.i
      // Keep the user in control of the second action at the gate.
      if (!needsCharge(s, way)) {
        restore = false
        directory.at(way, current.port ? 'depart' : 'warp')
      }
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    e.preventDefault()
    e.stopPropagation()
    if (b.dataset.wgWay != null) {
      if (valid()) chooseSpot(b)
    } else command(b.dataset.glass, e)
  })
  root.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!valid()) return
    const b = e.target.closest('[data-wg-way]')
    if (b) chooseSpot(b, false)
    inspect(e)
  })
  return {
    draw,
    hide,
    toggle,
    follow,
    observe,
    active: () => on,
    available: () => !!view.available,
    track,
    closeLens: () => tele.set(0),
    lensWheel: tele.scroll,
    camera(cam, frame, eye, w, h, fov) {
      if (!tele.active() || !valid()) return false
      if (dirty || geometry?.w !== w || geometry?.h !== h) {
        geometry = area(w, h)
        dirty = false
      }
      return tele.apply(cam, frame, eye, w, h, fov, current.i, geometry.box)
    },
    keyboard(e) {
      if (
        !valid() ||
        e.altKey ||
        e.metaKey ||
        e.shiftKey ||
        e.ctrlKey ||
        !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)
      )
        return false
      e.preventDefault()
      if (e.key === 'ArrowUp') tele.toggle()
      else if (e.key === 'ArrowDown') {
        tele.set(0)
        center()
      } else move(e.key === 'ArrowLeft' ? -1 : 1)
      return true
    },
    escape() {
      if (!shown()) return false
      if (tele.active()) {
        tele.set(0)
        return true
      }
      if (!comparison.hidden) {
        returnGroup()
        return true
      }
      close()
      return true
    },
  }
}
