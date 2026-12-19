import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gatePlacements, receiverLens, receivingWindow } from '../web/receiving.js'
import { transitHeight } from '../web/gateevents.js'

const catalog = JSON.parse(await readFile('internal/sim/catalog.json', 'utf8'))
const gate = { x: -7.8, y: 10.4, kind: 'gate', id: 'door' }
const s = { id: 'a0', catalog, entities: [gate], scene: { reception: {} } }
const spans = [
  [320, 320],
  [375, 667],
  [390, 844],
  [640, 360],
  [820, 500],
  [1152, 648],
  [1920, 1080],
  [2600, 1440],
]
let samples = 0,
  tests = 0
for (const total of [0, 1, 2, 6, 12, 32, 72, 128, 256]) {
  for (let n = s.entities.length - 1; n < total; n++) {
    const v = 1 - (2 * (n + 0.5)) / 1392,
      r = 12 * Math.sqrt(1 - v * v),
      angle = 2.39996323 * n
    const a = 12 * v,
      b = r * Math.cos(angle),
      z = r * Math.sin(angle)
    s.entities.push({
      x: gate.x + a * 0.6 + b * 0.8,
      y: gate.y - a * 0.8 + b * 0.6,
      z,
      id: 'a' + n,
      kind: n >= 128 ? 'trader' : 'player',
      variant: n >= 128 ? 3 : 0,
      class: n % 8,
    })
  }
  const f = gatePlacements(s, gate)
  assert.equal(f.items.length, total)
  for (const q of f.items) {
    assert.ok(Math.abs(Math.hypot(q.depth, q.side, q.z) - 12) < 1e-8)
    assert.ok(Math.abs(q.side * f.scale) < 100 && Math.abs(q.z * f.scale) < 53)
    if (total > 1) assert.ok(q.nearest > 0.945)
  }
  for (const [w, h] of spans) {
    const screen = receivingWindow(w, h, [
      { left: 0, right: 150, top: 70, bottom: h - 38, width: 150, height: h - 108 },
      { left: w - 90, right: w, top: 0, bottom: 87, width: 90, height: 87 },
      { left: 20, right: w - 20, top: h - 93, bottom: h, width: w - 40, height: 93 },
    ])
    screen.focal = (h * 0.5) / Math.tan((Math.PI * (w < 900 ? 65 : 51)) / 360)
    for (let j = 0; j < 19; j++) {
      const yaw = -f.bearing + Math.sin(j * 2.3999) * 2.85,
        pitch = Math.sin(j * 1.64) * 1.48
      for (const focus of [null, 'a0']) {
        const c = receiverLens(f, screen, { yaw, pitch }, focus)
        assert.ok(Number.isFinite(c.x + c.y + c.z + c.range) && c.range > 0)
        assert.equal(c.n, focus && total ? 1 : total)
        tests++
        for (const p of f.items) {
          if (focus && focus !== p.e.id) continue
          for (const i of [-1, 1])
            for (const l of [-1, 1])
              for (const k of [-1, 1]) {
                const dx = p.e.x - c.x + i * 0.35 * p.hull,
                  dy = p.z - c.y + l * 0.35 * p.hull,
                  dz = -p.e.y - c.z + k * 0.35 * p.hull
                const a = dx * Math.cos(yaw) + dz * Math.sin(yaw)
                const t = dx * Math.sin(yaw) - dz * Math.cos(yaw)
                const b = dy * Math.cos(pitch) + t * Math.sin(pitch)
                const dep = c.range + t * Math.cos(pitch) - dy * Math.sin(pitch)
                const x = c.ox + (screen.focal * a) / dep,
                  y = c.oy - (screen.focal * b) / dep
                assert.ok(
                  dep > 0 && x >= screen.left && x <= screen.right && y >= screen.top && y <= screen.bottom,
                )
                samples++
              }
        }
      }
    }
  }
}
for (const z of [-12, -5.4, 0, 4.6, 12]) {
  const p = { z, km: 12 }
  for (const prop of ['arriving', 'packet', 'launch']) assert.equal(transitHeight({ ...p, [prop]: true }), z)
  assert.equal(transitHeight(p), z)
}
console.log(
  'PASS',
  tests,
  'receiving-camera poses,',
  samples,
  'hull projections and departure/arrival heights',
)

// Cross-check the hull and gate rims on the receiving sphere. A capital's
// centre is much farther than twelve kilometres from the transit beacon.
const { watchDistance } = await import('../web/profilelens.js')
let maximum = 0,
  wide = 0
for (const [i, h] of catalog.hulls.entries()) {
  for (const gateRim of [1100, 3300, 5100]) {
    const mouth = { ...gate, rimM: gateRim }
    const rimM = Math.ceil((h.radiusMM || 0) / 1000)
    const d = 12 + (rimM + gateRim) / 1000
    const pair = [-1, 1].map((sign, n) => ({
      kind: 'player',
      id: 'u' + n,
      class: i,
      rimM,
      x: mouth.x + sign * 0.48 * d,
      y: mouth.y - sign * 0.64 * d,
      z: sign * 0.6 * d,
    }))
    const field = gatePlacements({ ...s, entities: [mouth, ...pair] }, mouth)
    assert.equal(field.items.length, 2)
    for (const row of field.items) {
      assert.equal(row.hull, h.length / 1000)
      assert(Math.abs(row.radius - 12) < 1e-9)
      assert(Math.abs(row.nearest - 24 - 0.002 * gateRim) < 1e-9)
    }
    for (const [w, hp] of spans) {
      const screen = {
        left: 14,
        right: w - 14,
        top: hp * 0.35,
        bottom: hp * 0.56,
        focal: (hp * 0.5) / Math.tan((Math.PI * (w < 900 ? 65 : 51)) / 360),
      }
      for (const focus of ['u0', null]) {
        const lens = receiverLens(field, screen, { yaw: Math.PI * 0.2, pitch: -0.32 }, focus, gateRim / 1000)
        assert(Number.isFinite(lens.range) && lens.range > 0)
        const distance = watchDistance(lens, 1)
        assert.equal(lens.range, distance)
        maximum = Math.max(distance, maximum)
        wide++
        assert.equal(watchDistance(lens, 4), distance * 4)
      }
    }
  }
}
assert(maximum > 110)
console.log('PASS receiving spheres, gate rims and variable zoom', wide, 'max km', maximum)
