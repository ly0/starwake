// Narrow leaves are folded along their midrib to pick up slant light.
// The stem and its head share the same bend, including in the shadow map.
import * as T from 'three'

export function wetland(variant) {
  const vertices = [],
    colors = [],
    indices = []
  let state = 0x3457281 + variant * 1297
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  function post(x, y, z, rgb, light) {
    vertices.push(x, y, z)
    for (const v of rgb) colors.push(Math.min(1, v * light))
    return vertices.length / 3 - 1
  }
  const quad = (a, b, c, d) => indices.push(a, b, c, b, d, c)
  const pale = variant === 1,
    dwarf = variant === 2,
    bloom = variant === 3
  const height = pale ? 1.33 : dwarf ? 0.45 : bloom ? 0.76 : 1.18
  function blade(x, z, yaw, h, spread, family) {
    const sx = Math.sin(yaw),
      sz = Math.cos(yaw)
    const tip = 0.58 + 0.46 * rand()
    const roll = (rand() - 0.5) * 0.86
    const width = (dwarf ? 0.029 : bloom ? 0.047 : 0.033) * (0.66 + 0.67 * rand())
    const pigment = family ? [0.247, 0.211, 0.063] : pale ? [0.18, 0.23, 0.061] : [0.105, 0.193, 0.043]
    const bright = 0.79 + rand() * 0.63
    for (let j = 0; j <= 4; j++) {
      const t = j * 0.25
      const phase = Math.max(0, t - 0.29)
      const out = spread * t * (0.21 + 0.79 * t)
      const y = h * t * (1.22 - 0.23 * t - Math.pow(phase, 2) * tip * spread * 0.94) - 0.034
      const angle = yaw + roll * t
      const w = (1 - 0.987 * t * t) * width
      const light = (0.22 + 0.84 * t) * bright
      const i = post(
        x + out * sx - w * Math.cos(angle),
        y,
        z + out * sz + w * Math.sin(angle),
        pigment,
        light,
      )
      post(x + (out - 0.34 * w) * sx, y + 0.33 * w, z + (out - 0.34 * w) * sz, pigment, light * 1.25)
      post(x + out * sx + w * Math.cos(angle), y, z + out * sz - w * Math.sin(angle), pigment, light * 0.89)
      if (j) {
        quad(i - 3, i - 2, i, i + 1)
        quad(i - 2, i - 1, i + 1, i + 2)
      }
    }
  }
  // A clump has several crowns along the waterline. Larger, older
  // leaves curve away from the centre and dry first.
  const crowns = dwarf ? 7 : 5
  for (let k = 0; k < crowns; k++) {
    const az = k * 2.39996,
      dist = k ? 0.09 + rand() * 0.27 : 0
    const x = dist * Math.cos(az),
      z = dist * Math.sin(az)
    const h = (0.79 + 0.41 * rand()) * height
    const count = dwarf ? 9 : 8
    for (let i = 0; i < count; i++) {
      const age = (i + rand()) / count
      blade(
        x,
        z,
        az + i * 2.39996 + rand() * 0.66,
        h * (1 - age * 0.38) * (0.73 + 0.44 * rand()),
        (0.09 + age * (dwarf ? 0.38 : 0.58)) * (0.7 + 0.6 * rand()),
        age > 0.77 && rand() > 0.17,
      )
    }
  }

  function stalk(x, z, dx, dz, profile, pigment) {
    for (const [i, [y, w, brightness]] of profile.entries()) {
      const r = y * y
      for (let j = 0; j < 5; j++) {
        const az = j * Math.PI * 0.4
        const index = post(
          x + dx * r + w * Math.cos(az),
          y,
          z + dz * r + w * Math.sin(az),
          pigment,
          brightness,
        )
        if (i) {
          const next = j < 4 ? index + 1 : index - 4
          quad(index - 5, next - 5, index, next)
        }
      }
    }
  }
  function panicle(x, z, dx, dz, h) {
    const sand = [0.62, 0.456, 0.238]
    for (let j = 0; j < 19; j++) {
      const yaw = j * 2.4
      const y = h - 0.305 + 0.231 * (j / 18)
      const sx = Math.cos(yaw),
        sz = Math.sin(yaw)
      const w = 0.014 + 0.016 * rand()
      const r2 = (y + 0.07) ** 2
      const rise = y + 0.107 + rand() * 0.09
      const reach = 0.096 * (1 - j / 24)
      const a = post(x + dx * y * y, y, z + dz * y * y, sand, 0.41)
      post(x + dx * r2 + sx * reach - w * sz, y + 0.073, z + dz * r2 + sz * reach + w * sx, sand, 0.94)
      post(x + dx * r2 + sx * reach + w * sz, y + 0.073, z + dz * r2 + sz * reach - w * sx, sand, 1.15)
      post(
        x + dx * rise * rise + 1.56 * reach * sx,
        rise,
        z + dz * rise * rise + 1.56 * reach * sz,
        sand,
        1.31,
      )
      quad(a, a + 1, a + 2, a + 3)
    }
  }
  function petals(x, z, h) {
    const amber = [0.79, 0.38, 0.042],
      cream = [0.94, 0.81, 0.51]
    for (let i = 0; i < 6; i++) {
      const yaw = (i * Math.PI) / 3
      const sx = Math.cos(yaw),
        sz = Math.sin(yaw)
      const w = 0.037,
        d = i % 2 ? 0.118 : 0.081
      const a = post(x, h, z, amber, 0.68)
      post(x + d * sx * 0.59 - w * sz, h + 0.032, z + d * sz * 0.59 + w * sx, amber, 1.2)
      post(x + d * sx * 0.59 + w * sz, h + 0.032, z + d * sz * 0.59 - w * sx, cream, 0.74)
      post(x + d * sx, h + (i % 2 ? -0.028 : 0.09), z + d * sz, cream, 0.95)
      quad(a, a + 1, a + 2, a + 3)
    }
  }
  if (!dwarf)
    for (let k = 0; k < (pale ? 6 : 4); k++) {
      const x = (rand() - 0.5) * 0.59,
        z = (rand() - 0.5) * 0.59
      const dx = (rand() - 0.45) * 0.173,
        dz = (rand() - 0.5) * 0.143
      const h = height * (0.91 + rand() * 0.58)
      stalk(
        x,
        z,
        dx,
        dz,
        [
          [-0.06, 0.018, 0.41],
          [h * 0.5, 0.013, 0.79],
          [h, 0.007, 1.21],
        ],
        [0.215, 0.234, 0.051],
      )
      if (pale) panicle(x, z, dx, dz, h)
      else if (bloom) petals(x + dx * h * h, z + dz * h * h, h)
      else {
        const top = h - 0.092
        stalk(
          x,
          z,
          dx,
          dz,
          [
            [top - 0.26, 0.011, 0.43],
            [top - 0.23, 0.036, 0.73],
            [top - 0.028, 0.031, 0.96],
            [top, 0.009, 1.15],
          ],
          [0.217, 0.066, 0.016],
        )
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
