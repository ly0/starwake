// Flight-only fittings. Never approximate the outside of an arm with
// a box. Fit the coaming back to the eight vertices of the real cap.
import * as T from 'three'
import { stationRadii } from './stationgauge.js'

const V = () => new T.Vector3()
const corners = [0, 1, 2, 3, 6, 7, 10, 11]
const arrangements = {
  guide: ['hoist', 'shunt'],
  drum: ['hoist', 'shunt', 'buffer'],
  lock: ['shunt', 'buffer'],
  watch: ['office', 'shunt', 'buffer', 'hoist'],
  sill: ['shunt', 'buffer', 'office', 'hoist', 'buffer', 'shunt'],
}

export function berthPlan(station, design) {
  const assembly = station.children[0]
  const mounts = assembly.userData.mounts || []
  const { position, color } = assembly.children[0].geometry.attributes
  const scale = stationRadii[design] / 1000
  const units = [],
    seats = []
  function point(i) {
    return V().fromBufferAttribute(position, i).multiplyScalar(scale)
  }
  for (const { face, back, fitting } of mounts) {
    const outline = corners.map((i) => point(face + i))
    const origin = V()
    for (const p of outline) origin.add(p)
    origin.multiplyScalar(1 / 8)
    const thick = origin.z - point(back).z
    const edge = (i) => V().subVectors(outline[(i + 1) % 8], outline[i])
    let x = edge(0).normalize(),
      y = edge(2).normalize()
    const span = (axis) => Math.abs(V().subVectors(outline[4], outline[0]).dot(axis))
    let w = V().subVectors(outline[2], outline[7]).dot(x)
    let h = span(y)
    if (w < h) {
      ;[x, y] = [y, x.negate()]
      ;[w, h] = [h, w]
      outline.push(...outline.splice(0, 2))
    }
    if (x.x < -0.0001 || (Math.abs(x.x) < 0.0001 && x.y < 0)) {
      x.negate()
      y.negate()
      outline.push(...outline.splice(0, 4))
    }
    // Leave room at both ends for the original powered approach strips.
    const margin = Math.min(w * 0.161, Math.max(132, h * 0.187))
    const available = w - 2 * margin
    const names = arrangements[fitting]
    const height = Math.min(h * (fitting === 'watch' ? 0.56 : fitting === 'lock' ? 0.61 : 0.787), 470)
    const count = Math.min(names.length, Math.max(1, Math.round(available / (1.58 * height))))
    const width = Math.min(available / count, height * 1.657)
    const rise = Math.min(height, width / 1.477)
    const depth = Math.min(rise * 0.228, thick * 0.52, 77)
    const base = new T.Matrix4().makeBasis(
      x.clone().multiplyScalar(width / 432 / scale),
      y.clone().multiplyScalar(rise / 280 / scale),
      V().set(0, 0, depth / 48 / scale),
    )
    const paint = new T.Color().fromBufferAttribute(color, face)
    // The apron ends exactly at the cassette's outside wall. Keep
    // the backing below it for the full stroke of the press.
    const a = (width * count) / 2,
      b = rise / 2
    const aperture = [
      [-a, -b],
      [a, -b],
      [a, -b],
      [a, b],
      [a, b],
      [-a, b],
      [-a, b],
      [-a, -b],
    ].map(([u, v]) => origin.clone().addScaledVector(x, u).addScaledVector(y, v))
    seats.push({ face, outline, aperture, depth, paint, thick, count })
    for (let i = 0; i < count; i++) {
      const stationAt = origin
        .clone()
        .addScaledVector(x, (i - (count - 1) / 2) * width)
        .divideScalar(scale)
      const rig = base.clone().setPosition(stationAt)
      const name = names[i]
      const id = units.length
      const radius = Math.hypot(width / 2, rise / 2, depth) / scale
      const bounds = new T.Sphere(stationAt, radius)
      units.push({ rig, name, id, bounds })
    }
  }
  return { units, seats, scale }
}

// A single rigid batch for the armoured reveals and the shadow gap.
// It uses the same metre space as the fittings and a uniform scale.
export function coamings(seats) {
  const pos = [],
    nrm = [],
    col = [],
    code = [],
    index = []
  const dark = new T.Color(0x363e46),
    lip = new T.Color(0x656d73)
  const nickel = new T.Color(0xa59e89)
  function face(a, b, c, tint) {
    const n = V().subVectors(b, a).cross(V().subVectors(c, a))
    if (n.lengthSq() < 1e-9) return
    n.normalize()
    for (const p of [a, b, c]) {
      index.push(pos.length / 3)
      pos.push(p.x, p.y, p.z)
      nrm.push(n.x, n.y, n.z)
      col.push(tint.r, tint.g, tint.b)
      code.push(0, 0)
    }
  }
  for (const { outline, aperture, depth, paint } of seats) {
    let p = outline
    function ring(end, level, tint) {
      const q = outline.map((point, k) => {
        const t = point.clone().lerp(aperture[k], end)
        t.z -= level * depth
        return t
      })
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8
        face(p[i], p[j], q[j], tint)
        face(p[i], q[j], q[i], tint)
      }
      p = q
    }
    ring(0.729, 0, paint)
    ring(0.81, 0.127, lip)
    ring(0.847, 0.127, dark)
    ring(0.87, 0.051, nickel)
    ring(0.94, 0.051, lip)
    ring(1, 0.19, dark)
    ring(1, 1, dark)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setAttribute('code', new T.Float32BufferAttribute(code, 2))
  g.setIndex(index)
  return g
}
