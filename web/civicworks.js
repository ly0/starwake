// The urban drawing uses east, north, height, in units of 1/1000 radius.
// A land parcel is the top face of a real deck. Towers, lifts and masts
// start at that height even on the underslung side of an installation.
import { facades } from './facades.js'
import { loft, iron, plate, white, warning } from './yardloft.js'

export const enamelDistrict = {
  pale: 0xf2ede1,
  frame: 0xb6ae9f,
  dark: 0x343c4b,
  seam: 0x161d29,
  roof: 0x9b7c53,
  gilt: 0xd3a358,
  glass: 0x1d3343,
  warm: 0xffcb89,
  cold: 0x84cef0,
}

// Turn the complete city block towards the entrance. The yard then adds
// the mooring, its arrestor and the lights in the longitudinal bay frame.
export function faceQuay({ metal, light, points, loading }) {
  const turn = ([x, y, z]) => [x, z, -y]
  for (const row of [metal.pos, light.pos, points]) {
    for (let i = 0; i < row.length; i += 3) {
      const y = row[i + 1]
      row[i + 1] = row[i + 2]
      row[i + 2] = -y
    }
  }
  metal.orient(turn)
  for (let i = 0; i < loading.length && loading[i].w; i += 2) {
    const v = loading[i]
    v.set(v.x, v.z, -v.y, v.w)
  }
}

