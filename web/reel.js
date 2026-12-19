// The pilot chooses this view from the HUD-free helm. It never starts
// navigation. A cut happens on an actual server grid change. The close
// tracking camera and the paired-orbit pass take the interplanetary legs.
import { structure } from './dimensions.js'
import { fieldAt } from './parallax.js'
import { localBearing } from './localorbit.js'
import {
  windowOf,
  chooseView,
  dolly,
  arcView,
  radiusOf,
  shoulderMount,
  shoulder,
} from './apertureview.js'
export function routeReel(canvas) {
  const button = document.querySelector('[data-act="reel"]')
  const strip = document.getElementById('flightStrip')
  let active = false,
    prior = false,
    saved
  function release() {
    saved = null
    if (canvas.dataset.reel) {
      delete canvas.dataset.reel
      delete canvas.dataset.reelEye
      delete canvas.dataset.reelMark
      delete canvas.dataset.lead
    }
  }
  function set(on, full = false) {
    const restore = active && prior
    if (on === active) return false
    active = on
    prior = full
    release()
    button.setAttribute('aria-pressed', String(on))
    button.title = (on ? '关闭航行镜头' : '航行镜头') + ' [Alt+H]'
    return restore
  }
  function draw(cam, frame, hub, ship, length, catalog, w, h, t, still, action) {
    if (!active) return
    if (!document.body.classList.contains('cinema')) return set(false)
    if (!hub) return release()
    const { id, way } = frame
    const root = hub.position
    const pos = ship.position
    const delta = [pos.x - root.x, pos.y - root.y, pos.z - root.z]
    const radius = length * 0.67
    const key = [id, way, w, h, Number(frame.instrument), length, action === 'lead'].join('/')
    const box = windowOf(w, h, !strip.hidden)
    if (saved?.key !== key) {
      const model = structure(id, way, catalog)
      if (!model) return release()
      const r = radiusOf(model.points)
      const normal = model.axis?.n
      const field = frame.field || fieldAt(id, way)
      const home = field.byKey.get(field.home)
      const body = { n: localBearing(home.n, frame.local), half: home.half }
      const angle = ship.rotation.y
      const chosen = chooseView({
        normal,
        radius: r,
        delta,
        ship: radius,
        box,
        body,
        heading: [Math.cos(angle), 0, -Math.sin(angle)],
      })
      saved = { key, normal, chosen, r, start: t }
      canvas.dataset.reel = [id, way, model.gate ? 'gate' : 'port'].join('/')
    }
    const { normal, chosen, r, start } = saved
    const time = still ? 0 : t - start
    const reach = Math.hypot(...delta)
    const detail =
      !still &&
      reach > r * 0.95 &&
      (action === 'lead' ||
        (action === 'jump' && reach < 5.7) ||
        (action === 'dock' && reach < 6.3) ||
        (action === 'spool' && !normal) ||
        (action === 'standby' && !normal))
    if (detail) saved.mount ??= shoulderMount(delta, normal, chosen)
    else saved.mount = null
    const v = detail
      ? shoulder(delta, saved.mount, radius, box, time)
      : arcView(chosen, normal || [0, 1, 0], time)
    const p = dolly(v, delta, r, radius, box, detail)
    const mark = detail ? 'shoulder' : 'wide'
    if (canvas.dataset.reelMark !== mark) canvas.dataset.reelMark = mark
    cam.fov = p.fov
    cam.position.set(
      root.x - p.distance * v[0],
      root.y - p.distance * v[1],
      root.z - p.distance * v[2],
    )
    cam.lookAt(root)
    cam.setViewOffset(w, h, w / 2 - p.ox, h / 2 - p.oy, w, h)
    const facing = normal ? Math.abs(normal[0] * v[0] + normal[1] * v[1] + normal[2] * v[2]) : 0
    const data = [p.ox, p.oy, p.x, p.y, p.fov, p.extent, p.distance, p.gap, facing]
      .map((x) => x.toFixed(4))
      .join(' ')
    if (canvas.dataset.reelEye !== data) canvas.dataset.reelEye = data
  }
  return { set, draw, release, active: () => active }
}
