import { chartModel } from './shipkeys.js'
// Orthographic close-ups use the same service structures, materials,
// sizes, orientations and beacon offsets as the pilot's camera. Only
// permanent structures belong in a plan: no invented local traffic.
import { exposeStructures } from './sundial.js'
import * as T from 'three'
import { hull as buildHull, shipLength } from './hulls.js'
import { createStation, createGate } from './architecture.js'
import { stars, gateType, starTints } from './galaxy.js'
import { portDesign } from './dockplans.js'
import { linkAxis, mountGate } from './gateaxis.js'
import { objectScale, installedYaw, plateWidth } from './proportions.js'
import { facility } from './voyageframe.js'
import { outline } from './outlines.js'
import { light, disc } from './skycontrol.js'
import { landmark } from './landmarks.js'
import { perspective } from './baseline.js'

let pool
function build() {
  const canvas = document.createElement('canvas')
  const config = {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  }
  const context = canvas.getContext('webgl2', config)
  if (!context) return null
  const gl = new T.WebGLRenderer({ canvas, context, ...config })
  gl.toneMapping = T.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.22
  gl.setClearColor(0x000000, 0)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 200)
  const key = new T.DirectionalLight(0xffeede, 3.56)
  const fill = new T.DirectionalLight(0xb9d6ff, 1.7)
  const rim = new T.DirectionalLight(0x73caff, 1.17)
  const surround = new T.HemisphereLight(0xc0d8ff, 0x7a6761, 0.89)
  scene.add(key, fill, rim, surround)
  const models = new Map()
  const vessels = new Map()
  const neutral = new T.Color(0xfff7ec)
  const vec = (a) => new T.Vector3(a[0], a[2], a[1])
  const origin = new T.Vector3()
  const lightPos = new T.Vector3()

  function model(e, tier) {
    const kind = e.kind
    const id = kind + '-' + tier
    let body = models.get(id)
    if (!body) {
      body =
        kind === 'station' ? createStation(tier,e.name) : kind === 'gate' ? createGate(tier) : landmark(e.variant)
      body.scale.setScalar(objectScale(e, tier))
      if (models.size >= 5) {
        const [first, old] = models.entries().next().value
        old.traverse((o) => {
          o.geometry?.dispose()
          if (o.material?.isMaterial) o.material.dispose()
        })
        models.delete(first)
      }
    } else models.delete(id)
    body.userData.postName?.(e.name)
    models.set(id, body)
    return body
  }
  function vessel(c, row, screen, x, y, catalog, forward, power, ready) {
    const model = chartModel(row)
    const length = shipLength(model, catalog) / 1000
    const px = length * screen.k
    if (px < 12 || row.docked) return false
    let item = vessels.get(model)
    if (item) {
      vessels.delete(model)
      vessels.set(model, item)
    } else {
      if (vessels.size >= 8) {
        const [first, old] = vessels.entries().next().value
        old.redraw = null
        old.body.userData.release?.()
        vessels.delete(first)
      }
      const body = buildHull(model)
      item = { body, loaded: false, redraw: ready }
      vessels.set(model, item)
      body.userData.detail.then(() => {
        item.loaded = true
        item.redraw?.()
        item.redraw = null
      })
    }
    if (!item.loaded) {
      item.redraw = ready
      return false
    }
    const instance = item.body
    instance.scale.setScalar(length / 10)
    instance.userData.setFit(row.fit || 0, row.livery || 0)
    instance.userData.animate(performance.now() / 1000, power)
    // Model +X is the bow. The planet survey has +Z above the chart.
    // Use the measured track for a moving vessel, or the inspection
    // pose when a stationary pilot has no heading in the public frame.
    const [dx, dy, dz] = forward || [0.92, -0.38, 0.07]
    instance.rotation.set(0.08, Math.atan2(-dy, dx), Math.atan2(dz, Math.hypot(dx, dy)), 'YZX')
    return draw(c, row.point, null, model, screen, x, y, px * 1.45 + 6, 0, instance)
  }
  function draw(c, locus, e, tier, screen, x, y, margin, time, craft = null) {
    if (context.isContextLost()) return false
    const { box, k, frame } = screen
    const left = Math.floor(Math.max(0, x - margin)),
      right = Math.ceil(Math.min(box.w, x + margin))
    const top = Math.floor(Math.max(0, y - margin)),
      bottom = Math.ceil(Math.min(box.h, y + margin))
    const w = right - left,
      h = bottom - top
    if (w < 1 || h < 1) return true
    const dpr = Math.min(2, c.getTransform().a * 1.16, 1710 / Math.max(w, h))
    const size = (n) => Math.ceil(Math.max(1, n * dpr) / 64) * 64
    const [u, v] = [size(w), size(h)]
    if (canvas.width !== u || canvas.height !== v) gl.setSize(u, v, false)
    const instance = craft ?? model(e, tier)
    if (!craft) {
      if (e.kind === 'gate') mountGate(instance, linkAxis(locus.id, locus.way))
      else instance.rotation.y = installedYaw(e, locus.id, locus.way)
      instance.userData.animate?.(time, e.kind === 'gate' ? 0.37 : 0)
    }
    camera.left = (left - x) / k
    camera.right = (right - x) / k
    camera.top = (y - top) / k
    camera.bottom = (y - bottom) / k
    camera.updateProjectionMatrix()
    if (screen.depth) {
      perspective(camera.projectionMatrix.elements, screen, left, top, w, h, 80)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }
    camera.up.copy(vec(frame.down).negate())
    camera.position.copy(vec(frame.toward)).multiplyScalar(80)
    camera.lookAt(origin)
    const v0 = locus.base
    key.color.set(starTints[stars[locus.id].star]).lerp(neutral, 0.52)
    lightPos.set(-v0[0], -v0[2], -v0[1]).normalize()
    key.position.copy(lightPos).multiplyScalar(25)
    fill.position
      .copy(vec(frame.right))
      .multiplyScalar(-17)
      .addScaledVector(camera.up, 10)
      .addScaledVector(camera.position, 0.18)
    rim.position
      .copy(vec(frame.right))
      .multiplyScalar(10)
      .addScaledVector(camera.up, 8)
      .addScaledVector(camera.position, -0.2)
    // A soft inspection lamp is attached to the observer. It is only used
    // for the dimensioned drawing, never for the normal voyage view.
    fill.intensity = screen.inspection ? 2.58 : 1.7
    surround.intensity = screen.inspection ? 1.32 : 0.89
    scene.add(instance)
    gl.toneMappingExposure = screen.depth ? 1.07 : 1.22
    if (!craft) exposeStructures(gl, scene, key, { compact: true })
    gl.render(scene, camera)
    scene.remove(instance)
    c.drawImage(canvas, left, top, w, h)
    return true
  }
  return { draw, vessel }
}
// Use the same offscreen context as the station, with independent
// models for shipping and for the pilot's selected paint and fitting.
export function atVessel(c, row, screen, p, catalog, forward, power, ready) {
  if (pool === undefined) pool = build()
  return !!pool && pool.vessel(c, row, screen, p.x, p.y, catalog, forward, power, ready)
}
export function atFacility(c, locus, screen, catalog, time, redraw) {
  const { e, focus, offset } = facility(locus, catalog)
  if (e.kind === 'fix') return null
  const { k, box } = screen
  const { x, y } = screen.project(focus)
  const { x: u, y: v } = screen.project(locus)
  const gate = e.kind === 'gate'
  const index = gate
    ? gateType(stars[locus.id], stars[e.variant - 1])
    : e.kind === 'station'
      ? portDesign(stars[locus.id], locus.way, e.variant || 0)
      : e.variant
  const radius = objectScale(e, index) * k
  const extent = radius * plateWidth(gate ? 'gate' : e.kind === 'station' ? 'port' : 'site', index) * 0.56
  if (
    radius < (screen.depth ? 0.34 : 4) ||
    x + extent < 0 ||
    y + extent < 0 ||
    x - extent > box.w ||
    y - extent > box.h
  )
    return null
  const hue = gate ? ['#74d9ff', '#72ffc3', '#b2a5ff'][index] : '#e4ad74'
  if (!screen.depth && radius < 920) light(c, x, y, radius * 2.4, hue, 0.19)
  if (pool === undefined) pool = build()
  const real = !!pool && pool.draw(c, locus, e, index, screen, x, y, extent + 7, time)
  if (!real && !screen.depth && !screen.section) {
    // The flat plan only shows the top-down outline in fallback mode.
    const anchor = { u: x - offset[0] * k, v: y - offset[1] * k, e }
    c.save()
    c.translate(x, y)
    c.rotate(screen.frame.yaw)
    c.translate(-x, -y)
    const art = outline(c, anchor, locus.id, locus.way, catalog, k, box.w, box.h, null, redraw)
    c.restore()
    if (!art) disc(c, u, v, 5, hue)
  }
  return { x, y, u, v, radius, real }
}
