import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'

// Public protocol, no fixtures. A station has no local ore. Even when a
// different ore dominates the belt the server exposes mixed outcrops.
export async function belt(p, way) {
  const { sector: z } = p.scene
  const dest = way ?? stars[z.id].belts.find((a) => a[1] === 0)?.[0] ?? stars[z.id].belts[0][0]
  if (dest !== (z.orbit || 0)) {
    await p.wait(() => !p.self.docked && p.self.energy >= 60 && !['slip', 'cross'].includes(p.self.action))
    p.send('transferOrbit', { origin: z.id + 1, item: z.orbit || 0, value: dest })
    await p.wait(
      () => p.scene.sector.orbit === dest && p.self.action === 'idle',
      53000,
      'independent asteroid belt',
    )
  }
  const distance = (e) => Math.hypot(e.x - p.me().x, e.y - p.me().y, (e.z || 0) - (p.me().z || 0))
  const rocks = p.scene.entities.filter((e) => e.kind === 'asteroid' && !e.variant && e.hp > 0)
  assert.ok(rocks.length > 0)
  return rocks.sort((a, b) => distance(a) - distance(b))[0]
}
export async function findContact(p) {
  const near = (kind) => p.scene.entities.find((e) => e.kind === kind && e.hp !== 0)
  const foe = () => near('pirate') || near('raider') || near('warden')
  if (!foe() && !p.scene.rift) {
    if (!near('breach')) {
      await p.wait(() => p.self.energy >= 18)
      p.send('scan')
      await p.wait(() => near('breach'), 20000, 'reveal a shared rift')
    }
    p.send('breach', { target: near('breach').id, value: 1 })
    if (!p.self.boost && p.self.energy >= 50) p.send('boost')
  }
  await p.wait(() => foe(), 60000, 'public encounter')
  return foe()
}
