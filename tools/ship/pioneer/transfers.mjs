// Offline survey of the freight hatch. Generate only physical measurements,
// never synthetic bounding boxes. The independent test uses THREE.Raycaster.
import * as T from 'three'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createShip } from '../../../web/ship.js'
import { decode } from '../../../web/keel.js'
import { calibrate } from '../../../web/keelscale.js'
import { stationary } from '../fixed.mjs'
import { cradle } from '../../../web/pier.js'
import { shipModel } from '../../../web/shipkeys.js'

const file = 'web/transferports.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const nx = 88,
  nz = 45
// Bin all downward faces of both solid layers. For each (X,Z), the first
// front surface seen from -Y is the keel. Work in metres to keep clearance
// tolerances independent of the slip and of the pilot class.
function hullFloor(id, slip) {
  const group = id ? new T.Group() : createShip()
  const bytes = readFileSync('web/media/' + (id ? 'hulls/' + shipModel(id) + '.bin' : 'keel.bin'))
  const { layers } = decode(
    new Uint8Array(bytes).buffer,
    id ? null : group.children[0].geometry.attributes.position.count,
  )
  stationary(layers, shipModel(id))
  // The courier has a JS pressure hull and real running lamps underneath
  // the packed fairings. Include both but omit the transparent exhaust.
  if (!id) group.remove(...group.children.filter((p) => p.material?.isShaderMaterial))
  for (const geo of layers) group.add(new T.Mesh(geo))
  calibrate(group)
  group.scale.setScalar(slip.scale * slip.metres)
  group.rotation.set(0.033, 0.087, 0.021, 'YXZ')
  group.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(group, true)
  const origin = box.min,
    span = box.getSize(new T.Vector3())
  const lamps = []
  const bins = Array.from({ length: nx * nz }, () => [])
  const coord = (x, x0, length, n) => Math.min(Math.max(0, Math.floor(((x - x0) * n) / length)), n - 1)
  const column = (x) => coord(x, origin.x, span.x, nx)
  const row = (z) => coord(z, origin.z, span.z, nz)
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (const part of group.children) {
    const geo = part.geometry,
      points = geo.getAttribute('position')
    const ids = geo.index?.array || Uint32Array.from({ length: points.count }, (_, i) => i)
    const vertex = (t, i) => t.fromBufferAttribute(points, ids[i]).applyMatrix4(part.matrixWorld)
    for (let k = 0; k < ids.length; k += 3) {
      vertex(a, k)
      vertex(b, k + 1)
      vertex(c, k + 2)
      // A ship navigation panel can be tens of metres across on a
      // capital. Allow space for the service camera and its sight line.
      if (geo === layers[1] || (!id && part === group.children[1])) {
        const left = Math.min(a.x, b.x, c.x),
          right = Math.max(a.x, b.x, c.x)
        const low = Math.min(a.y, b.y, c.y),
          high = Math.max(a.y, b.y, c.y)
        const front = Math.min(a.z, b.z, c.z),
          back = Math.max(a.z, b.z, c.z)
        const size = Math.max(right - left, high - low, back - front)
        const clearance = Math.min(310, 12 + 5 * size)
        lamps.push([left, right, low, high, front, back, clearance])
      }
      const u = b.x - a.x,
        v = b.z - a.z,
        r = c.x - a.x,
        s = c.z - a.z
      const det = u * s - r * v
      if (det <= 1e-12) continue
      const f = [a.x, a.z, a.y, s / det, -r / det, -v / det, u / det, b.y - a.y, c.y - a.y]
      const l = column(Math.min(a.x, b.x, c.x)),
        h = column(Math.max(a.x, b.x, c.x))
      const z0 = row(Math.min(a.z, b.z, c.z)),
        z1 = row(Math.max(a.z, b.z, c.z))
      for (let j = z0; j <= z1; j++) for (let i = l; i <= h; i++) bins[j * nx + i].push(f)
    }
  }
  function y(x, z) {
    let best = Infinity
    if (!box.containsPoint(a.set(x, origin.y, z))) return best
    const bin = bins[column(x) + nx * row(z)]
    for (let i = 0; i < bin.length; i++) {
      const f = bin[i]
      if (f[2] >= best && f[7] >= 0 && f[8] >= 0) continue
      const dx = x - f[0],
        dz = z - f[1]
      const u = dx * f[3] + dz * f[4]
      if (u < 0 || u > 1) continue
      const v = dx * f[5] + dz * f[6]
      if (v >= 0 && u + v <= 1) best = Math.min(best, f[2] + u * f[7] + v * f[8])
    }
    return best
  }
  for (const child of group.children) {
    child.geometry.dispose()
    child.material.dispose()
  }
  function spill(x, h, z) {
    let worst = 0
    for (const b of lamps) {
      const dx = Math.max(0, b[0] - x, x - b[1]),
        dy = Math.max(0, b[2] - h, h - b[3]),
        dz = Math.max(0, b[4] - z, z - b[5])
      const m = dx * dx + dy * dy + dz * dz
      if (m < b[6] * b[6]) worst = Math.max(worst, (b[6] - Math.sqrt(m)) / b[6])
    }
    return worst
  }
  return { y, origin, span, spill }
}

