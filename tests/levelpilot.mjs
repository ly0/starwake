import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { gateWay, gateKey } from '../web/galaxy.js'
const states = [{ Sector: 0, Orbit: gateWay(0, 16), X: -7.8, Y: 10.4, Z: 8 }]
const gate = gateKey(0, 16)
const cmd = (k) => '#inclination [data-lift=' + k + ']'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, tab, close } = await pilot(1520, 923, 0)
    const key = (k) => p.keyboard.press(k)
    const here = () =>
      p.evaluate(() => messages.scene.entities.find((e) => e.id === messages.self.id))
    const arrive = (height) =>
      wait(
        (z) =>
          window.messages?.self?.action === 'idle' &&
          messages.scene &&
          (messages.scene.entities.find((e) => e.id === messages.self.id)?.z || 0) === z,
        height,
      )
    const open = async () => {
      await key('m')
      await tab('bookmarks')
      await wait(() => document.querySelector('#markName'))
    }
    await arrive(8)
    await click('#rows [data-select="' + gate + '"]')
    await key('t')
    await wait(() => document.body.classList.contains('tactical'))
    await key('Alt+z')
    await p.waitForTimeout(480)
    await snapshot('level-tactical')
    const hud = await p.locator('#markers [data-entity="' + gate + '"]').innerText()
    assert.match(hud, /下8.00 km/)
    console.log('tactical', hud)
    await key('.')
    await click('[data-scale="near"]')
    await wait(() => document.querySelector('.local-sky[data-near] .near-info[data-id]'))
    await p.waitForTimeout(830)
    await snapshot('level-near')
    const d = await p.locator('.near-info').innerText()
    console.log('selected', d)
    assert.match(d, /正下方/)
    await close()
    await open()
    await p.fill('#markName', '门顶 · 八公里')
    await p.locator('#markName').press('Enter')
    await wait(() => messages.brief.career.markers?.[0]?.z === 8)
    if (await p.locator('#dialog[open]').count()) await close()
    await key('PageDown')
    await arrive(3)
    await key('t')
    await click(cmd('below'))
    await arrive(-8)
    await snapshot('level-low')
    await open()
    const row = await p.locator('.markerrow').innerText()
    console.log(row)
    assert.match(row, /16(\.0*)? km/)
    await snapshot('level-bookmark')
    await click('[data-do=moveMark]')
    await arrive(8)
    await p.reload()
    await arrive(8)
    const point = await here()
    console.log(point)
    assert.equal(point.z, 8)
    assert.equal(point.x, -7.8)
    assert.equal(point.y, 10.4)
    assert.deepEqual(errors, [])
  },
  { states },
)