export function city(yard, palette = enamelDistrict, seed = 313) {
  const { metal, light, lamp } = yard
  const { course, strip, fascia } = facades(yard)
  const { rail, strut, beacons, seam, spire, barrel, flood } = loft(yard)
  const { pale, frame, dark, seam: night, roof, gilt, glass, warm, cold } = palette
  let state = seed
  function chance() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  function signal(x, y, z, h, r = 1.4) {
    const tip = [x, y, z + h]
    metal.beam([x, y, z], tip, r, dark)
    metal.beam([x, y, z], [x, y, z + h * 0.397], r * 1.96, frame)
    lamp(tip, warning, Math.min(17, 6 + r), 0.72)
  }
  // A stack of populated floors, an inset mechanical floor and a crown.
  // Only the long walls carry the glass, while the two service cores run
  // from the foundation all the way to the antenna field.
  function highrise(x, y, base, h, a, b, style = 0, turn = 0) {
    const c = Math.cos(turn),
      s = Math.sin(turn)
    const at = (t, u, v) => [x + c * u - s * v, y + c * v + s * u, base + t]
    const w = Math.abs(h)
    const dir = Math.sign(h)
    const sides = (t, u, v) => at(t, u, v * dir)
    const held = style % 3 === 1
    const shoulder = held ? 0.377 : 0.639
    const end = style % 2 ? 0.68 : 0.853
    const rake = ((style % 3) - 1) * a * 0.157
    const wall = (j, k) =>
      k === 3 || k === 7 ? gilt : k % 2 ? frame : k === 2 ? pale : j === 2 ? night : glass
    const rows = course(
      sides,
      [
        [0, 0, 0, a, b, 0.224],
        [h * 0.11, 0, 0, a, b, 0.282],
        [h * shoulder, 0, 0, a * 0.872, b * 0.963, 0.335],
        [h * (shoulder + 0.032), rake, 0, a * 0.824, b * 0.802, 0.341],
        [h * 0.913, rake, 0, a * end, b * 0.766, 0.373],
        [h * 0.961, rake, 0, a * (end - 0.061), b * 0.763, 0.373],
        [h, rake + a * 0.061, 0, a * (end - 0.193), b * 0.461, 0.356],
      ],
      wall,
      (j, k) => (j === 1 || j === 3 ? k === 0 || k === 4 || k === 6 : j === 4),
    )
    for (const side of [0, 4, 6]) {
      for (const i of [1, 3]) {
        const p = rows[i][side]
        strip(p, 0.173, 0.08, 0.013, 0.84, side === 6 || held ? cold : warm, 0.351)
        if (a > 24) strip(p, 0.796, 0.01, 0.009, 0.978, white, 0.519)
      }
      const head = rows[4][side]
      const count = Math.max(3, Math.round(a * 0.191))
      for (let i = 0; i < count; i++)
        strip(head, (i + 0.113) / count, 0.41, 0.691 / count, 0.119, i % 4 ? warm : white, 0.415)
    }
    for (const sign of [-1, 1]) {
      const side = held ? -1 : 1
      const r = sign * a * (held ? 0.841 : 0.746)
      const outside = side * b * 0.641
      const u = sides(0, r, outside)
      const v = sides(h * (0.827 + 0.087 * sign), r * 0.871 + rake, outside * 0.895)
      strut(u, v, a * 0.144, style % 2 ? frame : roof)
      strut(sides(0.236 * h, r * 1.049, outside), v, a * 0.065, gilt)
      const strength = style === 0 ? 0.101 : style === 1 ? 0.188 : style === 2 ? 0.066 : 0.041
      if (sign > 0 || style === 2)
        signal(
          ...at(0.96 * h, rake + a * sign * 0.199, 0),
          h * strength * (sign < 0 ? 0.82 : 1),
          Math.min(1.68, a * 0.035),
        )
      if (style === 2 || style === 1) {
        const k = 0.657 * sign
        course(
          sides,
          [
            [0.47 * h, rake * 0.58 + a * k, 0.713 * b, a * 0.179, b * 0.197, 0.264],
            [0.848 * h, rake + a * k, 0.682 * b, a * 0.146, b * 0.165, 0.313],
            [
              h * (style === 1 ? 1.021 : 0.946),
              rake + 0.91 * a * k,
              0.501 * b,
              a * 0.116,
              b * 0.171,
              0.262,
            ],
            [
              h * (style === 1 ? 1.087 : 0.98),
              rake + 0.83 * a * k,
              0.463 * b,
              a * 0.038,
              b * 0.036,
              0.27,
            ],
          ],
          (i, j) => (j === 0 ? dark : j % 2 ? gilt : pale),
          (i, j) => j === 0 || j === 6,
        )
      }
    }
    if (w > 183) {
      for (let band = 0; band < 3; band++) {
        const f = 0.181 + band * 0.241
        course(
          sides,
          [
            [h * f, rake * f, 0, a * (1.079 - 0.203 * f), b * (1.08 - 0.207 * f), 0.339],
            [h * (f + 0.008), rake * f, 0, a * (1.031 - 0.203 * f), b * (1.079 - 0.207 * f), 0.338],
          ],
          band === 1 ? gilt : dark,
        )
      }
    }
  }
  // A graded mass of service buildings. Centres and edge heights vary
  // per parcel. Narrow fire breaks run the length of the block.
  function streets(x, y, z, width, depth, height, n, m, angle = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const place = (h, a, b) => [x + a * c - b * s, y + a * s + b * c, z + h]
    const d = Math.sign(height)
    const widthX = width / n,
      widthY = depth / m
    course(
      (h, a, b) => place(h, a, b * d),
      [
        [0, 0, 0, width * 0.523, depth * 0.54, 0.037],
        [d * 6, 0, 0, width * 0.501, depth * 0.51, 0.053],
      ],
      dark,
      () => true,
    )
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const u = (i + 0.5 - n * 0.5) * widthX,
          v = (j + 0.5 - m * 0.5) * widthY
        const a = widthX * (0.211 + 0.252 * chance()),
          b = widthY * (0.244 + 0.198 * chance())
        const high =
          height * (0.116 + 0.843 * chance() ** 2) * (1 - 0.571 * Math.abs(((i + 0.5) * 2) / n - 1))
        const hue = chance(),
          tone = hue < 0.25 ? plate : hue < 0.64 ? dark : hue < 0.857 ? frame : pale
        const step = (h, q, r) => place(h, u + q, v + r * d)
        const roof = d * 5 + high,
          tilt = 0.48 + 0.382 * chance()
        const upper = course(
          step,
          [
            [d * 5, 0, 0, a, b, 0.149],
            [d * 5 + high * 0.781, 0, 0, a * 0.893, b * 0.937, 0.25],
            [roof, a * 0.073, 0, a * tilt, b * 0.748, 0.237],
          ],
          (layer, k) => (k % 2 ? tone : layer ? tone : k === 0 || k === 4 ? glass : iron),
          (r, k) => !r && !(k % 2),
        )
        if (hue < 0.27) signal(...step(roof, 0, 0), high * 0.426, 0.613)
        if (hue > 0.17) {
          const tint = i % 4 === 0 ? cold : warm
          for (const f of [0, 4]) strip(upper[0][f], 0.113, 0.798, 0.761, 0.048, tint, 0.182)
        }
        if (Math.abs(high) > 48 && hue < 0.64)
          strut(
            step(roof - 0.08 * high, 0, 0),
            step(roof + 0.162 * high, 0, 0),
            Math.min(a, b) * 0.291,
            dark,
          )
      }
  }
  // Fitted to the wall, measured in the local street frame. The sign and
  // its illuminated braces share the two existing station draw batches.
  function sign(x, y, z, w, h, style, turn = 0) {
    const c = Math.cos(turn),
      s = Math.sin(turn)
    const at = (u, v, t) => [x + c * u + s * t, y + s * u - c * t, z + v]
    const box = (a, b, d, e, t) => [at(a, b, t), at(d, b, t), at(d, e, t), at(a, e, t)]
    const r = w * 0.5,
      b = h * 0.5
    const pane = box(-r, -b, r, b, 0.91)
    const shell = box(-r - 2, -b - 2, r + 2, b + 2, 0)
    const back = box(-r - 2, -b - 2, r + 2, b + 2, -4)
    metal.face(...shell, dark)
    metal.face(...back.slice().reverse(), iron)
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      metal.face(shell[j], back[j], back[k], shell[k], j % 2 ? gilt : plate)
    }
    light.board(...pane, 0, 1, style)
    for (const i of [-1, 1]) {
      metal.beam(at(r * i, b * 0.94, -2), at(r * i, b * 0.94, -15), 1.7, iron)
      metal.beam(at(r * i, -b * 0.94, -2), at(r * i, -b * 0.94, -15), 1.7, iron)
      lamp(at(r * i, -b, 0.86), i < 0 ? warm : cold, 14)
    }
  }
  return {
    course,
    strip,
    fascia,
    strut,
    beacons,
    rail,
    barrel,
    seam,
    spire,
    flood,
    signal,
    streets,
    highrise,
    sign,
  }
}
