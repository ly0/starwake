import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
for (const key of ['sunforge', 'sunforgePod']) {
  const pod = key === 'sunforgePod'
  const seed = await chartworld(key)
  const [owner] = seed.pilotIds
  for (const user of seed.states) user.Law = { weapons: Math.floor(Date.now() / 1000) + 95 }
  seed.prepare = async (p) => {
    await p.emulateMedia({ reducedMotion: 'reduce' })
    if (pod)
      await p.addInitScript(() => {
        localStorage.swSaver = 'true'
      })
  }
  await game(async (pilot, errors) => {
    const [self, watch] = await Promise.all([pilot(1480, 864, 0), pilot(1340, 860, 1)])
    const get = (u) =>
      u.p.evaluate(() => ({
        fx: document.querySelector('#world')?.dataset.plating,
        active: document.querySelector('#world')?.dataset.brokenHulls,
        depth: document.querySelector('#world')?.dataset.depth,
        chart: document.querySelector('#damage-desk canvas')?.dataset.ship,
        count: document.querySelector('#damage-desk canvas')?.dataset.points,
        hp: [messages.self.shield, messages.self.hull, messages.self.breach],
      }))
    try {
      await self.wait(() => document.querySelector('#world').dataset.plating?.endsWith('/0/0'))
      for (const u of [self, watch]) {
        await u.p.keyboard.press('Alt+s')
        await u.wait(() => document.querySelector('#damage-desk canvas[data-ship]'))
      }
      const a = await get(self)
      assert(+a.count > 0 && +a.fx.split('/')[1] > 0)
      assert.equal(a.chart, pod ? '214' : '152')
      if (pod) assert.equal(a.depth, 'linear')
      await self.snapshot(key + '-still')
      await watch.p.keyboard.press('Escape')
      const row = '#rows [data-select="' + owner + '"]'
      await watch.p.locator(row).first().click()
      await watch.p.keyboard.press('v')
      await watch.wait(() => +document.querySelector('#world').dataset.brokenHulls > 0, null, 11000)
      const b = await get(watch)
      assert.equal(b.fx, undefined)
      assert.equal(b.count, '0')
      assert.equal(b.active, '1')
      assert.equal(a.active, undefined)
      assert.equal(await watch.p.evaluate(() => messages.self.sensors?.tracks?.length || 0), 0)
      if (pod) {
        await watch.p.mouse.move(603, 420)
        await watch.p.mouse.wheel(0, -1500)
        await watch.wait(() => document.querySelector('#world').dataset.brokenHulls === '1')
      }
      await watch.p.waitForTimeout(970)
      await watch.snapshot(key + '-observer')
      const steady = await get(watch)
      assert.equal(steady.active, '1')
      assert.equal(steady.fx, undefined)
      console.log(
        'PASS',
        key,
        'two matching models, one damaged; observed without a lock. Owner',
        a,
        'observer',
        b,
      )
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(await get(self), await get(watch), errors.slice(0, 3))
      await watch.snapshot(key + '-lost')
      throw e
    }
  }, seed)
}
