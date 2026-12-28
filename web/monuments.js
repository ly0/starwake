import * as T from 'three'
import { rangeBearing } from './geodesy.js'
import { boomGuard } from './liftport.js'
import { serviceBoats } from './monumenttraffic.js'
import { fabrication } from './monumentkit.js'
import { civilWorks } from './monumentsteel.js'
import { worksAir } from './monumentair.js'
import { forgeWorks } from './monumentforge.js'
import { iceWorks } from './monumentfrost.js'
import { oreWorks } from './monumentmines.js'
import { desertWorks } from './monumentsun.js'
import { gardenWorks } from './monumentgrove.js'
import { powerWorks } from './monumentenergy.js'
import { marineWorks } from './monumentwater.js'

const crossings = new Set(['crossing', 'conveyor', 'bundles', 'pipes', 'hotbridge'])
export function planWorks(c, plan, bark) {
  const kit = fabrication(plan, c.terrain, c.chart.seed, bark)
  const steel = civilWorks(kit)
  const build =
    plan.kind === 3
      ? powerWorks(kit, steel)
      : { 0: marineWorks, 2: forgeWorks, 3: iceWorks, 4: oreWorks, 5: desertWorks, 7: gardenWorks }[
          c.terrain
        ](kit, steel)
  for (const {
    kind,
    center: [x, y, z],
    size: [w, h, d],
    turn = 0,
    lean = 0,
  } of plan.parts) {
    const foot = y - h / 2 < -1000
    kit.group(x, foot ? 0 : y, z, turn, lean, 0, () => {
      if (crossings.has(kind)) steel.bridge(w, h, d, kind)
      else build(kind, w, foot ? y + h / 2 : h, d, x, y, z)
    })
  }
  steel.worksSite()
  return kit
}

export function installMonument(c, plan, sky, bark) {
  const kit = planWorks(c, plan, bark)
  serviceBoats(c, kit)
  const site = kit.assemble(sky)
  site.plan = plan
  site.root.name = 'Site ' + plan.index
  site.root.matrixAutoUpdate = false
  site.anchor = new T.Matrix4().makeRotationY(-plan.bearing).setPosition(0, plan.datum, 0)
  site.guard = boomGuard(plan)
  return site
}

// Hold the survey data for the whole planet. Only the nearby district owns
// GPU buffers. The same module is used on a live charter and a school run.
export function districtWorks(c, chartMatrix, gl, shade, sky, bark) {
  const root = new T.Group()
  root.name = 'District monuments'
  const sites = new Map(),
    air = worksAir(gl, shade, c)
  let plans,
    near,
    mask = 0
  function drop(index, site) {
    root.remove(site.root)
    site.streams?.dispose()
    site.spray?.dispose()
    site.dispose()
    sites.delete(index)
  }
  function reconcile() {
    const current = c.chart.monuments || []
    for (const [index, site] of sites) {
      const m = current.find((p) => p.index === index)
      if (!m || m.kind !== site.plan.kind || m.stage !== site.plan.stage) drop(index, site)
    }
    plans = c.chart.monuments
  }
  function place(at, height) {
    if (plans !== c.chart.monuments) reconcile()
    near = undefined
    mask = 0
    if (!plans?.length) return
    for (const p of plans) {
      const distance = rangeBearing(at, p.at, c.R).range
      let site = sites.get(p.index)
      if (distance > 71000) {
        if (site) drop(p.index, site)
        continue
      }
      if (!site) {
        site = installMonument(c, p, sky, bark)
        air.prepare(site)
        root.add(site.root)
        sites.set(p.index, site)
      }
      const r = site.root
      r.visible = height < 53500 && distance < 53800
      site.range = Math.hypot(distance, height - p.datum)
      if (!r.visible) continue
      chartMatrix(r.matrix, c, at, p.at, height).multiply(site.anchor)
      r.matrixWorldNeedsUpdate = true
      if (!near || near.range > site.range) near = site
      if (distance < 14700) mask |= 1 << p.index
    }
  }
  return {
    root,
    place,
    inspection(index, leg) {
      const site = sites.get(index)
      if (!site?.root.visible || leg < 4 || leg > 6) return
      const point = new T.Vector3(0, 1460, 0).applyMatrix4(site.root.matrix)
      return { point, weight: leg === 5 ? 0.88 : leg === 4 ? 0.42 : 0.26, symmetric: true }
    },
    lighting() {
      return near?.range < 9260
    },
    opaque(fine) {
      return air.opaque(near, fine)
    },
    scattering(cam, t, day, depth, h) {
      air.draw(near, cam, t, day, depth, h)
    },
    get casting() {
      return mask
    },
    shadowDistrict() {
      if (!near || near.range > 39600) return
      const pad = Math.floor((near.plan.index - 1) / 3)
      return [...sites.values()].filter((s) => s.root.visible && Math.floor((s.plan.index - 1) / 3) === pad)
    },
    project(renderer, eye, frame) {
      for (const [index, site] of sites)
        if (mask & (1 << index)) site.shadow.draw(renderer, eye, frame, site.root.matrix)
    },
    chase(position, dt, cut) {
      if (near && near.range < 7600) near.guard(position, near.root.matrix, dt, cut)
    },
    update(t, sun, day, cam, time = t) {
      for (const site of sites.values()) {
        if (!site.root.visible) continue
        const u = site.paint.uniforms
        u.toWorks.value.copy(site.root.matrix).invert()
        u.keyDir.value.copy(day)
        u.millSun.value = sun
        u.worksTime.value = t
        site.update(t, site.range / Math.max(1, cam.zoom), time, Math.max(1, cam.zoom))
      }
    },
    dispose() {
      air.dispose()
      for (const [index, site] of sites) drop(index, site)
    },
  }
}
