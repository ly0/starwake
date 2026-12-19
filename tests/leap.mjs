import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const { shortcut, wait, stable, snapshot, read, quote, sign } = await charter(pilot)
    await shortcut('stead', 'o')
    await wait(() => messages.workshop?.pages?.stead?.current?.item === 5020)
    await stable('device')
    const q = await quote('yardLeap')
    assert.equal(q.wait, 12)
    assert.ok(!q.blocked)
    await sign('yardLeap')
    await wait(
      () =>
        messages.self.slingMS > 0 &&
        document.querySelector('#deep-card:not([hidden])')?.innerText.includes('折跃转接') &&
        !document.querySelector('#dialog')?.open,
    )
    const x = () => read(() => messages.scene.entities.find((e) => e.id === messages.self.id).x)
    const from = await x()
    await snapshot('start')
    await wait(() => messages.self.slingMS > 0 && messages.self.slingMS < 3100, 0, 17700)
    const before = await x()
    await snapshot('cycle')
    await wait(
      () => !messages.self.slingMS && messages.scene.entities.find((e) => e.id === messages.self.id)?.x > 100,
      0,
      13800,
    )
    const after = await x()
    assert.ok(before > from && before - from < 35)
    assert.ok(after - before >= 99.9 && after - before < 115)
    await snapshot('landing')
    assert.deepEqual(errors, [])
    console.log('PASS time and coordinates', from, before, after)
  },
  await chartworld('leap'),
)
