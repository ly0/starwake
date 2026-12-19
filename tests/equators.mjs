import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'
import { ephemeris } from '../web/orbitalframe.js'
import { bandOrbit, bandCamera, bandView } from '../web/bandorbit.js'
const small = process.argv.includes('--phone')
const flat = process.argv.includes('--flat')
const tag = small ? 'compact-' : flat ? 'flat-' : ''
await game(
  async (pilot, errors) => {
    const { p, click, snapshot, wait } = await pilot(...(small ? [393, 852, 0] : [1840, 1060, 0]))
    const a = p.locator('.spin-bands')
    const press = (n) => click('.local-sky [data-lens="' + n + '"]')
    const at = (key, mode) =>
      wait(
        ([k, m]) => {
          const elem = document.querySelector('.spin-bands')
          return (
            elem &&
            !elem.hidden &&
            (m == null || elem.dataset.mode === m) &&
            document.querySelector('.spin-info').dataset.way === String(k)
          )
        },
        [key, mode],
      )
    const snap = async (name, delay = 730) => {
      await p.mouse.move(8, 8)
      await p.waitForTimeout(delay)
      await snapshot('equator-' + tag + name)
    }
    const layout = async () => {
      const dims = await a.evaluate((box) => {
        const sky = box.closest('.local-sky').getBoundingClientRect()
        const b = box.getBoundingClientRect()
        const btns = [...box.querySelectorAll('button')]
        return [
          Math.floor(b.left - sky.left),
          Math.floor(sky.right - b.right),
          Math.floor(sky.bottom - b.bottom),
          Math.round(box.clientWidth - box.scrollWidth),
          ...btns.map((btn) => {
            const r = btn.getBoundingClientRect()
            return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === btn ? 1 : -1
          }),
        ]
      })
      console.log('layout', p.viewportSize(), dims)
      assert.ok(Math.min(...dims) >= 0)
    }
    await click('[data-act=bay-nearest]')
    await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55 AU'))
    await click('[data-scale=space]')
    await press('peri')
    await at(34)
    await snap('gate')
    const check = async (id, way, mode) => {
      const path = ephemeris(stars[id]).sites[way]
      const data = bandOrbit(stars[id], path)
      const expected = bandView(bandCamera(data, mode), data)
      const got = await a.evaluate((el) => [Number(el.dataset.gap), el.dataset.side, el.innerText])
      console.log(id, way, mode, got)
      assert.ok(Math.abs(got[0] - data.gap) < 0.00001)
      assert.equal(got[1], expected.hidden ? 'hidden' : expected.alignment)
      await layout()
    }
    await press('bandCut')
    await at(34, 'cut')
    await snap('gate-profile')
    await check(0, 34, 'cut')
    await press('bandPole')
    await at(34, 'pole')
    await snap('gate-rings')
    await check(0, 34, 'pole')
    assert.match(await p.locator('.spin-info').innerText(), /164,375 km/)
    assert.match(await p.locator('.orbit-ruler').innerText(), /11\.55 AU/)
    if (small) {
      for (const [width, height] of [
        [320, 720],
        [390, 844],
        [768, 600],
        [920, 640],
      ]) {
        await p.setViewportSize({ width, height })
        await snap('check-' + width, 400)
        await layout()
      }
    } else {
      await press('bandCut')
      await at(34, 'cut')
      await p.locator('.local-sky canvas').focus()
      await p.keyboard.press('Shift+ArrowLeft')
      await at(34, 'free')
      await click('.orbital-row[data-way="35"]')
      await a.waitFor({ state: 'hidden', timeout: 4500 })
      assert.ok(await a.isHidden())
      await p.keyboard.press('Escape')
      for (const [i, id] of [13, 6].entries()) {
        const q = await pilot(1640, 990, i + 1)
        await q.p.keyboard.press('.')
        await q.click('[data-scale=space]')
        await q.click('.local-sky [data-lens=peri]')
        const panel = q.p.locator('.spin-bands')
        await panel.waitFor()
        await q.click('[data-lens=bandPole]')
        await q.wait(() => document.querySelector('.spin-bands').dataset.mode === 'pole')
        if (!flat)
          await q.wait(() => Number(document.querySelector('.local-sky').dataset.discs) > 0)
        const side = await panel.getAttribute('data-side')
        assert.equal(side, i === 0 ? 'behind' : 'ahead')
        await q.p.mouse.move(8, 8)
        await q.p.waitForTimeout(900)
        await q.snapshot('equator-' + tag + side)
        await q.click('[data-lens=bandCut]')
        await q.wait(() => document.querySelector('.spin-bands').dataset.mode === 'cut')
        await q.p.waitForTimeout(340)
        await q.snapshot('equator-' + tag + 'raised-' + id)
        console.log(id, side, await panel.innerText())
        await q.p.close()
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS adjusted ring views, distances, foreground status and navigation', tag)
  },
  { gpu: !flat, states: [{ Docked: true }, { Sector: 13 }, { Sector: 6 }] },
)
