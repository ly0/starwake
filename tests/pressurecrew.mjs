// Both pilots have the protected boss in their overview. A closer ship
// takes over aggro. Old beams are still visible when the boss starts its
// next scan, but only the new prey should be warned.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const field = await chartworld('operation-3')
const partner = structuredClone(field.states[0])
partner.X -= 2
partner.Y += 7
await game(
  async (pilot, errors) => {
    const a = await pilot(1520, 868, 0)
    await a.wait(() => messages.scene.rift?.objective?.marks?.some((n) => n.role === 'core'))
    const core = await a.p.evaluate(
      () => messages.scene.rift.objective.marks.find((m) => m.role === 'core').id,
    )
    const observe = (page) =>
      page.evaluate((id) => {
        const stats = (window.boss = { peer: 0, bursts: 0, reports: 0, falseAlarms: 0, alert: 0 })
        const row = () => document.querySelector('#rows .row[data-select="' + id + '"]')
        window.testOnSnapshot = (m) => {
          if (m.type === 'battle')
            for (const v of m.rows)
              if (v.peer === id && v.way === -1 && v.hp.some(Boolean)) stats.reports++
          if (m.type === 'scene')
            requestAnimationFrame(() => {
              const e = messages.scene.entities.find((e) => e.id === id)
              if (!e?.target || !row()) return
              if (e.target === messages.self.id) {
                if (row().dataset.pressure === 'active') stats.alert++
              } else {
                stats.peer++
                if (row().dataset.pressure) stats.falseAlarms++
              }
            })
        }
        new MutationObserver((records) => {
          for (const m of records)
            for (const n of m.addedNodes)
              if (n.classList?.contains('pressure-echo') && n.closest('.row') === row()) stats.bursts++
        }).observe(document.querySelector('#rows'), { childList: true, subtree: true })
      }, core)
    const row = (u) => u.p.locator(`#rows [data-select="${core}"]`)
    await observe(a.p)
    await a.wait(() => window.boss.reports > 0 && window.boss.bursts > 0)
    assert.equal(await row(a).getAttribute('data-pressure'), 'active')
    const b = await pilot(1480, 820, 1)
    await observe(b.p)
    try {
      await a.wait(() => window.boss.peer > 2)
      await b.wait(() => window.boss.reports >= 3)
      await a.wait((id) => !document.querySelector('#underfire [data-select="' + id + '"]'), core)
      assert.equal(await row(a).getAttribute('data-pressure'), null)
      assert.equal(await row(b).getAttribute('data-pressure'), 'active')
      assert.equal(await row(a).locator('.attention-pin').count(), 0)
      assert.equal(await row(b).locator('.attention-pin').count(), 1)
      for (const p of [a, b]) {
        const sample = await p.p.evaluate(() => window.boss)
        console.log(p === a ? 'previous prey' : 'new prey', sample)
        assert.equal(sample.bursts, sample.reports)
        assert.equal(sample.falseAlarms, 0)
        assert(sample.alert > 0)
        if (p === a) assert(sample.peer > 25)
        await p.snapshot(p === a ? 'passed' : 'received')
      }
      assert.deepEqual(errors, [])
      console.log('PASS private damage and aggro transfer in one operation')
    } catch (e) {
      for (const p of [a, b]) console.log(await p.p.evaluate(() => window.boss))
      throw e
    }
  },
  {
    ...field,
    states: [...field.states, partner],
    pilotNames: ['寒潮', '停云'],
    gpu: false,
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
