// Satellite service equipment in metres in the frame of the entrance.
// A positive depth goes back towards the pressure bulkhead. Every visible
// solid goes through the yard, casting, collision and forecast builders.
const tau = 2 * Math.PI
const gold = 0xc29957, copper = 0x93471d, ceramic = 0xbfc7c8, slate = 0x394e63
const shadow = 0x101d29, steel = 0x758898, oxidised = 0x34737d
const sun = 0xffbe59, ice = 0x77d8ff, white = 0xfff3ce, stop = 0xff5424

export function satelliteWorks(profile, yard, { unit, point, band, paint, sweep }) {
  const { metal, light, lamp, runner } = yard
  const strut = (p, q, r, c) => metal.beam(point(...p), point(...q), r * unit, c)
  const led = (a, r, d, color, size = 18, flash = 0) => lamp(point(a, r, d), color, size, flash)
  const bar = (a, r, len, d, w, c) => band(r, len, d, w, c, a - 0.016, a + 0.016, 2)
  // The top/bottom faces and sidewalls of a curved rail, including its
  // windows, follow the changing depth. No coplanar strips on the hull.
  function ribbon(layer, path, start, end, count, palette) {
    const at = (a) => path(a).map(([r, d]) => point(a, r, d))
    let old = at(start)
    for (let i = 0; i < count; i++) {
      const next = at(start + (end - start) * ((i + 1) / count))
      for (let k = 0; k < old.length; k++) {
        const j = (k + 1) % old.length
        layer.face(old[k], old[j], next[j], next[k], palette[k], k === 2 && layer === metal)
      }
      if (end - start < tau - 0.0001) {
        if (!i) layer.face(old[0], old[3], old[2], old[1], palette[0])
        if (i === count - 1) layer.face(next[0], next[1], next[2], next[3], palette[0])
      }
      old = next
    }
  }
  function rail(path, w, h, a, b, n, colors, layer = metal) {
    ribbon(layer, t => {
      const [r, d] = path(t)
      return [[r - w, d + h], [r - w, d - h], [r + w, d - h], [r + w, d + h]]
    }, a, b, n, colors)
  }

  if (profile === 13 || profile === 14) {
    // The academy runs two intersecting survey orbits on separate bearings.
    // The smaller field school has a single open sextant with a vernier.
    const field = profile === 14
    for (let n = 0; n < (field ? 1 : 2); n++) {
      const mid = field ? 8800 : n ? 7900 : 10100
      const dip = field ? 2440 : n ? -2690 : 2740
      const phase = field ? -0.46 : n ? 1.56 : -0.25
      // Recess the bearings behind the forward flight deck. The
      // shortest struts and both tracks still clear its outer edge.
      const at = a => (field ? 9250 : 10100) + dip * Math.cos(a + phase)
      const arc = a => [mid - 430 * Math.cos(2 * (a + phase)), at(a)]
      const from = field ? -0.08 : 0, to = field ? tau * .77 : tau
      rail(arc, 182, 143, from, to, 160, [shadow, field ? copper : gold, slate, steel])
      rail(a => [arc(a)[0] - 260, at(a) + 77], 72, 135, from, to, 160, [ceramic, steel, shadow, slate])
      rail(a => [arc(a)[0] + 189, at(a) - 116], 22, 24, from, to, 160, Array(4).fill(n ? sun : ice), light)
      for (let i = 0; i <= (field ? 75 : 95); i++) {
        const a = from + (to - from) * i / (field ? 75 : 96)
        const [r, d] = arc(a)
        const major = i % 8 === 0
        const size = major ? 790 : i % 2 ? 288 : 457
        const half = major ? .019 : .0045
        band(r - 273, size, d - 202, 71, major ? ceramic : slate, a - half, a + half, 1)
        paint(r - 165, size - 135, d - 214, a - half * .5, a + half * .5, 1, major ? white : ice)
        if (major) {
          led(a, r + 410, d - 238, n ? sun : ice, 27)
          for (const s of [-1, 1]) {
            strut([a, r, d + 70], [a + s * .105, 4400, 8260], 72, gold)
            strut([a, r - 100, d], [a + s * .16, 4420, 6450], 36, steel)
          }
          bar(a, r - 900, 740, d - 80, 230, copper)
        }
      }
    }
    if (field) {
      for (const a of [-.08, tau * .77]) {
        // Optical collectors cantilevered above the ends of the arc.
        for (let n = 0; n < 7; n++) {
          const r = 4900 + n * 600
          const d = 8450 + n * 348
          band(r, 558, d, 240, n % 2 ? slate : oxidised, a - .084, a + .084, 8)
          paint(r + 46, 28, d - 6, a - .078, a + .078, 8, ice)
          strut([a, r, d + 95], [a, r + 632, d + 461], 92, gold)
        }
        const end = 9250 + 2440 * Math.cos(a - .46)
        strut([a, 4020, 6960], [a, 5240, 8740], 157, steel)
        strut([a, 8540, end], [a, 8520, 10724], 158, ceramic)
        led(a, 9150, 10510, stop, 28, .72)
      }
    }
    return
  }

  if (profile === 15) {
    // A refinery's exhaust petals spread away from the mineral elevators.
    // The hot recess is visible through the layered charcoal shields.
    for (let k = 0; k < 4; k++) {
      const a = k * tau / 4 - .16
      const lo = a - .38, hi = a + .38
      for (let j = 0; j < 7; j++) {
        const t = a + (j - 3) * .106
        const length = 12300 - Math.abs(j - 3) * 1280
        const rim = 5780 + Math.abs(j - 3) * 870
        sweep([[4530, 8590], [4360, 3970], [length, rim], [length - 1440, rim + 3180], [4530, 8590]],
          [copper, j % 2 ? slate : steel, shadow, copper], t - .046, t + .046, 3, false, true)
        for (const s of [-1, 1]) {
          strut([t + s * .048, 4380, 3970], [t + s * .048, length, rim], 75, copper)
          light.beam(point(t + s * .048, 5010, 3980), point(t + s * .048, length, rim - 64), 22 * unit, stop)
        }
        for (let r = 0; r < 7; r++) {
          const f = (r + 1) / 9
          band(4360 + (length - 4360) * f, 164, 3890 + (rim - 3970) * f, 194, shadow, t - .048, t + .048, 2)
        }
        led(t, length, rim - 200, j === 3 ? white : sun, 23)
      }
      band(4780, 1560, 8270, 1780, slate, lo, hi, 18)
      for (let j = 0; j < 5; j++) {
        const t = a + j * .041 - .082
        strut([t, 6010, 9240], [t, 11110, 13980], 124, steel)
        led(t, 11090, 13770, sun)
      }
      paint(4952, 653, 8230, lo, hi, 16, sun)
    }
    return
  }
  if (profile === 16) {
    // Repair slipways are mounted on opposite sides. A pair of twin
    // tracks and their traverse cranes outline each empty ship berth.
    for (const a of [.23, .23 + Math.PI]) {
      for (const s of [-1, 1]) {
        const path = (f, y = 0) => [a + s * Math.atan2(1610 + y, 3900 + f * 7750),
          Math.hypot(1610 + y, 3900 + f * 7750), 8390 - 4400 * f + f * f * 1970]
        for (let j = 0; j < 14; j++) {
          const f = j / 14, g = (j + 1) / 14
          const A = path(f), B = path(g)
          const C = path(f, 320), D = path(g, 320)
          C[2] += 1350
          D[2] += 1350
          strut(A, B, 201, j % 5 ? steel : gold)
          strut(C, D, 153, slate)
          strut(j % 2 ? A : C, j % 2 ? D : B, 81, copper)
          strut(A, C, 92, ceramic)
          const [t, r, d] = A
          runner(point(t, r, d - 242), j % 4 ? ice : sun, 20, f)
          if (j % 3 === 1) {
            const top = d - 1450 - 50 * j
            strut(A, [t, r, top], 121, slate)
            strut([t, r, top], [a + (t - a) * .31, r + 100, top - 252], 99, gold)
            strut([t, r, top + 735], [a + (t - a) * .62, r, top - 154], 66, copper)
            led(t, r, top - 127, sun, 29, .35)
          }
          if (j === 13) led(...B, stop, 34, 1)
        }
        for (let j = 0; j < 3; j++)
          strut(path(.9, 245), [a + s * (.38 + j * .025), 4880, 10900 + j * 640], 115, steel)
      }
      for (let j = 0; j < 10; j++) {
        const r = 4380 + j * 768
        const angle = Math.atan2(2050, r)
        const f = (r - 3900) / 7750
        const d = 8390 - 4400 * f + f * f * 1970 + 1188
        band(r, 340, d, 230, j % 2 ? slate : steel, a - angle, a + angle, 5)
        paint(r + 210, 34, d - 7, a - angle, a + angle, 5, j % 3 ? ice : sun)
      }
    }
    return
  }

  if (profile === 17) {
    // Three cold storage banks shade separate fans of radiator blades.
    for (let i = 0; i < 3; i++) {
      const angle = (tau * i) / 3 + .53
      for (let n = 0; n < 11; n++) {
        const t = angle + (n - 5) * .117
        const r = 10100 + 2360 * Math.cos((n - 5) * .416)
        const d = 9510 + 1020 * Math.cos((n - 5) * .416)
        const box = [slate, n % 2 ? oxidised : steel, ceramic, shadow]
        sweep([[4440,9120],[4140,6900],[r,d],[r-510,d+1105],[4440,7970]],
          box, t - .054, t + .054, 4, false, true)
        const spine = t + .049
        strut([spine,4250,6820], [spine,r,d - 75], 73, ceramic)
        strut([t,4600,10370], [t,r - 1030,d + 818], 131, slate)
        for (let j = 0; j < 10; j++) {
          const f = (j + 1) / 11, x = 4140 + f * (r - 4140), y = 6834 + f * (d - 6900)
          band(x,146,y,170,shadow,t-.051,t+.049,3)
          if (j % 3 === 1) paint(x+14,40,y-4,t-.048,t+.045,3,ice)
        }
        led(t,r,d-90,n%3 ? ice : white,22)
      }
      band(4350,1750,6760,3100,steel,angle-.55,angle+.55,20)
      band(4260,1670,6430,360,ceramic,angle-.52,angle+.52,20)
    }
  }
}
