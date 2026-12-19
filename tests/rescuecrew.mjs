import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { setTimeout as delay } from 'node:timers/promises'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const ids = ['u0000000000000041', 'u0000000000000042', 'u0000000000000043', 'u0000000000000044']
const when = async (test, seconds = 15) => {
  const end = performance.now() + seconds * 1000
  while (!test()) {
    assert(performance.now() < end, 'Timed out waiting for ' + test)
    await delay(35)
  }
}
await game(
  async (pilot, errors, companion) => {
    const b = await companion(1),
      c = await companion(2, 's1'),
      foreign = await companion(3)
    const { p, wait, snapshot, click } = await pilot(1640, 998, 0)
    const op = (name) => '#rescue [data-rx=' + name + ']'
    const seat = (n) => '#rescue [data-slot="' + n + '"]'
    // The recall button remains enabled for the current pilot. A fast
    // companion can already see the return while this browser is still
    // showing "撤回". Wait for this client's empty berth and "接驳".
    const ready = async (n) =>
      wait(
        ([q, i]) => {
          const row = document.querySelector(q),
            pod = messages.scene?.rescue?.pods[i]
          return (
            row &&
            !row.disabled &&
            row.textContent.trim() === '接驳' &&
            pod &&
            !pod.owner &&
            !pod.done &&
            !pod.back
          )
        },
        [seat(n), n],
        37000,
      )
    const log = () =>
      p.evaluate(() => [messages.self.credits, messages.brief.career.rescue, messages.scene.rescue])
    await click('#call-rescue')
    await click(op('answer'))
    await wait(() => messages.scene.rescue && document.querySelector('#rescue').dataset.stage === 'flight')
    const [, , r] = await log()
    assert(r.id && r.pods.length === 3)
    await when(() => b.scene.rescue?.id === r.id && c.scene.rescue?.id === r.id)
    assert(!foreign.scene.rescue)
    assert(!foreign.scene.entities.some((e) => e.id === r.id))
    assert(await p.locator(seat(0)).isDisabled())
    const order = (peer, mode, item = 0) => peer.send('rescue', { origin: 1, slot: 0, target: r.id, mode, item })
    await click(op('follow'))
    for (const peer of [b, c]) order(peer, 'follow')
    await ready(2)
    await delay(3600)
    for (const peer of [b, c]) assert.equal(peer.self.action, 'hold')
    const group = (on) =>
      wait((on) => {
        const label = document.querySelector('.local-pair strong')?.textContent || ''
        return (
          document.querySelector('#rescue [data-rx=group]').getAttribute('aria-pressed') === String(on) &&
          (on ? label.includes('3 艘接应') : label.includes('相距'))
        )
      }, on)
    await group(true)
    await click(op('group'))
    await group(false)
    await click(op('group'))
    await group(true)
    assert((await p.locator(op('pair')).getAttribute('aria-pressed')) === 'true')
    await click(seat(1))
    await when(() => b.scene.rescue.pods[1].point)
    order(c, 'take', 1)
    await delay(350)
    assert.equal(c.scene.rescue.pods[1].owner, ids[0])
    await click(seat(1))
    await when(() => b.scene.rescue.pods[1].back && c.scene.rescue.pods[1].back)
    assert.equal((await log())[1], undefined)
    await snapshot('search-recall')
    await ready(1)
    await when(() =>
      [b, c].every((u) => {
        const pod = u.scene.rescue?.pods[1]
        return pod && !pod.back && !pod.owner && !pod.done
      }),
    )
    // Three pilots served by the same live grid, mixed S1 and S3 clients.
    order(c, 'take', 2)
    order(b, 'take', 1)
    await click(seat(0))
    await wait(
      () =>
        document.querySelector('[data-lifeboats="7"]') &&
        messages.scene.rescue.pods.every((q) => q.owner && !q.back && q.point),
    )
    await delay(880)
    for (const peer of [b, c]) {
      assert.deepEqual(
        peer.scene.rescue.pods.map((q) => q.owner),
        ids.slice(0, 3),
      )
      assert(peer.scene.rescue.pods.every((q) => q.point?.length === 3 && !q.done))
      assert(!JSON.stringify(peer.scene.rescue).includes('mask'))
    }
    await snapshot('search-three')
    await wait(() => messages.scene.rescue.finished && messages.brief.career.rescue?.mask === 1)
    assert(foreign.scene.sector.orbit === 18 && !foreign.scene.rescue)
    await when(() => c.scene.rescue?.finished && b.scene.rescue?.finished)
    await snapshot('search-boarded')
    for (const peer of [b, c]) peer.send('dock', { target: 'port' })
    await click(op('dock'))
    await wait(() => messages.self.docked, null, 40000)
    await when(() => b.self.docked && c.self.docked, 38)
    for (const [i, peer] of [b, c].entries()) {
      peer.send('brief')
      await when(() => peer.brief?.career.rescue?.mask === 1 << (i + 1))
      const q = { mode: 'deliver', target: r.id, origin: 1, slot: 0, value: 1 << (i + 1) }
      for (let n = 0; n < 2; n++) peer.send('rescue', q)
    }
    await click(op('deliver'))
    await wait(() => messages.brief.career.rescue?.saved === 4)
    const [credits, ledger] = await log()
    assert.equal(credits, 28500 + catalog.rescue.pods[0].pay)
    assert(!ledger.incident && !ledger.mask)
    for (const [i, peer] of [b, c].entries()) {
      const boat = catalog.rescue.pods[i + 1]
      await when(() => peer.self.credits === 28500 + boat.pay)
      peer.send('brief')
      await when(() => peer.brief?.career.rescue?.saved === boat.people)
      assert(!peer.brief.career.rescue.mask)
    }
    assert.equal(credits + b.self.credits + c.self.credits - 3 * 28500, 6550)
    assert(!foreign.scene.rescue)
    assert.equal(foreign.self.credits, 28500)
    await snapshot('search-shared')
    console.log(
      'PASS three crew transfers, one recall, S3 + S1, isolated moon station, replay, 6550 CR split 1550 / 2250 / 2750',
    )
  },
  {
    states: [{}, {}, {}, { Orbit: 18, Docked: true }],
    pilotIds: ids,
    pilotNames: ['长风', '晚星', '澄海', '南岛'],
  },
)
