// Private risk review, a real acquisition interval, and a single actual
// transfer. No pilot in these scenarios is connected to the live shard.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const mode = process.argv.includes('--right') ? 'criminal' : process.argv.includes('--open') ? '' : 'suspect'
const end = Math.floor(Date.now() / 1000) + 600
const law =
  mode === 'criminal'
    ? { rights: [{ peer: 'u00000000000a1d00', until: end }] }
    : mode === 'suspect'
      ? { suspect: end }
      : {}
const states = [
  { X: 21, Y: 22, Z: 10, Career: { active: 6, owned: 254, chapter: 3 } },
  { X: 21, Y: 22, Z: 12, Shield: 1, RegenDelay: 30, Law: law },
]
await game(
  async (pilot, errors, companion) => {
    const { p, wait, snapshot, click } = await pilot(1498, 879, 0)
    const other = await companion(1)
    const id = other.self.id
    const aux = '#equipment [data-act="module-3"]'
    const sheet = p.locator('#safety-settings')
    const dialog = p.locator('#consequences')
    const safe = async () => {
      const { link, used, energy, flagged, tracked } = await p.evaluate(() => ({
        link: !!messages.self.sensors?.link,
        used: !!messages.self.cd?.[2],
        energy: messages.self.energy,
        flagged: !!messages.self.law,
        tracked: !!messages.self.sensors?.tracks?.some((q) => q.id),
      }))
      assert.deepEqual(
        { link, used, energy, flagged, tracked },
        { link: false, used: false, energy: 100, flagged: false, tracked: false },
      )
    }
    try {
      await click('#rows [data-select="' + id + '"]')
      await p.locator(aux).waitFor()
      // A stop in the same UI task runs before any incoming response to the
      // request. A delayed answer must not open a modal or start a legal link.
      await p.evaluate((q) => {
        document.querySelector(q).click()
        document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }))
      }, aux)
      await wait(() => messages.aidCheck && messages.scene)
      const response = await p.evaluate(() => messages.aidCheck)
      assert.deepEqual(response, { type: 'aidCheck', risk: mode, ref: 1, target: id })
      assert.equal(await sheet.isVisible(), false)
      assert.equal(await dialog.isVisible(), false)
      await safe()
      await p.keyboard.press('F9')
      if (mode) {
        await sheet.waitFor({ state: 'visible' })
        assert.match(await sheet.innerText(), /已拦截支援/)
        assert.match(await sheet.innerText(), mode === 'criminal' ? /刑事/ : /嫌疑/)
        await snapshot('blocked')
        await click('#safety-settings label[data-level="yellow"]')
        if (mode === 'criminal') {
          assert.match(await sheet.innerText(), /仍会拦截/)
          await click('#safety-settings label[data-level="red"]')
        }
        await click('#safety-settings [data-safety-apply]')
        await wait((n) => messages.self.safety === n, mode === 'criminal' ? 2 : 1)
        await safe()
        await click(aux)
        await dialog.waitFor({ state: 'visible' })
        assert.equal(await dialog.getAttribute('class'), mode)
        assert.match(await dialog.innerText(), /确认传输护盾/)
        await snapshot('choice')
        await p.keyboard.press('Escape')
        await safe()
        await click(aux)
        await click('[data-verdict="yes"]')
      }
      await wait((t) => messages.self.sensors?.link === t, id)
      assert.ok(
        await p.evaluate(() => !messages.self.cd?.[2] && messages.self.energy === 100 && !messages.self.law),
      )
      await snapshot('acquiring')
      await wait(() => messages.self.cd?.[2] > 0)
      const spent = await p.evaluate(() => ({
        charging: !!messages.self.sensors?.link,
        energy: messages.self.energy,
        boost: messages.brief.stats.link,
      }))
      assert.ok(!spent.charging && spent.energy < 95 && spent.boost > 0)
      if (mode) await wait((k) => !!messages.self.law?.[k], mode)
      else assert.equal(await p.evaluate(() => messages.self.law), undefined)
      await wait(
        ([t, boost]) => messages.scene.entities.some((q) => q.id === t && q.shield >= 1 + boost),
        [id, spent.boost],
      )
      for (let i = 0; i < 100 && other.self.shield < 1 + spent.boost; i++) await p.waitForTimeout(20)
      assert.ok(other.self.shield >= 1 + spent.boost)
      assert.ok(await p.evaluate(() => !JSON.stringify(messages.scene).includes('u00000000000a1d00')))
      if (mode === 'criminal')
        assert.ok(await p.evaluate(() => messages.self.law.intercept > messages.scene.sampled))
      await snapshot('linked')
      assert.deepEqual(errors, [])
      console.log('PASS private assist review, cancellation, lock, billing and verdict', mode || 'clear')
    } catch (e) {
      console.error(
        errors,
        await p.evaluate(() => [
          messages.self?.class,
          messages.self?.safety,
          messages.aidCheck?.risk,
          messages.self?.sensors?.link,
          messages.self?.energy,
          document.querySelector('dialog[open]')?.id,
          document.querySelector('#equipment')?.innerText,
          messages.self?.law?.suspect,
        ]),
      )
      await snapshot('failure')
      throw e
    }
  },
  { states, pilotNames: ['静潮', '遥岑'], gpu: false },
)
