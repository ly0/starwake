import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const name = small ? 'phone' : flat ? 'flat' : 'desktop'
const sizes = process.argv.includes('--sizes')
const gate = process.argv.includes('--gate')
const single = process.argv.includes('--solo')
const initial = gate ? 34 : 0
const center = gate ? [-7.8, 10.4] : [-7, 5]
const ids = Array.from(
  { length: single ? 1 : 24 },
  (_, i) => 'u00000000000005' + String(i).padStart(2, '0'),
)
const states = ids.map((id, i) => {
  const k = i % 12
  const az =
    (gate ? Math.atan2(-7.8, 10.4) : Math.atan2(-7, 5)) +
    ((k % 6) - 2.5) * 0.21 +
    (i < 12 ? 0 : 0.103)
  const el = (k < 6 ? 0.24 : -0.24) + (i < 12 ? 0 : 0.2)
  const horizontal = 7.8 * Math.cos(el)
  return {
    Orbit: initial,
    X: center[0] - horizontal * Math.sin(az),
    Y: center[1] - horizontal * Math.cos(az),
    Z: 7.8 * Math.sin(el),
    Career: { chapter: 3, owned: 254, active: (i + 5) % 8 },
  }
})
await game(
  async (pilot, errors, companion) => {
    const { p, wait, click, snapshot } = await pilot(...(small ? [390, 844] : [1600, 960]), 0)
    const key = (k) => p.keyboard.press(k)
    const check = () => {
      if (errors.length) throw Error(errors[0])
    }
    const root = p.locator('#quay')
    const shot = async (id, ms = 360) => {
      await p.mouse.move(1, 1)
      await p.waitForTimeout(ms)
      check()
      const text = await root.locator('.rd-reading').textContent()
      console.log(id, text)
      await snapshot('quay-' + name + (single ? '-solo' : '') + (gate ? '-gate-' : '-port-') + id)
    }
    for (let i = 1; i < ids.length; i++) await companion(i)
    await wait(
      (n) => messages.scene.entities.filter((e) => e.kind === 'player').length === n,
      ids.length,
    )
    if (small) {
      await p.locator('[data-act=hide]:visible').first().tap({ timeout: 3500 })
      await p.locator('.viewtools [data-act=quay]').tap({ timeout: 3500 })
    } else await key('Alt+v')
    await p.waitForTimeout(370)
    check()
    await root.waitFor({ state: 'visible', timeout: 5600 })
    await shot('all')
    if (small) {
      const client = await p.context().newCDPSession(p)
      const fingers = (type, xs) =>
        client.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: xs.map((x, i) => ({ id: i + 1, x: 195 + x, y: 361 })),
        })
      await fingers('touchStart', [-40, 40])
      for (const k of [50, 66, 91]) await fingers('touchMove', [-k, k])
      await fingers('touchEnd', [])
      await wait(() => +document.querySelector('#quay').dataset.zoom > 2)
      await shot('touch')
      assert.equal(await root.locator('.rd-pilot select').inputValue(), ids[0])
      await root.locator('[data-rd=reset]').tap()
      await wait(() => +document.querySelector('#quay').dataset.zoom === 1)
      await client.detach()
    }
    if (sizes) {
      const glass = process.argv.includes('--glass')
      if (glass) {
        await key('5')
        await wait(() => document.querySelector('#quay').dataset.view === 'glass')
        await root.locator('.rd-match select').selectOption(ids.at(-1))
      }
      const issues = []
      for (const [width, height] of [
        [320, 320],
        [320, 460],
        [320, 568],
        [360, 780],
        [390, 844],
        [412, 886],
        [540, 430],
        [568, 320],
        [590, 367],
        [642, 520],
        [660, 450],
        [671, 422],
        [720, 523],
        [768, 1024],
        [812, 375],
        [844, 390],
        [849, 540],
        [850, 541],
        [851, 545],
        [900, 490],
        [940, 768],
        [1024, 600],
        [1280, 720],
        [1366, 768],
        [1440, 900],
        [1600, 900],
        [1920, 1080],
        [2560, 1440],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(164)
        check()
        const test = await root.evaluate((root) => {
          const out = []
          for (const a of root.querySelectorAll(
            'button,select,.rd-panel,.rd-rail,.rd-head,.rd-controls,[data-rd-text]',
          )) {
            const b = a.getBoundingClientRect()
            if (!b.width || !b.height) continue
            const k = a.dataset.rd || a.dataset.mode || a.dataset.rdText || a.className || a.tagName
            if (
              b.left < -0.5 ||
              b.top < -0.5 ||
              b.bottom > innerHeight + 0.5 ||
              b.right > innerWidth + 0.5
            )
              out.push([k, 'outside'])
            if (a.matches('button,select')) {
              const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
              if (!a.contains(hit))
                out.push([k, 'hidden by', hit?.dataset?.rd || hit?.className || hit?.tagName])
            }
            if (
              !['remote', 'index', 'peer', 'pilot', 'site', 'hint'].includes(k) &&
              a.scrollWidth > a.clientWidth + 1
            )
              out.push([k, 'overflow', a.scrollWidth - a.clientWidth])
          }
          const open =
            root.querySelector('.rd-controls').getBoundingClientRect().top -
            root.querySelector('.rd-rail').getBoundingClientRect().bottom
          if (open < innerHeight * 0.38) out.push(['small window', open])
          return out
        })
        console.log(width, height, JSON.stringify(test))
        if (test.length) issues.push([width, height, test])
        if (test.length || [320, 390, 568, 768, 844, 1024, 1366].includes(width))
          await snapshot((glass ? 'window-' : 'rd-') + width + '-' + height)
      }
      assert.deepEqual(issues, [])
      return
    }
    assert.equal((await root.locator('.rd-pilot select option').count()) >= ids.length, true)
    assert.equal(
      await root.locator('[data-rd-text=leg]').innerText(),
      gate ? '9.50 AU' : '11.55 AU',
    )
    for (const k of ['ships', 'gap', 'range']) {
      await click('#quay [data-mode=' + k + ']')
      await shot(k)
      if (k === 'gap' && !single) {
        await root.locator('.rd-match select').selectOption(ids[15])
        await wait(
          () => document.querySelector('#quay [data-rd-text=metric]').textContent === '两舰直距',
        )
        const actual = await p.evaluate((id) => {
          const values = messages.scene.entities,
            a = values.find((q) => q.id === messages.self.id),
            b = values.find((q) => q.id === id)
          return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0))
        }, ids[15])
        assert.equal(
          await root.locator('[data-rd-text=distance]').innerText(),
          actual.toFixed(2) + ' km',
        )
        await shot('pair')
        await root.locator('.rd-pilot select').selectOption(ids[15])
        await wait((id) => document.querySelector('#quay .rd-match select').value === id, ids[0])
        await root.locator('.rd-match select').selectOption('')
        await key('Home')
      }
    }
    await click('#quay [data-rd=next]')
    await click('#quay [data-rd=related]')
    await shot('switch')
    await key('ArrowRight')
    await key('r')
    await key('h')
    await shot('free')
    await key('h')
    await key('Escape')
    await root.waitFor({ state: 'hidden' })
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    if (!small) await key('h')
    await click('.viewtools [data-act=quay]')
    await root.waitFor({ state: 'visible' })
    await click('#quay [data-rd=close]')
    assert.ok(await p.locator('body.cinema').count())
    await key('h')
    if (!small) {
      await p.locator('#rows [data-select]').first().click({ button: 'right' })
      if (await p.locator('[data-context=quay]').count()) await click('[data-context=quay]')
      else {
        await p.mouse.click(8, 10)
        await key('Alt+v')
      }
    } else await key('Alt+v')
    await click('#quay [data-rd=chart]')
    await wait(() => !!document.querySelector('#dialog[open][data-tab=orbits]'))
    await wait(
      ([a, b]) =>
        document.querySelector('.orbital-row.chosen')?.dataset.way === b &&
        document.querySelector('[data-observe="0"]')?.dataset.station === a,
      [String(initial), gate ? '20' : '34'],
    )
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await shot('chart')
    console.log('PASS', name, gate, ids.length)
  },
  { states, pilotIds: ids, gpu: !flat, touch: small },
)
