import { shipModel } from './shipkeys.js'
// Borrow the workshop WebGL context. Work in the same km as the flight view,
// so a metre has the same pixel size in every row.
import { exposeStructures, releaseSun } from './sundial.js'
import * as T from 'three'
import { seamHull } from './undertow.js'
import { wovenForms } from './vessels.js'
import { hull } from './hulls.js'
import { createStation, createGate } from './architecture.js'
import { mountGate } from './gateaxis.js'
import { postCasting } from './portcast.js'
import { serviceBay, stationElevations } from './stationgauge.js'
import { objectScale } from './proportions.js'

export function slipView(renderer, game, source) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-4, 4, 4, -4, 0.01, 95)
  camera.position.set(0, 0, 24)
  const detail = camera.clone()
  const sky = new T.HemisphereLight(0xcddeff, 0x837565, 1.1)
  const light = (color, energy, x, y, z) => {
    const lamp = new T.DirectionalLight(color, energy)
    lamp.position.set(x, y, z)
    scene.add(lamp)
    return lamp
  }
  scene.add(sky)
  const key = light(0xffe5bd, 3.05, 3, 4, -1.7)
  light(0x9cbdfc, 1.17, -4, 0.8, 2)
  light(0x7cceff, 1, 1.5, 3, 4)
  light(0xff772b, 1.13, -1, 0.2, -1.9)
  const depot = new Map()
  const exposure = renderer.toneMappingExposure
  let width = 0,
    height = 0,
    disposed = false
  function resize(w, h) {
    width = w
    height = h
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
    renderer.setSize(w, h, false)
  }
  function release(record) {
    record.rig.removeFromParent()
    if (!record.site || record.site.yard) {
      record.m.userData.release()
      return
    }
    record.m.traverse((n) => {
      n.geometry?.dispose()
      n.material?.dispose()
    })
  }
  function select(plates, waitForSurfaces = false) {
    for (const [key, item] of depot)
      if (!plates.some((p) => key === p.code)) {
        depot.delete(key)
        release(item)
      }
    return Promise.all(
      plates.map((plate) => {
        const { code, index, site, span } = plate
        if (depot.has(code)) {
          const record = depot.get(code)
          if(site && !site.yard && !site.gate) {
            record.site=site
            record.m.rotation.y=site.yaw
            record.m.userData.postName?.(site.title)
          }
          return waitForSurfaces && site && !site.yard ? record.m.userData.detail : record.ready
        }
        const m = site?.yard
          ? postCasting(site.e, objectScale(site.e))
          : site
            ? site.gate
              ? createGate(site.style)
              : createStation(site.style, site.title)
            : wovenForms.includes(index)
              ? seamHull(index, true)
              : hull(index, true)
        const rig = new T.Group()
        rig.add(m)
        const record = { m, site, rig, ready: null }
        depot.set(code, record)
        if (site) {
          if (site.gate) mountGate(m, site.axis)
          else m.rotation.y = site.yaw
          m.scale.setScalar(objectScale(site.e, site.style))
          if (site.yard) {
            record.ready = m.userData.loaded.then(() => !disposed && m.userData.cast === site.item)
            return record.ready
          }
          // Interactive fitting can show the casting immediately. A single
          // exported frame must wait for the same baked finish as the pilot.
          record.ready = Promise.resolve(true)
          return waitForSurfaces ? m.userData.detail : record.ready
        }
        m.scale.setScalar(span / 10)
        const d = m.userData
        d.setFit(
          index === source.id
            ? source.fit
            : shipModel(game.self.class || 0) === index
              ? game.self.fit || 0
              : 0,
          index === source.id ? source.paint : game.brief.career.paints?.[index] || 0,
        )
        record.ready = d.detail.then(async () => {
          if (disposed || depot.get(code) !== record) return false
          await d.inspect()
          return d.detailed()
        })
        return record.ready
      }),
    ).then((r) => r.every(Boolean))
  }
  function draw(plates, view, yaw, pitch, power, time) {
    const spanX = (0.5 * width) / view.k,
      spanY = (0.5 * height) / view.k
    camera.left = -spanX
    camera.right = spanX
    camera.top = spanY
    camera.bottom = -spanY
    // A corporate yard extends up to 150 km along the optical axis.
    // Depth limits do not change the common orthographic scale.
    const depth = Math.max(24, ...plates.map(({ site }) => (site ? objectScale(site.e, site.style) + 4 : 0)))
    camera.position.z = depth
    camera.far = Math.max(95, depth * 2 + 4)
    camera.updateProjectionMatrix()
    renderer.setScissorTest(false)
    renderer.clear(true, true, true)
    renderer.setScissorTest(true)
    for (let i = 0; i < plates.length; i++) {
      const { m, rig, site } = depot.get(plates[i].code)
      const { tx, ty, top, base } = view.lanes[i]
      rig.rotation.set(pitch, yaw, 0, 'XYZ')
      rig.position.set(tx, ty, 0)
      if (!site) m.userData.showExhaust?.(power > 0)
      if (!site?.yard) m.userData.animate?.(time, site ? 0 : power)
      renderer.toneMappingExposure = site ? 1.29 : 1.18
      renderer.setScissor(0, height - base - 3, width, base - top + 3)
      scene.add(rig)
      if (site && !site.yard) exposeStructures(renderer, scene, key, { compact: true, half: 0.009 })
      renderer.render(scene, camera)
      if (i === view.detail?.i) {
        const lens = view.detail
        const w = lens.width - 2,
          h = lens.height - 20
        const tx = lens.x + 1,
          ty = height - lens.y - lens.height + 1
        const k = 0.5 / (view.k * lens.ratio)
        const row = view.lanes[i]
        detail.left = -w * k
        detail.right = w * k
        detail.top = h * k
        detail.bottom = -h * k
        detail.updateProjectionMatrix()
        rig.position.set(-row.x, -row.y, 0)
        renderer.setViewport(tx, ty, w, h)
        renderer.setScissor(tx, ty, w, h)
        renderer.clear()
        renderer.render(scene, detail)
        renderer.setViewport(0, 0, width, height)
      }
      scene.remove(rig)
    }
    renderer.setScissorTest(false)
  }
  // Render the actual installation twice if needed, in one orthographic
  // coordinate system. Local clipping opens a meridian without cutting
  // the moving hull or mutating the saved live materials.
  const windowPlanes = [
    new T.Plane(new T.Vector3(0, 0, -1), 0),
    new T.Plane(new T.Vector3(-1, 0, 0), serviceBay.depth * 0.001 + 0.82),
    new T.Plane(new T.Vector3(0, 1, 0), 4.79),
    new T.Plane(new T.Vector3(0, -1, 0), 4.79),
    new T.Plane(new T.Vector3(0, 0, 1), 4.83),
  ]
  // The top of a neighbouring district may lie on the same level.
  // Crop around the loading collar, keeping the pressure doors intact.
  const axisPlanes = [
    new T.Plane(new T.Vector3(0, 0, 1), serviceBay.depth * 0.001 + 0.55),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6
      return new T.Plane(new T.Vector3(Math.cos(a), Math.sin(a), 0), 4.76)
    }),
  ]
  function section(state, frame, time) {
    const { cx, cy, k, x, axial } = frame
    const city = depot.get(state.port.code),
      hull = depot.get(state.ship.code)
    if (!city || !hull) return
    const span = objectScale(city.site.e, city.site.style)
    const sill = span - serviceBay.setback / 1000
    camera.left = -cx / k
    camera.right = (width - cx) / k
    camera.top = cy / k
    camera.bottom = (cy - height) / k
    camera.position.z = Math.max(32, span + 12)
    camera.far = 2 * span + camera.position.z + 42
    camera.updateProjectionMatrix()
    const saved = renderer.localClippingEnabled
    const layers = []
    const iso = axial ? axisPlanes : windowPlanes
    city.m.traverse((n) => {
      if (!n.material) return
      layers.push([n, n.visible, n.material.clippingPlanes])
      if (n.isPoints) n.visible = false
      else n.material.clippingPlanes = iso
    })
    // Undo the actual installation attitude before cutting a section.
    // Show the mouth on the left in profile and head-on in the end view.
    const undoPitch = stationElevations[city.site.style] * Math.PI / 180
    city.rig.rotation.set(0, axial ? 0 : -Math.PI / 2, 0)
    city.rig.rotateX(undoPitch)
    city.rig.rotateY(-city.site.yaw)
    city.rig.position.set(axial ? 0 : sill, 0, axial ? -sill : 0)
    hull.rig.rotation.set(0, axial ? Math.PI / 2 : 0, 0)
    hull.rig.position.set(axial ? 0 : x, 0, axial ? -x : 0)
    hull.m.userData.showExhaust?.(false)
    hull.m.userData.animate?.(time, 0)
    city.m.userData.animate?.(time, 0)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, width, height)
    renderer.clear(true, true, true)
    renderer.setScissor(0, height - frame.height, frame.width, frame.height)
    renderer.setScissorTest(true)
    scene.add(city.rig, hull.rig)
    const energy = sky.intensity
    try {
      renderer.localClippingEnabled = true
      renderer.toneMappingExposure = 1.35
      sky.intensity = 1.58
      exposeStructures(renderer, scene, key, { compact: true, half: 0.009 })
      renderer.render(scene, camera)
    } finally {
      sky.intensity = energy
      scene.remove(city.rig, hull.rig)
      renderer.localClippingEnabled = saved
      renderer.setScissorTest(false)
      for (const [n, visible, planes] of layers) {
        n.visible = visible
        n.material.clippingPlanes = planes
      }
    }
  }

  function dispose() {
    disposed = true
    releaseSun(renderer)
    for (const entry of depot.values()) release(entry)
    renderer.setScissorTest(false)
    renderer.toneMappingExposure = exposure
    renderer.clear()
    depot.clear()
  }
  return { resize, select, dispose, draw, section }
}
