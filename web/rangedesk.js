import { rangeSample, spanText, fitRadius, rangeView } from './rangeframe.js'
import { tacticalFlights } from './rockettrack.js'
import { rangePlot } from './rangeplot.js'
import { fireControl } from './firecontrol.js'
import { centerRange, rim } from './spatial.js'
import { icon } from './icons.js'

const local = (s) =>
  !!s.me &&
  !!s.self &&
  !s.self.docked &&
  !s.tactical &&
  !['jump', 'dock', 'standby', 'spool', 'align', 'cross', 'slip'].includes(s.self.action)

export function rangeDesk(s, gl) {
  const toggle = document.querySelector('#range-toggle')
  const desk = document.querySelector('#range-console')
  const grid = document.querySelector('#flight-grid')
  const lens = rangeView(),
    take = rangeSample()
  let current = null,
    zone = '',
    last = '',
    pinch
  const fingers = new Map()
  toggle.hidden = grid.hidden = !gl
  desk.innerHTML =
    `<div class="rd-head">
    <i>` +
    icon('rangeDisc', 19) +
    `</i>
    <strong>航迹盘</strong>
    <span data-rd="scale"></span>
    <button type="button" data-point-helm aria-pressed="false" aria-label="定点飞行" title="选方位和距离，再调仰角后确认。右键或 Esc 取消 [按住 Q]" hidden>定点</button>
    <button type="button" title="关闭航迹盘 [Esc]" data-act="rangeDial" aria-label="关闭航迹盘">` +
    icon('close', 16) +
    `</button>
    </div>
    <div class="rd-fields">
      <span>直距 <b data-rd="line"></b></span><span>高差 <b data-rd="lift"></b></span>
    </div>
    <div class="rd-info"><span data-rd="scope"></span><span data-rd="note"></span></div>
    <div class="rd-modes">
      <button type="button" data-dial-scale="near" title="查看本舰外缘附近 3 公里">近场</button>
      <button type="button" data-dial-scale="target" title="让选中目标进入盘面">目标</button>
      <button type="button" data-dial-scale="reach" title="查看传感器最大锁定距离">锁距</button>
      <button type="button" data-dial-scale="drift" title="查看现在切断推力后的预计停点">停点</button>
    </div>`
  const fire = fireControl(s, desk, lens)
  const rows = Object.fromEntries(
    [...desk.querySelectorAll('[data-rd]')].map((node) => [node.dataset.rd, node]),
  )
  const buttons = Object.fromEntries(
    [...desk.querySelectorAll('[data-dial-scale]')].map((node) => [node.dataset.dialScale, node]),
  )
  const keys = Object.keys(buttons)
  const sizes = ({ contact, drift, receiver, sensor, ownRim }) => ({
    near: 3 + ownRim,
    target: contact
      ? fitRadius(Math.max(contact.centerRange + (contact.volume?.radius || 0) * 0.55, 1.6))
      : null,
    reach: receiver > 0 ? fitRadius(sensor) : null,
    drift: drift ? fitRadius(Math.max(0.45, drift.metres * 0.001)) : null,
  })
  const write = (id, label) => {
    if (rows[id].textContent !== label) rows[id].textContent = label
  }
  function space() {
    const sector = s.scene?.sector
    return [s.id, s.self?.class || 0, sector?.id, sector?.orbit || 0].join('/')
  }
  function reflect(on) {
    toggle.setAttribute('aria-pressed', String(on))
    grid.setAttribute('aria-pressed', String(on))
    if (!on) fire.reset()
    desk.querySelector('[data-point-helm]').hidden = !s.features?.offsetMove
    s.pointHelm?.cancel()
    desk.hidden = !on
    document.body.classList.toggle('range-open', on)
    fingers.clear()
    pinch = undefined
    last = ''
  }
  function close(immediate = false) {
    const old = lens.active()
    if (old || immediate) lens.finish(immediate)
    if (old) reflect(false)
    if (immediate) current = null
    return old
  }
  function open() {
    if (!gl || !local(s)) return false
    gl.rangeStart()
    const e = s.target()
    zone = space()
    lens.start(
      e && !e.docked && e.action !== 'cross'
        ? fitRadius(Math.max(centerRange(e, s.me) + (e.kind === 'asteroid' ? 1.1 : 0), 2))
        : 12,
      rim(s.me),
    )
    reflect(true)
    return true
  }
  desk.addEventListener('click', (ev) => {
    const item = ev.target.closest('button[data-dial-scale]')
    if (!item || !current || !lens.active()) return
    const value = sizes(current.sample)[item.dataset.dialScale]
    if (value) lens.aim(value)
  })
  function display() {
    const { sample, radius } = current
    const { contact: c, drift, receiver } = sample
    const volume = c?.volume
    const z = c?.z
    const text = spanText(radius)
    write('scale', '外圈 ' + text)
    write('line', spanText(c?.range))
    write('lift', z == null ? '—' : (z > 0.0005 ? '+' : z < -0.0005 ? '−' : '') + spanText(Math.abs(z)))
    let hint = '拖动旋转',
      note = innerWidth < 900 ? '双指缩放' : '滚轮缩放',
      mode = 'neutral'
    if (volume && !(sample.fire?.b.kind === 'mine' && c.target.kind === 'asteroid')) {
      const possible = c.footprint != null
      const inside = c.workRange <= volume.radius
      mode = inside ? 'ready' : 'outside'
      hint = volume.label + ' ' + spanText(volume.radius)
      note = inside
        ? '已在范围内'
        : possible
          ? '还差 ' + spanText(c.workRange - volume.radius)
          : '高差超限'
    } else if (c) {
      const radial = c.target.vector?.radial
      hint = receiver ? '锁距 ' + spanText(receiver) : '空间方位'
      note =
        radial != null
          ? Math.abs(radial) < 0.5
            ? '径向 0 m/s'
            : (radial < 0 ? '接近 ' : '远离 ') + Math.round(Math.abs(radial)) + ' m/s'
          : c.aim == null
            ? '垂直轴'
            : (Math.round(((c.aim * 180) / Math.PI + 360) % 360) % 360) + '°'
    }
    if (drift) {
      hint = '滑行 ' + spanText(drift.metres * 0.001)
      if (drift.contact) {
        mode = 'danger'
        note = '擦碰 ' + drift.until.toFixed(1) + ' s'
      } else if (drift.boundary) {
        mode = 'danger'
        note = '将触及边界'
      } else if (c?.stopRange != null) {
        mode = c.stopRange <= volume.radius ? 'ready' : 'outside'
        note = '停后距标 ' + spanText(c.stopRange)
      } else {
        mode = 'neutral'
        note = drift.time.toFixed(1) + ' s 后停稳'
      }
    }
    write('scope', hint)
    write('note', note)
    if (desk.dataset.tone !== mode) desk.dataset.tone = mode
    const options = sizes(sample)
    for (const name of keys) {
      const node = buttons[name]
      if (node.disabled === !!options[name]) node.disabled = !options[name]
    }
    const key = [c?.target.id, !!drift, receiver].join('/')
    if (key !== last) {
      last = key
      desk.title =
        (c?.target.name || '本舰') +
        ' · 青线为滑行，紫线为 3 秒运动预测。悬停装备看射程，Ctrl+D 或 Shift+G 返回。'
    }
  }
  return {
    open,
    close,
    active: lens.active,
    receive: fire.receive,
    available: () => gl && local(s),
    wheeling: lens.wheel,
    drag: lens.drag,
    touch(ev, phase) {
      if (ev.pointerType !== 'touch' || !lens.active()) return false
      if (phase === 'start') {
        fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
        if (fingers.size === 2) {
          const [a, b] = fingers.values()
          pinch = Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)) * lens.radius()
        }
      } else if (phase === 'move') {
        const finger = fingers.get(ev.pointerId)
        if (!finger) return false
        const dx = ev.clientX - finger.x,
          dy = ev.clientY - finger.y
        finger.x = ev.clientX
        finger.y = ev.clientY
        if (fingers.size === 1) lens.drag(dx, dy)
        else if (fingers.size === 2 && pinch) {
          const [a, b] = fingers.values()
          lens.aim(pinch / Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)))
        }
      } else {
        fingers.delete(ev.pointerId)
        if (fingers.size < 2) pinch = undefined
      }
      return true
    },
    frame(me, points, dt, yaw, quiet, blocked) {
      if (!current && !lens.active()) return null
      if (
        blocked ||
        !local(s) ||
        zone !== space() ||
        s.wayGlass?.active() ||
        s.vertical?.shown() ||
        s.finder?.active() ||
        s.quay?.active() ||
        s.passing?.active() ||
        s.vista?.active() ||
        s.lightDesk?.active() ||
        document.body.classList.contains('cinema')
      ) {
        close(true)
        return null
      }
      current = lens.frame(dt, yaw, quiet)
      if (current) {
        const report = lens.active() ? fire.read(points) : null
        current.sample = take(s, me, points, report)
        if (lens.active()) {
          current.tracks = points
            .filter(
              (p) =>
                p.e.id !== s.selected &&
                p.e.flightVector &&
                (s.self.sensors?.tracks?.some((t) => t.id === p.e.id) || p.e.target === s.id),
            )
            .slice(0, 8)
          current.sample.flights = tacticalFlights(s, current.sample, performance.now() * 0.001)
          fire.render(current.sample, report)
          display()
        }
      }
      return current
    },
    reserve(origin) {
      if (!current || current.alpha < 0.3) return
      const mark = (x, y, dx, dy) => ({ left: x - dx, top: y - dy, right: x + dx, bottom: y + dy })
      const blocks = [mark(origin.x, origin.y, 19, 19), ...(current.labels || [])]
      const stop = current.sample.drift?.end
      if (stop) {
        const q = gl.projectLocal(stop)
        if (q.depth > 0.005) blocks.push(mark(q.x / q.depth, q.y / q.depth - 9, 19, 17))
      }
      return blocks
    },
    draw(ctx, w, h, right) {
      if (current) {
        const hull = current.sample.ownRim > current.radius * 0.09 ? gl.reserveShip() : null
        rangePlot(ctx, current, s, gl.projectLocal, w, h, right, hull)
      }
    },
  }
}
