import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { sightline } from '../web/altitudeindex.js'
const phone = process.argv.includes('--phone')
const flat = process.argv.includes('--flat')
const tag = phone ? 'phone-' : flat ? 'chart-' : ''
await game(
  async (pilot, errors) => {
    const { p, wait, open, click, snapshot, close } = await pilot(
      ...(phone ? [393, 852, 0] : [1920, 1080, 0]),
    )
    const pane = p.locator('#vista')
    const shot = async (name, ms = 850) => {
      await p.mouse.move(7, 5)
      await p.waitForTimeout(ms)
      await snapshot('sundial-' + tag + name)
    }
    const status = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.docked,
      ])
    const start = await status()
    const view = async (term, id, i, name) => {
      await open('map')
      const field = p.locator('.route-find input')
      await field.fill(term)
      const top = p.locator('.route-results .solar-option').first()
      await top.waitFor({ timeout: 4500 })
      assert.equal(await top.getAttribute('data-route-id'), String(id))
      assert.equal(await top.getAttribute('data-solar-way'), String(i))
      if (id === 2996) await shot('index', 510)
      await field.press('Enter')
      const sel = `.orbit-target [data-vista-id="${id}"][data-vista-way="${i}"]`
      await p.locator(sel).waitFor({ timeout: 5100 })
      await click(sel)
      if (flat) {
        await p.locator('#observatory[open]').waitFor({ timeout: 4800 })
        assert.equal(await pane.isVisible(), false)
        await shot(name)
        await p.keyboard.press('Escape')
        return
      }
      await wait(
        () => document.querySelector('#vista[open] [data-aperture]')?.textContent?.includes('°'),
        null,
        6800,
      )
      const leg = sightline(id, i).other[0]
      assert.match(await pane.innerText(), new RegExp(leg.au.toFixed(4) + ' AU'))
      if (id === 2996) await shot('normal')
      if (phone) await click('[data-eye=limb]')
      else await p.keyboard.press('l')
      await wait(
        () =>
          document.querySelector('#vista.vista-split [data-eye-light]')?.textContent?.includes('%'),
        null,
        5500,
      )
      await shot(name)
      const read = await pane.locator('.vista-sun').innerText()
      const count = await pane.locator('.vista-pins b:visible').count()
      console.log(id, i, name, read.replaceAll('\n', ' '), count)
      assert.ok(
        await pane.evaluate(
          (p) => p.scrollWidth <= p.clientWidth + 1 && p.scrollHeight <= p.clientHeight + 1,
        ),
      )
      if (id === 1656) {
        assert.match(read, /100%/)
        assert.equal(count, 2)
      }
      if (id === 2996) {
        assert.match(read, /100%/)
        assert.equal(count, 2)
        await p.keyboard.press('h')
        await shot('deck', 430)
        await p.keyboard.press('h')
        await p.keyboard.press('ArrowLeft')
        await p.keyboard.press('r')
        await p.keyboard.press('l')
        assert.equal(await pane.locator('.vista-sheet').isVisible(), true)
        await click('[data-eye=limb]')
        await click('[data-eye=swap]')
        await wait(
          ([id, way]) => document.querySelector('#vista').dataset.site === id + '/' + way,
          [id, leg.way],
        )
        assert.equal(await pane.locator('.vista-sun').isVisible(), false)
        assert.ok((await pane.innerText()).includes(leg.au.toFixed(4) + ' AU'))
        await shot('other')
        await click('[data-eye=swap]')
        await click('[data-eye=limb]')
        await click('[data-eye=plot]')
        await p.locator('.orbit-separation.measured').waitFor({ timeout: 4500 })
        await shot('leg')
      } else await click('[data-eye=exit]')
      await close()
    }
    try {
      await view('长夜隘 跨影界', 1656, 12, 'ridge')
      await view('云雀渡口 跨影界', 2996, 13, 'edge')
      if (!flat) {
        await view('鹭羽原 船坞影界', 2638, 10, 'twilight')
        await view('星门影界', 3630, 28, 'relay')
        if (!phone) await view('远山峰 跨影界', 3202, 5, 'daylight')
      }
      assert.deepEqual(await status(), start)
      assert.deepEqual(errors, [])
      console.log('PASS registered shadow views', tag)
    } catch (e) {
      console.log(errors.slice(0, 3))
      await shot('error', 150)
      throw e
    }
  },
  { gpu: !flat, states: [{ Docked: true }] },
)
