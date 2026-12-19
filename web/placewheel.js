import { icon, escapeHTML as esc } from './icons.js'
import { leg, orbitOf, separation } from './astrometry.js'
import { shelters, seaAtlas, outerDigits, realmOf, reachClass, reachKind, isolated, night, railRoute } from './reach.js'
import { markFields, markWay, canSlipTo } from './mooring.js'
import { range3 } from './spatial.js'

// This quick finder must never ask the normal route index to interpret a
// scheduler address as the star system beyond a wormhole.
export function placeWheel(s, root, { panel, send, act, close, place, toast }) {
  const el = document.createElement('section')
  el.className = 'sk-private'
  el.hidden = true
  root.append(el)
  let view,
    selectedPlanet = 0,
    items = [],
    signature = '',
    asked = 0
  const selected = () => !root.hidden && !el.hidden
  const button = (label, mode, k = '', cls = '', disabled = false) =>
    `<button type="button" class="${cls}" data-place-op="${mode}" data-key="${k}" ${disabled ? 'disabled' : ''}>${label}</button>`
  function dismiss() {
    delete root.dataset.places
    el.hidden = true
    el.innerHTML = ''
    signature = ''
    items = []
  }
  function open(mode) {
    el.hidden = false
    root.dataset.places = 'on'
    selectedPlanet = 0
    view = mode
    s.shortList = null
    ask()
    draw()
    place()
    el.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
  }
  function ask() {
    asked = performance.now()
    if (reachKind(orbitOf(s)) !== 11) s.request('shortList')
    if (isolated(orbitOf(s))) s.request('survey')
  }
  function draw() {
    if (!selected()) return
    const z = s.scene.sector,
      h = orbitOf(s),
      r = realmOf(z.id, h),
      q = s.survey?.realm === r && s.survey?.site === h ? s.survey : null
    const deep = reachKind(h) === 11,
      f = seaAtlas(z.id, h),
      loc = night(h)
    const d = (way) => (way === h ? '本地' : separation(leg(z.id, h, way, s.self.class || 0).au))
    const controls = deep
      ? {}
      : loc
        ? { bodies: '天体', ...(r === 6694 ? { ports: '深空港' } : {}), signals: '已定位', marks: '航标' }
        : { marks: '当前星系航标' }
    if (!deep && !(view in controls)) view = Object.keys(controls)[0]
    const library = s.shortList?.realm === r ? s.shortList : null
    const registered = (library?.marks || []).filter((e) => !e.until || e.until > s.now())
    const quick = (s.brief?.career?.markers || [])
      .map((point, ix) => ({ point, ix, title: '快捷航标' }))
      .filter(({ point: p }) => realmOf(p.id, markWay(p)) === r && reachKind(markWay(p)) !== 11)
    const rows = []
    items = []
    function add(kind, label, detail, dist, x = {}, off = false) {
      const key = items.length
      items.push(x)
      rows.push(
        button(
          `${icon(kind, 17)}<span>${esc(label)}<small>${esc(detail)}</small></span><em>${esc(dist)}</em>`,
          'choose',
          key,
          'sk-choice',
          off,
        ),
      )
    }
    if (deep) {
      add('scan', q?.room?.title || '深渊空间', '查看入口条件、现场环境与折返目标', '现场', { open: 'site' })
    } else if (view === 'ports') {
      for (const port of shelters)
        add(
          'station',
          port.code + '　' + port.name,
          h === port.way ? '所在港区' : '跃迁并尝试停靠',
          d(port.way),
          { mode: 'shelter', slot: port.slot, value: 1 },
          s.self.docked,
        )
    } else if (view === 'bodies' && f) {
      for (const o of f.atlas) {
        const { n, j, kind, way } = o
        if (selectedPlanet ? selectedPlanet !== n : j) continue
        const count = Number(f.worlds[n - 1]?.[2] || 0)
        const label =
          outerDigits[n] +
          (j ? ' · ' + j : '') +
          '　' +
          (j ? '卫星' : kind === 9 ? '破碎行星' : (s.products?.worlds?.[kind - 1] || '') + '行星')
        const expand = !j && !selectedPlanet && count > 0
        add(
          j ? 'orbit' : 'planet',
          label,
          expand ? count + ' 颗卫星 · 展开轨道' : way === h ? '所在轨道' : '跃迁至天体',
          d(way),
          expand ? { children: n } : { mode: 'planet', value: n, slot: j },
          !expand && (way === h || s.self.docked),
        )
      }
    } else if (view === 'signals') {
      for (const sig of q?.rows?.filter((v) => v.known) || []) {
        add(
          sig.group === '虫洞' ? 'hole' : 'scan',
          sig.code + '　' + (sig.title || sig.group || '信号'),
          sig.local ? '查看现场' : sig.public ? '公开信号' : '探针已定位',
          sig.local ? '本地' : separation(sig.distance || 0),
          sig.local ? { open: 'site' } : { mode: 'warp', target: sig.code },
          !sig.local && s.self.docked,
        )
      }
    } else if (view === 'marks') {
      for (const e of [...registered, ...quick]) {
        const m = e.point,
          near = markWay(m) === h,
          rail = railRoute(h,markWay(m))
        const text = near && s.me ? range3(s.me, m).toFixed(2) + ' km' : d(markWay(m))
        add(
          e.shared ? 'fleet' : 'flag',
          m.name,
          e.title + (e.shared ? ' · 共享' : '') + (rail==='rail'?' · 需经加速轨道':rail?' · 跃迁至入口':''),
          text,
          { mark: e },
          s.self.docked || rail==='rail',
        )
      }
    }
    const count = view === 'marks' ? (library?.total || 0) + quick.length : rows.length
    const none =
      view === 'marks'
        ? '没有可导航的航标。未同步的共享航标暂不显示。'
        : view === 'signals'
          ? '尚未定位信号，请先使用探针扫描。'
          : '正在读取本地星表…'
    const body = `<header><div><strong>${esc(z.name)}</strong><small>${deep ? '无常规跃迁出口' : loc ? 'C' + reachClass(z.id, h) + '　·　虫洞空间' : '本地坐标'}　/　${s.self.docked ? '已停靠' : '飞行中'}</small></div>
  ${button(icon('close', 16) + '<span>关闭</span>', 'close', '', 'sk-quit')}</header>
  <div class="sk-commands" role="group" aria-label="本地导航">${
    deep
      ? ''
      : !loc
        ? button('‹　星系目录', 'back') + button('本地航标', 'switch', 'marks', 'is-current')
        : Object.entries(controls)
            .map(([k, t]) => button(t, 'switch', k, view === k ? 'is-current' : ''))
            .join('')
  }</div>
  <div class="sk-private-count">${view === 'bodies' && selectedPlanet ? button('‹　所有行星', 'switch', 'bodies') : `<span>${deep ? '深渊干涉' : view === 'marks' ? '已启用　·　仅限本地' : '航点'}</span>`}<b>${count > rows.length ? '最近 ' + rows.length + ' / ' : ''}${count}</b></div>
  <div class="sk-private-scroll">${rows.join('') || `<p>${none}</p>`}</div>
  <footer>${
    deep
      ? button('远征现场', 'site')
      : `${s.self.docked ? button('离港', 'undock', '', 'is-current') : button('保存航标', 'save')}
  ${button('航标库', 'library')}${loc ? button('虫洞航图', 'chart') + button('探针扫描', 'scan') : button('星系轨道', 'chart')}`
  }</footer>`
    if (signature !== body) {
      const old = el.querySelector('.sk-private-scroll')?.scrollTop || 0
      const focus = el.contains(document.activeElement)
        ? [document.activeElement.dataset.placeOp, document.activeElement.dataset.key]
        : null
      el.innerHTML = body
      signature = body
      el.querySelector('.sk-private-scroll').scrollTop = old
      if (focus)
        Array.from(el.querySelectorAll('button'))
          .find((n) => n.dataset.placeOp === focus[0] && n.dataset.key === focus[1])
          ?.focus({ preventScroll: true })
    }
  }

  function update() {
    if (!selected()) return
    if (performance.now() - asked > 2250) ask()
    draw()
  }
  function key(e) {
    if (e.key === 'Escape' || e.key === 'Backspace') {
      if (selectedPlanet) {
        selectedPlanet = 0
        draw()
      } else close(true)
    } else if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      const keys = Array.from(el.querySelectorAll('button:enabled'))
      const pos = keys.indexOf(document.activeElement)
      const sign = e.shiftKey || e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
      const i =
        e.key === 'Home' ? 0 : e.key === 'End' ? keys.length - 1 : (pos + sign + keys.length) % keys.length
      keys[i]?.focus()
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (e.repeat) e.preventDefault()
      e.stopImmediatePropagation()
      return
    } else {
      if (!['Shift', 'Alt', 'Meta', 'Control'].includes(e.key)) close()
      return
    }
    e.stopImmediatePropagation()
    e.preventDefault()
  }
  el.addEventListener('click', (ev) => {
    const button = ev.target.closest('button[data-place-op]')
    if (!button) return
    ev.stopPropagation()
    const { placeOp: op, key } = button.dataset
    if (op === 'back') {
      dismiss()
      root.querySelector('[data-sky-op=places]')?.focus({ preventScroll: true })
      return
    }
    if (op === 'switch') {
      selectedPlanet = 0
      view = key
      draw()
      el.querySelector('.sk-private-scroll').scrollTop = 0
      return
    }
    const item = op === 'choose' ? items[Number(key)] : null
    if (item?.children) {
      selectedPlanet = item.children
      draw()
      el.querySelector('.sk-private-scroll').scrollTop = 0
      return
    }
    close(op === 'close')
    if (op === 'library' || op === 'save')
      return panel.open('map', { tab: 'locations', bookPane: op === 'save' ? 'new' : 'list', pinLocal: true })
    if (op === 'undock') return act('undock')
    if (op === 'chart') return panel.open('map', { tab: isolated(orbitOf(s)) ? 'shoals' : 'orbits' })
    if (op === 'site' || op === 'scan' || item?.open === 'site')
      return panel.open('scan', { tab: 'signal', signalPane: op === 'scan' ? 'scan' : 'local' })
    if (!item) return
    if (s.self.docked) return toast('请先离港')
    s.route.interrupt()
    if (item.mark) {
      const e = item.mark,
        m = e.point
      if (e.until && e.until <= s.now()) return toast('航标已过期')
      const slip = canSlipTo(s, m)
      if (slip) s.pinSlip = { ...m }
      return send(slip ? 'slipMark' : 'returnMark', {
        ...markFields(m, e.ix ?? 0, orbitOf(s)),
        ...(e.folder ? { pins: { folder: e.folder, ref: e.ref } } : {}),
      })
    }
    send('explore', { ...item, origin: s.scene.sector.id + 1, item: orbitOf(s) })
  })
  return { selected, dismiss, update, open, key }
}
