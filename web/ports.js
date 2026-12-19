// Local dimensions in metres. Every deck, service rail, cable and lit
// window is packed into the station's shared hull and emission batches.
const pi = Math.PI,
  tau = 2 * pi
const xyz = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r]
const steel = 0x919faf,
  alloy = 0x636e7d,
  ice = 0xdce4e1,
  panel = 0x344559,
  keel = 0x182335,
  shadow = 0x0d101c,
  amber = 0xffb763,
  ocean = 0x46ccf8,
  scarlet = 0xe43426,
  white = 0xfff3d4,
  fern = 0x95e8a7
export function spire(y, x, z, start, h, w, skin = steel, light = ocean) {
  const { metal: m, light: l, rand, lamp, choose } = y
  const lift = Math.sign(h),
    count = Math.ceil(Math.abs(h) / 43)
  const part = h / count
  m.tower(
    x,
    z,
    Math.min(start, start + h),
    Math.max(start, start + h),
    w * 0.77,
    w * 0.72,
    keel,
    true,
    12,
  )
  for (let i = 0; i < count; i++) {
    const a = start + i * part,
      b = a + part
    const r = w * (1 - (0.38 * i) / count) * (0.93 + 0.18 * rand())
    m.tower(
      x,
      z,
      Math.min(a, b),
      Math.max(a, b),
      r,
      r * 0.98,
      i % 4 === 2 ? skin : choose([alloy, keel, panel, steel]),
      i % 4 !== 2,
      12,
    )
    m.tower(x, z, a - 1, a + 1, r * 1.065, r * 1.065, ice, false, 12)
    if (i % 5 === 2) l.tower(x, z, a - 1.7, a + 1.7, r * 1.072, r * 1.072, light, false, 12)
    for (let j = 0; j < 4; j++) {
      const theta = pi / 4 + (j * pi) / 2
      m.box(
        x + Math.cos(theta) * r,
        (a + b) / 2,
        z + Math.sin(theta) * r,
        r * 0.17,
        Math.abs(part) * 0.86,
        r * 0.36,
        panel,
        theta,
      )
    }
  }
  const top = start + h
  for (let i = 0; i < 3; i++) {
    const height = 16 + rand() * w * 1.6
    const a = (i * tau) / 3,
      px = x + w * 0.28 * Math.cos(a),
      pz = z + w * 0.28 * Math.sin(a)
    m.box(px, top + (height / 2 - 1) * lift, pz, 2.3, height + 3, 2.3, ice)
    lamp([px, top + height * lift, pz], i ? light : scarlet, i ? 9 : 22, i ? 0 : 1)
  }
}
export function tram(y, r, level, size, count, trim, light) {
  const { metal: m, light: l, choose, rand, lamp } = y
  const step = tau / count
  m.arc(r - size * 0.86, r + size * 0.57, level, size * 0.44, 0, tau, panel, true, count * 3)
  m.arc(
    r - size * 0.7,
    r + size * 0.63,
    level - size * 0.21,
    size * 0.033,
    0,
    tau,
    alloy,
    false,
    count * 3,
  )
  m.arc(
    r - size * 0.44,
    r + size * 0.63,
    level + size * 0.21,
    size * 0.03,
    0,
    tau,
    steel,
    false,
    count * 3,
  )
  for (let i = 0; i < count; i++) {
    const a = i * step,
      b = a + step * 0.9
    m.arc(
      r - size * 0.68,
      r + size * 0.74,
      level,
      size * 0.31,
      a,
      b,
      choose([trim, alloy, keel, steel]),
      i % 4 !== 0,
      3,
    )
    m.arc(
      r + size * 0.7,
      r + size * 0.75,
      level + size * 0.032,
      size * 0.05,
      a,
      b,
      shadow,
      false,
      3,
    )
    l.arc(
      r + size * 0.74,
      r + size * 0.76,
      level + size * 0.032,
      1.3,
      a + 0.001,
      b - 0.001,
      i % 4 === 1 ? amber : light,
      false,
      3,
    )
    for (let k of [-1, 1]) {
      const high = level + k * size * 0.27
      m.arc(
        r - size * 0.48,
        r + size * 0.49,
        high,
        size * 0.12,
        a,
        b,
        choose([trim, trim, alloy]),
        false,
        3,
      )
      m.radial(a, r, level + k * size * 0.19, size * 1.58, size * 0.3, 7, steel)
      for (let j = 0; j < 6; j++) {
        m.radial(
          a + step * (0.11 + 0.125 * j),
          r + (rand() - 0.54) * size * 0.81,
          high + k * size * 0.078,
          size * (0.1 + rand() * 0.25),
          size * rand() * 0.15,
          size * 0.096,
          choose([keel, alloy, steel, panel, trim]),
        )
      }
    }
    if (i % 3 === 0) {
      lamp(xyz(a, r + size * 0.81, level), light, 22)
      l.radial(a, r + size * 0.77, level, 8, size * 0.26, 2, light)
    }
  }
  for (let i = 0; i < 7; i++)
    lamp(xyz((i / 7) * tau, r + size * 0.85, level), white, 23, -0.08 - i * 0.002)
}
export function hangar(y, a, r, h, span, trim, signal) {
  const { metal: m, light: l, rand, lamp } = y
  m.radial(a, r - span * 0.48, h, span, span * 0.48, span, trim, true)
  m.radial(a, r, h, span * 0.11, span * 0.42, span * 0.88, keel)
  m.radial(a, r + span * 0.051, h, 5, span * 0.32, span * 0.78, shadow)
  for (const dir of [-1, 1]) {
    m.radial(
      a,
      r - span * 0.26,
      h + dir * span * 0.24,
      span * 1.02,
      span * 0.04,
      span * 0.89,
      steel,
    )
    l.radial(a, r + span * 0.076, h + dir * span * 0.15, 4, 2.1, span * 0.71, signal)
    for (let i = 0; i < 9; i++) {
      const radius = r + span * (0.11 + i * 0.046)
      const width = span * 0.39
      const [x, level, z] = xyz(a, radius, h - span * 0.18)
      const p = [x - Math.sin(a) * width * dir, level, z + Math.cos(a) * width * dir]
      if (i < 5) m.box(...p, span * 0.06, 6, 6, panel, a)
      lamp(p, i === 8 ? white : signal, i === 8 ? 23 : 11)
    }
  }
  for (let j = 0; j < 9; j++) {
    const [x, level, z] = xyz(a, r - span * 0.33, h + span * 0.27)
    const d = span * (j - 4) * 0.087
    m.box(
      x - Math.sin(a) * d,
      level,
      z + Math.cos(a) * d,
      span * (0.32 + 0.54 * rand()),
      span * (0.09 + rand() * 0.17),
      span * 0.066,
      j % 2 ? keel : alloy,
      a,
    )
  }
}
export function district(b, type) {
  const build = [arbour, array][type - 3]
  if (build) build(b)
}

