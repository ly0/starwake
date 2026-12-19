import {
  loft,
  tau,
  axis,
  across,
  radial,
  add,
  line,
  bow,
  series,
  pair,
  iron,
  plate,
  silver,
  china,
  brass,
  copper,
  amber,
  clay,
  teal,
  glacier,
  tide,
  indigo,
  day,
  white,
  fire,
  warning,
  ice,
} from './yardloft.js'
import { satelliteWorks } from './satelliteworks.js'
import { industrialPort } from './industrialports.js'
import { upperDistricts } from './portdistricts.js'

export function districtWorks(k, yard, gauge) {
  const { metal, light, points, loading } = yard
  const { top, unit } = gauge
  const kit = loft(yard)
  upperDistricts(k, kit, yard, { ...gauge, top: top - 8330 * unit })
  const layers = [metal.pos, light.pos, points]
  const begin = layers.map((a) => a.length)
  let source = 0
  while (source < loading.length && loading[source].w) source += 2
  buildDistrict(k, kit, gauge)

  // Keep a shoulder clear around the whole approach, including the
  // oblique braking lanes below the rim. Set back the new works only,
  // before normals, shadow baking, collision and chart extraction.
  function terrace(x, y, z) {
    const radius = Math.hypot(x, y) / unit
    const floor = Math.min(10500, Math.max(8120, 7580 + 0.15 * radius))
    const foot = floor + 7900
    const height = (top - z) / unit
    if (height >= foot) return z
    return z - unit * floor * (1 - height / foot)
  }
  for (const [j, p] of layers.entries())
    for (let i = begin[j]; i < p.length; i += 3) p[i + 2] = terrace(p[i], p[i + 1], p[i + 2])
  for (; source < loading.length && loading[source].w; source += 2) {
    const p = loading[source]
    p.z = terrace(p.x, p.y, p.z)
  }
}

