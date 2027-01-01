import * as T from 'three'

// Mechanical work around the watch stations. Use the same metre-scale
// assembly for Cycles and the game. All the rolled sections share one
// instanced cylinder, irrespective of length, coating and diameter.
export function galleryTools(shape, line, lamp, tubes, wells, ledge, width, command, roof) {
  const axis = new T.Vector3(0, 1, 0),
    a = new T.Vector3(),
    b = new T.Vector3(),
    scale = new T.Vector3()
  const rotation = new T.Quaternion()
  const seal = 0x10171e,
    iron = 0x27313b,
    slate = 0x415467,
    zinc = 0x8696a2
  const trim = 0xb3905b,
    enamel = 0xb05c35,
    steel = 0x687885,
    white = 0xd7f1ff,
    gold = 0xffb058
  const sides = [-1, 1]
  function tube(p, r, gauge, paint, mode = 0) {
    a.fromArray(p)
    b.fromArray(r).sub(a)
    const length = b.length()
    a.addScaledVector(b, 0.5)
    rotation.setFromUnitVectors(axis, b.normalize())
    const placement = new T.Matrix4().compose(a, rotation, scale.set(gauge, length, gauge))
    tubes.push({ placement, paint, mode })
  }
  const collar = (x, y, z, d, h, paint, lit) => tube([x, y - h * 0.5, z], [x, y + h * 0.5, z], d, paint, lit)
  function rail(x1, y1, z1, x2, y2, z2, h = 1) {
    const length = Math.hypot(x2 - x1, z2 - z1)
    const count = Math.max(1, Math.ceil(length / 1.49))
    const close = Math.min(Math.hypot(x1, z1), Math.hypot(x2, z2)) < 12
    const mid = (y1 + y2) / 2
    const low = mid < 0
    const base = (k, rise) => [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k + rise * h, z1 + (z2 - z1) * k]
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const [x, y, z] = base(t, 0)
      if (close) {
        shape(x, y + 0.029, z, 0.178, 0.061, 0.182, iron)
        shape(x, y + 0.073, z, 0.132, 0.035, 0.123, steel)
        for (const s of sides) collar(x + s * 0.062, y + 0.068, z + s * 0.066, 0.027, 0.021, trim)
        collar(x, y + 0.18, z, 0.094, 0.219, iron)
        collar(x, y + 0.294, z, 0.084, 0.037, trim)
        collar(x, y + h * 0.51, z, 0.084, 0.086, seal)
        collar(x, y + h * 0.514, z, 0.086, 0.016, zinc)
        collar(x, y + h - 0.076, z, 0.082, 0.105, iron)
        collar(x, y + h - 0.061, z, 0.086, 0.027, trim)
        if (low && i % 2 === 0) collar(x, y + h - 0.109, z, 0.086, 0.008, gold, 2)
      }
      collar(x, y + 0.504 * h, z, 0.054, h, slate)
      tube(base(t - 0.048 / length, 1), base(t + 0.048 / length, 1), 0.083, iron)
      if (close) {
        for (const s of sides) {
          const sealAt = (d) => base(t + (d * s) / length, 1)
          tube(sealAt(0.04), sealAt(0.054), 0.081, zinc)
          tube(sealAt(0.054), sealAt(0.059), 0.076, trim)
          if ((s < 0 && i === 0) || (s > 0 && i === count)) {
            tube(sealAt(0.057), sealAt(0.062), 0.059, seal)
            tube(sealAt(0.062), sealAt(0.065), 0.038, steel)
            tube(sealAt(0.065), sealAt(0.067), 0.021, seal)
          }
        }
      }
      if (!close || i === count) continue
      const end = (i + 1) / count
      const cut = 0.138 / length
      for (const k of [t + cut, end - cut]) {
        tube(base(k - 0.015 / length, 1), base(k + 0.015 / length, 1), 0.068, trim)
        tube(base(k - 0.009 / length, 1), base(k + 0.009 / length, 1), 0.07, seal)
      }
      if (low) {
        line(base(t + cut, 0.102), base(end - cut, 0.102), 0.167, 0.052, slate)
        line(base(t + cut, 0.157), base(end - cut, 0.157), 0.026, 0.059, seal)
        const m = (t + end) / 2
        line(base(m - cut, 0.157), base(m + cut, 0.157), 0.013, 0.064, i % 3 === 1 ? white : gold)
        for (let j = 0; j < 4; j++) {
          const u = t + cut + (0.061 * j) / length
          line(base(u, 0.109), base(u + 0.018 / length, 0.046), 0.026, 0.061, j % 2 === 0 ? trim : seal)
        }
      }
    }
    tube(base(0, 1), base(1, 1), 0.061, zinc)
    tube(base(0, 0.514), base(1, 0.514), 0.033, steel)
    if (close) tube(base(0, 0.331), base(1, 0.331), 0.013, seal)
    if (!close || !low) line(base(0, 0.119), base(1, 0.119), 0.132, 0.059, slate)
  }

  function steps(s, y, d, run, index) {
    const x = s * 2.544
    shape(x, y - 0.13, -d, 1.85, 0.26, run + 0.055, slate, undefined, 1)
    shape(x, y + 0.003, -d, 1.594, 0.014, run * 0.73, iron, undefined, 1)
    for (const k of sides) {
      shape(x + s * k * 0.81, y + 0.008, -d, 0.075, 0.019, run * 0.897, seal)
      shape(x + s * k * 0.81, y + 0.019, -d, 0.043, 0.006, run * 0.675, trim)
    }
    shape(x, y - 0.004, -d + 0.5 * run, 1.792, 0.031, 0.038, zinc)
    shape(x, y - 0.061, -d + 0.5 * run + 0.033, 1.394, 0.061, 0.026, seal)
    const light = index % 3 === 0
    if (light) lamp(x, y - 0.058, -d + 0.5 * run + 0.052, 0.81, 0.018, gold, 0.16)
    for (const k of [-0.29, 0, 0.29]) shape(x, y + 0.009, -d + k * run, 1.58, 0.011, 0.009, steel)
  }

  // Louvered pools under the side galleries. The luminous aperture,
  // the cone of dust and the area light share one mounting position.
  function workLights(s) {
    for (const [i, d] of (command ? [1.28, 1.83, 2.42] : [1.14, 2.01]).entries()) {
      const distance = d * width
      const y = command ? ledge(Math.ceil(d) * width) - 0.731 : roof(distance) - 0.85
      const x = s * (command ? 1.051 + distance * 0.587 : 1.66 + distance * 0.562)
      const z = -distance
      const warm = i === 0
      const tint = warm ? 0xffcb8d : 0xc5e7ff
      const radius = warm ? 1.68 : 2.21
      const floor = command ? -2.43 : -2.805
      const reach = y - floor
      wells.push({ x, y, z, tint, radius, reach, warm })
      for (const k of sides) {
        const u = x + k * 0.324
        tube([u, y + 0.074, z], [u, y + (command ? 0.588 : 1.019), z], 0.036, iron)
        collar(u, y + 0.149, z, 0.07, 0.116, trim)
        shape(u, y + 0.18, z, 0.086, 0.062, 0.234, iron)
      }
      shape(x, y + 0.092, z, 0.926, 0.107, 0.367, slate)
      shape(x, y + 0.034, z, 0.851, 0.071, 0.318, seal)
      shape(x, y, z, 0.731, 0.018, 0.187, white)
      lamp(x, y + 0.004, z + 0.126, 0.721, 0.028, tint, 0.53)
      for (const k of [-3, -2, -1, 0, 1, 2, 3]) shape(x + k * 0.117, y - 0.005, z, 0.018, 0.054, 0.252, iron)
    }
  }
  // Supply, return and signal lines on separate saddles. Routing is
  // outside the viewport and follows the angle of the actual gallery.
  function trunk(s, from, to, y) {
    for (let j = 0; j < 3; j++) {
      const x = s * (from - 0.107 * j)
      const b = s * (to - 0.107 * j)
      const h = y - 0.027 * (j % 2)
      tube([x, h, 0.03], [b, h, -3.781], 0.067, j === 0 ? enamel : j === 1 ? zinc : iron)
      for (const k of [0.177, 0.431, 0.783, 0.956]) {
        const at = (t) => [x + (b - x) * t, h, 0.03 - 3.811 * t]
        tube(at(k - 0.018), at(k + 0.018), 0.094, iron)
        tube(at(k - 0.009), at(k + 0.009), 0.097, trim)
      }
    }
  }

  function pedestal(radius, table, floor) {
    collar(0, floor - 0.488, -table, radius * 1.811, 0.849, iron)
    collar(0, floor - 0.596, -table, radius * 1.927, 0.156, seal)
    collar(0, floor - 0.609, -table, radius * 1.942, 0.027, trim)
    const n = 32
    for (let j = 0; j < n; j++) {
      const t = (j * Math.PI * 2) / n
      const r = radius + 0.048
      const at = (h, delta = 0, angle = 0) => [
        Math.sin(t + angle) * (r + delta),
        floor + h,
        Math.cos(t + angle) * (r + delta) - table,
      ]
      const tip = Math.PI / n
      for (const h of [-0.563, -0.492, -0.039]) {
        tube(at(h, 0.118, -tip), at(h, 0.118, tip), 0.034, h < -0.5 ? zinc : trim)
      }
      tube(at(-0.639, 0.111), at(-0.102, 0.111), 0.081, seal)
      for (const s of sides) {
        tube(at(-0.217, 0.136, s * 0.027), at(-0.462, 0.136, s * 0.027), 0.023, steel)
        tube(at(-0.352, 0.144, s * 0.027), at(-0.382, 0.144, s * 0.027), 0.03, trim)
      }
      if (j % 4 === 0) {
        const [x, y, z] = at(-0.283, 0.172)
        collar(x, y, z, 0.131, 0.197, iron)
        collar(x, y + 0.011, z, 0.14, 0.063, white, 2)
      }
    }
  }
  return { rail, steps, workLights, trunk, pedestal }
}
