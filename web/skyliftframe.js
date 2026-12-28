// The orbital winch. Dimensions in metres. +X points along the passage,
// local Y away from the planet. The static triangles go to both WebGL
// and the server BVH shipped by tools/ship/sortiecolliders.mjs --lift.
export const liftRadius = 16384
export const fairway = 4750
export const hawser = 63
export const railway = 527
const tau = Math.PI * 2
const { sin, cos } = Math
const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1]
const add = (a, b, w = 1) => [a[0] + b[0] * w, a[1] + b[1] * w, a[2] + b[2] * w]
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => mul(a, 1 / Math.hypot(...a))
const fore = (a) => [0, cos(a), sin(a)]
const radial = (a) => [cos(a), 0, -sin(a)]
const via = (x, h = 0, r = 0) => add([x, fairway, 0], fore(h), r)
const seat = (h, a = 0, r = 0) => add([0, h, 0], radial(a), r)
const signs = [-1, 1]
const pitch = 0x171e25,
  coal = 0x27313b,
  dark = 0x36414c,
  steel = 0x596571,
  stone = 0x808c95,
  iron = 0x494b4e
const china = 0xb4b7b3,
  bone = 0xceccc1,
  oxide = 0x96533c,
  ochre = 0xc26a34,
  brass = 0xba9062
const cyan = 0x8ee3ff,
  vein = 0xff9041,
  white = 0xfbf3db,
  red = 0xff4324

