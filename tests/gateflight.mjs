// Compare the actual decoded owner frames. No simulation or UI state injection.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
const states = [{}, {}, {}]
const prepare = (p) =>
  p.addInitScript(() => {
    window.trip = []
    window.testOnSnapshot = (q) => {
      if (q.type !== 'scene' || !q.owner || trip.at(-1)?.f === q.frame) return
      const m = q.owner
      const a = q.entities.find((x) => x.id === m.id)
      const b = q.entities.find((x) => x.kind === 'gate')
      const d = a && b ? Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)) - b.rimM/1000 : null
      trip.push({
        f: q.frame,
        id: q.sector.id,
        way: q.sector.orbit || 0,
        mode: m.gateMode,
        task: m.action,
        v: m.speed,
        r: m.orbitKm,
        d,
        stay: q.reception?.[m.id],
      })
    }
  })
await game(
  async (pilot, errors) => {
    const all = await Promise.all(states.map((_, i) => pilot(1560, 936, i)))
    const [hand, auto, queue] = all
    const select = async (c) => {
      await c.click('#tabs [data-filter=system]')
      await c.click('#directory-tabs [data-directory="0"]')
      await c.click('#rows [data-address="16"]')
    }
    await Promise.all([
      select(hand),
      (async () => {
        await auto.open('map')
        await auto.p.locator('.route-find input').fill('#16')
        await auto.p.locator('.route-find input').press('Enter')
        await auto.wait(() => document.querySelector('.route-summary')?.textContent.includes('1 跳'))
      })(),
      (async () => {
        await select(queue)
        await queue.click('#subject [data-flyto=landing]')
        await queue.click('#approach-plan [data-km="10"]')
        await queue.wait(() => document.querySelector('.fp-lane')?.dataset.range === '10')
      })(),
    ])
    await Promise.all([
      hand.p.keyboard.press('d'),
      auto.click('.route-summary .btn'),
      queue.click('#approach-plan [data-begin]'),
    ])
    await Promise.all(all.map((c) => c.wait(() => messages.self.action === 'cross')))
    await queue.wait(() => !!document.querySelector('#banner [data-act=queueGate]'))
    await queue.p.keyboard.press('d')
    for (const [i, c] of all.entries()) {
      const mode = ['manual', 'auto', 'queued'][i]
      await c.wait((m) => messages.self.gateMode === m, mode)
      assert.equal(await c.p.evaluate(() => messages.self.orbitKm), i ? 10 : 2)
      await c.snapshot('through-' + mode)
    }
    await Promise.all(
      all.map((c, i) =>
        i === 0
          ? c.wait(() => messages.scene.sector.id === 16, null, 26000)
          : c
              .wait(() => messages.self.action === 'jump' && messages.self.speed > 30, null, 26000)
              .then(() => c.snapshot('thrust-' + i)),
      ),
    )
    await Promise.all(
      all.map((c) =>
        c.wait(() => messages.scene.sector.id === 16 && !!messages.scene.reception?.[messages.self.id]),
      ),
    )
    const rows = []
    for (const [i, c] of all.entries()) {
      const record = await c.p.evaluate(() => trip)
      const approach = record.filter((r) => r.task === 'jump' && r.id === 0 && r.d != null)
      const reception = record.find((r) => r.id === 16 && r.d != null)
      console.log('flight', i, 'approach', approach.length, approach[0], approach.at(-1), 'exit', reception)
      rows.push(record)
      assert.ok(Math.abs(reception.d - 12) < 0.012 && reception.stay > 270)
      assert.equal(reception.task, 'idle')
      assert.ok(record.some((r) => r.task === 'cross' && r.r === (i ? 10 : 2)))
      if (i === 0) {
        assert.ok(approach.length <= 1)
        assert.ok(approach.every((r) => r.d <= 2.51 && r.v === 100))
      } else {
        assert.ok(approach.length >= 24)
        // Flight exits at 100 m/s. Integrate sublight thrust from the
        // exit tick even if the browser missed a scene update.
        for (let j = 0; j < 5; j++) {
          const t = (approach[j].f - record.filter((r) => r.task === 'cross').at(-1).f) * 0.2
          const fraction = 1 - Math.exp(-t / 1.8)
          assert.equal(approach[j].v, Math.round(100 + 1700 * fraction))
          assert.ok(Math.abs(approach[j].d - (10 - 1.8 * t + 1.7 * 1.8 * fraction)) < 0.013)
        }
        assert.ok(approach.at(-1).d < 3 && approach.at(-1).d > 2.48)
        for (let j = 1; j < approach.length; j++) {
          assert.ok(approach[j].d <= approach[j - 1].d + 0.012)
          assert.ok(approach[j - 1].d - approach[j].d < (approach[j].f - approach[j - 1].f) * 0.36 + 0.02)
        }
      }
    }
    if (process.env.SW_TEST_ARTIFACTS)
      writeFileSync(join(process.env.SW_TEST_ARTIFACTS, 'flight.json'), JSON.stringify(rows))
    assert.deepEqual(errors, [])
    console.log(
      'PASS manual gate, automatic route, preserved stand-off and queue, all three arrived at 12 km',
    )
  },
  { states, prepare, gpu: process.argv.includes('--gpu') },
)
