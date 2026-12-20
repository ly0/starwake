// The market frame and the combat actor share the same casting, member
// positions, paint, engines and turn response. No combat messages or
// simulated actors leave this view. The ledger owns the preview settings.
import * as T from 'three'
import { squadronVisual } from './fighterformation.js'
import { castingBounds } from './partsweep.js'
import { alloy } from './portcast.js'

export function flightBench(stage, renderer, holder, limit) {
  const scene = new T.Scene()
  const view = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 20)
  const light = (color, brightness, x, y, z) => {
    const lamp = new T.DirectionalLight(color, brightness)
    lamp.position.set(x, y, z)
    view.add(lamp)
  }
  view.up.set(0, 0, 1)
  light(0xffeedf, 3.88, -0.48, 0.81, 0.69)
  light(0x92cdfa, 5.43, 0.15, 0.54, -1)
  light(0xb6ccff, 2.35, 0.94, -0.56, 0.18)
  scene.add(view, new T.HemisphereLight(0xe7f4ff, 0xa8c6eb, 1.83))
  const material = alloy(false)
  const ray = new T.Raycaster()
  const extents = new T.Box3(),
    box = new T.Box3(),
    transform = new T.Matrix4()
  const geometries = stage.geometries()
  const casting = { geometries, ...castingBounds(geometries) }
  let preview
  const size = () => Math.max(0, Math.min(limit, +holder.dataset.formation || 0))
  function draw(pose) {
    const count = size()
    if (!count) {
      delete holder.dataset.flying
      return stage.draw(pose)
    }
    if (!preview) {
      preview = squadronVisual(casting, material, { stats: { count: limit } })
      preview.near.rotation.x = 0
      scene.add(preview.near)
    }
    const { t, zoom, yaw, pitch, still } = pose
    const visual = holder.dataset.burn || 'cruise'
    const w = holder.clientWidth,
      h = holder.clientHeight
    const throttle = visual === 'full' ? 1 : visual === 'coast' ? 0 : 0.42
    preview.setCount(count)
    // A bank demonstration uses the same angular-rate inputs as flight.
    const steering = visual === 'turn' && !still
    preview.thrust(
      throttle,
      t,
      steering ? 1.5 * Math.sin(t * 1.42) : 0,
      steering ? 0.16 * Math.sin(t * 0.72) : 0,
      still,
    )
    const turn = yaw + 0.83
    const climb = T.MathUtils.clamp(pitch + 0.728, -1.55, 1.55)
    const slope = Math.cos(climb)
    view.position.set(slope * Math.sin(turn), -slope * Math.cos(turn), Math.sin(climb)).multiplyScalar(7)
    view.lookAt(0, 0, 0)
    view.updateMatrixWorld()
    // Fit by projected hull extents, including the longer rear nozzle
    // clearance. Preserve drag, dolly and member spacing during attrition.
    const fleet = preview.aircraft
    extents.makeEmpty()
    const bounds = fleet.geometry.boundingBox
    for (let n = 0; n < count; n++) {
      fleet.getMatrixAt(n, transform)
      transform.premultiply(view.matrixWorldInverse)
      box.copy(bounds)
      box.min.x = Math.min(box.min.x, -1.965)
      extents.union(box.applyMatrix4(transform))
    }
    const { min, max } = extents
    const ratio = (1.055 * Math.max((max.x - min.x) / w, (max.y - min.y) / h)) / zoom
    view.left = (min.x + max.x - w * ratio) / 2
    view.right = view.left + w * ratio
    view.bottom = (min.y + max.y - h * ratio) / 2
    view.top = view.bottom + h * ratio
    view.updateProjectionMatrix()
    renderer.render(scene, view)
    if (+holder.dataset.flying !== count) holder.dataset.flying = String(count)
  }
  function pick(x, y) {
    if (!size()) return stage.pick(x, y)
    if (!preview) return ''
    ray.setFromCamera(
      { x: (2 * x) / holder.clientWidth - 1, y: 1 - (2 * y) / holder.clientHeight },
      view,
    )
    const i = ray.intersectObject(preview.aircraft, false)[0]?.instanceId
    return i == null ? '' : i + 1
  }
  return {
    draw,
    pick,
    dispose() {
      preview?.dispose()
      casting.flightMesh?.dispose()
      material.dispose()
      scene.clear()
      delete holder.dataset.flying
    },
  }
}