const columns = [-6.55, -3, 0, 3, 6.55]
const cross = [-2.21, 0, 2.21]
const rnd = (x) => Number(x.toFixed(5))
// Prefer the lowest stiff panel, as close to the cargo spine as possible.
// Allow two rail directions for the cameras and keep the hatch hidden
// beneath the actual shell, including on double and outrigger hulls.
function measure(id) {
  const slip = cradle(id, catalog),
    f = hullFloor(id, slip)
  const { y, span, origin } = f,
    L = slip.length
  const candidates = []
  function sample(x, z) {
    x = rnd(x)
    z = rnd(z)
    const h = y(x, z)
    if (!Number.isFinite(h)) return
    let lo = h,
      hi = h
    for (const i of columns)
      for (const j of cross) {
        const test = y(x + i, z + j)
        if (test < h - 1.87 || !Number.isFinite(test)) return
        lo = Math.min(lo, test)
        hi = Math.max(hi, test)
      }
    const height = (h - origin.y) / span.y
    const penalty =
      (hi - lo) * 0.58 + 1.3 * (h - lo) + height * 26 + 5 * Math.abs(x / L) + 1.8 * Math.abs(z / span.z)
    candidates.push({ x, z, h, penalty })
  }
  const search = (a, b) => {
    for (let i = 1; i < a; i++) {
      const x = origin.x + (span.x * i) / a
      for (let j = 1; j < b; j++) sample(x, origin.z + (span.z * j) / b)
      sample(x, -Math.tan(0.087) * x)
    }
  }
  search(38, 24)
  if (candidates.length < 4) search(94, 59)
  candidates.sort((a, b) => a.penalty - b.penalty)
  const drop =
    [27, 29, 28, 29, 30, 44, 45, 40][id] ??
    (L > 6000 ? 43 : L > 1500 ? 39 : L > 500 ? 35 : L > 150 ? 32 : 29)
  let best,
    score = Infinity
  for (const { x, z, h, penalty } of candidates.slice(0, 42)) {
    if (penalty > score) break
    let limit = 0,
      glue = 0
    // Loading pad and the offset rail running out to the station.
    for (let i = -8; i <= 8; i += 2)
      for (let j = -4; j <= 36; j += 2) {
        const offset = h - y(x + i, z + j)
        if (Math.abs(j) <= 4) {
          if (Math.abs(i) <= 6 && Math.abs(j) <= 2 && offset > 1.9) limit = Infinity
          glue += Math.min(4, Math.abs(offset)) * 0.013
        } else limit = Math.max(limit, offset + 5 - drop)
      }
    if (limit > 0) continue
    const spill = f.spill(x, h, z)
    for (const side of [1, -1]) {
      let skirt = 0
      for (let i = 1; i <= 14; i++)
        for (let j = 0; j <= 10; j++) {
          const yy = y(x + side * i * 4.5, z + j * 4)
          skirt = Math.max(skirt, h - yy - 2)
        }
      const value = penalty + glue + spill * spill * (L > 1500 ? 32 : 2) + Math.max(0, skirt) * 2
      if (value >= score) continue
      best = [x, z, rnd(h), drop, side]
      score = value
    }
  }
  if (!best) console.warn('No suitable anchor', id, L, candidates.length)
  if (process.env.SW_SURVEY_VERBOSE)
    console.log(id, L, JSON.stringify(best), Math.round(score * 100) / 100)
  return best
}
const rows = catalog.hulls.map((_, i) => measure(i))
assert(rows.every(Boolean))
const source = [
  '// Generated with node tools/ship/pioneer/transfers.mjs.',
  '// [forward m, transverse m, underside m, shaft depth m, camera side]',
  'export const starterPorts = [',
  ...rows.slice(0, 8).map((row, i) => '  [' + row.join(', ') + '], // ' + i),
  ']',
  'export const transferPorts = [',
  ...rows.slice(8).map((row, i) => '  [' + row.join(', ') + '], // ' + (i + 8)),
  ']',
  '',
].join('\n')
if (process.argv.includes('--check')) assert.equal(source, readFileSync(file, 'utf8'))
else writeFileSync(file, source)
console.log('Verified', rows.length, 'dry dock freight positions')
