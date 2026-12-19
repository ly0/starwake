// The peer is safely above the port, on a bearing that would put the
// other pilot into a station if the peer's velocity were copied blindly.
import { inbound, x, y } from './apronfix.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const waiting = inbound(7)
const ids = ['u0000000000003140', 'u0000000000003141']
await game(
  async (pilot, errors, companion) => {
    const peer = await companion(1)
    const { p, click, wait, snapshot } = await pilot(1520, 914, 0)
    let release,
      arrived = false
    const delay = new Promise((r) => {
      release = r
    })
    let calls = 0
    await p.route('**/fairways/site-0.bin', async (route) => {
      calls++
      if (!arrived) await delay
      await route.continue()
    })
    await click('#rows [data-select="' + ids[1] + '"]')
    peer.send('cruise', { origin: 1, mode: 'along', x, y, z: 0, value: 100 })
    await click('.meet-link')
    await wait(() => document.querySelector('#passing .pass-status').textContent.includes('读取轮廓'))
    assert(await p.locator('[data-pass=match]').isDisabled())
    assert(await p.locator('#pass-second').isDisabled())
    await p.waitForTimeout(450)
    assert.equal(calls, 1)
    arrived = true
    release()
    await wait(() => document.querySelector('[data-pass=match]:enabled'))
    await click('[data-path=matched]')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await wait(() => document.querySelector('#passing .pass-status').textContent.includes('擦碰'))
    assert(await p.locator('[data-pass=match]').isDisabled())
    const row = p.locator('#passing [data-path=matched] span:last-child')
    assert.equal(await row.textContent(), '擦碰')
    assert.match(await p.locator('[data-path=brake] span:last-child').textContent(), /km$/)
    await snapshot('parallel-contact')
    await peer.close()
    await wait(() => document.querySelector('#passing').hidden)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    assert.equal(calls, 1)
    assert.deepEqual(errors, [])
    console.log(
      'PASS held chart request, no speculative order, one fetch, 3D station contact defeats unsafe match, clear on exit',
    )
  },
  { states: [waiting, { ...waiting, Z: 9 }], pilotIds: ids },
)
