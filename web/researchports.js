import {
  drum,
  spire,
  tram,
  truss,
  hangar,
  signs,
  tau,
  pi,
  polar,
  aluminium,
  nickel,
  slate,
  bronze,
  brass,
  iron,
  sky,
  amber,
  ceramic,
  red,
  white,
  blue,
  aqua,
  navy,
  shadow,
} from './yardkit.js'
// The graduate observatory. Each of the armillary rings is built in
// a different orbital plane. The lecture decks form the lower crescent.
export function academy(y) {
  const { metal: m, light: l, lamp, part, choose, rand } = y
  const pivot = 204
  drum(y, 0, 0, -547, -217, 151, aluminium, amber, 8)
  drum(y, 0, 0, -284, -188, 324, ceramic, sky, 4)
  spire(y, 0, 0, -506, -312, 61, bronze, sky)
  for (let i = 0; i < 4; i++) {
    const r = 489 - i * 73
    const [a, b, c] = [
      [0.17, 0.2, -0.29],
      [1.493, 0.2, 0.11],
      [1.564, 1.94, 0.0],
      [0.97, -0.84, 0.324],
    ][i]
    part(0, pivot, 0, a, b, c, () => {
      m.arc(r - 13, r + 15, 0, 21, 0, tau, i % 2 ? brass : ceramic, false, 106)
      m.arc(r - 7, r + 1, 13, 7, 0, tau, iron, false, 106)
      l.arc(r + 15, r + 18, 1, 4, 0, tau, i % 2 ? amber : sky, false, 106)
      for (let j = 0; j < 48; j++) {
        const u = (j * tau) / 48
        const block = j % 6 === 0
        m.radial(u, r, 1, block ? 59 : 35, block ? 49 : 27, block ? 34 : 7, block ? bronze : iron)
        m.radial(u, r - 26, 1, block ? 35 : 12, block ? 14 : 5, 4, block ? aluminium : brass)
        if (block) {
          m.radial(u, r + 22, 1, 16, 41, 19, slate, true)
          l.radial(u, r + 35, 1, 5, 17, 9, sky)
          lamp(polar(u, r + 37, 1), i % 2 ? amber : sky, 42)
        }
      }
      if (i === 3)
        for (const a of [0, pi, 0.5 * pi, 1.5 * pi]) {
          m.radial(a, r * 0.62, 0, r * 0.65, 13, 24, brass)
          m.radial(a, r * 0.62, 0, r * 0.63, 18, 9, nickel)
        }
    })
  }
  part(0, pivot, 0, 0.97, -0.84, 0.324, () => {
    drum(y, 0, 0, -68, 66, 116, nickel, sky, 4)
    for (const s of signs) {
      for (let i = 0; i < 7; i++) {
        const r = 121 * Math.sqrt(1 - (i / 7) ** 2)
        const v = s * (73 + i * 13)
        m.tower(0, 0, v - 6, v + 6, r, r, choose([ceramic, bronze, aluminium]), false, 24)
      }
      spire(y, 0, 0, s * 161, 57 * s, 13, iron, amber)
    }
    l.arc(117, 123, 0, 7, 0, tau, white, false, 40)
  })
  for (let i = 0; i < 3; i++)
    part(0, 0, 0, 0, (i * tau) / 3, 0, () => {
      truss(y, [286, -237, 0], [778, -161, 0], 32, 55, bronze, sky, 14)
      const towers = [
        [611, -79, 67, 478],
        [711, 28, 44, 351],
        [744, -66, 29, 203],
        [552, 36, 38, 295],
      ]
      for (const [x, z, w, h] of towers) {
        spire(y, x, z, -136, h, w, ceramic, sky)
        spire(y, x, z, -174, -h * 0.58, w * 0.76, bronze, amber)
      }
      for (const s of signs) {
        m.beam([597, -63, s * 32], [456, pivot, s * 74], 23, iron)
        m.beam([597, -28, s * 32], [456, pivot + 62, s * 74], 7, aluminium)
        m.beam([599, 175, -78], [460, pivot + 87, s * 74], 9, bronze)
        m.beam([460, pivot, s * 74], [456, pivot + 92, s * 74], 8, iron)
        m.beam([613, -388, -79], [739, -181, s * 84], 9, bronze)
      }
      m.beam([458, pivot + 30, -93], [458, pivot + 30, 88], 14, nickel)
      hangar(y, 0, 858, -129, 159, ceramic, sky)
      const start = 0.18,
        end = (2 * pi) / 3 - 0.18
      m.arc(584, 804, -189, 69, start, end, iron, true)
      m.arc(568, 729, -219, 48, start + 0.09, end - 0.09, bronze)
      m.arc(756, 821, -139, 27, start, end, nickel, true)
      l.arc(806, 809, -182, 6, start, end, amber)
      l.arc(821, 824, -132, 9, start, end, sky)
      for (let k = 0; k < 25; k++) {
        const u = start + ((end - start) * (k + 0.5)) / 25
        const thick = k % 6 === 0
        const h = 15 + rand() * 47 + (thick ? 37 : 0)
        m.radial(u, 669, -151 + h / 2, 155, h, 43, choose([nickel, aluminium, bronze, iron]), true)
        m.radial(u, 669, -151 + h, 155, 6, 38, aluminium)
        m.radial(u, 781, -169, 113, 103, 10, iron)
        m.radial(u, 618, -212, 146, 41, 22, slate)
        if (thick) {
          m.radial(u, 801, -194, 80, 164, 21, ceramic, true)
          lamp(polar(u, 824, -97), sky, 22)
          const [x, , z] = polar(u, 624, 0)
          spire(y, x, z, -107, 86 + rand() * 125, 21, nickel, amber)
        }
      }
    })
  y.flood(0, 312, 0, 577, sky, 3)
  for (let i = 0; i < 3; i++) y.flood(...polar((i * tau) / 3 + 0.41, 475, 27), 461, amber, 2.18)
  y.flood(0, -361, 0, 420, blue, 2)
  y.assembly.rotation.set(0.258, -0.83, -0.081, 'ZXY')
}

