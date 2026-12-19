// Reproduce the physical-distance study on the Starwake catalogue.
// Stream TSV or pass --json for aggregate statistics. --series feeds the
// offline distance report. It never includes names, object IDs or coordinates.
import {
  stars,
  groups,
  jumps,
  gateType,
  gateDest,
  portList,
  edgeLength,
  constellationSpan,
} from '../web/galaxy.js'
import { leg, solarRange, KM_AU, orbitalAltitude } from '../web/astrometry.js'
const values = new Map()
function add(metric, value) {
  if (!values.has(metric)) values.set(metric, [])
  values.get(metric).push(value)
}
function pairs(list, fn) {
  for (let i = 1; i < list.length; i++) for (let j = 0; j < i; j++) fn(list[i], list[j])
}
for (const s of stars) {
  const ports = portList(s.id)
  const range = (a, b) => leg(s.id, a, b).au
  const planets = s.bodies.slice(0, s.planets)
  const radius = (p) => Math.hypot(p[0], p[1], p[2]) / KM_AU
  add('inner planet AU', radius(planets[0]))
  add('outer planet AU', radius(planets.at(-1)))
  pairs(planets, (a, b) =>
    add('planet pairs AU', Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / KM_AU),
  )
  for (let i = s.planets; i < s.bodies.length; i++) {
    const [x, y, z] = s.bodies[i]
    const [u, v, w] = s.bodies[s.ways[5 + i][2] - 1]
    add('moon to planet km', Math.hypot(u - x, v - y, w - z))
  }
  pairs(s.gates, (a, b) => add('gate pairs AU', range(a, b)))
  pairs(ports, (a, b) => {
    const au = range(a, b)
    add('station pairs AU', au)
    const first = s.ways[a],
      last = s.ways[b]
    if (first[2] === last[2] && first[3] === last[3]) {
      add(first[3] ? 'station shared moon km' : 'station shared planet km', au * KM_AU)
    }
  })
  for (const p of ports) {
    if (ports.length > 1)
      add(
        'station to nearest station AU',
        Math.min(...ports.filter((i) => i !== p).map((i) => range(i, p))),
      )
    const alt = orbitalAltitude(s, p)
    add('station to parent km', alt.center)
    add('station altitude km', alt.altitude)
    const body = s.ways[p][3] ? 'moon' : 'planet'
    add('station to ' + body + ' km', alt.center)
    add('station above ' + body + ' km', alt.altitude)
    add('parent ' + body + ' radius km', alt.radius)
    add('station ' + body + ' range in radii', alt.center / alt.radius)
    add('station to nearest gate AU', Math.min(...s.gates.map((i) => range(i, p))))
    for (const i of s.gates) add('station gate pairs AU', range(i, p))
  }
  for (const i of s.gates) {
    const [x, y, parent, , , , z] = s.ways[i]
    add('gate to star AU', solarRange(s, i))
    const kind = ['internal', 'regional', 'external'][gateType(s, stars[gateDest(s, i)])]
    const planet = Math.min(...planets.map(([u, v, w]) => Math.hypot(u - x, v - y, w - z)))
    const station = Math.min(...ports.map((p) => range(i, p)))
    add('gate to nearest planet km', planet)
    add('gate to nearest station AU', station)
    add('gate ' + kind + ' to planet km', planet)
    add('gate ' + kind + ' to station AU', station)
    if (parent) add('planetary gate altitude km', orbitalAltitude(s, i).altitude)
    else add('deep space gate to star AU', solarRange(s, i))
  }
}
for (const [a, b, kind] of jumps)
  add(
    'linked stars ' + ['internal', 'regional', 'external'][kind] + ' ly',
    edgeLength(stars[a], stars[b]),
  )
for (const group of groups) add('constellation spread ly', constellationSpan(group))
const result = [...values].map(([metric, raw]) => {
  const a = raw.sort((x, y) => x - y),
    n = a.length
  const median = (a[(n - 1) >> 1] + a[n >> 1]) / 2
  return { metric, n, min: a[0], median, max: a[n - 1] }
})
if (process.argv.includes('--series')) console.log(JSON.stringify(Object.fromEntries(values)))
else if (process.argv.includes('--json')) console.log(JSON.stringify(result, null, 2))
else {
  console.log('metric\tn\tmin\tmedian\tmax')
  for (const { metric, n, min, median, max } of result)
    console.log([metric, n, ...[min, median, max].map((v) => v.toFixed(6))].join('\t'))
}
