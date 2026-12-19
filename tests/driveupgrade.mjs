// With SW_EARLIER_DRIVE, test the new UI on the running predecessor,
// then drain it and boot the new engine on the same sealed test profile.
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { resolve } from 'node:path'
import { game } from './harness.mjs'
const previous = process.env.SW_EARLIER_DRIVE
const ranks = Array(12).fill(0)
ranks[0] = 2
ranks[11] = 1
const old = { active: 0, devices: (1 << 3) | (1 << 5), installed: [[3, 5]], ranks }
await game(
  async (pilot, errors, companion, upgrade) => {
    if (previous) {
      const u = await pilot(1280, 800, 0)
      await u.wait(() => messages.brief?.career?.ranks?.length === 12)
      assert.equal(await u.p.locator('#drive-tab').isVisible(), false)
      await u.open('ship')
      assert.equal(await u.p.locator('.drive-profile').count(), 0)
      await u.close()
      assert.equal(await u.p.evaluate(() => messages.self.maxSpeed), 2370)
      await u.p.close()
      const [s] = await upgrade()
      assert.deepEqual(s.Career.ranks, ranks)
      assert.deepEqual(s.Career.installed[0].slice(0, 2), [3, 5])
    }
    const u = await pilot(1280, 800, 0)
    await u.wait(() => messages.brief?.stats?.drive)
    const state = await u.p.evaluate(() => ({
      r: messages.brief.career.ranks,
      d: messages.brief.stats.drive,
      m: messages.brief.career.installed[0],
    }))
    assert.deepEqual(state.r, [...ranks, ...Array(catalog.skills.length - ranks.length).fill(0)])
    assert.deepEqual(state.m.slice(0, 2), [3, 5])
    assert.equal(state.d.mass, 1584000)
    assert.equal(state.d.inertia, 1.5)
    assert.equal(state.d.cruise, 2480)
    await u.click('#drive-tab')
    await u.click('[data-thrust="100"]')
    await u.wait(() => messages.self.action === 'cruise' && messages.self.speed >= 430)
    const t = await u.p.evaluate(() => messages.self.speed)
    assert(t < state.d.cruise && t > 0)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      previous ? 'old binary and live browser, sealed upgrade' : '12-rank checkpoint',
      state.d,
      t,
    )
  },
  { states: [{ Career: old }], serverBinary: previous ? resolve(previous) : undefined, gpu: false },
)
