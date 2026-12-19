// SW_EARLIER_DESIGNS selects the previous local executable. The harness starts
// it on a temporary profile, signs that profile and then boots the new build.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
const prev = process.env.SW_EARLIER_DESIGNS
const state = {
  Docked: true,
  Credits: 20000,
  Blueprints: 9,
  Fit: 3,
  Career: { devices: 1 << 3, installed: [[3]] },
}
await game(
  async (pilot, errors, companion, upgrade) => {
    const open = async () => {
      const seat = await pilot(1250, 816, 0)
      await seat.wait(() => messages.self.docked && messages.brief.stats.draw === 17)
      await seat.open('ship')
      await seat.tab('bluefit')
      await seat.click('.bf-sockets [data-slot="1"]')
      await seat.click('.bf-piece[data-part="17"]')
      return seat
    }
    if (prev) {
      const old = await open()
      assert.equal(await old.p.locator('.bf-apply').isDisabled(), true)
      assert.match(await old.p.locator('.bf-apply').innerText(), /仅支持模拟/)
      await old.action('bfShare')
      assert.equal(await old.p.locator('[data-do=bfSave]').isDisabled(), true)
      await old.p.close()
      const [s] = await upgrade()
      assert.equal(s.Credits, 20000)
      assert.equal(s.Career.installed[0][0], 3)
      assert.equal(s.Fit, 3)
      assert.equal(s.Career.designs, undefined)
    }
    const fresh = await open()
    const { p, wait, action, click } = fresh
    assert.equal(await p.locator('.bf-apply').isDisabled(), false)
    await action('bfShare')
    const name = '改装前后'
    const code = await p.locator('#bfCode').inputValue()
    await p.locator('#bfName').fill(name)
    await action('bfSave')
    await wait(() => messages.brief.career.designs?.length === 1)
    await action('bfApply')
    await click('#checkAction [data-do=yes]')
    await wait(() => messages.self?.credits === 16400 && messages.brief?.stats?.draw === 28)
    await p.close()
    const other = await pilot(1220, 786, 0)
    const final = await other.p.evaluate(() => ({
      slots: messages.brief.career.installed[0],
      design: messages.brief.career.designs[0],
      fit: messages.self.fit,
      credits: messages.self.credits,
    }))
    assert.deepEqual(final, { slots: [3, 17, 0, 0, 0, 0], design: { name, code, id: 1 }, fit: 3, credits: 16400 })
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      prev ? 'old browser support, signed old checkpoint, new executable' : 'legacy import',
      'refit, saved designs and array restored',
      final,
    )
  },
  { states: [state], serverBinary: prev ? resolve(prev) : undefined },
)
