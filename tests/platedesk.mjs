import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const gpu = !process.env.SW_OUTLINE
const states = [{ Sector: 0 }, { Sector: 971 }, { Sector: 0, Orbit: 35 }]
const shape = async (p) => {
  const area = await p.locator('.ps-office').evaluate((el) => {
    const areas = [
      '#content',
      '.ps-main',
      '.ps-telescope',
      '.ps-console',
      '.ps-pay',
      '.ps-control',
      '.ps-control>div',
      '.ps-results',
      '.ps-advisor',
      '.ps-ops',
      '.ps-site',
      '.ps-name',
      '.ps-archive',
      '.ps-file',
      '.ps-main .ps-record',
    ]
    return {
      invalid: /NaN|undefined|Infinity/.test(el.innerText),
      overflow: areas.flatMap((sel) =>
        Array.from(document.querySelectorAll(sel))
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
          .map((e) => [sel, e.scrollWidth, e.clientWidth]),
      ),
      thumb: el.querySelector('canvas')?.dataset.rendered,
    }
  })
  console.log(p.viewportSize(), area)
  assert.equal(area.invalid, false)
  return area.overflow
}
await game(
  async (pilot) => {
    const found = []
    for (const n of states.keys()) {
      const { p, wait, click, action, snapshot, tab, open } = await pilot(1620, 972, n)
      const key = (k) => p.keyboard.press(k)
      const desk = p.locator('.ps-office')
      const ready = () =>
        wait(() => document.querySelector('.ps-film canvas')?.dataset.rendered === 'map')
      const still = async (name, ms = 480) => {
        await p.mouse.move(7, 9)
        await p.waitForTimeout(ms)
        const bad = await shape(p)
        if (bad.length) found.push([name, bad])
        await snapshot('desk-' + (gpu ? '' : 'cpu-') + name)
      }
      if (!n) {
        await open('map')
        await tab('parallax')
      } else await key('Alt+t')
      await ready()
      if (n === 0) {
        await still('local', 1140)
        assert.equal(await desk.getAttribute('data-star'), '16')
        const canvas = desk.locator('canvas')
        const box = await canvas.boundingBox()
        const origin = box.x + box.width / 2
        const top = box.y + box.height / 2
        await p.mouse.move(origin, top)
        await p.mouse.down()
        await p.mouse.move(origin + 98, top - 64, { steps: 12 })
        await p.mouse.up()
        await still('turned')
        await p.mouse.dblclick(origin, top)
        await click('.ps-mode button:nth-child(3)')
        await wait(
          (m) => document.querySelector('.ps-film canvas')?.dataset.renderer === m,
          gpu ? 'webgl' : 'outline',
        )
        await still('sun', 1260)
        await action('psLens')
        await wait(() => document.querySelector('#observatory')?.dataset.observer === 'plate')
        await snapshot('desk-measure')
        assert.equal(await p.locator('#observatory').getAttribute('data-object'), 'r16')
        await key('p')
        assert.equal(await p.locator('#observatory').getAttribute('data-observer'), 'beacon')
        await key('Escape')
        await click('.ps-mode button:nth-child(2)')
        await desk.locator('select[data-facility=gate]').selectOption('34')
        await still('small-angle')
        await click('.ps-mode button:first-child')
        await click('.ps-ops button:last-child')
        await still('rules')
        await click('.ps-ops button:last-child')
        await click('.ps-ops button:first-child')
        await still('empty')
        await click('.ps-ops button:first-child')
        for (const [w, h] of [
          [1161, 684],
          [1041, 745],
          [976, 626],
          [933, 714],
          [823, 708],
          [711, 742],
          [633, 864],
          [451, 878],
          [381, 795],
          [320, 577],
        ]) {
          await p.setViewportSize({ width: w, height: h })
          await still('size-' + w, 280)
          assert.equal(await desk.getAttribute('data-star'), '16')
          await desk.locator('.ps-control').scrollIntoViewIfNeeded()
          if (w <= 633) await still('control-' + w, 178)
        }
      } else if (n === 1) {
        await click('.ps-stars [data-id="939"]')
        await still('hidden')
        assert.equal(await desk.getAttribute('data-quality'), '0')
        assert(await desk.locator('.ps-primary').isDisabled())
        await click('.ps-stars [data-id="859"]')
        await still('remote')
        assert.match(await desk.locator('[data-meter=angle]').innerText(), /^37\.54[01]″/)
        await action('psRead')
        await wait(() => !!messages.brief.career.exposure)
        await action('psRange')
        await wait(() => document.querySelector('.fp-prediction')?.dataset.target === 'r859')
        await p.waitForTimeout(780)
        await snapshot('desk-remote-outlook')
        await key('Escape')
        assert.equal(await desk.getAttribute('data-record'), 'second')
        await action('psDiscard')
        await click('#checkAction [data-do=no]')
        assert(await p.evaluate(() => !!messages.brief.career.exposure))
        await action('psDiscard')
        await click('#checkAction [data-do=yes]')
        await wait(() => !messages.brief.career.exposure)
      } else {
        await click('.ps-stars [data-id="16"]')
        await still('gate')
        assert.equal(await desk.locator('[data-point=A]').getAttribute('data-way'), '35')
        assert.equal(await desk.locator('.ps-primary').getAttribute('data-do'), 'psRead')
      }
      await p.close()
    }
    assert.deepEqual(found, [])
    console.log(
      'PASS plan, trackball, dual discs, time-independent optical view, width matrix, obstructed star, star without direct exit, custom stop and discard',
    )
  },
  { states, gpu },
)
