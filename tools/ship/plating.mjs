// Shared projection of the calibrated outer shell. Only opaque metal supports a mount.
import { readFileSync } from 'node:fs'
import { stationary } from './fixed.mjs'
import { Group, Mesh } from 'three'
import { createShip } from '../../web/ship.js'
import { decode } from '../../web/keel.js'
import { calibrate } from '../../web/keelscale.js'
export const resolution = 40
export const dim = 12 * resolution + 1,
  mid = (dim - 1) / 2
export function survey(surface, facing) {
  const i = Math.abs(facing) - 1
  const u = i === 0 ? 2 : 0,
    v = i === 1 ? 2 : 1
  const sign = Math.sign(facing)
  const depth = new Float64Array(dim * dim).fill(-Infinity)
  // Orthographic depth test in the local frame. It also handles indexed
  // hull panels and the non-indexed courier.
  for (const mesh of surface) {
    const g = mesh.geometry
    const vertices = g.attributes.position.array,
      index = g.index?.array
    const q = mesh.scale.x
    const pos = (k, d) => q * vertices[3 * (index ? index[k] : k) + d]
    const steps = index?.length || g.attributes.position.count
    for (let j = 0; j < steps; j += 3) {
      const a = pos(j, u) * resolution + mid,
        b = pos(j, v) * resolution + mid,
        d = pos(j, i) * sign
      const ax = pos(j + 1, u) * resolution + mid - a,
        ay = pos(j + 1, v) * resolution + mid - b,
        az = pos(j + 1, i) * sign - d
      const bx = pos(j + 2, u) * resolution + mid - a,
        by = pos(j + 2, v) * resolution + mid - b,
        bz = pos(j + 2, i) * sign - d
      const det = ax * by - bx * ay
      if (Math.abs(det) < 1e-10) continue
      const x0 = Math.ceil(a + Math.min(ax, bx, 0)),
        x1 = Math.floor(a + Math.max(ax, bx, 0))
      const y0 = Math.ceil(b + Math.min(ay, by, 0)),
        y1 = Math.floor(b + Math.max(ay, by, 0))
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const l = ((x - a) * by - (y - b) * bx) / det
          const m = ((y - b) * ax - (x - a) * ay) / det
          if (l < -1e-7 || m < -1e-7 || l + m > 1 + 1e-7) continue
          const h = d + l * az + m * bz
          const p = x + y * dim
          if (h > depth[p]) depth[p] = h
        }
    }
  }
  return { depth, i, u, v, facing }
}

export function platingOf(id) {
  const model = id ? new Group() : createShip()
  const data = new Uint8Array(readFileSync('web/media/' + (id ? 'hulls/' + id + '.bin' : 'keel.bin'))).buffer
  const { layers } = decode(data, id ? null : model.children[0].geometry.attributes.position.count)
  stationary(layers, id)
  const shell = new Mesh(layers[0])
  model.add(shell, new Mesh(layers[1]))
  calibrate(model)
  const metal = id ? [shell] : [shell, model.children[0]]
  return metal
}
