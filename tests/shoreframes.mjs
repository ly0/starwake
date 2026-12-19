// Capture arrival before a camera transition, screenshot or poll can
// mistake the first metres of coasting for an error in the landing slot.
import assert from 'node:assert/strict'
import { tau } from '../web/propulsion.js'

export async function checkGateCoast(page, system, gate, expected) {
  const [q, drive] = await page.evaluate(
    ([id, g]) => [gateSamples.find((x) => x.system === id && x.gate === g), messages.brief.stats.drive],
    [system, gate],
  )
  assert.ok(q && q.drop && q.frame > q.drop.frame, JSON.stringify(q))
  // A transfer commits after both grids have published this tick. Its
  // first visible position includes at least one integrated sublight step.
  const seconds = (q.frame - q.drop.frame) * 0.2
  const timeConstant = tau(drive)
  const speed = q.drop.exit * Math.exp(-seconds / timeConstant)
  const coast = ((q.drop.exit - speed) * timeConstant) / 1000
  assert.equal(q.speed, Math.round(speed))
  assert.ok(
    Math.abs(q.distance + coast - expected) < 0.009,
    JSON.stringify({ q, expected, coast, seconds }),
  )
  return q
}
export function watchGateArrivals(page) {
  return page.addInitScript(() => {
    window.gateSamples = []
    let drop
    window.testOnSnapshot = (q) => {
      if (q.type !== 'scene' || !q.owner) return
      if (q.owner.action === 'cross' && q.owner.inbound) {
        const f = q.owner.inbound
        drop = { frame: q.frame + Math.round((1 - q.owner.phase) * f.ticks), exit: f.exit }
        return
      }
      const gate = q.entities.find((e) => e.kind === 'gate')
      const me = q.entities.find((e) => e.id === q.owner.id)
      if (!me || !gate || gateSamples.at(-1)?.frame === q.frame) return
      const distance =
        Math.hypot(me.x - gate.x, me.y - gate.y, (me.z || 0) - (gate.z || 0)) - gate.rimM / 1000
      gateSamples.push({
        drop,
        frame: q.frame,
        gate: gate.id,
        system: q.sector.id,
        speed: q.owner.speed,
        distance,
      })
    }
  })
}