// Photovoltaic laminates in a metal frame. Conduction traces,
// gaskets and orange hazard lights give scale to the wings.
function radiator(y, w, h, n, paint, glow) {
  const { metal: m, light: l, lamp } = y
  const d = w / n
  m.box(0, 0, 0, w, h, 8, shadow)
  for (const s of signs) {
    m.box(0, s * h * 0.5, 0, w + 12, 9, 18, nickel)
    m.box(w * 0.5 * s, 0, 0, 9, h + 7, 19, iron)
    for (const t of signs)
      lamp([s * w * 0.5, t * h * 0.5, 0], t > 0 ? glow : red, 21, t > 0 ? 0 : 1)
  }
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * d - w * 0.5
    m.box(x, 0, 0, d - 6, h - 13, 11, paint)
    m.box(x - d / 2, 0, 0, 3, h - 4, 15, bronze)
    for (let k = 0; k < 5; k++) {
      const yc = h * 0.183 * (k - 2)
      m.box(x, yc, 0, d - 7, h * 0.164, 12, (i + k) % 3 === 1 ? slate : paint)
      for (const b of signs) l.box(x, yc + 9 * b, 0, d - 10, 0.68, 12.5, glow)
    }
  }
  for (const a of signs)
    for (const b of signs) m.beam([0, 0, 7 * a], [b * w * 0.5, h * 0.5, 7 * a], 2, iron)
}
export function collector(y) {
  const { metal: m, light: l, lamp, part, choose } = y
  drum(y, 0, 0, -246, 267, 145, nickel, amber, 8)
  drum(y, 0, 0, -157, 86, 206, bronze, white, 5)
  spire(y, 0, 0, -245, -302, 54, ceramic, sky)
  spire(y, 0, 0, 237, 116, 71, iron, amber)
  for (let i = 0; i < 9; i++) {
    const r = 20 + i * 37,
      b = 286 + 1.46 * i * i
    m.arc(r, r + 39, b, 21, 0, tau, i % 2 ? ceramic : aluminium, false, 48)
    m.arc(r, r + 3, b + 12, 4, 0, tau, bronze, false, 48)
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    m.beam(polar(a, 186, 75), polar(a, 336, 369), 10, iron)
    m.beam(polar(a, 64, 295), polar(a, 344, 369), 5, bronze)
    lamp(polar(a, 344, 390), amber, 36)
    if (j % 3 === 0) m.beam(polar(a, 343, 392), [0, 597, 0], 5, nickel)
  }
  m.tower(0, 0, 581, 627, 37, 22, bronze)
  l.tower(0, 0, 573, 582, 35, 35, white)
  lamp([0, 568, 0], white, 164)
  l.arc(348, 354, 378, 8, 0, tau, amber, false, 64)
  for (const s of signs)
    part(0, 0, 0, 0, s < 0 ? pi : 0, 0, () => {
      truss(y, [182, 0, 0], [960, 0, 0], 34, 32, iron, sky, 18)
      l.box(565, 1, 41, 728, 4, 3, amber)
      for (const z of signs)
        for (let i = 0; i < 18; i++)
          lamp([237 + i * 41, 2, 43 * z], i % 3 === 0 ? white : sky, i % 3 === 0 ? 23 : 9, -0.103)
      for (let j = 0; j < 3; j++) {
        const x = 412 + 208 * j
        m.box(x, 0, 0, 72, 144, 103, nickel, 0, true)
        m.box(x, 0, 0, 52, 147, 106, bronze)
        m.box(x, 0, 0, 4, 151, 112, slate)
        for (const t of signs)
          part(x, t * 276, 0, t * 0.34 - 0.11, 0, 0, () => {
            radiator(y, 184, 389, 6, choose([0x253463, 0x1c3f68, 0x17446c]), 0x477ed7)
            for (let k = -1; k <= 1; k++) {
              const z = k * 13
              m.beam([k * 32, -205 * t, z], [k * 18, -270 * t, z], 6, iron)
              m.beam([k * 32, -205 * t, z], [k * 65, -186 * t, z], 4, bronze)
            }
            l.box(0, t * 197, 0, 166, 4, 11, amber)
            for (const s of signs) lamp([s * 76, t * 197, 5], amber, 35)
          })
      }
      for (const t of signs) {
        m.beam([210, 67, t * 101], [929, 0, t * 24], 4, bronze)
        m.beam([197, -89, t * 53], [918, 0, t * 24], 5, iron)
        m.box(248, -31, t * 123, 138, 98, 57, nickel, 0, true)
        l.box(246, -31, t * 153, 125, 6, 2, amber)
      }
      spire(y, 266, -14, -81, -197, 38, ceramic, sky)
      hangar(y, pi / 2, 353, -146, 154, ceramic, amber)
      spire(y, 952, 0, 0, 161, 18, bronze, amber)
    })
  y.flood(0, 479, 0, 569, amber, 2.4)
  for (const s of signs) {
    y.flood(365 * s, 131, 135, 484, blue, 1.8)
    y.flood(571 * s, -87, -134, 470, sky, 1.24)
  }
  y.flood(0, -171, 286, 361, amber, 1.57)
  y.assembly.rotation.set(0.38, 0.061, -0.281, 'ZXY')
}

