// Three fictional pilots on a new private test server. No live accounts.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const touch = process.argv.includes('--touch')
const flat = process.argv.includes('--flat')
const hit = (p, q) => (touch ? p.locator(q).first().tap() : p.locator(q).first().click())
const cases = [
  { X: 3, Y: 7, Z: 2, Career: { chapter: 3, owned: 254, active: 1 } },
  { X: 2, Y: 3, Z: 1 },
  { X: 4, Y: 3, Z: 4, Law: { suspect: Math.floor(Date.now() / 1000) + 350 } },
]
await game(
  async (pilot, errors, companion) => {
    const a = await pilot(...(touch ? [390, 844] : [1510, 895]), 0)
    const owner = a.p
    const b = await companion(1)
    const c = await pilot(1300, 820, 2)
    const other = b.self.id
    const observer = await c.p.evaluate(() => messages.self.id)
    const me = await owner.evaluate(() => messages.self.id)
    const row = (id) => '#rows [data-select="' + id + '"]'
    const seal = async (p, id) => p.locator(row(id)).getAttribute('data-seal')
    const tap = (q) => hit(owner, q)
    const waitForMark = async (id, score) =>
      a.wait(([id, score]) => (messages.social.book.marks?.[id] || 0) === score, [id, score])
    const choose = async (id, n) => {
      await tap('.mark-options [data-score="' + n + '"]')
      await waitForMark(id, n)
      await owner.locator('.mark-choice.chosen[data-score="' + n + '"]').waitFor()
      assert.equal(await owner.locator('.mark-choice:disabled').count(), 1)
    }
    const expand = async () => {
      if (await owner.locator('#overview.collapsed').isVisible())
        await tap('#overview [data-act=collapseList]')
    }
    const editor = async (id) => {
      await expand()
      await tap(row(id))
      await tap('#commands [data-act="inspect"]')
      await tap('#content .private-entry')
      await owner.locator('.mark-editor').waitFor()
    }
    try {
      await expand()
      await owner.locator(row(other)).waitFor()
      await c.p.locator(row(other)).waitFor()
      await a.wait(() => messages.social?.book)
      assert.equal(await seal(owner, other), null)
      await editor(other)
      await choose(other, -2)
      await a.snapshot('mark')
      const check = await owner.evaluate(
        (id) => [
          messages.social.lookup[id].location,
          messages.social.book.contacts?.length || 0,
          messages.social.book.muted?.length || 0,
          messages.social.book.letters?.length || 0,
        ],
        other,
      )
      assert.deepEqual(check, [-1, 0, 0, 0])
      await a.close()
      await expand()
      await owner.locator(row(other) + '[data-seal="私·避让"]').waitFor()
      assert.equal(await seal(c.p, other), null)
      assert.match(await owner.locator(row(other)).getAttribute('title'), /私人标记.*不改变交战许可.*刑事/)
      assert.equal(await owner.locator('#subject .private-seal').innerText(), '私·避让')
      assert.match(await owner.locator('#threat-readout').innerText(), /受保护/)
      // Only the temporary in-process participant emits this synthetic local chat event.
      b.send('chat', { text: '模拟接触' })
      await a.wait(() => messages.chat?.text === '模拟接触')
      assert.match(await owner.locator('#messages').innerHTML(), /私·避让/)
      assert.equal(await c.p.locator('#messages .private-seal').count(), 0)
      assert.ok(await c.p.evaluate(() => !messages.social?.book?.marks))
      assert.ok(
        await owner.evaluate(() => messages.scene.entities.every((e) => !('marks' in e || 'mark' in e))),
      )
      await a.snapshot('protected')
      await owner.keyboard.press('F1')
      await owner.locator('#safety-settings[open]').waitFor()
      assert.match(await owner.locator('#safety-settings').innerText(), /已拦截交战/)
      await owner.keyboard.press('Escape')
      assert.ok(
        await owner.evaluate(() => !messages.self.law && !messages.self.sensors?.fire && !messages.self.fire),
      )
      await editor(observer)
      await choose(observer, 2)
      await a.close()
      await owner.locator('#subject .private-seal').waitFor()
      assert.equal(await seal(owner, observer), '嫌疑')
      assert.match(await owner.locator('#threat-readout').innerText(), /可交战/)
      assert.equal(await owner.locator('#subject .private-seal').innerText(), '私·信赖')
      await a.snapshot('suspect')
      // Change the label but leave the target, fleet, location and public flag intact.
      await owner.reload()
      await a.wait((id) => messages.self?.id === id && !!messages.social?.book?.marks, me)
      await expand()
      await owner.locator(row(other) + '[data-seal="私·避让"]').waitFor()
      assert.equal(await seal(owner, observer), '嫌疑')
      await owner.keyboard.press('n')
      await a.tab('friends')
      await owner.locator('.personal-list .private-entry').first().waitFor()
      assert.equal(await owner.locator('.personal-list .private-entry').count(), 2)
      await a.snapshot('address')
      await tap('.personal-list [data-key="' + other + '"] .private-entry')
      for (const n of [-1, 1, 2, -2, 0]) await choose(other, n)
      await a.close()
      await a.wait(
        (id) =>
          document.querySelector('#rows [data-select="' + id + '"]')?.hasAttribute('data-seal') === false,
        other,
      )
      assert.equal(await seal(c.p, other), null)
      assert.equal(await seal(owner, observer), '嫌疑')
      assert.equal(await owner.locator('#messages .private-seal').count(), 0)
      assert.deepEqual(errors, [])
      console.log(
        'PASS isolated private marks, 3 pilots, 5 opinions, chat, public override, protection, reload and clear',
        touch,
        flat,
      )
    } catch (error) {
      await a.snapshot('error')
      console.error(errors)
      throw error
    }
  },
  { gpu: !flat, touch, states: cases, pilotNames: ['听潮', '归澜', '雪岫'] },
)