export function headhouseFrame() {
  const points = [],
    colors = [],
    finish = [],
    plateMetres = [],
    lights = [],
    panels = [],
    blocks = []
  let salt = 2838
  function colour(tint, mode) {
    let k = ((salt = Math.imul(salt, 1664525) + 1013904223) >>> 0) / 4294967296
    return [tint >>> 16, (tint >>> 8) & 255, tint & 255, mode, k]
  }
  function triangle(a, b, c, paint) {
    for (const v of [a, b, c]) {
      points.push(v[0] / liftRadius, v[1] / liftRadius, v[2] / liftRadius)
      colors.push(paint[0], paint[1], paint[2])
      finish.push(paint[3], paint[4])
    }
  }
  // Unwrap the actual plate in metres. The two triangles meet on the
  // same diagonal, including chamfer faces. Carry a single coordinate
  // around a drum or an entire bearing, never reset it at each rib.
  function run(start, end, width, length) {
    const x = length * 0.5,
      y = width * 0.5,
      a = start - x,
      b = end - x
    plateMetres.push(a, -y, x, y, b, -y, x, y, b, y, x, y, a, -y, x, y, b, y, x, y, a, y, x, y)
  }
  function caps(loop, j, k, x, y, dx = 0, dy = 0) {
    for (const i of [0, j, k, 0, k, j]) plateMetres.push(loop[i][0] - dx, loop[i][1] - dy, x, y)
  }
  function quad(a, b, c, d, tint) {
    triangle(a, b, c, tint)
    triangle(a, c, d, tint)
  }
  function part(name) {
    blocks.push([name, points.length / 9])
  }
  function light(pt, tint = red, r = 13) {
    lights.push(...pt, tint, r)
  }
  // Sweep a convex frame plate with clipped corners. Width and height
  // run along U,V. The cap plane is perpendicular to U cross V.
  function box(origin, u, v, w, h, d, tint, cut = 0, mode = 0) {
    const n = cross(u, v),
      col = colour(tint, mode)
    const a = w * 0.5,
      b = h * 0.5,
      m = Math.min(cut, a * 0.78, b * 0.78)
    const loop =
      m > 0
        ? [
            [-a + m, -b],
            [a - m, -b],
            [a, -b + m],
            [a, b - m],
            [a - m, b],
            [-a + m, b],
            [-a, b - m],
            [-a, -b + m],
          ]
        : [
            [-a, -b],
            [a, -b],
            [a, b],
            [-a, b],
          ]
    const slice = (s) => loop.map(([x, y]) => add(add(add(origin, u, x), v, y), n, s * d * 0.5))
    const low = slice(-1),
      high = slice(1)
    for (let i = 0; i < loop.length; i++) {
      const j = (i + 1) % loop.length
      quad(low[i], low[j], high[j], high[i], col)
      const side = Math.hypot(loop[i][0] - loop[j][0], loop[i][1] - loop[j][1])
      run(0, side, d, side)
      if (i > 0 && j !== 0) {
        triangle(low[0], low[j], low[i], col)
        triangle(high[0], high[i], high[j], col)
        caps(loop, j, i, a, b)
      }
    }
  }
  function rail(a, b, width, tint, thick = width, mode = 0) {
    const delta = add(b, a, -1),
      u = unit(delta),
      v = unit(cross(Math.abs(u[1]) > 0.97 ? Z : Y, u))
    box(mul(add(a, b), 0.5), u, v, Math.hypot(...delta), width, thick, tint, 0, mode)
  }
  // Closed annular and arc sections. Each end has a machined chamfer.
  // Profile winds CCW in the radius / axial distance plane.
  function lathe(point, profile, steps, shade, start = 0, length = tau, mode = 0, lining) {
    const full = length >= tau - 1e-6
    const n = profile.length,
      col = colour(shade, mode)
    const row = (a) => profile.map(([r, h]) => point(h, a, r))
    const strips = profile.map(([r, h], j) => {
      const [s, y] = profile[(j + 1) % n]
      const width = Math.hypot(s - r, y - h)
      const ratio = Math.abs(s - r) / width
      const pitch = (r + s) * sin((0.5 * length) / steps)
      if (Math.abs(s - r) < 0.047 * Math.max(s, r)) return { pitch, width }
      // The broad, nearly flat ends around the cable are annular, not
      // rectangular. Develop the cone so both radii have their own run.
      const inside = r / ratio,
        outside = s / ratio
      const project = (angle) => {
        const a = angle * ratio,
          c = cos(a),
          v = sin(a)
        return [inside * c, inside * v, outside * c, outside * v]
      }
      return { radius: Math.max(inside, outside), project }
    })
    const first = row(start)
    let prior = first
    for (let i = 1; i <= steps; i++) {
      const next = full && i === steps ? first : row(start + (length * i) / steps)
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n
        // Store the exact inner chord before emitting the two triangles.
        // The pressure shell is shared with the collision and lighting
        // bakers. A loaded room can replace just its inspection cover.
        if (lining && k === 0) {
          const [radius, left] = profile[0]
          const delta = length / steps
          panels.push({
            lining,
            first: points.length / 3,
            angle: start + (i - 0.5) * delta,
            radius: radius * cos(delta / 2),
            width: 2 * radius * sin(delta / 2),
            x: (left + profile[j][1]) / 2,
            length: profile[j][1] - left,
          })
        }
        quad(prior[j], next[j], next[k], prior[k], col)
        const { pitch, width, project, radius } = strips[j]
        if (project) {
          const [a, b, c, d] = project(start + (length * (i - 1)) / steps)
          const [e, f, g, h] = project(start + (length * i) / steps)
          plateMetres.push(
            a,
            b,
            radius,
            radius,
            e,
            f,
            radius,
            radius,
            g,
            h,
            radius,
            radius,
            a,
            b,
            radius,
            radius,
            g,
            h,
            radius,
            radius,
            c,
            d,
            radius,
            radius,
          )
        } else run((i - 1) * pitch, i * pitch, width, steps * pitch)
      }
      prior = next
    }
    if (!full) {
      const rs = profile.map((v) => v[0]),
        hs = profile.map((v) => v[1])
      const left = Math.min(...rs),
        bottom = Math.min(...hs)
      const x = 0.5 * (Math.max(...rs) - left),
        y = 0.5 * (Math.max(...hs) - bottom)
      for (let j = 1; j < n - 1; j++) {
        triangle(first[0], first[j], first[j + 1], col)
        triangle(prior[0], prior[j + 1], prior[j], col)
        caps(profile, j, j + 1, x, y, left + x, bottom + y)
      }
    }
  }
  function ring(point, h, r, thickness, width, tint, cut = 0, count = 48, mode = 0, lining) {
    const a = h - width * 0.5,
      b = h + width * 0.5,
      q = r - thickness,
      t = Math.min(thickness * 0.39, width * 0.36, cut)
    const shape =
      t === 0
        ? [
            [q, a],
            [r, a],
            [r, b],
            [q, b],
          ]
        : [
            [q, a + t],
            [q + t, a],
            [r - t, a],
            [r, a + t],
            [r, b - t],
            [r - t, b],
            [q + t, b],
            [q, b - t],
          ]
    lathe(point, shape, count, tint, 0, tau, mode, lining)
  }
  function drums(point, h, r, w, tint, steps = 36) {
    const low = h - w / 2,
      high = h + w / 2
    const col = colour(tint, 0)
    for (let i = 0; i < steps; i++) {
      const a = (tau * i) / steps,
        b = (tau * (i + 1)) / steps
      quad(point(low, a, r), point(low, b, r), point(high, b, r), point(high, a, r), col)
      triangle(point(low), point(low, b, r), point(low, a, r), col)
      triangle(point(high), point(high, a, r), point(high, b, r), col)
      run(r * a, r * b, w, r * tau)
      caps(
        [
          [0, 0],
          [r * cos(a), r * sin(a)],
          [r * cos(b), r * sin(b)],
        ],
        2,
        1,
        r,
        r,
      )
    }
  }
  function rib(x, a, r, w, h, d, tint, b = 0, mode = 0) {
    box(via(x, a, r), X, fore(a), w, h, d, tint, b, mode)
  }
  function quay(y, a, r, w, h, d, tint, b = 0, mode = 0) {
    box(seat(y, a, r), radial(a), Y, w, h, d, tint, b, mode)
  }

  // Each assembly has its own service sector. The upper quadrant of
  // the entry lock is open to long ore carriers. The departure lock has
  // three independent sectors linked by the maintenance walk below.
  function arc(x, r0, r1, w, start, end, tint, cut = 0, mode = 0, lining) {
    const a = x - w / 2,
      b = x + w / 2
    const n = Math.max(2, Math.ceil(((end - start) / tau) * 64))
    const t = Math.min((r1 - r0) * 0.32, w * 0.31, cut)
    const sheet =
      t <= 0
        ? [
            [r0, a],
            [r1, a],
            [r1, b],
            [r0, b],
          ]
        : [
            [r0, a + t],
            [r0 + t, a],
            [r1 - t, a],
            [r1, a + t],
            [r1, b - t],
            [r1 - t, b],
            [r0 + t, b],
            [r0, b - t],
          ]
    lathe(via, sheet, n, tint, start, end - start, mode, lining)
  }
  const clears = (sign, a) => {
    const t = (a / tau + 2) % 1
    return sign > 0
      ? t < 0.112 || t > 0.927 || (t > 0.606 && t < 0.679)
      : (t > 0.048 && t < 0.14) || (t > 0.292 && t < 0.385) || (t > 0.73 && t < 0.847)
  }
  for (const side of signs) {
    part(side > 0 ? 'Outboard lock' : 'Inboard lock')
    const pos = side * 8900
    const spans =
      side > 0
        ? [
            [0.111, 0.604],
            [0.681, 0.926],
          ]
        : [
            [0.14, 0.291],
            [0.385, 0.73],
            [0.847, 1.048],
          ]
    // Thin unpressurised truss only, with the sky visible between skins.
    ring(via, pos + side * 282, 3832, 155, 281, dark, 0, 64)
    ring(via, pos - side * 414, 4090, 187, 257, iron, 0, 64)
    for (let k = 0; k < 48; k++) {
      const a = (k * tau) / 48
      if (!clears(side, a)) continue
      const b = ((k + 1) * tau) / 48
      rail(via(pos + side * 265, a, 3767), via(pos - side * 436, b, 3980), 62, dark)
      rail(via(pos - side * 440, a, 4023), via(pos + side * 300, b, 3730), 57, steel)
      rib(pos + side * 261, a, 3760, 551, 343, 114, iron, 72)
      light(via(pos + side * 597, a, 3760), red, 14)
    }
    for (const [l, h] of spans) {
      const a = l * tau,
        b = h * tau
      arc(pos, 2840, 4230, 1395, a, b, coal, 162)
      arc(pos, 2610, 3020, 1820, a + 0.009, b - 0.017, steel, 94)
      arc(pos, 2521, 2640, 1600, a + 0.016, b - 0.021, pitch, 0, 0, 'lock')
      for (const s of signs) {
        arc(pos + s * 837, 3035, 3440, 202, a + 0.02, b - 0.017, iron, 39)
        arc(pos + s * 694, 3570, 3950, 122, a, b, s === side ? stone : dark, 0, 1)
        arc(pos + s * 921, 3117, 3198, 61, a + 0.027, b - 0.021, pitch)
      }
      for (const lobe of [a, b]) {
        rib(pos, lobe, 3723, 1903, 2011, 161, steel, 278)
        rib(pos, lobe, 3269, 2033, 727, 331, oxide, 118)
        rib(pos + side * 1169, lobe, 3632, 728, 402, 273, dark, 129)
        light(via(pos + side * 1568, lobe, 3650), red, 21)
      }
    }
    for (let k = 0; k < 32; k++) {
      const a = (k * tau) / 32,
        b = a + tau / 64
      if (clears(side, a)) continue
      const d = k % 3 === 1 ? 1900 : k % 5 ? 1378 : 996
      rib(pos, a, 4304, d, 318, 669, k % 5 ? steel : oxide, 93)
      rib(pos, a, 4517, d * 0.72, 156, 437, k % 5 ? stone : brass, 34)
      if (k % 2) {
        rib(pos, a, 2978, 2140, 652, 366, k % 4 === 1 ? stone : iron, 123)
        for (const i of signs) {
          rib(pos + i * 1078, a, 2940, 22, 349, 267, pitch)
          for (let j = -1; j < 2; j++)
            rib(
              pos + i * 1094,
              a,
              2921 + 97 * j,
              16,
              25,
              182,
              j ? steel : i * side > 0 ? cyan : vein,
              0,
              j ? 0 : 2,
            )
          light(via(pos + i * 1118, a, 2922), i * side > 0 ? cyan : vein, 11)
        }
      }
      rib(pos, a, 4028, 1926, 521, 165, steel, 57)
      rib(pos + side * 971, a, 3989, 54, 345, 119, brass)
      if (k % 4 === 0) {
        const tint = k % 8 === 0 ? bone : stone
        rib(pos, a, 4900, 2194, 1255, 516, tint, 170, 1)
        rib(pos + side * 1101, a, 4932, 59, 943, 412, coal)
        for (const t of [-1, 0, 1]) rib(pos + side * 1135, a, 4920 + t * 286, 24, 69, 342, t ? oxide : dark)
        rib(pos, a, 5621, 1675, 294, 449, pitch, 32)
        rib(pos + side * 291, a, 5811, 676, 194, 328, oxide, 54)
        light(via(pos + side * 731, a, 5916), red, 25)
      }
      if (k % 2 === 0 && !clears(side, b)) {
        const first = points.length / 3
        rib(pos, b, 2407, 1160, 312, 88, dark, 42)
        rib(pos, b, 2246, 997, 16, 86, steel)
        for (let j = 0; j < 5; j++) {
          const x = pos + (j - 2) * 179
          rib(x, b, 2237, 101, 14, 52, j % 3 ? white : vein, 0, 2)
        }
        panels.push({
          lining: 'lantern',
          first,
          count: points.length / 3 - first,
          x: pos,
          angle: b,
          radius: 2251,
          length: 1160,
          width: 88,
        })
      }
    }
  }
  part('Tidal exchange')
  // An unbroken annulus only at the main thrust bearing. The different
  // radii are deep enough to read in silhouette in an axial approach.
  ring(via, 0, 5230, 1350, 1926, coal, 196, 64)
  ring(via, 0, 4200, 993, 1292, iron, 102, 64)
  ring(via, 0, 3320, 432, 2615, dark, 102, 64)
  ring(via, 0, 2980, 136, 2328, pitch, 0, 64, 0, 'drum')
  for (const side of signs) {
    ring(via, side * 1210, 3162, 211, 307, steel, 45, 64)
    ring(via, side * 901, 2933, 164, 158, iron, 0, 64, 0, 'brake')
    ring(via, side * 1026, 4790, 301, 250, steel, 0, 64, 1)
    ring(via, side * 764, 3898, 160, 311, coal, 0, 64)
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12
      arc(side * 1344, 2936, 3067, 221, a + 0.027, a + 0.45, j % 4 ? dark : ochre)
      arc(side * 1462, 2968, 2994, 34, a + 0.061, a + 0.34, j % 3 ? white : vein, 0, 2)
      arc(side * 1184, 4404, 4965, 435, a + 0.01, a + 0.39, j % 3 ? dark : stone, 62, 1)
      // Narrow approach lights sit below an overhanging maintenance
      // platform where the freight drum goes into eclipse.
      for (let k = 0; k < 4; k++) {
        const theta = a + 0.051 + k * 0.086
        light(via(side * 1493, theta, 2981), j % 3 ? cyan : vein, 11)
      }
    }
  }
  for (let k = 0; k < 24; k++) {
    const a = (k * tau) / 24
    const heavy = k % 3 === 0
    rib(
      0,
      a,
      4644,
      heavy ? 4150 : 3615,
      heavy ? 2887 : 2230,
      heavy ? 743 : 548,
      heavy ? stone : coal,
      342,
      heavy ? 1 : 0,
    )
    rib(0, a, 3545, 4640, 608, 385, iron, 98)
    rib(0, a, 3050, 3990, 365, 179, k % 2 ? brass : dark, 36)
    if (heavy) {
      rib(0, a, 6310, 2608, 849, 667, k % 2 ? china : ochre, 110)
      rib(0, a, 6542, 1784, 714, 931, coal, 83)
      light(via(0, a, 6940), red, 27)
    }
    for (const s of signs) {
      rib(s * 2195, a, 4210, 266, 1380, 389, k % 2 ? stone : oxide, 82)
      rib(s * 2340, a, 4112, 78, 49, 116, k % 2 ? vein : cyan, 0, 2)
      light(via(s * 2391, a, 4120), k % 2 ? vein : cyan, 14)
    }
  }
  // Six longitudinal freight ways and suspension arches. The gap between
  // each pair opens out onto the planet. The maintenance bridges have a
  // different pitch from the radial drum ribs to break up the silhouette.
  part('Crane ways')
  for (const s of signs) {
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6
      for (const j of signs) {
        const u = a + j * 0.063
        rail(via(s * 8560, u, 4130), via(s * 1140, u, 5190), j === 1 ? 187 : 262, steel)
        rail(via(s * 8670, u, 3150), via(s * 1530, u, 3350), 132, iron)
        for (let k = 0; k < 4; k++) {
          const x = 2030 + k * 1510
          const start = 3420 - (x - 1500) * 0.037,
            end = 5120 - (x - 1500) * 0.13
          const endA = k % 2 ? end : start,
            endB = k % 2 ? start - 41 : end - 194
          rail(via(s * x, u, endA), via(s * (x + 1510), u, endB), 116, coal)
          if (j > 0) rib(s * x, a, (start + end) * 0.5, 195, end - start + 160, 594, k === 1 ? oxide : dark)
        }
      }
      rib(s * 5289, a, 3300, 6185, 203, 610, dark, 34)
      rib(s * 5510, a, 3165, 6026, 72, 218, steel)
      for (let k = 0; k < 8; k++) {
        const x = s * (2664 + k * 710)
        rib(x, a, 3121, 230, 31, 41, i % 2 ? cyan : white, 0, 2)
        light(via(x, a, 3085), i % 2 ? cyan : white, 10)
      }
      // A projecting tug berth on alternate ways. Keep the central
      // 4.4 km tube open for long ships and their brake predictions.
      if ((i + s) % 3 !== 0) continue
      rib(s * 5723, a, 3074, 2510, 770, 721, iron, 108, 1)
      rib(s * 5870, a, 2694, 1970, 146, 592, oxide, 24)
      for (let k = 0; k < 5; k++) rib(s * (5160 + 361 * k), a, 2598, 193, 81, 421, steel)
    }
  }

  // The passenger drum takes the through-spine loads down to a pair
  // of lifting jaws. Concentric wear bands step down to the cable gland.
  part('Thrust bearing')
  drums(seat, -2197, 2760, 2768, coal, 64)
  for (const [h, r, t, w, color, bevel] of [
    [47, 2940, 1960, 1276, iron, 190],
    [-573, 2540, 1390, 1034, pitch, 37],
    [-976, 3370, 880, 482, stone, 85],
    [-1259, 3140, 491, 110, brass, 0],
    [-1540, 3370, 728, 378, steel, 59],
    [-2980, 3050, 453, 637, steel, 96],
    [-3511, 2868, 1348, 733, dark, 162],
    [-4013, 2114, 812, 953, oxide, 124],
    [-4520, 2320, 925, 166, steel, 22],
    [-4876, 1947, 950, 462, coal, 64],
    [-5711, 1823, 1163, 271, iron, 34],
    [-6057, 1540, 1068, 261, steel, 63],
    [-6531, 977, 841, 922, pitch, 94],
    [-6990, 1080, 1017, 394, stone, 65],
    [-7280, 654, 591, 213, oxide, 32],
    [-7510, 414, 357, 160, coal, 0],
    [-7800, 261, 199, 173, ochre, 28],
  ])
    ring(seat, h, r, t, w, color, bevel)
  drums(seat, -4970, 1390, 2331, pitch)
  drums(seat, -6600, 761, 1080, coal)
  drums(seat, -7401, 234, 640, steel)
  drums(seat, -7841, hawser, 466, iron)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    quay(-1960, a, 2931, 530, 3181, 548, i % 2 ? dark : stone, 86)
    quay(-2285, a, 3270, 177, 995, 404, coal, 42)
    for (let k = -1; k <= 1; k++) quay(-2285 + k * 234, a, 3365, 15, 54, 166, k ? brass : vein, 0, k ? 0 : 2)
    if (i % 2 === 0) {
      rail(seat(-3281, a, 2680), seat(-5862, a, 1214), 437, iron, 546)
      quay(-5566, a, 1613, 302, 1020, 362, i % 4 ? ochre : stone, 63, 1)
      light(seat(-6151, a, 1634), red, 21)
    }
  }
  // Gear tracks on the suspended breakwater. A pair of staggered
  // habitation sectors overlook the climbers through the piers.
  part('Arrival decks')
  ring(seat, -4342, 11360, 743, 461, dark, 82, 96)
  ring(seat, -5313, 11310, 477, 362, steel, 50, 96)
  ring(seat, -5176, 11376, 101, 29, brass, 0, 96)
  for (let k = 0; k < 24; k++) {
    const a = (tau * k) / 24
    const work = k % 3 !== 0
    const over = k % 3 === 1
    const r = work ? 11310 : 11760,
      h = work ? -3930 : -3644,
      depth = work ? 482 : 793
    const gap = 0.023
    lathe(
      seat,
      [
        [r - 811, h - depth * 0.5],
        [r - 93, h - depth * 0.5],
        [r, h - depth * 0.5 + 93],
        [r, h + depth * 0.5 - 118],
        [r - 118, h + depth * 0.5],
        [r - 811, h + depth * 0.5],
      ],
      4,
      work ? (over ? steel : iron) : china,
      a + 0.004,
      tau / 24 - gap,
      1,
    )
    for (const j of signs) {
      rail(seat(-5303, a, 11051 + 112 * j), seat(-4364, a + tau / 24, 11051 + 112 * j), 73, steel)
      rail(seat(-4364, a, 11051 + 112 * j), seat(-5303, a + tau / 24, 11051 + 112 * j), 73, coal)
    }
    quay(-4610, a, 10975, 1170, 2127, 268, k % 4 === 0 ? oxide : iron, 78)
    quay(-4623, a, 11546, 89, 1331, 265, dark)
    quay(-4477, a, 11596, 29, 514, 50, k % 2 ? white : vein, 0, 2)
    light(seat(-3651, a, 11571), k % 2 ? white : vein, 13)
    if (work) continue
    // Counterbalance armature, lower tie and diagonal wind braces
    for (const s of signs) {
      rail(seat(-2980, a + s * 0.18, 2440), seat(-4338, a + s * 0.078, 11144), 354, steel, 521, 1)
      rail(seat(-3868, a + s * 0.084, 1694), seat(-5368, a + s * 0.037, 11080), 151, dark)
      const tilt = (Math.round(Math.sin(a)) * tau) / 6
      const bridge = via(Math.cos(a) * 8584, Math.PI + tilt, Math.abs(Math.cos(a)) > 0.96 ? 3748 : 3290)
      const point = add(bridge, radial(a + Math.PI / 2), s * 244)
      rail(seat(-4626, a + s * 0.083, 10981), point, 341, dark, 422)
      rail(seat(-4460, a + s * 0.089, 7533), point, 179, steel)
    }
    quay(-3910, a, 7320, 1249, 1444, 1676, coal, 191)
    quay(-4244, a, 7385, 744, 2033, 1043, iron, 100)
    quay(-3945, a, 11504, 2610, 2895, 972, k % 2 ? stone : steel, 295, 1)
    quay(-3041, a, 12474, 2637, 1532, 819, k % 2 ? oxide : china, 226)
    quay(-3477, a, 13141, k % 6 === 0 ? 1300 : 2140, 574, 310, steel, 116)
    for (const s of signs) {
      const arm = add(seat(-2544, a, 13239), radial(a + Math.PI / 2), s * 422)
      box(arm, radial(a), Y, 3564, 771, 249, coal, 86)
      box(add(arm, Y, 431), radial(a), Y, 2640, 98, 158, ochre)
      box(add(arm, Y, -152), radial(a), Y, 3218, 157, 294, steel)
      light(add(arm, radial(a), 1813), red, 20)
    }
  }

  // Near field: segmented guide vanes, work decks and the rails of
  // the unpressurised lorry transfer. A lost pilot can tell approach
  // from departure by the long red and white unpaired aerials.
  part('Guidance booms')
  for (const side of signs) {
    const pos = side * 8900
    for (let i = 0; i < 8; i++) {
      const a = (tau * (i + 0.5)) / 8
      if (clears(side, a)) continue
      const sign = side < 0 ? i : 7 - i
      const deep = sign === 1 || sign === 6
      const l = deep ? 2751 : sign === 4 ? 2159 : 1280
      const end = side * (9705 + l)
      rib(side * (9690 + l * 0.5), a, 3684, l, 522, 343, steel, 84)
      rib(side * (9720 + l * 0.5), a, 3697, l, 98, 386, oxide)
      rib(end, a, 3590, 388, 510, 476, china, 79)
      rib(end + side * 216, a, 3540, 64, 218, 304, coal)
      rib(end + side * 262, a, 3530, 31, 42, 115, cyan, 0, 2)
      light(via(end + side * 304, a, 3530), cyan, 24)
      if (!deep) continue
      for (let j = 0; j < 5; j++) {
        const x = side * (10019 + 512 * j)
        rib(x, a, 3820, 335, 790, 542, j % 2 === 0 ? stone : dark, 92)
        rib(x, a, 4290, 106, 243, 128, iron)
        light(via(x, a, 4438), red, 13)
      }
      rib(end + side * 349, a, 3776, 1797, 102, 92, brass)
      rib(end + side * 1392, a, 3776, 533, 40, 40, china)
      light(via(end + side * 1670, a, 3776), red, 22)
    }
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16 + tau / 64
      if (clears(side, a) || clears(side, (tau * i) / 16)) continue
      let first = points.length / 3
      rib(pos, a, 2396, 974, 229, 324, coal, 22)
      for (const s of signs) {
        const r = a + s * 0.054
        rib(pos, r, 2297, 724, 119, 39, brass)
        rib(pos, r, 2388, 838, 94, 133, iron)
        rib(pos + s * 493, a, 2330, 168, 102, 180, dark)
        rib(pos + s * 582, a, 2330, 19, 34, 104, side * s > 0 ? cyan : vein, 0, 2)
        light(via(pos + s * 614, a, 2330), side * s > 0 ? cyan : vein, 9)
        // The first half also covers the shared, closed central rib.
        panels.push({
          lining: 'carriage',
          first,
          count: points.length / 3 - first,
          angle: a,
          x: pos + s * 296,
          turn: s,
          radius: 2251,
          length: 592,
          width: 400,
        })
        const b = (i * tau) / 16 + tau / 32
        rib(pos + s * 1084, b, 2887, 32, 359, 42, iron)
        rib(pos + s * 1128, b, 2887, 66, 133, 86, pitch)
        first = points.length / 3
      }
    }
    part(side > 0 ? 'East services' : 'West services')
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6
      const s = i % 2 ? 1 : -1
      for (const j of signs) {
        const u = a + j * 0.105
        rib(side * 5031, u, 3651, 6542, 97, 92, iron)
        rib(side * 4971, u, 3991, 6461, 74, 94, brass)
        for (let k = 0; k < 8; k++) {
          const x = side * (2324 + k * 780)
          rib(x, u, 3811, 128, 602, 163, k % 3 === 1 ? oxide : dark)
          rail(via(x, u, 3897), via(x, a, 3446), 84, dark)
        }
      }
      for (let k = 0; k < 4; k++) {
        const x = side * (2647 + k * 1546)
        rib(x, a + s * 0.062, 3123, 551, 399, 325, k === 0 ? ochre : k === 1 ? dark : steel, 49, 1)
        rib(x, a + s * 0.062, 2907, 367, 84, 218, coal)
        rib(x, a + s * 0.062, 2859, 193, 19, 105, k % 3 ? white : cyan, 0, 2)
      }
    }
  }
  // Pipe bundles and cooling fins on opposing sides of the annular trusses.
  part('Coolant returns')
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24
    for (const s of signs) {
      const b = a + (s * tau) / 96
      rib(s * 1806, b, 4305, 688, 1713, 292, coal, 55)
      rib(s * 2141, b, 4570, 106, 584, 149, steel, 16)
      rib(s * 2105, b, 3598, 169, 1024, 134, i % 2 ? oxide : brass, 13)
      for (let k = 0; k < 4; k++) {
        rib(s * 2204, b, 3432 + k * 144, 82, 34, 256, iron)
      }
    }
  }

  // A service shoe and three moving gaps per capture arm. Use the
  // measured base and jaw geometry as a low-detail visual fallback,
  // shadow caster and collision proxy. Do not close the open bite or
  // the space between the pressure ram and the lower service gallery.
  const grips = []
  part('Mooring clamps')
  function grab(anchor, u, v, long) {
    const w = cross(u, v),
      k = long / 1000
    grips.push({ anchor, u, v, w, k })
    const to = (x, y, z) => add(add(add(anchor, u, k * x), v, k * y), w, k * (z - 214))
    function stock(y, z, depth, high, span, tint, cut = 0) {
      box(to(0, y, z), v, w, k * depth, k * high, k * span, tint, k * cut, 3)
    }
    stock(37, 213, 126, 439, 375, steel, 21)
    stock(172, 233, 214, 281, 231, iron, 54)
    stock(230, 237, 174, 167, 321, coal, 53)
    stock(273, 245, 203, 241, 188, steel, 58)
    stock(490, 249, 354, 135, 136, iron, 19)
    stock(376, 272, 99, 144, 157, oxide)
    stock(729, 175, 163, 335, 127, steel, 29)
    stock(885, 294, 215, 91, 103, stone, 21)
    stock(885, 71, 219, 93, 103, iron, 23)
    stock(963, 112, 63, 47, 91, coal)
    stock(970, 241, 51, 44, 92, pitch)
    for (const [a, b, width, span] of [
      [[224, 216], [327, 71], 71, 160],
      [[305, 83], [710, 38], 67, 133],
      [[322, 89], [443, 195], 59, 117],
      [[307, 84], [495, 67], 82, 142],
    ]) {
      const left = to(0, ...a),
        right = to(0, ...b),
        axis = unit(add(right, left, -1))
      const n = cross(u, axis)
      box(
        mul(add(left, right), 0.5),
        axis,
        n,
        Math.hypot(...add(right, left, -1)),
        width * k,
        span * k,
        steel,
        0,
        3,
      )
    }
    for (const direction of signs) {
      light(to(direction * 145, 28, 469), red, 7 * k)
      light(to(direction * 61, 935, 97), cyan, 5 * k)
      light(to(direction * 61, 935, 249), vein, 5 * k)
      light(to(direction * 79, 497, 237), white, 4 * k)
    }
  }
  for (const s of signs) {
    for (let i = 0; i < 6; i++) {
      const h = (tau * i) / 6
      const x = s * ((i + s) % 3 === 0 ? 3901 : i % 2 ? 6820 : 5055)
      rib(x, h, 3212, 566, 201, 546, coal, 41, 1)
      rib(x, h, 3122, 429, 63, 492, brass)
      grab(via(x, h, 3121), mul(X, s), mul(fore(h), -1), i % 2 ? 894 : 823)
    }
    for (const i of [1, 6]) {
      const a = (tau * (i + 0.5)) / 8
      if (clears(s, a)) continue
      grab(via(s * 12286, a, 3435), mul(X, s), mul(fore(a), -1), 1192)
    }
  }
  for (const i of [1, 4, 7, 10]) {
    const h = (tau * i) / 12
    rib(0, h, 2866, 401, 202, 406, steel, 24)
    grab(via(0, h, 2775), X, mul(fore(h), -1), 558)
  }
  for (const i of [0, 2, 4, 6]) {
    const a = (tau * i) / 8
    quay(-3655, a, 13713, 263, 973, 1051, iron, 56, 1)
    grab(seat(-3655, a, 13818), radial(a - tau / 4), radial(a), 1830)
  }

  // Two closed transfer lines. This must be the final batch: their
  // clear sections also supply the translucent reflection pass.
  part('Transfer gallery')
  for (const side of signs) ring(via, side * railway, 2862, 237, 146, iron, 0, 64, 4)
  return {
    points: new Float32Array(points),
    colors: new Uint8Array(colors),
    finish: new Float32Array(finish),
    plateMetres: new Float32Array(plateMetres),
    lights,
    panels,
    blocks,
    grips,
  }
}