function buildDistrict(k, kit, gauge) {
  if (k >= 18) return industrialPort(k, kit, gauge)
  if (k >= 13) return satelliteWorks(k, kit, gauge)
  const { rail, sweep, spire, strut, lamp, seam, beacons, flood } = kit
  const { top, base, lip } = gauge
  if (k === 3) {
    // The two conservatories live under opposing glazed, ribbed shells.
    pair((s) => {
      const roof = (u, v) => {
        const a = Math.PI * u
        return [
          s * (103 + 276 * Math.sin(a) + 56 * v),
          429 * Math.cos(a),
          173 + 430 * Math.sin(a) + 141 * v,
        ]
      }
      for (let i = 0; i < 11; i++) {
        const v = (i - 5) * 0.19
        const row = sweep((t) => roof(t, v), 13, 9, i % 3 === 0 ? teal : 0x477b70, 28, {
          up: [1, 0, 0],
          windows: true,
        })
        seam(row, -0.3, 1.02, 0.3, 1.02, i % 3 ? 0x6ec897 : day)
        pair((d) => strut(roof(d === 1 ? 1 : 0, v), [s * 124, d * -88, 0], 7.3, iron))
      }
      for (let i = 1; i < 10; i++) {
        rail(line(roof(i / 10, -1), roof(i / 10, 1)), 6, 9, china, 8, ice)
        if (i % 3 === 2) strut(roof(i / 10, -1), [0, 0, 110], 9, teal)
      }
      flood([s * 292, -85, 454], 433, 0x66ffaa, 1.1)
    })
  } else if (k === 4) {
    // Two offset lattice catenaries suspend the entire crystal bank.
    pair((s) => {
      const curve = (y) => bow([s * 199, y, top - 123], [s * 501, y + 22, 791], [s * 641, y, 80])
      for (const y of [-160, 160]) {
        rail(curve(y), 15, 21, indigo, 27, ice)
        strut([s * 641, y, 80], [s * 185, 0, 0], 17, iron)
      }
      for (let i = 0; i < 20; i++) {
        const u = i / 20,
          v = u + 0.05
        const p = curve(-160)(u),
          q = curve(160)(v)
        strut(p, q, 4, glacier)
        strut(curve(160)(u), curve(-160)(v), 5, iron)
        rail(line(p, curve(160)(u)), 6, 5, plate, 6, i % 3 === 1 ? white : null)
        if (i % 4 === 3) spire(p, add(p, [0, -74, 0]), 12, glacier, ice, axis)
      }
    })
  } else if (k === 6) {
    // A full sundial and a gold zenith scale over the lecture hall.
    for (const s of [1, -1]) {
      const f = (t) => radial(t * tau + (s < 0 ? 0.55 : 0), 517, 399 + Math.sin(t * tau) * 196 * s)
      rail(f, 22, 18, s === 1 ? brass : china, 84, amber, { open: true })
      for (let i = 0; i < 36; i++) {
        const a = i / 36,
          p = f(a),
          q = add(p, radial(tau * a + (s < 0 ? 0.55 : 0), i % 3 ? 32 : 77, 0))
        strut(p, q, 4.9, brass)
        lamp(q, i % 3 === 0 ? fire : day, 13)
        if (i % 9 === 0) rail(line(p, [0, 0, 87]), 14, 12, brass, 12, day)
      }
    }
  } else if (k === 7) {
    // Articulated fan of solar vanes. Power trunks converge at the hub.
    series(6, (a, j) => {
      const start = radial(a, lip, base - 25),
        finish = radial(a, Math.sin(a) > 0.2 ? 600 : 464, 463)
      rail(line(start, finish), 19, 12, brass, 16, amber)
      strut([0, 0, 120], finish, 10, plate)
      for (let i = 0; i < 7; i++) {
        const f = (t) =>
          radial(
            a + ((0.17 + t * 0.41) * (i - 3)) / 4,
            196 + 371 * t,
            base - 96 + (j % 2 ? 94 : -67) * Math.sin(3.14 * t),
          )
        const rows = rail(f, (t) => 11 + 24 * t, 6, i % 3 === 1 ? 0x434880 : indigo, 12, null, {
          trim: brass,
          windows: false,
        })
        beacons(rows, -0.7, 1.07, amber, 5)
        strut(f(1), finish, 4.5, brass)
      }
    })
  } else if (k === 8) {
    // A curled condenser follows each frost tower down to its headers.
    series(5, (a, i) => {
      const curve = (t) => radial(a + 0.65 * t, lip + 9 + 291 * Math.sin(t * 2.82), top - 102 - t * 716)
      const f = rail(
        curve,
        38,
        (t) => 17 + 68 * Math.sin(Math.PI * t),
        i % 2 ? teal : glacier,
        28,
        ice,
        { up: acrossFor(a) },
      )
      for (let j = 3; j < 25; j += 2) {
        const e = f[j],
          q = f[j + 1]
        const p = e.at(-1, 0.66),
          b = q.at(-1, 0.66)
        for (let k = 0; k < 4; k++) {
          const x = add(p, [0, 0, -k * 4]),
            y = add(b, [0, 0, -k * 4])
          strut(x, y, 2.3, k === 1 ? china : tide)
        }
        if (j % 3 === 0) strut(e.p, [0, 0, 92], 8.5, iron)
      }
      if (i < 4) flood(curve(0.6), 297, ice, 1.4)
    })
  } else if (k === 9) {
    // The two upper slip rails and the inclined carriage below meet
    // through suspended double trusses instead of another circular deck.
    pair((s) => {
      const path = bow([-671, 164 * s, 286], [-76, 179 * s, 732], [632, 164 * s, 448])
      const row = rail(path, 38, 41, china, 38, ice)
      for (let j = 0; j <= 12; j++) {
        const t = j / 12,
          p = path(t)
        const q = add(p, [48, -s * 67, -192 - (j % 2) * 70])
        rail(line(p, q), 19, 14, plate, 6, day, { up: across })
        if (j % 3 === 1) spire(p, add(p, [0, 0, 96]), 11, silver, warning)
        if (j < 12) {
          strut(q, path(t + 1 / 12), 7.2, brass)
          strut(p, add(p, [0, -328 * s, 0]), 10.3, iron)
        }
      }
      strut(path(0.4), [0, 0, 60], 30, plate)
      flood(add(row[19].p, [0, -s * 90, -77]), 431, 0x64aaff, 1.3)
    })
  } else if (k === 10) {
    series(3, (a, i) => {
      const f = bow(radial(a, lip + 2, top - 84), radial(a, 379, base - 62), radial(a, 466, 68))
      const cap = rail(
        f,
        (t) => 116 - 76 * t,
        (t) => 31 + 38 * t,
        i ? iron : clay,
        19,
        fire,
        { up: radial(a, 1, 0) },
      )
      const foot = cap.at(-1).p
      rail(line(foot, [0, 0, -114]), 47, 53, iron, 9, amber)
      for (let j = 0; j < 9; j++) {
        const p = cap[j + 5].p
        pair((s) => {
          const q = add(p, radial(a, 43, -95, s * 153))
          rail(line(p, q), 14, 19, j % 2 ? copper : iron, 3, fire)
          lamp(q, warning, 21, 1)
        })
      }
      spire(foot, radial(a, 569, 429), 43, clay, fire, acrossFor(a))
    })
  } else if (k === 11) {
    series(3, (a) => {
      const p = radial(a, lip, top - 87),
        q = radial(a, 699, 191)
      rail(bow(p, radial(a, 684, 544), q), 23, 23, brass, 21, day, { up: acrossFor(a) })
      rail(line(q, [0, 0, 47]), 19, 23, iron, 18, amber)
      for (let i = 0; i < 18; i++) {
        const u = i / 18
        const f = (t) => radial(a + u * 0.82 * t, lip + 21 + 311 * t, top - 103 - (143 + 483 * u) * t)
        const side = rail(f, (t) => 6 + 11 * t, 8, i % 5 ? china : brass, 12, i % 6 === 0 ? day : null, {
          windows: false,
        })
        if (i % 4 === 3) strut(side.at(-1).p, q, 4, plate)
      }
    })
  } else if (k === 12) {
    series(3, (a) => {
      // Helical wave guides end at three broad tracking dishes.
      const lift = (t) => radial(a + 1.89 * t, lip + 32 + 221 * t, top - 48 - 713 * t)
      rail(lift, 34, 35, silver, 48, ice)
      const tip = lift(1)
      strut(tip, [0, 0, 35], 19, iron)
      for (let i = 1; i <= 6; i++) {
        const u = i / 7
        const p = lift(u)
        strut(p, radial(a + 1.89 * u, lip, p[2] - 74), 9, plate)
        spire(p, add(p, radial(a + 1.89 * u, 83, 37)), 13, tide, ice)
      }
    })
  }
}
function acrossFor(a) {
  return radial(a + tau / 4, 1, 0)
}
