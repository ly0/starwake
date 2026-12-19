import { capsuleClass, capsuleModel, capsuleHull } from '../web/capspec.js'
import { modelCount, pilotHull } from '../web/shipkeys.js'
// Exhaustive stability of the jump from km positions to AU and back.
// Test fixture coordinates exercise the frame transform, independent of
// any server-side distribution of real traffic or active player accounts.
import { strict as assert } from 'node:assert'
import { silhouettes } from '../web/dockplans.js'
import { stars, gateDest, gateType } from '../web/galaxy.js'
import { leg, distanceDuring, KM_AU } from '../web/astrometry.js'
import { localFrame, starPosition, relative, fitsLocal, planeVector, metricStep } from '../web/nearspace.js'
import { installation, referencePlanet } from '../web/installation.js'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { footprint } from '../web/outlines.js'
import { readFileSync, statSync } from 'node:fs'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json', 'utf8'))
const hash = createHash('sha256')
const count = { gate: 0, station: 0, landmark: 0 }
const assets = new Set()
let maxErr = 0,
  maxGapErr = 0,
  maxDelta = 0,
  legs = 0
const me = { id: 'self', kind: 'player', x: 0.19, y: -5.37 }
const views = [
  [1370, 788],
  [651, 535],
  [320, 290],
]
for (const star of stars) {
  const id = star.id
  const extent = Math.max(...star.ways.map((w) => Math.hypot(w[0], w[1])))
  for (const [i, way] of star.ways.entries()) {
    const target = gateDest(star, i)
    const kind = target != null ? 'gate' : way[5] ? 'station' : 'landmark'
    count[kind]++
    const hub = { id: 'anchor', ...installation(star, i, catalog) }
    assert.equal(hub.kind, kind)
    if (!way[2]) {
      const { n, km } = referencePlanet(star, i)
      assert.ok(n >= 5 && n <= star.planets + 4 && km > 0)
      assert.ok(
        star.bodies
          .slice(0, star.planets)
          .every(([x, y, z]) => Math.hypot(x - way[0], y - way[1], z - way[6]) >= km),
      )
    }
    hash.update(
      `${id}/${i} ${hub.kind} ${hub.variant} ${Math.round(hub.x * 1000)} ${Math.round(hub.y * 1000)}\n`,
    )
    const local = { id: 'guard', kind: 'guard', x: 29.23, y: -91.84 }
    const s = {
      id: me.id,
      me,
      self: { action: 'idle' },
      scene: { sector: { id, orbit: i } },
      entities: [hub, me, local, { id: 'other', docked: true }, { id: 'remote', action: 'cross' }],
    }
    const f = localFrame(s, id)
    assert.equal(f.kind, kind)
    assert.equal(f.points.length, 3)
    assert.equal(localFrame(s, (id + 1) % stars.length), null)
    s.self.action = 'cross'
    assert.equal(localFrame(s, id), null)
    assert.equal(f.center.x, 0)
    assert.equal(f.center.y, 0)
    const n = starPosition(f, f.pilot)
    const projected = planeVector(way[0] / extent, way[1] / extent)
    const d = relative(f.pilot, f.center)
    // The chart locates the hub's centre. Operational distances use the
    // nearest point of the gate shell. Verify each metric independently.
    const center = Math.hypot(n[0] - way[0], n[1] - way[1], n[2] - way[6])
    const rim = target == null ? 0 : [1333, 2085, 2287][gateType(star, stars[target])]
    assert.equal(hub.rimM ?? 0, rim)
    assert.equal(d.center !== undefined, target != null)
    maxErr = Math.max(Math.abs((d.center ?? d.km) - center), maxErr)
    maxGapErr = Math.max(Math.abs(d.km - Math.max(0, center - rim / 1000)), maxGapErr)
    assert.equal(relative(f.center, f.pilot).km, d.km)
    for (const [w, h] of views) {
      const fit = fitsLocal(f, w, h)
      const step = metricStep(fit.k)
      assert.ok(step * fit.k >= 47.99 && step * fit.k <= 121)
      for (const p of [f.center, f.pilot]) {
        const x = (p.x - fit.x) * fit.k + w / 2,
          y = (p.y - fit.y) * fit.k + h / 2
        assert.ok(x >= 0 && x <= w && y >= 0 && y <= h)
        const k = 980 * extent
        const px = (projected[0] + p.x / extent - (projected[0] + fit.x / extent)) * k
        maxDelta = Math.max(maxDelta, Math.abs(px - (p.x - fit.x) * 980))
      }
    }
    const figure = footprint(hub, id, i, catalog)
    assert.ok(Number.isFinite(figure.wide) && figure.wide > 1)
    assets.add(figure.key)
    if (!i) continue
    const { au } = leg(id, 0, i)
    const r = { a: star, from: 0, to: i, at: au * 0.37, au }
    const k = (i + 1) % star.ways.length
    const x = star.ways[0],
      y = star.ways[i],
      other = star.ways[k]
    const dist = Math.hypot(...[0, 1, 6].map((j) => x[j] * 0.63 + y[j] * 0.37 - other[j]))
    assert.ok(Math.abs(distanceDuring(r, k) * KM_AU - dist) < 0.0001)
    assert.ok(Math.abs(distanceDuring(r, i) + distanceDuring(r, 0) - au) < 0.0000001)
    legs++
  }
}
const probe = execFileSync(
  'go',
  ['test', '-run', '^TestInstallationDigest$', '-v', '-count=1', './internal/sim'],
  { encoding: 'utf8' },
)
const check = probe.match(/Installation SHA256 ([0-9a-f]{64}) \((\d+)\)/)
assert.equal(+check[2], count.gate + count.station + count.landmark)
assert.equal(hash.digest('hex'), check[1])
console.log('PASS server and browser agree on all static installations', check[1])
const fleetCount = modelCount(catalog)
for (let i = 0; i < fleetCount; i++) {
  const e =
    i < 8 || i >= 8 + catalog.npcHulls.length
      ? { kind: 'player', class: i === capsuleModel ? capsuleClass : pilotHull(i) }
      : i === 8
        ? { kind: 'warden' }
        : i === 9
          ? { kind: 'guard' }
          : i === 10
            ? { kind: 'trader' }
            : i <= 12
              ? { id: 'p' + (i - 10), kind: 'pirate' }
              : i <= 15
                ? { kind: 'raider', variant: i - 12 }
                : i <= 18
                  ? { kind: 'trader', variant: i - 14 }
                  : { kind: 'guard', flag: ['sentry', 'marshal', 'police'][i - 19] }
  const f = footprint(e, 0, 0, catalog)
  assert.equal(f.key, 'ship' + i)
  const spec = i === capsuleModel ? capsuleHull : e.kind === 'player' ? catalog.hulls[e.class] : catalog.npcHulls[i - 8]
  assert.equal(f.km, spec.length / 1000)
  assets.add(f.key)
}
for (const key of assets) assert.ok(statSync('web/media/plan/' + key + '.webp').size > 1024)
assert.equal(assets.size, fleetCount + 5 + 3 + silhouettes.length)
for (const [i] of silhouettes.entries()) assert.ok(assets.has('port' + i))
assert.equal(count.gate, 11088)
assert.equal(count.station, 15206)
assert.ok(maxDelta < 0.014, 'screen-coordinate drift of ' + maxDelta + 'px')
assert.ok(maxErr < 0.00001)
assert.ok(maxGapErr < 0.00001)
console.log('PASS every local anchor, flight frame and plan image', count, {
  legs,
  maxErrKM: maxErr,
  maxGapErrKM: maxGapErr,
  maxMapErrorPx: maxDelta,
  profiles: assets.size,
})