// Twin orbital greenhouses tilted far enough to see all the way through
// the open gardens. A shorter shadow ring carries the power train.
function arbour(b) {
  const { metal: m, light: l, lamp, rand, choose } = b
  const garden = 0x487362,
    glass = 0x9ebeb6
  tram(b, 749, 0, 126, 64, ice, fern)
  tram(b, 631, -106, 46, 48, garden, fern)
  m.arc(668, 724, -99, 9, 0, tau, steel, false, 128)
  m.arc(664, 675, -62, 89, 0, tau, panel, false, 128)
  for (let j = 0; j < 64; j++) {
    const a = (tau * j) / 64,
      d = tau / 64
    m.arc(651, 675, 0, 62, a, a + d * 0.94, glass, true, 3)
    l.arc(649, 651, 18, 4, a, a + d * 0.93, fern, false, 3)
    for (let k = 0; k < 8; k++) {
      const t = a + d * (0.032 + 0.12 * k)
      m.radial(t, 698, -66, 126, 64, 3, alloy)
      m.radial(t, 702, -81, 45, 48, 8, choose([0x295446, 0x6a7860, garden, 0x608685]))
      if (rand() > 0.93) lamp(xyz(t, 666, -94), fern, 24)
    }
    if (j % 4 === 0) {
      m.beam(xyz(a, 629, -101), xyz(a + d * 0.3, 746, 19), 9, ice)
      m.radial(a, 786, 0, 153, 86, 42, garden, true)
      m.radial(a, 806, -21, 134, 29, 28, steel)
      l.radial(a, 861, 0, 12, 48, 3, fern)
    }
  }
  spire(b, 0, 0, -394, 829, 122, glass, fern)
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8
    for (let k of [-1, 1]) {
      const dir = a + k * 0.026
      m.radial(dir, 413, -6, 584, 31, 17, steel)
      m.radial(dir, 420, 11, 525, 9, 12, panel)
      l.radial(dir, 432, 16, 491, 1, 3, fern)
      for (let n = 0; n < 4; n++)
        m.beam(xyz(a, 80, k * (195 + n * 31)), xyz(a + 0.014 * (n - 2), 443 + n * 28, 0), 2.7, ice)
    }
    for (let i = 0; i < 17; i++) {
      m.beam(
        xyz(a + (i % 2 ? -0.026 : 0.026), 153 + i * 31, -6),
        xyz(a + (i % 2 ? 0.026 : -0.026), 184 + i * 31, -6),
        3.66,
        alloy,
      )
    }
    m.radial(a, 212, 0, 95, 81, 77, panel, true)
    m.radial(a, 282, 6, 122, 49, 46, garden, true)
    if (j % 2 === 1) {
      hangar(b, a, 884, 0, 175, glass, fern)
      for (let k = 0; k < 21; k++) {
        const t = a + (rand() - 0.5) * 0.24,
          r = 706 + rand() * 77
        const height = 38 + Math.pow(rand(), 3) * 140
        m.radial(
          t,
          r,
          22 + height / 2,
          13 + rand() * 31,
          height,
          9 + rand() * 15,
          choose([ice, garden, panel, steel]),
          true,
        )
        lamp(xyz(t, r, height + 26), white, 8)
      }
    }
  }
  // Banks of sealed seed trays and elevated inspection galleries. The
  // greenhouse stays recognisable from the service side when backlit.
  for (let j = 0; j < 64; j++) {
    const a = (j * tau) / 64,
      d = tau / 64
    const color = [0x7bb769, 0xc79d61, 0x538967, 0x709e53, 0x54958d][(17 * j + (j % 3)) % 5]
    for (let k = 0; k < 4; k++) {
      const r = 669 + 21 * k
      m.arc(r, r + 19, -91, 22, a + 0.004, a + d - 0.004, color, false, 3)
      l.arc(
        r + 1,
        r + 14,
        -103,
        2,
        a + 0.008,
        a + d - 0.012,
        k % 2 === 0 ? 0x56844e : 0x977251,
        false,
        3,
      )
      for (let rail of [0, 0.5]) {
        m.radial(a + d * rail, r + 7, -101, 23, 16, 3, steel)
      }
    }
    if (j % 4 === 0) {
      const t = a + 0.018
      m.radial(t, 693, -112, 136, 22, 18, ice, true)
      m.radial(t, 776, -101, 63, 36, 42, steel, true)
      l.radial(t, 774, -120, 48, 4, 16, fern)
      lamp(xyz(t, 774, -121), fern, 13)
    }
  }
  for (let j = 0; j < 4; j++) {
    b.flood(...xyz(((j + 0.5) * pi) / 2, 670, -155), 527, 0xd7ffc4, 3.7)
  }
  b.flood(86, -216, 30, 464, 0xffc479, 3.1)
  b.flood(-33, 189, 56, 436, fern, 2.4)
  b.assembly.rotation.set(1.11, -0.62, 0.77, 'ZXY')
}
// Three collocated observatories, a hexagonal segmented collector, a
// long interferometer baseline and gold radiator vanes.
function array(b) {
  const { metal: m, light: l, lamp, rand, choose } = b
  const cobalt = 0x295584,
    brass = 0xb99054
  tram(b, 281, 76, 78, 32, ice, ocean)
  spire(b, 0, 0, -381, 797, 94, ice, ocean)
  for (let k = 0; k < 8; k++) {
    const a = (tau * k) / 8
    m.radial(a, 180, 69, 188, 26, 27, alloy, true)
    m.beam(xyz(a, 67, -130), xyz(a, 247, 77), 8, cobalt)
  }
  // Radiator wings with open gaps, diagonal bracing, busbars and end caps.
  for (let sign of [-1, 1]) {
    m.box(sign * 446, 0, 0, 822, 53, 98, alloy, 0, true)
    m.box(sign * 445, 29, 0, 812, 9, 86, steel)
    for (let d of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = sign * (292 + i * 67),
          span = 215 + 205 * Math.sin(i * 0.32 + 0.12)
        m.box(x, -8, d * span * 0.5, 7, 10, span + 88, ice)
        m.box(x + 32, -5, d * (span * 0.5 + 54), 59, 7, span, cobalt)
        for (let j = 0; j < 17; j++)
          m.box(
            x + 32,
            0.62,
            d * (54 + (span * (j + 0.5)) / 17),
            56,
            8,
            span / 17 - 2,
            choose([0x345887, 0x1b324e, 0x223052, 0x244f7d]),
          )
        m.box(x + 32, 6, d * (54 + span * 0.5), 2, 2, span, brass)
        for (let s = 0; s < 4; s++) m.box(x + 32, 5, d * (54 + (span * s) / 4), 61, 5, 3, steel)
        lamp([x, 0, d * (54 + span)], ocean, 22)
        m.beam([x, 77, 0], [x, 0, d * (span * 0.76)], 1.75, steel)
        m.box(x, 46, 0, 24, 65, 55, cobalt)
      }
    }
    for (let k = 0; k < 23; k++) {
      m.box(sign * (157 + 29 * k), 0, 0, 11, 76, 119, k % 3 ? panel : brass)
      l.box(sign * (159 + 29 * k), 28, 65, 6, 8, 3, white)
    }
    spire(b, sign * 806, 0, -181, 413, 63, panel, ocean)
    for (let i = 0; i < 3; i++) {
      m.tower(sign * 806, 0, 83 + 31 * i, 94 + 31 * i, 99, 106, ice, true, 24)
      m.tower(sign * 806, 0, 94 + 31 * i, 99 + 31 * i, 98, 97, cobalt, false, 24)
    }
    m.beam([0, 299, 0], [sign * 754, 48, 0], 4, steel)
    m.beam([0, -288, 0], [sign * 757, -31, 0], 5, steel)
    hangar(b, sign * pi * 0.5, 471, -84, 175, cobalt, ocean)
    m.box(0, -84, sign * 164, 113, 71, 293, panel, 0, true)
    m.box(0, -92, sign * 164, 146, 32, 316, brass)
  }
  // Faceted signal reflector and receiver mast mounted above the zenith.
  const height = (r) => 243 + 0.00067 * r * r
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12,
      d = tau / 12
    for (let j = 0; j < 8; j++) {
      const r = 90 + j * 32,
        r1 = r + 30
      const p = (angle, r) => xyz(angle, r, height(r))
      m.face(p(a, r), p(a + d - 0.007, r), p(a + d - 0.007, r1), p(a, r1), j % 2 ? ice : steel)
      m.face(p(a, r1), p(a + d - 0.007, r1), p(a + d - 0.007, r), p(a, r), j % 2 ? brass : panel)
      m.beam(p(a, r), p(a, r1), 3, panel)
    }
    m.beam(xyz(a, 81, 187), xyz(a, 343, height(343)), 6, alloy)
    m.arc(337, 351, height(344), 21, a, a + d - 0.015, cobalt, true, 7)
    lamp(xyz(a, 349, height(344) + 9), ocean, 28)
    if (i % 3 === 0) m.beam(xyz(a, 343, height(343)), [0, 575, 0], 3, steel)
  }
  spire(b, 0, 0, 302, 349, 31, cobalt, ocean)
  m.tower(0, 0, 545, 584, 58, 51, ice, true, 16)
  for (let i = 0; i < 23; i++) {
    const a = (i * tau) / 23
    spire(
      b,
      133 * Math.cos(a),
      133 * Math.sin(a),
      83,
      -(135 + rand() * 310),
      22,
      choose([steel, cobalt, panel]),
      ocean,
    )
  }
  b.assembly.rotation.set(0.41, -0.28, -0.12, 'ZXY')
}
