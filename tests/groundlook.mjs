import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'

const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const size = small ? [390, 844] : flat ? [1060, 590] : [1760, 990]
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(...size)
    const box = p.locator('#observatory')
    const key = (k) => p.keyboard.press(k)
    const focus = (way) => box.locator('[data-subpoint="' + way + '"]')
    const expose = async () => {
      if (!(await box.locator('.ob-right').isVisible()))
        await click('.ob-target [data-opt=readout]')
    }
    const check = async () => {
      const clipped = await box.evaluate((e) =>
        [
          ...e.querySelectorAll(
            '.ob-data,.gt,.gt-row,.gt-tools,.gt button,.gt button span,.gt-row b,.gt-select,.gt-pair,.gt-pair span,.gt-meter',
          ),
        ]
          .filter((a) => a.offsetWidth && a.scrollWidth > a.clientWidth + 1)
          .map((a) => [a.className, a.textContent.slice(0, 24), a.scrollWidth, a.clientWidth]),
      )
      assert.deepEqual(clipped, [])
    }
    const snap = async (name) => {
      await p.mouse.move(2, 3)
      await p.waitForTimeout(flat ? 160 : 605)
      await check()
      await snapshot('ground-' + (small ? 'phone-' : flat ? 'flat-' : '') + name)
    }
    const view = async (way, visible = true) => {
      await wait(
        ([way, visible]) => {
          const panel = document.querySelector('#observatory .gt-open')
          return panel?.dataset.subfocus === way && panel.dataset.subvisible === visible
        },
        [String(way), String(visible)],
      )
      await check()
    }
    const read = async (k) =>
      Number(
        await box
          .locator('[data-' + k + ']')
          .first()
          .getAttribute('data-' + k),
      )
    const point = async (way, visible = true) => {
      await expose()
      await focus(way).click()
      await view(way, visible)
    }
    const centre = async () => {
      await p.mouse.move(2, 3)
      await wait(
        () => document.querySelector('#observatory [data-surface-arc]')?.dataset.surfaceArc < 0.01,
      )
    }
    await p.emulateMedia({ reducedMotion: 'reduce' })
    const here = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ])
    const joined = await here()
    await key('/')
    await wait(() => document.querySelector('#observatory')?.dataset.object === 'b7')
    await expose()
    assert.equal(await box.locator('[data-subpoint]').count(), 2)
    await snap('start')
    await point(0)
    await centre()
    const h = await read('subheight')
    const arc = await read('arc')
    const direct = await read('direct')
    assert(
      Math.abs(h - 32100.13) < 0.01 &&
        Math.abs(arc - 4298.61) < 0.01 &&
        Math.abs(direct - 32272) < 1,
    )
    assert(Math.abs(h - (await read('subrange'))) < 0.001)
    await snap('port')
    if (!small) {
      const b = await box.locator('.ob-hud').boundingBox()
      const x = b.x + b.width * 0.5 + Math.min(b.width, b.height) * 0.25,
        y = b.y + b.height * 0.5
      await p.mouse.move(x, y)
      await wait(() => document.querySelector('[data-surface-arc]')?.dataset.surfaceArc > 95)
      const d = await read('surface-arc')
      const alpha = Math.atan(102.5 / h)
      const expected = 5665 * (Math.asin(((h + 5665) / 5665) * Math.sin(alpha)) - alpha)
      assert(Math.abs(d - expected) < 2)
      await p.mouse.click(x, y)
      await view(0)
      await check()
      await centre()
    }
    await expose()
    await box.locator('[data-sub-wide]').click()
    await snap('full')
    await key('n')
    await view(1)
    await centre()
    await snap('lift')
    assert(Math.abs((await read('subrange')) - h) > 500)
    await expose()
    await box.locator('[data-from-subpoint="1"]').click()
    await centre()
    await view(1)
    assert.equal(await box.getAttribute('data-way'), '1')
    assert(Math.abs((await read('subrange')) - (await read('subheight'))) < 0.001)
    await snap('zenith')
    await key('n')
    await view(0)
    await centre()
    assert(Math.abs((await read('subrange')) - 5697) < 2)
    await snap('horizon')
    await key('r')
    assert.equal(await box.locator('.gt-open').count(), 0)
    const observer = async (way) => {
      await box.locator('.ob-origin select').selectOption(String(way))
      await wait((k) => document.querySelector('#observatory').dataset.way === k, String(way))
      await p.keyboard.press('Tab')
    }
    await observer(18)
    await point(0, false)
    assert.match(await box.locator('.gt-row').first().innerText(), /III-1遮挡/)
    await snap('moon')
    await observer(34)
    await point(0, false)
    assert.match(await box.locator('.gt-row').first().innerText(), /背面/)
    await snap('beyond')
    await box.locator('[data-from-subpoint="0"]').click()
    await view(0)
    await centre()
    assert.equal(await box.getAttribute('data-way'), '0')
    await observer(34)
    if (await box.locator('.ob-target select').isVisible())
      await box.locator('.ob-target select').selectOption('b10')
    else await click('.ob-specimens [data-object=b10]')
    await point(34)
    await centre()
    assert(Math.abs((await read('subheight')) - 164375.05) < 0.01)
    await snap('gate')
    await key('r')
    await snap('globe')
    await key('/')
    assert.deepEqual(await here(), joined)
    console.log(
      'PASS ground alignment, geodesic vs straight range, night side, limb, intervening moon and gate',
      size,
      { h, arc, direct },
    )
  },
  { gpu: !flat, touch: small },
)
