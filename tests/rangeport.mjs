// The flight server uses cylinders. Check the moving machinery, plating
// and light lenses from the shipped mesh, in the same metric coordinates.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chartworld } from './chartworld.mjs'
import { decode } from '../web/keel.js'
import { Crust, deckRise, padRadius, rangeBearing, scatter } from '../web/crust.js'
import { service, serviceRoutes, waysides } from '../web/yardroads.js'

const resource = (suffix) => readFile(new URL('../web/media/descent/rangeport.' + suffix, import.meta.url))
const rig = JSON.parse(await resource('json'))
const raw = await resource('bin')
const { layers, wear } = decode(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), null)
const hosts = ['tower', 'hangar', 'fuel', 'reef', 'array']
const buildings = [...hosts, 'concourse']
const facilities = [...buildings, ...waysides.map(({ stop }) => 'kerb' + stop)]
const parents = { radar: 'tower', hoist: 'hangar', tracking: 'array', cloche: 'reef' }
const limits = { deck: [deckRise, padRadius] }
const charts = await chartworld('terrainProof')
assert.equal(serviceRoutes.length, buildings.length)
const terminals = new Map(serviceRoutes.map(([, , x, z]) => [x + ',' + z, [x, z]]))
let surveys = 0
for (const [chart, rows] of charts) {
  const c = new Crust(chart)
  const server = rows[0][4].filter((o) => o.kind === 5)
  assert.equal(server.length, facilities.length)
  for (const site of chart.sites) {
    const local = []
    scatter(c, site.at, 136, (o) => {
      if (o.kind === 5) local.push(o)
    })
    assert.equal(local.length, facilities.length)
    for (const [i, o] of local.entries()) {
      const name = facilities[i],
        ref = server[i]
      const dims = [ref.rise, ref.width]
      const slot = name === 'concourse' ? name + c.terrain : name
      limits[slot] ??= dims
      assert.deepEqual(limits[slot], dims)
      assert.deepEqual([o.rise, o.width, o.salt, ref.salt], [...dims, i, i])
      const bounds = waysides[i - buildings.length]?.bounds
      const [x, y, z] = bounds
        ? [bounds[0], 0, -bounds[1]]
        : name === 'concourse'
          ? [30, 0, 76]
          : rig.units[name]
      assert.equal(y, 0)
      if (bounds) assert.deepEqual(bounds.slice(2), dims)
      else assert.deepEqual(terminals.get(x + ',' + z), [x, z])
      const e = rangeBearing(site.at, o.at, c.R)
      const serverOffset = rangeBearing(chart.sites[0].at, ref.at, c.R)
      for (const { range, az } of [e, serverOffset])
        assert.ok(Math.hypot(range * Math.sin(az) - x, range * Math.cos(az) + z) < 0.00001)
    }
    surveys++
  }
}
assert.ok(surveys > 0)
for (const [a, b, x, z] of serviceRoutes) {
  const d = Math.hypot(x - a, z - b)
  for (let j = 0; j <= 80; j++)
    for (const k of [-3.5, 0, 3.5]) {
      assert.ok(
        service(a + ((x - a) * j) / 80 + (k * (b - z)) / d, b + ((z - b) * j) / 80 + (k * (x - a)) / d),
      )
    }
}
// The side edges of the concrete fan are outside the ordinary verge.
for (let x = 13; x <= 26; x += 0.25) {
  const width = Math.min(10.46, 11.3 - (x - 13) * 0.58)
  for (const z of [-width, width]) {
    assert.ok(
      service(74 + (-44 * x + 10 * z) / Math.hypot(44, 10), -42 + (10 * x + 44 * z) / Math.hypot(44, 10)),
    )
  }
}
assert.ok(!service(-44, 81))
const seen = layers.map((l) => new Uint8Array(l.index.count))
const stats = {}
let triangles = 0
for (const part of rig.parts) {
  const { group } = part,
    name = parents[group] || group
  const [height, radius] = limits[name]
  const [u, , v] = rig.units[name]
  const layer = +!!part.light
  const {
    index,
    attributes: { position },
  } = layers[layer]
  const [begin, n] = part.light || part.steel
  assert.ok(n > 0 && begin % 3 === 0 && n % 3 === 0 && begin + n <= index.count)
  const record = (stats[group] ??= { height: 0, radius: 0, panes: 0, lights: 0 })
  for (let i = begin; i < begin + n; i++) {
    assert.equal(seen[layer][i]++, 0)
    const ref = index.getX(i)
    const x = position.getX(ref) * rig.scale - u,
      y = position.getY(ref) * rig.scale,
      z = position.getZ(ref) * rig.scale - v
    let distance = Math.hypot(x, z)
    if (group === 'radar' || group === 'tracking') {
      const [a, , b] = rig.units[group]
      distance = Math.hypot(x - a + u, z - b + v) + Math.hypot(a - u, b - v)
    } else if (group === 'hoist') {
      // A norm on a straight rail reaches its maximum at an end.
      for (const d of [-4.61, 4.61])
        distance = Math.max(distance, Math.hypot(x + d * Math.cos(0.2234766), z - d * Math.sin(0.2234766)))
    }
    assert.ok(
      distance <= radius + 0.003 && y <= height + 0.003,
      `${group} outside the obstacle at ${x},${y},${z}`,
    )
    record.height = Math.max(record.height, y)
    record.radius = Math.max(record.radius, distance)
    if (layer) record.lights++
    else if (wear[ref]) record.panes++
  }
  triangles += n / 3
}
assert.equal(triangles, rig.triangles)
for (const row of seen) assert.ok(row.every((v) => v === 1))
for (const name of [...hosts, 'radar', 'tracking']) assert.ok(stats[name].lights > 0)
for (const name of [...hosts, 'cloche']) assert.ok(stats[name].panes > 0)
for (const name of Object.keys(parents)) assert.ok(stats[name].radius > 0)
assert.ok(stats.deck.height >= deckRise - 0.02)
assert.deepEqual(new Set(rig.signs.map((s) => s.group)), new Set(hosts))
for (const {
  at: [x, y, z],
  width,
  yaw,
  group,
} of rig.signs) {
  const [a, , b] = rig.units[group]
  const [high, radius] = limits[group]
  for (const e of [-0.5, 0.5]) {
    assert.ok(Math.hypot(x - a + Math.sin(yaw) * width * e, z - b - Math.cos(yaw) * width * e) < radius)
    assert.ok(y + width * 0.089 < high)
  }
}
console.log({ triangles, surveys, signs: rig.signs.length, parts: Object.keys(stats).length })
