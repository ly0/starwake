import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const seed = await chartworld('sunforgeTitan')
for (const user of seed.states) user.Law = { weapons: Math.floor(Date.now() / 1000) + 170 }
seed.gpu = false
const root = '#damage-desk'
const cmd = (key) => '[data-dc="' + key + '"]'
const sizes = [
  [1680, 1050],
  [1440, 900],
  [1366, 768],
  [1231, 705],
  [1080, 710],
  [860, 698],
  [660, 530],
  [390, 844],
  [320, 568],
  [640, 328],
]
const key = 'sw.alert.1.' + seed.pilotIds[0]
seed.prepare = async (p) =>
  p.addInitScript(
    ({ key }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, 'not-json')
        localStorage.setItem(key + '-b', '[{"enabled":true,"level":49}]')
      }
      localStorage.swSound = 'off'
    },
    { key },
  )

await game(async (pilot, errors) => {
  const { p, wait, click, snapshot } = await pilot(1600, 950, 0, 1.5)
  const visible = () => p.locator(root).isVisible()
  const sheet = () => p.locator(root).innerText()
  const presses = async (...buttons) => {
    for (const k of buttons) await p.keyboard.press(k)
  }
  const hotkey = 'Alt+s'
  const relax = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const geometry = () =>
    p.evaluate(() => {
      const root = document.querySelector('#damage-desk')
      const { left, right, top, bottom } = root.getBoundingClientRect()
      const lost = [
        ...root.querySelectorAll(
          '.dc-scroll,.dc-job,.dc-levels,.dc-plate,.dc-watch,.dc-reading,header,footer',
        ),
      ].filter((n) => n.checkVisibility() && n.scrollWidth > n.clientWidth + 1)
      const b = root.querySelector('[data-dc=close]').getBoundingClientRect()
      return [
        left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight,
        root.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)),
        lost.map((n) => n.className || n.nodeName),
      ]
    })
  try {
    await wait(
      () =>
        document.querySelector('#dc-open:not([hidden])') && document.querySelector('#modules.independent'),
    )
    assert(!(await visible()))
    assert.equal(
      await p.evaluate(() =>
        performance.getEntriesByType('resource').some((r) => r.name.includes('/media/sections/')),
      ),
      false,
    )
    await click('#dc-open')
    await wait(() => document.querySelector('#damage-desk canvas[data-ship="192"][data-projection=side]'))
    assert.match(await sheet(), /永昼王座/)
    await click(cmd('top'))
    await wait(() => document.querySelector('#damage-desk canvas[data-projection=top]'))
    await click(cmd('watch'))
    const shield = p.locator('input[aria-label="护盾告警阈值"]')
    const frame = p.locator('input[aria-label="结构告警"]')
    assert.equal(await shield.inputValue(), '25')
    assert.match(await sheet(), /已静音/)
    await click('[data-test="2"]')
    await wait(() => document.getElementById('toasts').innerText.includes('主音频'))
    await shield.focus()
    await presses('End', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft')
    assert.equal(await shield.inputValue(), '96')
    await frame.uncheck()
    assert(await p.locator('input[aria-label="结构告警阈值"]').isDisabled())
    const saved = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), key))
    assert.deepEqual(saved[0], { enabled: true, level: 96 })
    assert.equal(saved[2].enabled, false)
    await presses('Escape')
    assert(!(await visible()))
    await click('.tools [data-page=settings]')
    await click('button[data-do=damageWatch]')
    assert.equal(await p.locator('#dialog').isVisible(), false)
    assert(await visible())
    assert.equal(await shield.inputValue(), '96')
    await snapshot('preferences')
    await presses('Escape')
    await p.reload()
    await wait(() => messages.self && messages.brief && document.querySelector('#dc-open:not([hidden])'))
    await presses(hotkey)
    await click(cmd('watch'))
    assert.equal(await shield.inputValue(), '96')
    assert(!(await frame.isChecked()))
    await click(cmd('defaults'))
    assert.equal(await shield.inputValue(), '25')
    assert(await frame.isChecked())
    assert.equal(
      await p.evaluate((k) => localStorage.getItem(k + '-b'), key),
      '[{"enabled":true,"level":49}]',
    )
    await click(cmd('ship'))
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await relax()
      assert.deepEqual(
        await geometry(),
        [true, true, []],
        width + ' ship ' + JSON.stringify(await geometry()),
      )
      if ([320, 1366].includes(width)) await snapshot('shell-' + width)
      await click(cmd('watch'))
      await relax()
      assert.deepEqual(
        await geometry(),
        [true, true, []],
        width + ' watch ' + JSON.stringify(await geometry()),
      )
      await click(cmd('ship'))
    }
    await p.setViewportSize({ width: 1370, height: 850 })
    await relax()
    const header = p.locator(root + ' header')
    const box = await header.boundingBox()
    await p.mouse.move(box.x + 52, box.y + 13)
    await p.mouse.down()
    await p.mouse.move(1350, 840, { steps: 8 })
    await p.mouse.up()
    await relax()
    assert((await header.boundingBox()).x > 790)
    assert.deepEqual(await geometry(), [true, true, []])
    await click(cmd('mini'))
    assert((await p.locator(root).boundingBox()).height < 44)
    await click(cmd('mini'))
    await relax()
    assert.deepEqual(await geometry(), [true, true, []])
    await presses('Control+F9')
    assert(!(await visible()))
    await presses('Control+F9')
    assert(await visible())
    await presses(hotkey)
    assert(!(await visible()))
    await p.locator('#radio form input').focus()
    await presses(hotkey)
    assert(!(await visible()))
    await p.locator('#radio form input').blur()
    await p.locator('.vitals .stats').click({ button: 'right' })
    assert(await visible())
    await click(cmd('close'))
    assert(!(await visible()))
    assert.deepEqual(errors, [])
    console.log(
      'PASS damage HUD, on-demand drawing, per-pilot persistence, settings, mute, input scope, dock controls, drag limits and',
      sizes.length,
      'layouts without WebGL',
    )
  } catch (e) {
    console.log(
      'last HUD',
      await sheet().catch(() => ''),
      await geometry().catch(() => []),
      errors.slice(0, 2),
    )
    await snapshot('misplaced')
    throw e
  }
}, seed)
