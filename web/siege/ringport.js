import * as T from 'three'
import { dice, portBreak, ringFailure } from './course.js'

// An inhabited wheel in the same Z-up frame as the station foundry.
// Fabricate separate pressure cells, piers and service decks. Every
// triangle belongs to one rigid piece, even at a shared bulkhead.
export function ringPort() {
  const positions = [],
    paint = [],
    surfaces = [],
    pieces = [],
    drift = []
  const tau = Math.PI * 2
  let id = 0,
    tag = 0
  const rand = () => dice(++id)
  const iron = [0.038, 0.052, 0.072, 0.71, 0.43, 0]
  const ash = [0.17, 0.19, 0.21, 0.64, 0.51, 0]
  const ceramic = [0.47, 0.48, 0.442, 0.28, 0.47, 0]
  const ochre = [0.61, 0.218, 0.047, 0.43, 0.41, 0]
  const window = [0.99, 0.56, 0.235, 0.1, 0.36, 2.61]
  const strip = [0.16, 0.612, 0.963, 0.19, 0.38, 2.13]
  const corners = Array.from({ length: 8 }, () => new T.Vector3())
  const pivot = new T.Vector3()
  const faces = [
    0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5,
  ]
  let delay = 0,
    speed = 0
  function sector(a, r, z, lag) {
    pivot.set(r * Math.cos(a), r * Math.sin(a), z)
    delay = portBreak + lag
    speed = 0.11 + 0.15 * rand()
    tag += 1
  }
  function emit(color) {
    const roll = 0.63 + 0.35 * rand()
    const off = rand() < 0.096
    const base = off ? corners[0] : pivot
    const time = delay - (off ? 0.24 : 0)
    const spin = off ? tag + rand() : tag
    for (const n of faces) {
      const p = corners[n]
      positions.push(p.x, p.y, p.z)
      paint.push(color[0] * roll, color[1] * roll, color[2] * roll)
      surfaces.push(color[3], color[4], color[5], n & 4 ? 0.99 : 0.73)
      pieces.push(base.x, base.y, base.z, time)
      drift.push(spin, speed * (off ? 1.92 : 1))
    }
  }
  function hull(a, r, z, w, length, height, color, lean = 0) {
    for (let i = 0; i < 8; i++) {
      const radius = r + (i & 1 ? 0.5 : -0.5) * w
      const theta = a + ((i & 2 ? 0.5 : -0.5) * length + (i & 1 ? lean : 0)) / r
      corners[i].set(Math.cos(theta) * radius, Math.sin(theta) * radius, z + (i & 4 ? 0.5 : -0.5) * height)
    }
    emit(color)
  }
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24
    const breach = ringFailure(i)
    sector(a, 1.82, 0, breach)
    for (let k = -3; k <= 3; k++) {
      const b = a + (k * tau) / 168
      const high = 0.16 + rand() * 0.09
      hull(b, 1.81, 0, 0.44, 0.068, 0.32, iron)
      hull(b, 1.82, 0.13, 0.35, 0.065, high, k % 2 === 0 ? ash : ceramic)
      hull(b, 1.84, -0.17, 0.3, 0.065, 0.127, ash)
      hull(b, 1.97, 0.029, 0.16, 0.071, 0.136, ash)
      hull(b, 1.914, high * 0.5 + 0.132, 0.018, 0.071, 0.013, ochre)
      hull(b, 1.58, 0.092, 0.075, 0.058, 0.071, ceramic)
      hull(b, 1.56, 0.043, 0.018, 0.044, 0.012, i % 5 ? window : strip)
      hull(b, 2.058, 0.023, 0.014, 0.059, 0.015, i % 4 ? window : strip)
      hull(b, 2.041, -0.063, 0.05, 0.056, 0.019, iron)
      if (k % 2 === 0) {
        const r = 1.65 + rand() * 0.19
        hull(b, r, 0.248, 0.073, 0.046, 0.163, iron)
        hull(b, r, 0.31, 0.061, 0.053, 0.058, ash)
        hull(b, r - 0.033, 0.316, 0.014, 0.049, 0.007, window)
        hull(b, r, 0.341, 0.061, 0.032, 0.009, ceramic)
        if (rand() > 0.49) hull(b, r, 0.432, 0.008, 0.012, 0.183, ash)
      }
      if (k === 0) {
        hull(b, 2.14, 0.064, 0.37, 0.114, 0.152, iron)
        hull(b, 2.285, 0.117, 0.103, 0.148, 0.094, ceramic)
        hull(b, 2.335, 0.081, 0.028, 0.119, 0.014, strip)
      }
    }
    if (i % 2 === 0) {
      sector(a, 1.09, 0, 0.3 + 0.79 * rand())
      for (const side of [-1, 1]) {
        hull(a + side * 0.043, 1.03, 0.039, 0.96, 0.036, 0.119, ash)
        hull(a + side * 0.043, 1.03, 0.112, 0.96, 0.014, 0.039, ceramic)
        hull(a + side * 0.043, 0.95, 0.123, 0.56, 0.015, 0.033, ochre)
        for (let k = 0; k < 5; k++)
          hull(a - side * 0.046, 0.7 + k * 0.19, -0.027, 0.204, 0.016, 0.026, iron, side * 0.09)
      }
      hull(a, 1.48, 0, 0.331, 0.188, 0.221, iron)
      hull(a, 1.505, 0.063, 0.28, 0.119, 0.222, ash)
      hull(a, 1.5, 0.176, 0.16, 0.098, 0.018, strip)
    }
    sector(a, 1.39, 0.13, 0.65 + 0.83 * rand())
    for (let k = -2; k <= 2; k++) {
      const b = a + (k * tau) / 120
      hull(b, 1.389, -0.132, 0.087, 0.073, 0.052, ash)
      hull(b, 1.35, -0.11, 0.022, 0.063, 0.021, window)
      hull(b, 1.421, -0.101, 0.04, 0.052, 0.013, ceramic)
    }
    sector(a, 0.33, 0, rand() * 0.71)
    for (let k = -5; k <= 5; k++) {
      const r = 0.237 + 0.232 * (1 - Math.abs(k) / 6)
      hull(a, r, k * 0.158, r * 0.82, r * 0.258, 0.158, k % 2 ? iron : ash)
      hull(a, r * 1.4, k * 0.158, 0.068, r * 0.297, 0.124, k % 3 ? ceramic : ochre)
      hull(a, r * 1.51, k * 0.158 + 0.065, 0.043, r * 0.256, 0.012, i % 4 ? strip : window)
      if (i % 4 === 0) hull(a, r * 1.56, k * 0.158, 0.053, 0.032, 0.169, iron)
    }
    for (const side of [-1, 1]) {
      hull(a, 0.187, 1.11 * side, 0.17, 0.048, 0.64, iron)
      hull(a, 0.246, 1.28 * side, 0.095, 0.064, 0.251, ash)
      hull(a, 0.286, 1.38 * side, 0.035, 0.087, 0.027, strip)
      if (i % 3 === 0) hull(a, 0.206, 1.54 * side, 0.024, 0.021, 0.57 + rand() * 0.41, ceramic)
    }
  }
  const geo = new T.BufferGeometry()
  for (const [name, data, n] of [
    ['position', positions, 3],
    ['paint', paint, 3],
    ['finish', surfaces, 4],
    ['section', pieces, 4],
    ['motion', drift, 2],
  ]) {
    geo.setAttribute(name, new T.Float32BufferAttribute(data, n))
  }
  geo.computeVertexNormals()
  return geo
}
