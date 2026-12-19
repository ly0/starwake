import { game } from '../tests/harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const { p, open, click, wait, snapshot, action, close, tab } = await pilot(1520, 928, 0)
    const snap = async (label) => {
      await p.waitForTimeout(340)
      await snapshot(label)
    }
    const seek = async (value, label) => {
      await p.locator('#liftDesk input').evaluate((e, v) => {
        e.value = v < 0 ? Number(e.max) + v : v
        e.dispatchEvent(new Event('input', { bubbles: true }))
      }, value)
      await snap(label)
    }
    for (let i = 0; i < 8; i++) {
      if (i) {
        await open('ship')
        await tab('fleet')
        await p.locator('.fleet-yard .shelf-item').nth(i).click()
        await action('board')
        await wait((i) => messages.self.class === i && messages.brief.career.active === i, i)
        await close()
      }
      await p.locator('#services [data-act=bay-lift]').click()
      await p.locator('#liftDesk[data-phase=idle]').waitFor()
      assert.equal(await p.locator('#liftDesk input').isVisible(), false)
      await click('[data-hoist=store]')
      await wait((i) => messages.stores?.ship[0] === 16 - i && messages.stores.class === i, i)
      await p.locator('#moveQty').fill('1')
      await click('[data-store=move]')
      await wait((i) => messages.stores?.vault[0] === i + 1 && messages.self.cargo === 15 - i, i)
      await p.locator('#liftDesk input').waitFor()
      await click('[data-hoist=store]')
      const t = Number(await p.locator('#liftDesk input').getAttribute('max'))
      await seek((t - 10.56) * 0.57, 'ship-' + i)
      await seek(-7.25, 'rail-' + i)
      await click('[data-hoist=wide]')
      await seek(-7.89, 'wide-' + i)
      await p.keyboard.press('Escape')
      await p.locator('body:not(.lift-view)').waitFor()
      assert.deepEqual(errors, [])
      console.log('hull', i, 'PASS', t)
    }
  },
  { states: [{ Docked: true, Cargo: 16, Career: { chapter: 3, owned: 254 } }] },
)
