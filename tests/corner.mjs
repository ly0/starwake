import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, gateWay } from '../web/galaxy.js'
import { vicinityLeg } from '../web/vicinity.js'
const travel = process.argv.includes('--fly')
const flat = process.argv.includes('--flat')
const cases = [
  [0, 0],
  [0, 18],
  [0, 34],
  [0, 35],
  [16, gateWay(16, 0)],
  [160, 19],
  [0, 1],
]
const sizes = [
  [390, 844],
  [320, 560],
  [360, 690],
  [412, 880],
  [560, 315],
  [650, 320],
  [845, 390],
  [900, 553],
  [995, 740],
  [1100, 760],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
]
await game(
  async (pilot, errors) => {
    const collisions = []
    for (const [i, [system, way]] of cases.entries()) {
      const { p, wait, click, snapshot, close } = await pilot(1760, 990, i)
      p.on('pageerror', (e) => console.error(e.stack))
      const corner = p.locator('#near-route')
      await corner.waitFor({ state: 'visible', timeout: 3000 })
      const measure = async (tag, screen = false) => {
        await p.waitForTimeout(screen ? 235 : 92)
        const result = await p.evaluate(() => {
          const element = document.querySelector('#near-route')
          const b = element.getBoundingClientRect()
          const at = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)
          const covering = [
            '#mission',
            '#overview',
            '#services',
            '#locks',
            '#banner',
            '#skywatch',
            '#bearing',
            '#itinerary',
            '#gateWatch',
            '.where',
            '.location .title',
            '#sky-index',
            '#toasts',
          ].filter((k) => {
            const n = document.querySelector(k)
            if (!n || !n.offsetWidth || getComputedStyle(n).visibility === 'hidden') return false
            const t = n.getBoundingClientRect()
            return (
              t.width > 0 &&
              t.height > 0 &&
              b.right > t.left &&
              b.bottom > t.top &&
              b.left < t.right &&
              b.top < t.bottom
            )
          })
          return {
            top: [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)],
            site: document.querySelector('#zone').textContent,
            value: element.innerText.replaceAll('\n', ' '),
            at: element.contains(at) ? 'ok' : at?.id || at?.className,
            covering,
            n: element.dataset.mode,
          }
        })
        if (result.at !== 'ok' || result.covering.length) collisions.push({ tag, ...result })
        if (screen) await snapshot((flat ? 'post-flat-' : 'post-') + tag)
        console.log(
          tag,
          result.top.join(','),
          result.site,
          result.value,
          result.covering.join(','),
          result.at,
        )
        return result
      }
      const chart = async (a, from) => {
        const v = vicinityLeg(a, from)
        assert.equal(await corner.getAttribute('data-way'), String(v.options.way))
        assert.equal(await corner.locator('b').innerText(), v.range)
        await corner.hover()
        const tray = p.locator('#near-passage')
        await tray.waitFor({ state: 'visible', timeout: 2350 })
        await p.waitForTimeout(200)
        assert.match(await tray.innerText(), /折航/)
        assert.equal(await tray.locator('canvas').evaluate((c) => c.width), 660)
        await snapshot((flat ? 'flat-near-' : 'near-') + a + '-' + from)
        await corner.click()
        assert(await tray.isHidden())
        await wait(() => document.querySelector('.orbit-separation'))
        const gap = await p.locator('.orbit-separation').innerText()
        console.log('chart', a, from, gap)
        assert(gap.includes(v.range))
        await p.waitForTimeout(430)
        await snapshot('span-' + a + '-' + from)
        await close()
        assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      }
      await p.waitForTimeout(680)
      if (!i) {
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height })
          await measure(width, true)
        }
      } else {
        await measure('site-' + i, true)
        await p.setViewportSize({ width: 320, height: 640 })
        await measure('site-' + i + '-tiny', true)
        await p.setViewportSize({ width: 1760, height: 990 })
      }
      await chart(system, way)
      if (travel) {
        await click('#sky-index')
        await click('#sky-menu [data-sk-row="35"]')
        await click('#sky-menu [data-sky-op=warp]')
        await wait(() => messages.self.action === 'spool')
        assert.equal((await measure('spool', true)).n, 'course')
        await wait(() => messages.self.action === 'cross')
        assert.equal(await corner.locator('b').innerText(), '39.71 AU')
        await corner.hover()
        await p.locator('#near-passage').waitFor({ state: 'visible', timeout: 2350 })
        const readPlot = () =>
          p.locator('#near-passage canvas').evaluate((c) => {
            const g = c.getContext('2d')
            const bytes = g.getImageData(0, 0, c.width, c.height).data
            let text = 0,
              detail = 0,
              hash = 0
            for (let n = 0; n < bytes.length; n += 4) {
              const y = Math.floor(n / 4 / c.width)
              if (bytes[n + 3] > 119 && bytes[n + 1] > 115) {
                if (y < 44) text++
                else if (y > c.height - 48) detail++
              }
              hash = (Math.imul(hash, 31) + bytes[n + 1] + bytes[n + 3] * 257) >>> 0
            }
            return [text, detail, hash]
          })
        await wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.2)
        const a1 = await readPlot()
        await wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.46)
        await measure('flight', true)
        const a2 = await readPlot()
        console.log('Static legend / scale marks / whole image', a1, a2)
        for (const [legend, ticks] of [a1, a2]) assert(legend > 80 && ticks > 80)
        assert.notEqual(a1[2], a2[2])
        assert.deepEqual(a1.slice(0, 2), a2.slice(0, 2))
        await p.mouse.move(916, 805)
        await wait(
          () => messages.scene.sector.orbit === 35 && messages.self.action === 'idle',
          null,
          25000,
        )
        await p.waitForTimeout(1280)
        assert.equal((await measure('far', true)).n, 'nearest')
        await chart(0, 35)
        await click('#sky-index')
        await click('#sky-menu [data-sk-tab=gates]')
        await click('#sky-menu [data-sk-row="35"]')
        await click('#sky-menu [data-sky-op=depart]')
        await wait(() => messages.self.action === 'jump')
        assert.equal((await measure('jump', true)).n, 'jump')
        await wait(() => messages.scene.sector.id === 224 && messages.self.action === 'idle')
        await p.waitForTimeout(1100)
        await measure('across', true)
        await chart(224, gateWay(224, 0))
        break
      }
      await p.close()
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(collisions, [])
    console.log('PASS location, distance and passive ruler', flat, travel)
  },
  { states: cases.map(([Sector, Orbit]) => ({ Sector, Orbit })), gpu: !flat },
)
