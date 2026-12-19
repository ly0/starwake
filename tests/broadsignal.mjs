import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
for (const stage of (process.env.SW_WALK || 'spindle,brood,matrix').split(',')) {
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot)
      await a.wait(
        () => messages.self?.antenna?.id && document.querySelector('#deep-card [data-act=activePost]'),
      )
      await a.snapshot(stage + '-deck')
      await a.click('#deep-card [data-act=activePost]')
      await a.arrive('stead')
      await a.wait(
        () =>
          messages.workshop?.pages.stead?.current?.id === messages.self?.antenna?.id &&
          document.querySelector('.ct-broadcast'),
      )
      await a.stable(stage + '-tower')
      const y = (await a.peek()).pages.stead
      assert.equal(y.progress.goal, 960)
      assert.equal(y.progress.waves, 5)
      if (stage === 'spindle') {
        const q = await a.quote('yardLink')
        assert(q.warning.includes('16 分钟'))
        await a.stable('contract')
        await a.sign('yardLink')
        await a.wait(() => messages.self.antenna?.fast > 0)
        await a.close()
        await a.wait(() => document.querySelector('#deep-card')?.innerText.includes('固定中'))
        await a.snapshot('linked')
      } else if (stage === 'brood') {
        await a.wait(() => messages.scene?.rift?.post && messages.self?.antenna?.halt)
        await a.close()
        await a.wait(() => document.querySelector('.echo-clock')?.innerText.includes('/ 5'))
        await a.snapshot('motes')
      } else {
        const q = await a.quote('yardSample')
        assert.equal(q.cargo[7079], 8)
        const m = await a.sign('yardSample')
        assert.equal(m.cargo[7079], 8)
        await a.wait(() => !messages.self.antenna)
        await a.stable('collected')
      }
      assert.deepEqual(errors, [])
      console.log(stage, 'PASS', y.progress)
    },
    await chartworld(stage),
  )
}
