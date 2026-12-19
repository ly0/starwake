// Compare a visual estimate with actual 5 Hz owner velocity. Change a single
// plate, a drive grade or a trained rank at a time, always on the same hull.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { starter, pack } from '../web/fitdata.js'

const trial = [
  [77, 0, 1],
  [77, 85, 1],
  [77, 85 + 128, 1],
  [80, 0, 4],
  [81, 0, 4],
  [82, 0, 4],
  [77, 0, 4],
]
const states = trial.map(([engine, plate, training], i) => {
  const q = starter({ catalog })
  q.slots[8] = engine
  q.slots[17] = plate
  const ranks = catalog.skills.map((x, j) => (j === 3 ? 2 : j === 13 ? training : 0))
  return {
    X: 5,
    Y: 4,
    Z: 0.05,
    Sector: i,
    Career: { ranks, equipment: { order: 1, ships: [pack(q)], paid: [(1 << 8) | (plate ? 1 << 17 : 0)] } },
  }
})
function predicted(d, hot) {
  const t = ((hot ? d.hotMass : d.mass) * d.inertia) / 1e6
  const speed = hot ? d.peak : d.cruise
  // Solve v² + (tau*v²/r)² = V² by bisection. At this radius
  // the difference between the continuous and 5 Hz solutions is < 2 m/s.
  let a = 0,
    b = speed
  for (let i = 0; i < 48; i++) {
    const u = (a + b) / 2
    if (Math.hypot(u, (t * u * u) / 5000) > speed) b = u
    else a = u
  }
  return 0.96 * a
}
await game(
  async (pilot, errors) => {
    const estimates = []
    const measuring = []
    for (const [i, [engine, plate]] of trial.entries()) {
      const { p, wait, click, snapshot } = await pilot(1512, 945, i)
      const dial = p.locator('#helm-rose .cr-detail')
      const inspect = async (hot) => {
        const text = await dial.innerText()
        const speed = Number(text.match(/(\d+) m\/s/)?.[1])
        assert.equal(text.startsWith('加力'), hot, text)
        assert.ok(
          Math.abs(predicted(d, hot) - speed) < 3,
          JSON.stringify({ text, d, predicted: predicted(d, hot) }),
        )
        return speed
      }
      const key = (k) => p.keyboard.press(k)
      const d = await p.evaluate(() => messages.brief.stats.drive)
      assert.equal(d.mass, plate ? 1410000 : 1200000)
      await click('#rows [data-select=port]')
      await key('Backquote')
      await key('w')
      const cold = await inspect(false)
      await key('Escape')
      await key('Alt+F1')
      await wait(() => messages.self.boost > 0, null, 3000)
      await key('Backquote')
      await key('w')
      const hot = await inspect(true)
      assert.ok(hot > cold)
      estimates.push([cold, hot])
      if (i < 2) {
        await snapshot('boost-' + i)
        await key('Enter')
        await wait(() => messages.self.action === 'orbit' && messages.self.orbitKm === 5)
        measuring.push({ i, p, cold })
      } else if (i === 4) {
        await snapshot('fleet')
        await wait(
          () => !messages.self.boost && !document.querySelector('.cr-detail').textContent.startsWith('加力'),
        )
        assert.equal(await inspect(false), cold)
        assert.equal(await p.evaluate(() => messages.self.action), 'idle')
        await p.close()
      } else await p.close()
      console.log('PASS prediction', catalog.hardware[engine].name, d.mass, d.hotMass, d.peak, { cold, hot })
    }
    const [[base, standard], [heavy, heavyHot], offline, [, premium], [, fleet], [, rescue], [, skilled]] =
      estimates
    assert.ok(heavy < base && heavyHot < standard && standard < skilled && skilled < premium)
    assert.deepEqual(offline, [heavy, heavyHot])
    assert.ok(fleet > premium && rescue < premium)
    for (const { i, p, cold } of measuring) {
      await p.waitForFunction(
        (estimate) => {
          const m = messages.self
          return !m.boost && m.helm?.motion && Math.abs(Math.hypot(...m.helm.motion) / 1000 - estimate) < 5
        },
        cold,
        { timeout: 30000 },
      )
      const samples = []
      for (let k = 0; k < 6; k++) {
        await p.waitForTimeout(275)
        const [v, gap] = await p.evaluate(() => {
          const { scene, self } = messages
          const at = (id) => scene.entities.find((e) => e.id === id)
          return [Math.hypot(...self.helm.motion) / 1000, window.testGap(at(self.id), at('port'))]
        })
        assert.ok(Math.abs(v - cold) < 9 && Math.abs(gap - 5) < 0.06, JSON.stringify({ v, gap, cold }))
        samples.push(v)
      }
      console.log('PASS stable orbit', i, cold, Math.min(...samples), Math.max(...samples))
      await p.close()
    }
    assert.deepEqual(errors, [])
  },
  { gpu: false, states },
)
