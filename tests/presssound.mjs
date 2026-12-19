// Render into a private buffer, never change the computer's volume.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { pressSignal } from '../web/pressdata.js'

const desk = { type: 'press', ledger: { ref: 2 } }
const job = { type: 'brief', production: [{ id: 3 }] }
const ready = { type: 'brief', production: [{ id: 3, ready: true }] }
assert.equal(pressSignal(null, ready), '')
assert.equal(pressSignal(ready, ready), '')
assert.equal(pressSignal(job, ready), 'pressReady')
assert.equal(pressSignal(job, { ...ready, production: [{ id: 4, ready: true }] }), '')
for (const [op, expected] of Object.entries({
  make: 'pressEngage',
  me: 'pressResearch',
  te: 'pressResearch',
  adapt: 'pressResearch',
  copy: 'pressResearch',
  invent: 'pressResearch',
  deliver: 'pressCollect',
  redeem: '',
  pack: '',
  buy: '',
  cancel: '',
})) {
  const result = { type: 'press', done: op, ledger: { ref: 3 } }
  assert.equal(pressSignal(desk, result), expected)
  assert.equal(pressSignal(result, result), '')
  assert.equal(pressSignal(null, result), '')
  assert.equal(pressSignal(desk, { ...result, done: '' }), '')
}
assert.equal(
  pressSignal(desk, { type: 'press', done: 'deliver', ledger: { ref: 3, log: [{ mode: 'lost' }] } }),
  'pressEmpty',
)
await game(
  async (pilot) => {
    const { p } = await pilot(1240, 780)
    const levels = await p.evaluate(async () => {
      const { synth } = await import('./score.js')
      const values = []
      const effects = ['pressEngage', 'pressResearch', 'pressReady', 'pressCollect', 'pressEmpty']
      for (const fx of effects) {
        const rate = 32000
        const ctx = new OfflineAudioContext(2, rate * 1.5, rate)
        const audio = synth(ctx, false)
        audio.master.gain.value = 0.9
        audio.cue(fx)
        const buffer = await ctx.startRendering()
        let peak = 0,
          energy = 0,
          width = 0
        const a = buffer.getChannelData(0)
        const b = buffer.getChannelData(1)
        for (let i = 0; i < a.length; i++) {
          peak = Math.max(peak, Math.abs(a[i]), Math.abs(b[i]))
          energy += a[i] * a[i] + b[i] * b[i]
          width += (a[i] - b[i]) ** 2
        }
        values.push({ fx, peak, energy, width })
      }
      return values
    })
    for (const test of levels)
      assert.ok(
        test.peak > 0.0005 && test.peak < 0.92 && test.energy > 0.0005 && test.width > 0,
        JSON.stringify(test),
      )
    assert.equal(new Set(levels.map((x) => x.energy.toPrecision(3))).size, 5)
    console.log(
      'PASS distinct five cues, quiet previews and reconnect, offline stereo peaks',
      levels.map((v) => +v.peak.toFixed(4)),
    )
  },
  { gpu: false },
)
