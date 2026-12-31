import { depressurize } from './outgassing.js'
import { spall } from './spall.js'
import { incision } from './incision.js'
import { ringPort, severRing } from './ringport.js'
import { bastion } from './bastion.js'
import { assemble } from './foundry.js'
import { foundryLight } from './cladding.js'
import { tower, port, ringAngle, wallAngle, cutStart, portBreak } from './course.js'

export function facilities(scene, maps, ships) {
  const ring = ringPort()
  const wall = bastion()
  function install(name, grid, angle, position, extent, density, cut) {
    const { metal, shadows, update } = foundryLight(grid, maps, angle, extent, density, cut)
    const obj = assemble(grid, metal, shadows)
    obj.name = name
    obj.position.copy(position)
    obj.quaternion.copy(angle)
    scene.add(obj)
    const fine = obj.children.filter((p) => p.name.endsWith('-fine'))
    return {
      grid,
      obj,
      update(t, renderer, camera, quality) {
        const range = camera.position.distanceTo(position)
        const near = range < extent * 3.42
        for (const p of fine) p.visible = (quality && near) || Boolean(cut && t >= cutStart - 2.61 && t < 77)
        update(t, renderer, quality && range < extent * 6.61)
      },
    }
  }
  const cut = incision(ring, ships.get('beam').battery.point())
  severRing(ring, cut)
  const anode = ring.anode.clone().applyQuaternion(ringAngle).add(port)
  const station = install('远潮环港', ring, ringAngle, port, 16.5, 1, cut)
  const citadel = install('星髓天垒', wall, wallAngle, tower, 173, 5.8)
  const debris = spall(scene, ring, wall, cut)
  const vent = depressurize(scene, debris.sites, cut)
  return {
    station,
    citadel,
    anode,
    cut,
    vent,
    sites: debris.sites,
    update(t, renderer, camera, quality) {
      debris.update(t)
      station.update(t, renderer, camera, quality)
      citadel.update(t, renderer, camera, quality)
    },
  }
}
