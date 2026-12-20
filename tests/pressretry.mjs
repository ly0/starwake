import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { bench, ctl } from './pressdesk.mjs'

let tries = 0
await game(
  async (pilot) => {
    const u = await pilot(1350, 860)
    if (!(await u.p.evaluate(() => messages.self.docked))) await u.dock()
    const b = bench(u)
    await b.open()
    await b.enabled('buy')
    const btn = u.p.locator(ctl('restore'))
    await btn.waitFor()
    await b.act('refresh')
    await b.enabled('buy')
    await u.p.waitForTimeout(850)
    assert.equal(tries, 1)
    await u.snapshot('retry')
    await btn.click()
    await u.wait(() => document.querySelector('.pb-bed[data-mounted] canvas'))
    assert.equal(tries, 2)
    assert.ok(!(await btn.isVisible()))
    await b.act('inspect')
    await u.wait(() => document.querySelectorAll('.pb-bearings [data-task="role"]').length > 2)
    await u.snapshot('recovered')
    console.log('PASS failed rig request stayed on the still image until a manual retry restored the 3D bed')
  },
  {
    prepare: async (p) => {
      await p.route('**/media/assembly/1.bin', (route) =>
        ++tries === 1
          ? route.fulfill({
              body: Buffer.alloc(8),
              status: 200,
              contentType: 'application/octet-stream',
              headers: { 'cache-control': 'no-store' },
            })
          : route.continue(),
      )
    },
  },
)
