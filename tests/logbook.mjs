// A named point must survive camera refreshes, Unicode, equal-name
// deletion and a reconnect, including when WebGL is unavailable.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
const gate = gateWay(0, 16)
const name = '信风门 · 月台 <上> & "星舰"'
const final = '北境晨星'.repeat(6)
const gpu = process.env.SW_PLOTS !== 'flat'
await game(
  async (pilot, errors) => {
    const { p, click, wait, close, snapshot, action } = await pilot(1540, 930, 0)
    const lens = p.locator('.pin-lens canvas')
    const data = (k) => lens.getAttribute('data-' + k)
    const read = () => p.evaluate(() => messages.brief.career.markers || [])
    const ready = () => wait(() => document.querySelector('.pin-lens canvas[data-renderer]'))
    async function open() {
      await p.keyboard.press('Shift+b')
      await ready()
    }
    async function add(text, num) {
      await p.fill('#markName', text)
      await p.locator('#markName').press('Enter')
      await wait((n) => messages.brief.career.markers?.length === n, num)
      await wait((n) => document.querySelectorAll('.pin-list .markerrow').length === n, num)
    }
    const selected = () => p.locator('.pin-title h3').innerText()
    const mode = async (m) => {
      await click('[data-pin-mode=' + m + ']')
      await wait((q) => document.querySelector('.pin-lens canvas')?.dataset.mode === q, m)
    }
    const remove = async (count) => {
      await action('removeMark')
      await click('#checkAction [data-do=yes]')
      await wait((n) => (messages.brief.career.markers || []).length === n, count)
    }
    await open()
    assert.equal(await data('renderer'), gpu ? 'model' : 'bounds')
    assert.equal(await data('height'), '8.00000')
    assert.equal(await data('range'), '8.000000')
    await snapshot('pin-initial')
    await add(name, 1)
    assert.equal(await selected(), name)
    assert(await p.isDisabled('[data-do=moveMark]'))
    await mode('section')
    const ratio = Number(await data('scale'))
    await click('[data-pin-scale="1.3"]')
    await wait((x) => Number(document.querySelector('.pin-lens canvas')?.dataset.scale) > x, ratio)
    await mode('top')
    const { x, y, width, height } = await lens.boundingBox()
    await p.mouse.move(x + width * 0.5, y + height * 0.48)
    await p.mouse.down()
    await p.mouse.move(x + width * 0.65, y + height * 0.62, { steps: 5 })
    await p.mouse.up()
    assert.equal(await data('mode'), 'globe')
    await lens.dblclick({ position: { x: 80, y: 135 } })
    await action('changeMark')
    await p.fill('#pinTitle', final)
    await p.waitForTimeout(920)
    assert.equal(await p.inputValue('#pinTitle'), final)
    await p.locator('#pinTitle').press('Enter')
    await wait((n) => messages.brief.career.markers?.[0]?.name === n, final)
    await add(final, 2)
    assert.deepEqual((await read())[0], (await read())[1])
    await action('removeMark')
    await click('#checkAction [data-do=no]')
    assert.equal((await read()).length, 2)
    await remove(1)
    assert.equal((await read())[0].name, final)
    await add(name, 2)
    await click('.markerrow[data-index="0"]')
    await mode('section')
    await p.mouse.move(5, 813)
    await p.waitForTimeout(1150)
    await snapshot('pin-vertical')
    for (const width of [1420, 1030, 919, 890, 813, 760, 585, 455, 390, 365, 320]) {
      await p.setViewportSize({ width, height: 780 })
      await p.waitForTimeout(110)
      const sizes = await p.evaluate(() =>
        [
          '#content',
          '.pinboard',
          '.pin-desk',
          '.pin-detail',
          '.pin-entry',
          '.pin-actions',
          '.pin-stats',
          '.pin-list',
        ].flatMap((sel) => {
          const t = document.querySelector(sel)
          return t.scrollWidth > t.clientWidth + 2 ? [[sel, t.scrollWidth, t.clientWidth]] : []
        }),
      )
      assert.deepEqual(sizes, [], String(width))
      if ([1030, 890, 390, 320].includes(width)) {
        await p.locator('.pin-actions').scrollIntoViewIfNeeded()
        await snapshot('pin-detail-' + width)
      }
    }
    await p.setViewportSize({ width: 1430, height: 878 })
    await close()
    await p.reload()
    await wait(
      () =>
        messages.brief?.career.markers?.length === 2 && document.querySelector('#dossier button'),
    )
    await open()
    assert.equal(await selected(), name)
    await action('chartMark')
    await wait(() => document.querySelector('.landing-select select')?.value === 'p1')
    assert.equal(
      await p
        .locator('.landing-select option:checked')
        .innerText()
        .then((t) => t.startsWith(name)),
      true,
    )
    await p.locator('.landing-select select').selectOption('p0')
    await wait((t) => document.querySelector('.landing-select select')?.value === t, 'p0')
    assert(await p.locator('.route-summary .btn').isDisabled())
    await snapshot('pin-planner')
    await close()
    await open()
    await remove(1)
    await remove(0)
    await wait(() => document.querySelector('.pin-empty'))
    assert.deepEqual(errors, [])
    console.log(
      'PASS named pins, renderer',
      gpu,
      ', rotation, display sizes, 24 Chinese characters, duplicate names, change, reconnect and deletion',
    )
  },
  { states: [{ Sector: 0, Orbit: gate, X: -7.8, Y: 10.4, Z: 8 }], gpu },
)
