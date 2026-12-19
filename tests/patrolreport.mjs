import { game } from './harness.mjs'
import assert from 'node:assert/strict'

// Keep the observer's desk open while a different pilot releases the berth.
// A private score must never become either a public number or a license to fire.
const outlaw = process.argv.includes('--outlaw')
const standing = outlaw ? -500 : -250
await game(
  async (pilot, errors) => {
    const guest = await pilot(1400, 880, 0)
    const viewer = await pilot(1460, 910, 1)
    const { p, wait, click, snapshot } = viewer
    const id = await guest.p.evaluate(() => messages.self.id)
    try {
      await guest.p.keyboard.press('d')
      await guest.wait(() => document.querySelector('#consequences').open)
      await guest.click('[data-verdict="yes"]')
      await wait((id) => messages.scene.entities.some((e) => e.id === id && !e.docked), id)
      await click('#rows [data-select="' + id + '"]')
      await click('#security')
      await wait(() => document.querySelector('.jr-contact')?.textContent.includes('朝露'))
      const expected = outlaw ? 'permitted' : 'criminal'
      const desk = p.locator('.jr-contact')
      assert.equal(await desk.getAttribute('data-rule'), expected)
      await wait(
        (id) =>
          messages.scene.entities.some((e) => e.flag === 'marshal' && e.target === id) &&
          document.querySelector('.jr-contact .jr-event')?.textContent.includes('巡缉舰'),
        id,
      )
      assert.equal(await desk.getAttribute('data-rule'), expected)
      assert.equal(await p.locator('.jr-census [data-count="marshal"] b').innerText(), '1')
      assert.equal(await p.locator('.jr-census [data-count="outlaw"]').count(), outlaw ? 1 : 0)
      assert.equal(await p.locator('.jr-census [data-count="criminal"]').count(), 0)
      assert.equal(await p.locator('.jr-census [data-count="police"]').count(), 0)
      assert.match(await desk.innerText(), outlaw ? /允许交战/ : /攻击后本舰将被追缉/)
      assert.match(await desk.locator('.jr-id').innerText(), outlaw ? /通缉/ : /中立/)
      assert.doesNotMatch(await desk.innerText(), /个人安等 [−-]2\.50/)
      const peer = await p.evaluate((id) => messages.scene.entities.find((e) => e.id === id), id)
      assert(!('law' in peer || 'standing' in peer))
      assert.equal(
        await p.locator('#rows [data-select="' + id + '"]').getAttribute('data-seal'),
        outlaw ? '通缉' : null,
      )
      if (!outlaw) assert.match(await p.locator('#subject').innerText(), /被巡缉/)
      await snapshot(outlaw ? 'pursued-outlaw' : 'pursued-civilian')
      await wait(
        (id) =>
          !messages.scene.entities.some((e) => e.flag === 'marshal' && e.target === id) &&
          !document.querySelector('.jr-census [data-count="marshal"]') &&
          !document.querySelector('.jr-contact .jr-event'),
        id,
        40000,
      )
      // Losing the ship ends the patrol. The pilot stays on this grid
      // in a new pod and retains their public status and private score.
      await wait((id) => messages.scene.entities.some((e) => e.id === id && e.class === 214), id)
      await guest.wait(() => !messages.self.docked && messages.self.class === 214)
      await snapshot('resolved')
      const pod = await p.evaluate((id) => messages.scene.entities.find((e) => e.id === id), id)
      assert.equal(pod.flag || '', outlaw ? 'outlaw' : '')
      assert(!('law' in pod || 'standing' in pod))
      assert.equal(await p.locator('.jr-census [data-count="outlaw"]').count(), outlaw ? 1 : 0)
      assert.equal(await p.locator('.jr-census [data-count="marshal"]').count(), 0)
      assert.equal(await p.locator('.jr-census [data-count="criminal"]').count(), 0)
      assert.equal(
        await p.locator('#rows [data-select="' + id + '"]').getAttribute('data-seal'),
        outlaw ? '通缉' : null,
      )
      assert.deepEqual(errors, [])
      console.log(
        'PASS public observer, responsive patrol record, public flag and removed pursuit',
        standing,
        expected,
      )
    } catch (e) {
      await snapshot('failure')
      console.log(
        errors,
        await p
          .locator('.res-law')
          .first()
          .textContent({ timeout: 500 })
          .catch(() => 'closed'),
      )
      throw e
    }
  },
  {
    gpu: false,
    states: [
      { Docked: true, Law: { standing } },
      { X: 2, Y: 4 },
    ],
    pilotNames: ['朝露', '弦月'],
  },
)
