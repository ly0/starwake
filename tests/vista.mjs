import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { sightline, altitudeSearch } from '../web/altitudeindex.js'
const flat = process.argv.includes('--flat'),
  phone = process.argv.includes('--phone')
const tag = flat ? 'flat-' : phone ? 'compact-' : ''
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, snapshot, close } = await pilot(
      ...(phone ? [393, 852, 0] : [1920, 1080, 0]),
    )
    const pane = p.locator('#vista')
    const snap = async (name, ms = 765) => {
      await p.mouse.move(8, 10)
      await p.waitForTimeout(ms)
      await snapshot('zenith-' + tag + name)
    }
    const site = async (id, i, old = false) => {
      await wait(
        ([id, i, old]) => {
          const d = document.querySelector('#vista')
          return (
            d.open &&
            d.dataset.site === id + '/' + i &&
            d.dataset.epoch === (old ? 'former' : 'live') &&
            d.querySelector('[data-aperture]').textContent !== '—'
          )
        },
        [id, i, old],
        6800,
      )
      const line = sightline(id, i, old)
      const words = await pane.innerText()
      console.log(id, i, old, words.replaceAll('\n', ' ').slice(0, 138))
      if (line.alt)
        assert.ok(words.includes(Math.round(line.alt.altitude).toLocaleString('en-US') + ' km'))
      else assert.match(words, /最近行星球心/)
    }
    const pair = async (g, km) => {
      await p.locator('[data-site-list=gate]').selectOption(String(g))
      await site(Number((await pane.getAttribute('data-site')).split('/')[0]), g)
      if (km) assert.match(await pane.innerText(), km)
    }
    const visit = async (term, id, way) => {
      await open('map')
      const field = p.locator('.route-find input')
      await field.fill(term)
      const list = altitudeSearch(term)
      assert.deepEqual([list[0].id, list[0].way], [id, way])
      await field.press('Enter')
      const sel = '.orbit-target [data-vista-id="' + id + '"][data-vista-way="' + way + '"]'
      await p.locator(sel).waitFor({ timeout: 6500 })
      await snap('chart-' + id)
      await click(sel)
      if (!flat) await site(id, way)
    }
    const ship = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.docked,
      ])
    const start = await ship()
    try {
      await visit('静水岛 中心港高度', 2505, 0)
      if (flat) {
        await p.locator('#observatory[open]').waitFor({ timeout: 4200 })
        assert.equal(await pane.isVisible(), false)
        await snap('fallback')
        await p.keyboard.press('Escape')
      } else {
        await snap('today', 1300)
        await p.keyboard.press('a')
        await site(2505, 0, true)
        assert.equal(await p.locator('[data-eye=plot]').isVisible(), false)
        await snap('initial')
        await p.keyboard.press('Space')
        await site(2505, 18, true)
        assert.ok((await pane.innerText()).includes('原址至门'))
        await p.keyboard.press('Space')
        await site(2505, 0, true)
        await click('[data-eye=live]')
        await site(2505, 0)
        await snap('today-repeat')
        await p.keyboard.press('Space')
        await site(2505, 18)
        await snap('nearest')
        await pair(17)
        await snap('transfer')
        await click('[data-eye=port]')
        await site(2505, 0)
        await snap('compared')
        await p.keyboard.press('Escape')
        await close()
        await visit('曙光 中心港高度', 0, 0)
        await snap('dawn')
        assert.match(await pane.innerText(), /1,727,292,779 km/)
        await click('[data-eye=swap]')
        await site(0, 34)
        await snap('wind')
        await pair(35)
        await snap('deep-gate')
        await click('[data-eye=exit]')
        await close()
        assert.deepEqual(await ship(), start)
        await click('#services [data-vista-id="0"]')
        await site(0, 0)
        await p.keyboard.press('h')
        await pane.locator('.vista-ui').waitFor({ state: 'hidden', timeout: 1400 })
        await snap('clean')
        await p.keyboard.press('h')
        await p.keyboard.press('ArrowLeft')
        await p.keyboard.press('+')
        await p.keyboard.press('r')
        await p.keyboard.press('Space')
        await site(0, 34)
        await click('[data-eye=plot]')
        await wait(() =>
          document.querySelector('.orbit-separation.measured')?.innerText.includes('11.55 AU'),
        )
        await snap('plot')
        await close()
      }
      assert.deepEqual(await ship(), start)
      assert.deepEqual(errors, [])
      console.log('PASS fixed lens', tag)
    } catch (e) {
      console.log(errors.slice(0, 4))
      await snap('error', 100)
      throw e
    }
  },
  { gpu: !flat, states: [{ Docked: true }] },
)
