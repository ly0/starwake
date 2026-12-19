// The external camera can track the structure behind a distant marker.
// The only change to scale is a change in optical focal length.
import * as T from 'three'
import { opticalSite } from './angularsite.js'
import { focusPair, projectedWindow, drawRule } from './focalrule.js'
import { zoomDrive, centredFrame } from './lensdrive.js'
import { angle } from './parallax.js'
const stops = [1, 8, 32, 96]
export const scaleRow = `<section class="wg-optical" hidden><output></output><div role="group" aria-label="舰外光学倍率">${stops.map((z) => `<button type="button" hidden data-glass="power" data-power="${z}" aria-pressed="false" title="光学倍率 ${z} 倍">${z}×</button>`).join('')}<button type="button" hidden data-glass="power" data-power="-1" aria-pressed="false" title="将航标与其所属天体按真实角距同框">同框</button></div></section>`

export function carrierLens(root, update) {
  const drive = zoomDrive(),
    reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const row = root.querySelector('.wg-optical')
  const control = root.querySelector('[data-glass=tele]')
  const output = row.querySelector('output')
  const buttons = [...row.querySelectorAll('[data-power]')]
  const forward = new T.Vector3(),
    aim = new T.Vector3(),
    horizontal = new T.Vector3(),
    vertical = new T.Vector3()
  let pose = null,
    automatic = false
  let power = 0,
    lastStop = 32,
    wheel = 0,
    lastAt = 0
  function open() {
    set(lastStop)
    automatic = true
  }
  function set(z = 0, auto = false) {
    automatic = auto
    if (power === z) return
    power = z
    if (z > 0) lastStop = z
    row.hidden = !z
    control.setAttribute('aria-pressed', String(!!z))
    for (const b of buttons) {
      b.hidden = !z
      b.setAttribute('aria-pressed', String(+b.dataset.power === z))
    }
    if (!z) {
      pose = null
      drive.clear()
      delete root.dataset.adjusting
      delete root.dataset.hostView
      delete root.dataset.tele
      delete root.dataset.angular
      delete root.dataset.resolution
      delete root.dataset.focal
      delete root.dataset.scaleWay
    }
    wheel = 0
    update()
  }
  function scroll(amount) {
    if (!power) return false
    const t = performance.now()
    if (t - lastAt > 220) wheel = 0
    lastAt = t
    if (wheel * amount < 0) wheel = 0
    wheel += amount
    if (Math.abs(wheel) >= 29) {
      const i =
        power < 0
          ? stops.length - 1
          : Math.min(stops.length - 1, Math.max(0, stops.indexOf(power) - Math.sign(wheel)))
      set(stops[i])
      wheel = 0
    }
    return true
  }
  function apply(camera, frame, eye, w, h, base, way, box) {
    if (!power || !box) return
    const q = frame.field?.byKey.get('w' + way)
    const site = opticalSite(frame.field, q, frame.catalog)
    if (!site) return
    const ordinary = h / (2 * Math.tan((base * Math.PI) / 360))
    const wide = focusPair(frame.field, site, box, ordinary)
    const combined = buttons.at(-1)
    if (automatic)
      set(
        wide && (site.m.gate || Math.max(site.width, site.height) * ordinary * lastStop < 8)
          ? -1
          : lastStop,
        true,
      )
    if (!wide && power < 0) set(lastStop)
    if (combined.hidden === !!wide) combined.hidden = !wide
    const clock = drive.sample(
      performance.now(),
      frame.id + '/' + frame.way + '/' + way,
      power,
      power < 0 ? wide.zoom : power,
      reduced.matches,
    )
    if (clock.moving) {
      if (!root.dataset.adjusting) root.dataset.adjusting = '1'
    } else if (root.dataset.adjusting) delete root.dataset.adjusting
    const { n, up, pair, focal } = centredFrame(site, wide, clock, ordinary)
    if (pair) {
      const stamp = pair.body.name + ' / ' + pair.zoom + '×'
      if (root.dataset.hostView !== stamp) root.dataset.hostView = stamp
    } else if (root.dataset.hostView) delete root.dataset.hostView
    forward.fromArray(n).applyMatrix3(frame.local).normalize()
    // Local structures can still obstruct this ray.
    camera.position.copy(eye)
    camera.up.set(0, 1, 0)
    if (up) camera.up.fromArray(up).applyMatrix3(frame.local).normalize()
    else if (Math.abs(forward.y) > 0.99999) camera.up.set(0, 0, 1)
    camera.lookAt(aim.copy(eye).add(forward))
    const x = (box.left + box.right) * 0.5,
      y = (box.top + box.bottom) * 0.5
    frame.longExposure = focal
    camera.fov = (2 * Math.atan((0.5 * h) / focal) * 180) / Math.PI
    camera.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h)
    const r = horizontal
      .set(1, 0, 0)
      .applyQuaternion(camera.quaternion)
      .applyMatrix3(frame.inertial)
      .toArray()
    const u = vertical
      .set(0, 1, 0)
      .applyQuaternion(camera.quaternion)
      .applyMatrix3(frame.inertial)
      .toArray()
    const foot = projectedWindow(site, r, u, focal, n)
    pose = { x, y, foot, site, focal, pair }
    const { diameter: a, pixels } = foot
    const seen = site.dark
      ? '遮挡'
      : site.masks.length
        ? '部分遮挡'
        : pixels < 1
          ? '未分辨'
          : '可分辨'
    const label = site.dark
      ? '被天体遮挡'
      : (site.m.gate ? '门体 ' : '站体 ') +
        (pixels < 0.01 ? '<0.01' : pixels >= 10 ? Math.round(pixels) : pixels.toFixed(2)) +
        ' px'
    if (output.textContent !== label) output.textContent = label
    const key = [power, way, pixels.toPrecision(7), seen, h, pair?.zoom].join('/')
    if (root.dataset.resolution !== key) {
      root.dataset.resolution = key
      root.dataset.scaleWay = way
      root.dataset.tele = power
      root.dataset.angular = a
      root.dataset.focal = focal
      output.title = `${site.m.design} · 视直径 ${angle(a)} · ${seen}。投影按屏幕像素计，航标可偏离设施中心。滚轮调倍率，Esc 返回。`
      output.classList.toggle('below', !!site.dark || pixels < 1)
    }
    return true
  }
  return {
    active: () => !!power,
    apply,
    scroll,
    set,
    open,
    toggle: () => (power ? set(0) : open()),
    measure(c, box, blocks, way) {
      if (power && pose?.site.q.way === way) drawRule(c, pose, box, blocks)
    },
  }
}
