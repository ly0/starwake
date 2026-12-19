import { game } from './harness.mjs'
import { stars, gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'
// Start at the receiving side of three different fixed exits. The local
// placement is checked independently in TestGeographyOrbitGateAndArrival.
const sample = [
  [64, 0],
  [0, 1],
  [0, 64],
  [0, 16],
  [0, 224],
  [224, 0],
]
const states = sample.map(([id, other]) => {
  // Use the real former landing pads. Restoration must migrate to the
  // new reciprocal gate and preserve the original expiry.
  const a = stars[id]
  const order = a.links.indexOf(other)
  const oldPorts = a.ways
    .map((w, j) => [w[5], j])
    .filter(([office]) => office > 1)
    .sort((a, b) => a[0] - b[0])
  const z = order < 3 ? 0 : oldPorts[(order - 3) % oldPorts.length][1]
  const [x, y] = order === 0 ? [-11.1, 21.45] : order === 2 ? [-18.85, 20.3] : [-7.1, 26.1]
  return {
    Sector: id,
    Orbit: z,
    X: x + 1.92,
    Y: y - 0.56,
    Entry: { steps: 175, until: Math.floor(Date.now() / 1000) + 35 },
  }
})
await game(
  async (pilot) => {
    for (const [i, [id, dest]] of sample.entries()) {
      const { p, wait, snapshot } = await pilot(1512, 874, i)
      await wait((n) => messages.scene.sector.id === n, id)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), gateWay(id, dest))
      const d = await p.evaluate((to) => {
        const q = messages.scene.entities,
          gate = q.find((e) => e.kind === 'gate' && e.variant === to + 1)
        const me = q.find((e) => e.id === messages.self.id)
        return {
          center: Math.hypot(me.x - gate.x, me.y - gate.y, (me.z||0)-(gate.z||0)),
          rim: gate.rimM/1000, gap: window.testGap(me, gate),
        }
      }, dest)
      // Legacy pads keep the old physical centre distance. Only a new
      // passage uses the 12 km clearance beyond the transit boundary.
      assert.ok(Math.abs(d.center - 12) < 0.02)
      assert.ok(d.rim > 1 && Math.abs(d.gap - (12 - d.rim)) < 0.02)
      await p.waitForTimeout(1450)
      await snapshot('receive-' + i)
      await p.keyboard.press('h')
      await p.waitForTimeout(220)
      await snapshot('receive-wide-' + i)
      await p.close()
    }
  },
  { states },
)