// Insulated storage containers and the manifolds below the cargo floor.
function dewar(y, x, z, r, h, coat) {
  const { metal: m, light: l, part, choose, lamp } = y
  part(x, 0, z, 0, 0, 0, () => {
    m.tower(0, 0, -h, h, r, r, coat, false, 26)
    for (const s of signs) {
      const h0 = s * h
      for (let i = 0; i < 7; i++) {
        const a = (i * pi) / 14,
          b = ((i + 1) * pi) / 14
        const r0 = r * Math.cos(a),
          r1 = r * Math.cos(b)
        const b0 = h0 + s * r * 0.79 * Math.sin(a),
          b1 = h0 + s * r * 0.79 * Math.sin(b)
        m.tower(
          0,
          0,
          Math.min(b0, b1),
          Math.max(b0, b1),
          s > 0 ? r0 : r1,
          s > 0 ? r1 : r0,
          i === 3 ? nickel : coat,
          false,
          26,
        )
      }
      for (let i = 0; i < 4; i++) {
        const b = h0 - i * 24 * s
        m.arc(
          r * 0.924,
          r + 9 + (i % 2) * 6,
          b,
          i === 1 ? 18 : 8,
          0,
          tau,
          i % 2 ? iron : nickel,
          false,
          26,
        )
        if (i === 1) l.arc(r + 13, r + 18, b, 5, 0, tau, aqua, false, 26)
      }
      const b = h0 + s * r * 0.8
      m.tower(0, 0, b - 18, b + 19, r * 0.42, r * 0.42, slate, true, 16)
      m.tower(0, 0, b + s * 22 - 8, b + s * 22 + 8, r * 0.29, r * 0.29, bronze)
      lamp([0, b + s * 32, 0], aqua, 37)
    }
    for (let i = 0; i < 14; i++) {
      const a = (i * tau) / 14 + 0.31
      m.radial(a, r - 1, -0.09 * h, 6, h * 1.6, 9, nickel)
      m.radial(a, r + 5, -8, 7, h * 1.34, 5, iron)
      if (i % 2 === 0) {
        m.radial(a, r + 8, 32, 7, 105, 24, slate)
        for (let j = 0; j < 6; j++)
          l.radial(a, r + 13, 10 + j * 13, 3, 5, 10, choose([blue, sky, aqua]))
      }
    }
    m.arc(r * 0.8, r + 25, -67, 57, 0, tau, iron, true, 24)
    m.arc(r * 0.91, r + 24, -32, 17, 0, tau, bronze, false, 24)
    l.arc(r + 25, r + 28, -74, 6, 0, tau, sky, false, 24)
  })
}
export function freezer(y) {
  const { metal: m, light: l, part, lamp, rand } = y
  drum(y, 0, 0, -322, 319, 167, nickel, aqua, 11)
  spire(y, 0, 0, 303, 365, 69, aluminium, aqua)
  spire(y, 0, 0, -307, -227, 54, iron, sky)
  tram(y, 496, -47, 78, 24, nickel, aqua)
  for (let j = 0; j < 6; j++)
    part(0, 0, 0, 0, (j * tau) / 6, 0, () => {
      truss(y, [164, -58, 0], [772, -58, 0], 51, 64, iron, sky, 9)
      for (const s of signs) {
        const z = s * 92
        m.beam([109, 241, z], [533, 108, z], 16, iron)
        m.beam([116, -251, z], [421, -117, z], 16, bronze)
        m.beam([168, 304, z], [542, 117, z], 6, nickel)
        m.beam([133, -392, z], [477, -127, z], 5, nickel)
      }
      dewar(y, 654, 0, 146, j % 2 === 0 ? 267 : 336, j % 2 === 0 ? 0x94c1cc : ceramic)
      dewar(y, 338, 0, 101, 196, 0x9fb9bf)
      const ground = j % 2 === 0 ? 267 : 336
      for (const s of signs) {
        const top = s * (ground + 112)
        m.beam([648, top, 0], [442, top, 0], 11, iron)
        m.beam([442, top, 0], [442, s * 125, 0], 12, bronze)
        m.beam([441, top - 21 * s, 0], [154, 173 * s, 0], 12, iron)
        l.beam([648, top + 12 * s, 0], [442, top + 12 * s, 0], 2, aqua)
      }
      m.box(538, 3, 231, 292, 76, 72, iron, 0, true)
      m.box(498, -51, 231, 239, 98, 87, nickel, 0, true)
      if (j % 2 === 0) {
        part(0, 0, 0, 0, -pi / 6, 0, () => {
          hangar(y, 0, 779, -32, 139, aluminium, aqua)
          m.box(570, -33, 0, 316, 58, 131, slate, 0, true)
          m.box(571, 4, 0, 314, 19, 83, nickel)
          spire(y, 583, 0, 13, 172, 35, bronze, aqua)
        })
      } else {
        part(0, 0, 0, 0, -pi / 6, 0, () => {
          for (let k = 0; k < 12; k++) {
            const x = 518 + k * 28
            const h = 112 + rand() * 121
            m.box(x, 0, 0, 14, h, 107, navy)
            m.box(x, h / 2, 0, 17, 8, 113, nickel)
            l.box(x, -h / 2, 0, 16, 4, 110, aqua)
          }
          m.box(639, 0, 0, 447, 47, 45, iron)
          lamp([859, 0, 0], red, 42, 1)
        })
      }
    })
  for (let i = 0; i < 6; i++)
    y.flood(
      ...polar(((i + 0.5) * tau) / 6, 628, i % 2 === 1 ? 53 : 238),
      618,
      i % 2 === 0 ? aqua : sky,
      1.83,
    )
  y.assembly.rotation.set(0.385, -0.271, 0.161, 'ZXY')
}
