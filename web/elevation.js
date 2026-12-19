import { altitudeProfile, localMove, radialLength } from './orbitalheight.js'
import { plotNadir } from './nadirplot.js'
import { localLimitKM } from './flightbounds.js'
// Orthographic section through the pilot and a reference contact.
// The horizontal leg is the distance on the navigation plane. Both
// axes use exactly the same number of pixels per kilometre.
import { liftOf, flightCommand, sectionOf } from './spatial.js'
import { underway, orbitOf } from './astrometry.js'
import { groundTracks } from './groundtrack.js'
import { jumpRange } from './fastest.js'

export const envelope = (e) => (e.kind === 'gate' ? jumpRange + (e.rimM || 0)/1000 : e.kind === 'station' ? 1 : 0)
const signed = (x, n = 2) => {
  const value = x.toFixed(n)
  return Number(value) === 0 ? (0).toFixed(n) : (x > 0 ? '+' : '') + value
}
const km = (x) => x.toFixed(2)
const cHull = '#81e3ff',
  cRef = '#f8ce84',
  ink = '#acbdcb',
  white = '#f4faff',
  safe = '#83ecd4'
export function sliceOf(e, span, w, h) {
  const r = envelope(e)
  const top = Math.max(span.z, r, 0) + 0.5,
    bottom = Math.min(span.z, -r, 0) - 0.5
  const x0 = Math.min(-r, -span.run) - 0.6,
    x1 = r + 0.6
  const k = Math.min((w - 70) / (x1 - x0), (h - 21) / (top - bottom), 10.5)
  const u = Math.round(w * 0.5 + (x0 + x1) * -0.5 * k),
    v = Math.round(h * 0.5 + (top + bottom) * 0.5 * k)
  return { k, u, v, x: u - span.run * k, y: v - span.z * k, r: r * k }
}

export function sectionProfile(canvas, ref, span, me) {
  const w = canvas.width / 2,
    h = canvas.height / 2
  const c = canvas.getContext('2d')
  const { k, u, v, x, y, r } = sliceOf(ref, span, w, h)
  const fill = span.range <= envelope(ref) + 0.00001 && r > 0
  const contact = fill ? safe : cRef
  c.setTransform(2, 0, 0, 2, 0, 0)
  c.clearRect(0, 0, w, h)
  function line(x1, y1, x2, y2, stroke, width = 1) {
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke()
  }
  function disc(a, b, radius, tone, paint) {
    c.beginPath()
    c.arc(a, b, radius, 0, 2 * Math.PI)
    if (paint) {
      c.fillStyle = paint
      c.fill()
    }
    if (tone) {
      c.strokeStyle = tone
      c.lineWidth = 0.95
      c.stroke()
    }
  }
  function label(a, b, text, tone, align = 'left') {
    c.textAlign = align
    c.fillStyle = tone
    c.font = '10px ui-monospace, Menlo, sans-serif'
    c.fillText(text, a, b)
  }
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((n) => n * k > 21) || 100
  const gap = k * step
  for (let i = u % gap; i < w; i += gap) line(i, 0, i, h, '#8bc0de16', 0.6)
  for (let j = v % gap; j < h; j += gap) line(0, j, w, j, '#8bc0de16', 0.6)
  for (let i = u % (gap / 5); i < w; i += gap / 5) line(i, v - 1.6, i, v + 1.6, '#aec9d345', 0.7)
  line(0, v, w, v, '#a1cbdb52', 0.8)
  if (r) {
    const glow = c.createRadialGradient(u, v, 0, u, v, r)
    glow.addColorStop(0, contact + '08')
    glow.addColorStop(0.8, contact + '17')
    glow.addColorStop(1, contact + '33')
    c.setLineDash([3, 2])
    disc(u, v, r, contact + 'a8', glow)
    c.setLineDash([])
  }
  if (Math.abs(v - y) > 6 && Math.abs(u - x) > 6) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x, v)
    c.lineTo(u, v)
    c.fillStyle = '#48b8e21c'
    c.fill()
    c.setLineDash([2, 3])
    line(x, y, x, v, '#7dc3dbca')
    c.setLineDash([])
    const d = Math.sign(v - y) * 5
    line(x, v - d, x + 5, v - d, ink, 0.65)
    line(x + 5, v - d, x + 5, v, ink, 0.65)
  }
  const ray = c.createLinearGradient(x, y, u, v)
  ray.addColorStop(0, cHull)
  ray.addColorStop(1, contact)
  line(x, y, u, v, ray, 1.3)
  disc(u, v, 5, contact, '#251d17')
  disc(u, v, 1.75, null, contact)
  label(
    u + 10,
    Math.max(14, Math.min(h - 6, v + 4)),
    ref.kind === 'gate' ? '星门' : ref.kind === 'station' ? '港口' : '目标',
    contact,
  )
  c.beginPath()
  c.moveTo(x, y - 5)
  c.lineTo(x + 4.4, y + 4)
  c.lineTo(x, y + 2)
  c.lineTo(x - 4.4, y + 4)
  c.closePath()
  c.fillStyle = cHull
  c.fill()
  c.lineWidth = 1
  c.strokeStyle = white
  c.stroke()
  label(x - 10, Math.max(14, Math.min(h - 6, y + 4)), '本舰', cHull, 'right')
  // Separate readouts stay legible with the two symbols directly aligned.
  label(9, 14, signed(liftOf(me)) + ' km', cHull)
  label(w - 8, 14, signed((180 * span.elevation) / Math.PI, 1) + '°', white, 'right')
  const stop = 9 + gap
  line(9, h - 7, stop, h - 7, ink)
  line(9, h - 10, 9, h - 7, ink)
  line(stop, h - 10, stop, h - 7, ink)
  label(stop + 5, h - 5, step + ' km', ink)
}

