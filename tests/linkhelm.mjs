import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { localLink } from '../web/linkcard.js'
import { finalApproach } from '../web/approachplan.js'
import { gateDest, stars } from '../web/galaxy.js'
const tiny = process.argv.includes('--phone')
const series = [
  [0, 0, 'beacon'],
  [0, 0, 'station'],
  [0, 34, 'gate'],
  [16, 28, 'gate'],
  [16, 18, 'ferry'],
  [0, 18, 'station'],
  [0, 35, 'gate'],
]
const states = series.map(([Sector, Orbit, kind]) => {
  const pos = kind === 'gate' ? finalApproach(Sector, Orbit, 'p1', {}).point(7.8) : null
  return { Sector, Orbit, X: pos?.x || 0, Y: pos?.y || 0 }
})
await game(
  async (pilot, errors) => {
    for (const [index, [id, way, k]] of series.entries()) {
      const [w, h] = (
        tiny
          ? [
              [390, 844],
              [320, 665],
              [915, 412],
              [600, 839],
              [412, 915],
              [839, 390],
              [360, 740],
            ]
          : [
              [1616, 940],
              [1380, 845],
              [1460, 850],
              [1140, 768],
              [1900, 980],
              [1024, 765],
              [1290, 810],
            ]
      )[index]
      const expected = localLink(id, way, k)
      const { p, click, wait, snapshot, close } = await pilot(w, h, index)
      if (!(await p.locator('#rows').isVisible())) await click('#overview [data-act=collapseList]')
      const row = '#rows [data-select].' + k
      if (!(await p.locator(row).first().isVisible()))
        await click('#overview [data-act=collapseList]')
      await click(row)
      const link = p.locator('#subject .local-route')
      await link.waitFor()
      await p.mouse.move(1, 1)
      await p.waitForTimeout(520)
      const name = 'buoy-' + w + '-' + k
      await snapshot(name)
      const stats = await link.evaluate((el) => {
        const d = el.closest('#subject')
        return [
          el.title,
          d.innerText,
          d.scrollWidth - d.clientWidth,
          el.scrollWidth - el.clientWidth,
          el.getBoundingClientRect().height,
        ]
      })
      console.log(name, ...stats.map((a) => String(a).replaceAll('\n', ' ')))
      assert.equal(stats[0], expected.note)
      assert.ok(stats[1].includes(expected.len))
      assert.ok(stats[2] < 3 && stats[3] < 3)
      const current = await p.evaluate(() =>
        messages.scene.entities
          .filter((q) => ['station', 'gate'].includes(q.kind))
          .map((q) => q.kind),
      )
      assert.deepEqual(current, [k === 'gate' ? 'gate' : 'station'])
      await link.click()
      await wait(() => document.querySelector('#dialog[open] .orbit-target'))
      await p.waitForTimeout(600)
      const report = await p.locator('#dialog .orbit-target').innerText()
      await snapshot(name + '-map')
      assert.ok((await p.locator('#dialog').innerText()).includes(expected.len), report)
      const at = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ])
      assert.deepEqual(at, [id, way, 'idle'])
      await close()
      await p.close()
      assert.deepEqual(errors, [])
    }
    console.log('PASS near contact versus opposite facility, measured links, no flight')
  },
  { touch: tiny, states },
)
