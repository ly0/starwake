import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'
import { leg, KM_AU } from '../web/astrometry.js'
import { sectionThrough } from '../web/crosssection.js'
import { strict as assert } from 'node:assert'
let spans = 0,
  steep = 0,
  maxDiff = 0
for (const star of stars) {
  for (let i = 0; i < star.ways.length; i++) {
    for (let j = i + 1; j < star.ways.length; j++) {
      const q = sectionThrough(star, i, j)
      const a = star.ways[i],
        b = star.ways[j]
      const approx = leg(star.id, i, j).au * KM_AU
      maxDiff = Math.max(maxDiff, Math.abs(approx - q.deep))
      assert.equal(q.dz, b[6] - a[6])
      assert.ok(q.deep >= q.flat && Math.abs(q.pitch) <= 90)
      if (Math.abs(q.pitch) > 45) steep++
      spans++
      for (const u of q.bodies)
        assert.ok(Math.abs(Math.hypot(u.r, u.depth) - star.bodies[u.n - 5][3]) < 0.00001)
    }
  }
}
assert.ok(maxDiff < 0.00002)
console.log('geometry', { spans, steep, maxDiff })
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1650, 940)
    const tab = (k) => click('.sky-filter [data-changes*="' + k + '"]')
    const choose = (k) => click('.orbital-row[data-way="' + k + '"]')
    const level = (k) => click('[data-scale="' + k + '"]')
    const photo = async (name) => {
      await p.mouse.move(32, 20)
      await p.waitForTimeout(520)
      await snapshot('section-' + name)
    }
    const check = async (sel, match) => {
      await wait((sel) => document.querySelector('.local-sky')?.dataset.crosscut === sel, sel)
      const text = await p.locator('.orbit-ruler').innerText()
      console.log(text)
      assert.match(text, match)
      assert.match(await p.locator('.orbit-mode').innerText(), /等比剖面/)
    }
    await p.keyboard.press('.')
    await tab('gates')
    await choose(35)
    await level('section')
    await check('0-35', /39\.71 AU.*\n俯视投影 39\.13 AU.*高度差 6\.75 AU/)
    await photo('long')
    await tab('ports')
    await choose(18)
    await check('0-18', /179,311 km.*\n俯视投影 178,555 km.*高度差 16,441 km/)
    await photo('short')
    await click('.orbit-ruler')
    await wait(() => !document.querySelector('.local-sky').dataset.crosscut)
    await click('.sky-tools [data-lens=range]')
    await tab('gates')
    await choose(34)
    await level('section')
    await check('18-34', /距|俯视/)
    await photo('gate')
    for (const [width, height] of [
      [1024, 675],
      [820, 780],
      [760, 600],
      [390, 854],
      [320, 680],
    ]) {
      await p.setViewportSize({ width, height })
      await photo('gate-' + width)
      assert.ok(
        await p.evaluate(() => {
          const parent = document.querySelector('.local-sky').getBoundingClientRect()
          const a = document.querySelector('.orbit-ruler').getBoundingClientRect()
          const legend = document.querySelector('.orbit-legend')
          return (
            a.left >= parent.left - 1 &&
            a.right <= parent.right + 1 &&
            legend.scrollWidth <= legend.clientWidth + 2
          )
        }),
        width + 'px ruler fits',
      )
    }
    const other = await pilot(1480, 935, 0)
    await other.p.keyboard.press('.')
    await other.click('.sky-filter [data-changes*="survey"]')
    await other.click('.orbital-row[data-way="1"]')
    await other.click('.sky-tools [data-lens=range]')
    await other.click('.sky-filter [data-changes*="sights"]')
    await other.click('.orbital-row[data-way="6"]')
    await other.click('[data-scale=section]')
    await other.wait(() => document.querySelector('.local-sky')?.dataset.crosscut === '1-6')
    await other.p.waitForTimeout(300)
    const text = await other.p.locator('.orbit-ruler').innerText()
    console.log(text)
    assert.match(text, /1,169 km.*\n俯视投影 334 km.*高度差 1,120 km/)
    await other.snapshot('section-steep')
    await other.click('.orbit-ruler')
    await other.p.waitForTimeout(430)
    assert.equal(await other.p.locator('.local-sky').getAttribute('data-plan'), null)
    assert.equal(await other.p.locator('.local-sky').getAttribute('data-near'), null)
    await other.snapshot('section-top')
    console.log('PASS real height differences from AU to km with custom ruler and vertical slice')
  },
  { states: [{ Sector: 2296 }] },
)
