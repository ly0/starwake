// Exercise the UI using only the same controls as the player. Load the
// same test pilot again, so a stale local setting cannot fake persistence.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'

const touch = process.argv.includes('--touch')
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, close } = await pilot(...(touch ? [360, 740] : [1440, 882]), 0)
    const hit = (selector) =>
      touch ? p.locator(selector).first().tap() : p.locator(selector).first().click()
    const press = (key) => p.keyboard.press(key)
    const readout = p.locator('#safety-button')
    const panel = p.locator('#safety-settings')
    const active = async (level) => {
      await wait(
        (n) =>
          !document.querySelector('#safety-settings').open &&
          (messages.self.safety || 0) === n &&
          document.querySelector('#safety-button').dataset.level === ['green', 'yellow', 'red'][n],
        level,
      )
      assert.equal(await readout.getAttribute('aria-expanded'), 'false')
      assert.ok(
        await p.evaluate(() => !messages.self.law && !messages.self.fire && !messages.self.sensors?.fire),
      )
    }
    const choice = (level) => hit('#safety-settings label[data-level="' + level + '"]')
    const apply = () => hit('#safety-settings [data-safety-apply]')
    const checked = async (level) => {
      await panel.waitFor({ state: 'visible' })
      assert.equal(await panel.locator('input:checked').inputValue(), String(level))
      assert.equal(await readout.getAttribute('aria-expanded'), 'true')
      assert.ok(await panel.locator('[data-safety-apply]').isDisabled())
      assert.equal(
        await p.evaluate(
          () => document.activeElement === document.querySelector('#safety-settings input:checked'),
        ),
        true,
      )
    }
    try {
      await active(0)
      const name = await p.evaluate(() => messages.self.id)
      if (!touch) await press('Alt+F1')
      else await hit('#safety-button')
      await checked(0)
      await choice('red')
      await press('F1')
      assert.match(await panel.innerText(), /确认关闭保护/)
      await snapshot('choice')
      await press('Escape')
      await active(0)
      await hit('#security')
      await hit('.jr-protection')
      await checked(0)
      if (!touch) {
        await press('Shift+Tab')
        assert.ok(await p.evaluate(() => document.activeElement.matches('.sf-head [data-safety-cancel]')))
        await press('Shift+Tab')
        assert.ok(await p.evaluate(() => document.activeElement.matches('.sf-actions [data-safety-cancel]')))
        await press('Tab')
        await press('Tab')
        await checked(0)
        await press('ArrowDown')
        assert.equal(await panel.locator('input:checked').inputValue(), '1')
        await press('Tab')
        assert.ok(await p.evaluate(() => document.activeElement.hasAttribute('data-safety-cancel')))
        await press('Tab')
        assert.ok(await p.evaluate(() => document.activeElement.hasAttribute('data-safety-apply')))
        await press('Tab')
        assert.ok(await p.evaluate(() => document.activeElement.matches('.sf-head [data-safety-cancel]')))
        await press('Shift+Tab')
        assert.ok(await p.evaluate(() => document.activeElement.hasAttribute('data-safety-apply')))
        await press('Enter')
      } else {
        await choice('yellow')
        await apply()
      }
      await active(1)
      await wait(() => document.querySelector('.jr-protection')?.dataset.level === 'yellow')
      await snapshot('logbook')
      assert.equal(await p.locator('.jr-ship').count(), 4)
      for (const [i, model] of [9, 19, 20, 21].entries()) {
        const entry = p.locator('.jr-ship').nth(i)
        if (touch) await entry.tap()
        else await entry.click()
        await wait(
          (i) => document.querySelector('.fieldguide [data-model]')?.dataset.model === String(i),
          model,
        )
        assert.match(
          await p.locator('.fieldguide .yard-heading h3').innerText(),
          [/鹭巡/, /白汀/, /折羽/, /长衡/][i],
        )
        if (model === 20) await snapshot('civic')
        await hit('.fieldguide [data-go=ship]')
        await wait(() => document.querySelector('.jr-ship'))
        await active(1)
      }
      await close()
      await p.reload()
      await wait((id) => window.messages?.self?.id === id && messages.scene && messages.brief, name)
      await active(1)
      await hit('#safety-button')
      await checked(1)
      await choice('red')
      await apply()
      await active(2)
      if (touch) await hit('#safety-button')
      else {
        await readout.focus()
        await press('Space')
      }
      await checked(2)
      await choice('green')
      assert.match(await panel.innerText(), /停止/)
      await apply()
      await active(0)
      assert.deepEqual(errors, [])
      console.log('PASS ship safety, cancel, keyboard, direct entry, record entry, reload and reset', touch)
    } catch (e) {
      console.error(
        errors,
        await p.evaluate(() => [
          messages.self?.safety,
          document.activeElement?.tagName,
          document.querySelector('dialog[open]')?.id,
        ]),
      )
      await snapshot('failure')
      throw e
    }
  },
  { states: [{ X: 2, Y: 2, Z: 3, Career: { active: 1, owned: 254, chapter: 3 } }], touch, gpu: false },
)