export function flightSection(s, { send, route, toast, view, makeSpace, act, select }) {
  const toggle = document.querySelector('[data-act="elevation"]')
  const pane = document.querySelector('#inclination')
  const head = `<header><span>升降航仪</span><span class="discreet">ALT Z</span>
    <button data-lift="volume" title="空间标尺 [Shift+T]" aria-pressed="false">标尺</button>
    <button data-lift="size" aria-expanded="true" title="收起或展开剖面">收起</button>
    <button data-lift="lock" aria-label="镜头朝向参照物" aria-pressed="false">跟镜</button>
    <button data-lift="close" aria-label="关闭升降航仪">×</button></header>`
  pane.innerHTML =
    head +
    `<div class="level-name"><button data-lift="target" title="在总览中选中参照物"></button>
  <button data-lift="subpoint" title="从本舰观测航标正下方，保持航向不变" hidden>星下点</button>
  <button data-lift="body" aria-pressed="false" title="把天体置于舰首上方，拖动画面可解除跟随" hidden>看天体</button>
  <button data-lift="radial" aria-pressed="false">轨道高度</button>
  <button data-lift="reference" aria-pressed="false" title="切换当前目标与本地航标">航标</button></div>
  <canvas width="600" height="212" role="img" aria-label="本舰与参照物的等比例纵剖面"></canvas>
  <div class="lift-legs">
    <div class="lift-alt"><span></span><b></b></div>${[
      ['run', '平距'],
      ['z', '高差'],
      ['range', '直距'],
    ]
      .map(
        ([key, text]) =>
          '<div><span data-axis="' +
          key +
          '">' +
          text +
          '</span><b data-leg="' +
          key +
          '"></b></div>',
      )
      .join('')}</div>
  <div class="lift-acts">
    <button data-lift="up" title="垂直上升 5 公里 [Page Up]">升 5</button>
    <button data-lift="level" title="回到当前航区的零高度，保持平面位置">归零</button>
    <button data-lift="down" title="垂直下降 5 公里 [Page Down]">降 5</button>
    <button data-lift="stop" title="停止航行 [Ctrl + 空格]">停止</button>
  </div>
  <div class="lift-park">
    <button data-lift="above">飞到上方</button>
    <button data-lift="less" aria-label="减小间距">−</button>
    <output></output>
    <button data-lift="more" aria-label="增大间距">+</button>
    <button data-lift="below">飞到下方</button>
  </div>
  <footer><span></span><button data-lift="commit"></button></footer>`
  const control = (k) => pane.querySelector('[data-lift="' + k + '"]')
  const get = (q) => pane.querySelector(q)
  const label = (el, v) => {
    if (el.textContent !== v) el.textContent = v
  }
  const set = (id, v) => control(id).setAttribute('aria-pressed', String(v))
  const canvas = get('canvas')
  let lock = false,
    anchor = false,
    step = 8,
    last
  const shown = () => !pane.hidden
  const local = () =>
    s.entities.find((e) => e.kind === 'station' || e.kind === 'gate' || e.kind === 'landmark')
  const radialLabels = {
    up: ['升高 5', '沿本舰远离天体的方向平移 5 km [Page Up]', 'raise'],
    level: ['同高', '沿本舰当前位置的半径飞到航标所在高度，保留方位', 'match'],
    down: ['降低 5', '沿本舰朝向天体的方向平移 5 km [Page Down]', 'lower'],
    above: ['航标外侧', '保持所选间距，飞到航标背向天体的一侧', 'outer'],
    below: ['航标内侧', '保持所选间距，飞到航标朝向天体的一侧', 'inner'],
  }
  const gridLabels = Object.fromEntries(
    Object.keys(radialLabels).map((key) => {
      const e = control(key)
      return [key, [e.textContent, e.title]]
    }),
  )
  const profile = () => altitudeProfile(s.skySensor?.sample())
  let radial = false,
    planet = false
  function lookBody(on) {
    planet = on
    set('body', on)
    if (on) {
      follow(false)
      view.reset()
    }
  }
  function chooseFrame(on) {
    radial = on
    if (planet && !on) {
      lookBody(false)
      view.reset()
    }
    control('body').hidden = !on || !view.available
    last = null
    const data = radial ? radialLabels : gridLabels
    for (const [key, [word, tip]] of Object.entries(data)) {
      const element = control(key)
      label(element, word)
      element.title = tip
    }
    label(get('header span'), radial ? '轨道高度' : '升降航仪')
    label(control('radial'), radial ? '返回纵轴' : '轨道高度')
    set('radial', radial)
    control('radial').title = radial
      ? '恢复航区纵轴和选中目标'
      : '参照航标所在天体的球心升降。跟镜和看天体使用星表方位'
    label(get('[data-axis=run]'), radial ? '横向' : '平距')
    label(get('[data-axis=z]'), radial ? '离地高差' : '高差')
    canvas.setAttribute('aria-label', '本舰与参照物的等比例纵剖面')
    pane.dataset.frame = radial ? 'radius' : 'grid'
  }
  chooseFrame(false)
  function target() {
    if (radial) return local()
    const q = s.target()
    const use = q && q.id !== s.id && !q.docked && q.action !== 'cross'
    return (
      ((anchor || !use) && local()) ||
      (use ? q : null) ||
      s.entities.find((e) => e.id !== s.id && !e.docked && e.action !== 'cross')
    )
  }
  function compact(on) {
    pane.classList.toggle('level-compact', on)
    control('size').setAttribute('aria-expanded', String(!on))
    label(control('size'), on ? '展开' : '收起')
  }
  function follow(on) {
    lock = on && !!view.available
    if (lock) {
      lookBody(false)
      view.reset()
    }
    set('lock', lock)
  }
  function close() {
    if (!shown()) return
    if (radial) chooseFrame(false)
    toggle.setAttribute('aria-pressed', 'false')
    pane.hidden = true
    if (lock) {
      follow(false)
      view.reset()
    }
    last = null
  }
  function render() {
    if (!shown()) return
    const q = target()
    if (!s.me || !s.self || s.self.docked || s.me.docked || !q || s.self.action === 'cross')
      return close()
    const orbit = radial && profile()
    if (radial && !orbit) return close()
    const d = orbit || sectionOf(s.me, q)
    const r = envelope(q)
    const inactive = underway(s)
    const id = s.scene.sector.id + '/' + (s.scene.sector.orbit || 0)
    const key = [
      id,
      q.id,
      s.me.x,
      s.me.y,
      liftOf(s.me),
      q.x,
      q.y,
      liftOf(q),
      step,
      s.self.action,
      s.tactical,
      anchor,
      lock,
    ].join(',')
    if (last === key) return
    last = key
    label(control('target'), q.name)
    control('target').title = '参照物 · ' + q.name
    control('radial').hidden = !local()
    const mark = control('subpoint')
    mark.hidden =
      !orbit ||
      orbit.deep ||
      !groundTracks(s.scene.sector.id, orbit.body.way).some((p) => p.way === orbitOf(s))
    mark.disabled = inactive
    control('reference').hidden = radial || !local()
    set('reference', anchor)
    label(control('reference'), anchor ? '随选中' : '用航标')
    control('lock').hidden = !view.available
    label(get('output'), step + ' km')
    if (orbit) {
      label(get('[data-axis=z]'), orbit.deep ? '中心距差' : orbit.giant ? '云顶高差' : '离地高差')
      const [value, unit] = radialLength(orbit.vessel).split(' ')
      label(
        get('.lift-alt span'),
        orbit.deep ? '本舰距主星' : orbit.giant ? '本舰距云顶' : '本舰离地',
      )
      label(get('.lift-alt b'), value)
      get('.lift-alt b').dataset.unit = unit
    }
    for (const k of ['run', 'z', 'range'])
      label(
        get('[data-leg="' + k + '"]'),
        k === 'z' ? signed(orbit ? orbit.difference : d[k]) : km(d[k]),
      )
    pane.dataset.within = String(!!r && d.range <= r + 0.00001)
    pane.dataset.ref = q.kind
    label(get('[data-axis=range]'), q.rimM ? '距门心' : '直距')
    const guard = r ? '还差 ' + km(Math.max(0, d.range - r)) + ' km' : ''
    const range = q.kind === 'gate' ? '过门' : q.kind === 'station' ? '停靠' : ''
    label(
      get('footer span'),
      inactive
        ? '正在航行'
        : r
          ? range + (q.rimM?' · 外缘 ≤ ':' ≤ ') + (r-(q.rimM||0)/1000).toFixed(2) + ' km  ·  ' + (d.range <= r + 0.00001 ? '已进入' : guard)
          : radial
            ? '高差以本地航标为零点'
            : '高差为本舰相对目标的高度',
    )
    const commit = control('commit')
    label(commit, q.kind === 'gate' ? '接近过门' : q.kind === 'station' ? '接近停靠' : '接近目标')
    for (const v of pane.querySelectorAll('.lift-acts button,.lift-park button,footer button'))
      v.disabled = inactive
    control('more').disabled = step === 24
    control('less').disabled = step === 1
    if (orbit) {
      for (const [key, [, , operation]] of Object.entries(radialLabels)) {
        control(key).disabled ||= !localMove(orbit, s.me, q, operation, step)
      }
      control('level').disabled ||= Math.abs(orbit.difference) < 0.006 && s.self.action === 'idle'
      plotNadir(canvas, q, orbit, r, step)
      return
    }
    control('up').disabled ||= liftOf(s.me) >= localLimitKM
    control('down').disabled ||= liftOf(s.me) <= -localLimitKM
    control('level').disabled ||= !liftOf(s.me) && s.self.action === 'idle'
    control('above').disabled ||= liftOf(q) + step > localLimitKM
    control('below').disabled ||= liftOf(q) - step < -localLimitKM
    sectionProfile(canvas, q, d, s.me)
  }
  function open() {
    if (!s.me || !s.self || s.self.docked) {
      toast('离港后可调整飞行高度', false)
      return false
    }
    if (!target() || s.self.action === 'cross') {
      toast('抵达后可调整飞行高度', false)
      return false
    }
    if (!shown()) {
      if (document.body.classList.contains('cinema')) act('hide')
      s.soundings?.close()
      makeSpace()
      s.finder?.close()
      anchor = false
      compact(false)
      toggle.setAttribute('aria-pressed', 'true')
      pane.hidden = false
      last = null
    }
    render()
    return shown()
  }
  function command(op) {
    if (op === 'volume') return act('soundings')
    if (op === 'close') return close()
    if (!open()) return
    const ref = target()
    if (op === 'size') return compact(!pane.classList.contains('level-compact'))
    if (op === 'radial' || op === 'orbital') {
      if (!radial && (!local() || !profile())) return toast('当前航区没有固定的天体参照', false)
      chooseFrame(op === 'orbital' || !radial)
      if (op === 'orbital') compact(false)
      return render()
    }
    if (op === 'reference') {
      anchor = !anchor
      return render()
    }
    if (op === 'target') {
      select(ref.id)
      anchor = false
      return render()
    }
    if (op === 'subpoint' && radial && !underway(s)) return s.scope.subpoint()
    if (op === 'body' && radial && view.available) {
      lookBody(!planet)
      if (!planet) view.reset()
      if (planet && innerWidth < 900) compact(true)
      return render()
    }
    if (op === 'lock') {
      follow(!lock)
      if (!lock) view.reset()
      return render()
    }
    if (op === 'more' || op === 'less') {
      step = Math.min(24, Math.max(1, step + (op === 'more' ? 1 : -1)))
      return render()
    }
    if (underway(s)) return toast('抵达后再改变航向', false)
    if (op === 'stop') return act('stop')
    if (innerWidth < 900 && ['commit', 'above', 'below', 'level', 'up', 'down'].includes(op))
      compact(true)
    if (op === 'commit') {
      select(ref.id)
      return act(ref.kind === 'gate' ? 'useGate' : ref.kind === 'station' ? 'dock' : 'approach')
    }
    if (radial && radialLabels[op]) {
      const destination = localMove(profile(), s.me, ref, radialLabels[op][2], step)
      if (!destination) return toast('目标点超出本航区', false)
      route.interrupt()
      if (op === 'above' || op === 'below') {
        select(ref.id)
        follow(true)
      }
      send('move', flightCommand(s.scene.sector, destination))
      return render()
    }
    const vertical = op === 'up' || op === 'down' || op === 'level'
    if (!vertical && op !== 'above' && op !== 'below') return
    const z = vertical
      ? op === 'level'
        ? 0
        : Math.min(localLimitKM, Math.max(-localLimitKM, liftOf(s.me) + (op === 'up' ? 5 : -5)))
      : liftOf(ref) + (op === 'above' ? step : -step)
    if (
      Math.abs(z) > localLimitKM ||
      (!vertical && (Math.abs(ref.x) > localLimitKM || Math.abs(ref.y) > localLimitKM))
    )
      return toast('目标点超出本航区', false)
    route.interrupt()
    if (!vertical) {
      select(ref.id)
      follow(true)
    }
    send(
      'move',
      flightCommand(s.scene.sector, vertical ? { mode: 'height', z } : { x: ref.x, y: ref.y, z }),
    )
    render()
  }
  pane.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-lift]')
    if (!btn || btn.disabled) return
    command(btn.dataset.lift)
  })
  return {
    toggle: () => (shown() ? close() : open()),
    command,
    render,
    shown,
    radial: () => radial && (planet || lock) && shown() && !underway(s),
    planet: () => planet && shown() && !s.tactical && !underway(s),
    close,
    free: () => {
      if (lock) follow(false)
      if (planet) lookBody(false)
    },
    aim: () => (lock && shown() && !s.tactical ? target()?.id : null),
  }
}
