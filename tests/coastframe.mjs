// Compare an announced endpoint with a later snapshot on the server's
// clock. No browser timer is used to estimate how far the ship drifted.
import assert from 'node:assert/strict'
import { tau, step, stopFloor } from '../web/propulsion.js'

export function coastFrame(scene, drive) {
  const { inbound, phase = 0 } = scene.owner
  const exit = inbound.exit
  const frame = scene.frame + Math.round((1 - phase) * inbound.ticks)
  const time = tau(drive)
  const brake = Math.floor((time * Math.log(exit / stopFloor)) / step) + 1
  assert.ok(exit > stopFloor && time > 0 && frame > scene.frame)
  return (now = frame + brake) => {
    const ticks = now - frame
    assert.ok(Number.isInteger(ticks) && ticks >= 0, JSON.stringify({ now, frame, ticks }))
    const velocity = exit * Math.exp((-Math.min(brake, ticks) * step) / time)
    return {
      frame,
      stopMs: brake * step * 1000,
      speed: ticks >= brake ? 0 : Math.round(velocity),
      km: ((exit - velocity) * time) / 1000,
    }
  }
}

// Catch a gate arrival from the wire, both at emergence and during the
// remaining glide. Compare the nominal stand-off with the reconstructed
// exit point. The on-screen label reports the current range instead.
export async function gateArrival(p) {
  const glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
  return async (label = false) => {
    const sample = await p.evaluate(() => {
      const { frame, entities } = messages.scene
      const own = entities.find((e) => e.id === messages.self.id)
      const gate = entities.find((e) => e.kind === 'gate')
      return { frame, gap: window.testGap(own,gate), speed: messages.self.speed,
        count: entities.filter(e=>e.kind==='gate').length,
        readout: document.querySelector('#subject')?.innerText }
    })
    const coast = glide(sample.frame)
    assert.equal(sample.count,1)
    assert.equal(sample.speed,coast.speed)
    assert(Math.abs(sample.gap + coast.km - 7.8) < .012, JSON.stringify({sample,coast}))
    if (label) {
      const value = sample.readout.match(/距门缘 ([\d.]+) km/)
      assert.ok(value,sample.readout)
      // Two-decimal display, sampled up to one simulation tick earlier.
      const previous = glide(Math.max(coast.frame, sample.frame - 1))
      const measured = Number(value[1])
      assert(measured >= sample.gap-.006 && measured <= sample.gap+(coast.km-previous.km)+.006, JSON.stringify({sample,coast,previous}))
    }
    return sample
  }
}
