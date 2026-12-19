// Keep one lens focussed on the same physical object across both anchors.
import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'

const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const size = small ? [390, 844] : flat ? [1060, 590] : [1712, 972]
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(...size)
    const root = p.locator('#observatory')
    const key = (k) => p.keyboard.press(k)
    const snap = async (name) => {
      await p.mouse.move(3, 4)
      await p.waitForTimeout(610)
      await snapshot('shine-' + (small ? 'phone-' : flat ? 'flat-' : '') + name)
    }
    const check = async () => {
      const report = await root.evaluate((e) =>
        [
          ...e.querySelectorAll(
            '.ob-right,.ob-data,.sh-open,.sh-sites,.sh-section,.sh-choices,.sh-values,.sh-values dd,.sh-bar,.sh-foot,.ob-tools,.ob-view',
          ),
        ]
          .filter((v) => v.offsetWidth && v.scrollWidth > v.clientWidth + 1)
          .map((v) => [v.className, v.textContent.slice(0, 20), v.scrollWidth, v.clientWidth]),
      )
      assert.deepEqual(report, [])
    }
    const at = async (way) => {
      await wait(
        ([w]) => {
          const e = document.querySelector('#observatory')
          return (
            e.open &&
            e.dataset.way === w &&
            e.dataset.object === 'b7' &&
            e.querySelector('.ob-film canvas').width > 100
          )
        },
        [String(way)],
      )
      await p.waitForTimeout(170)
      await check()
    }
    const cover = async () => {
      if (small && !(await p.locator('.ob-right').isVisible()))
        await click('.ob-target [data-opt=readout]')
      await check()
    }
    const toggle = async (way) => {
      await click((small ? '.sh-bar' : '.ob-right') + ' [data-sh-way="' + way + '"]')
      await at(way)
      assert.equal(
        await p.locator('.ob-right [data-sh-way="' + way + '"]').getAttribute('aria-pressed'),
        'true',
      )
    }
    const read = () => p.locator('.ob-zoom input').inputValue()
    const joined = await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
    ])
    await key('/')
    await at(0)
    await cover()
    const flux = Number(await p.locator('.sh-open [data-reflect]').getAttribute('data-reflect'))
    assert(Math.abs(flux - 2.17964652e-5) < 1e-10)
    await snap('entry')
    await click('.sh-open')
    await at(0)
    assert.equal(
      await p.locator('.sh-discs').getAttribute('aria-label'),
      '相同倍率下的视直径 17.25° 和 1.35″',
    )
    const r = await p
      .locator('.sh-discs [data-sh-radius]')
      .evaluateAll((ns) => ns.map((n) => +n.dataset.shRadius))
    assert.equal(r[0], 35)
    assert(r[1] < 0.001 && r[1] > 0.0007)
    const locked = await read()
    await cover()
    await click('.sh-precise summary')
    const kms = () => p.locator('.sh-precise b').allInnerTexts()
    assert.deepEqual(await kms(), ['37,765 km', '1,727,255,959 km', '1,727,292,779 km'])
    await check()
    if (small) await click('.ob-target [data-opt=readout]')
    await snap('a')
    await toggle(34)
    assert.equal(await read(), locked)
    assert(await p.locator('.sh-precise').evaluate((e) => e.open))
    await snap('b')
    await key('r')
    await p.waitForTimeout(340)
    assert.notEqual(await read(), locked)
    await snap('look')
    await cover()
    if (small) await snap('pair')
    await click('[data-opt=shine-lock]')
    assert.equal(await p.locator('[data-opt=shine-lock]').getAttribute('aria-pressed'), 'false')
    await click('[data-sh-pick="18"]')
    await at(18)
    assert.match(await p.locator('.sh-foot').textContent(), /179,311 km/)
    assert.equal((await kms())[2], '179,311 km')
    await snap('moon')
    await toggle(0)
    assert.equal(await read(), locked)
    await cover()
    await click('[data-sh-pick="35"]')
    await at(35)
    assert.match(await p.locator('.sh-foot').textContent(), /39\.71 AU/)
    await cover()
    await click('[data-opt=shine-off]')
    assert.equal(await root.locator('.sh-section').count(), 0)
    await key('c')
    await at(35)
    await key('c')
    await p.selectOption('.ob-origin select', '0')
    await at(0)
    await key('c')
    await toggle(34)
    await cover()
    await click('[data-opt=shine-route]')
    await wait(() => document.querySelector('.orbit-ruler')?.textContent.includes('11.55 AU'))
    assert.deepEqual(
      await p.evaluate(() => [messages.scene.sector.id, messages.scene.sector.orbit || 0]),
      joined,
    )
    await snap('orbit')
    console.log(
      'PASS paired photometry, fixed zoom, reframe, alternate station and deep gate, route',
      size,
      flux,
      r,
    )
  },
  { gpu: !flat, touch: small },
)
