// Real contacts, including three pilot hulls suppressed under the fourth.
// Only retain flight and weapon commands, never handshake or profile data.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const flat = process.argv.includes('--flat')
const touch = process.argv.includes('--touch')
const op = process.argv.includes('--op')
const seed = op
  ? await chartworld('operation-22')
  : {
      states: [
        { Sector: 0 },
        ...Array.from({ length: 4 }, (_, j) => ({ X: -4 + 0.022 * j, Y: 3 + 0.024 * j, Z: 0.03 * j })),
      ],
      pilotIds: Array.from({ length: 5 }, (_, j) => 'u' + (132 + j).toString(16).padStart(16, '0')),
      pilotNames: ['映野', '望川', '弦海', '蓝砂', '白鹿'],
    }
const orders = []
const prepare = (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const { op, target } = JSON.parse(payload)
      if (
        [
          'lock',
          'unlock',
          'move',
          'slip',
          'hold',
          'approach',
          'orbit',
          'stop',
          'attack',
          'cycle',
          'cease',
          'cruise',
        ].includes(op)
      )
        orders.push([op, target])
    }),
  )
const sel = (id) => '[data-select="' + id + '"]'
await game(
  async (pilot, errors, companion) => {
    const seats = []
    if (!op) for (let i = 1; i <= 4; i++) seats.push(await companion(i))
    const { p, wait, snapshot, click } = await pilot(...(touch ? [390, 844] : [1610, 940]), 0)
    const key = p.keyboard
    const panel = p.locator('#contact-stack')
    const badge = p.locator('#stack-count')
    const list = panel.locator('.cs-list')
    const row = (id) => list.locator(sel(id))
    const picked = (id) =>
      wait((id) => document.querySelector('#markers .marker.selected')?.dataset.entity === id, id, 3100)
    const hidden = () => panel.waitFor({ state: 'hidden', timeout: 2500 })
    const opened = () => panel.waitFor({ state: 'visible', timeout: 2500 })
    const press = async (item) => {
      await item.hover()
      await p.mouse.down()
    }
    const pass = async (name) => {
      for (const seat of seats) await seat?.close()
      assert.deepEqual(errors, [])
      console.log('PASS', name, flat ? 'flat' : 'WebGL')
    }
    if (!op) await wait(() => document.querySelectorAll('#rows .player').length >= 4)
    await wait(() => document.querySelector('#markers .marker:not([hidden])'))
    if (!flat) {
      if (op || touch) await key.press('t')
      else await p.waitForTimeout(1450)
    }
    if (op || touch || flat) await wait(() => document.body.classList.contains('tactical'))
    if (op) {
      const [core, target] = await p.evaluate(() => {
        const marks = messages.scene.rift.objective.marks
        return ['core', 'node'].map((role) => marks.find((m) => m.role === role).id)
      })
      await click('#incident .op-pins [data-op-target="' + core + '"]')
      await picked(core)
      await badge.click()
      await opened()
      await row(target).hover()
      await wait(
        (id) => document.querySelector('#incident .op-pins [data-linked]')?.dataset.opTarget === id,
        target,
      )
      await snapshot('operation')
      await key.press('F1')
      await wait(() => document.body.hasAttribute('data-assigning'))
      await key.press('Escape')
      await wait(() => !document.body.hasAttribute('data-assigning'))
      assert.deepEqual(orders, [])
      if (!(await panel.isVisible())) await badge.click()
      await key.press('F1')
      await wait(() => document.body.hasAttribute('data-assigning'))
      await row(target).dblclick()
      await wait((id) => messages.self.sensors?.tracks?.some((t) => t.id === id), target)
      await wait((id) => messages.self.sensors?.runs?.includes(id), target)
      await snapshot('engaged')
      assert.deepEqual(orders, [['cycle', target]])
      return pass('same mission contact highlighted, cancel, assign and fire once')
    }
    const [, one, two, three, four] = seed.pilotIds
    if (touch) {
      await badge.tap()
      await opened()
      const count = await list.locator('button').count()
      assert(count >= 5)
      const state = () => panel.locator('.cs-head span').innerText()
      const initial = await state()
      const rectangle = await list.boundingBox()
      const { x, y, width, height } = rectangle
      assert.equal(height % 44, 0)
      assert.match(initial, /^1–\d+ \/ \d+$/)
      const current = await p.locator('#effects').getAttribute('data-reach')
      assert(+current >= 48)
      const cdp = await p.context().newCDPSession(p)
      const drag = (phase, bottom) =>
        cdp.send('Input.dispatchTouchEvent', {
          type: 'touch' + phase,
          touchPoints:
            phase === 'End'
              ? []
              : [{ x: x + width / 2, y: y + bottom, id: 1, radiusX: 3, radiusY: 3, force: 0.6 }],
        })
      await drag('Start', height - 9)
      for (let dy = height - 15; dy > 5; dy -= 7) {
        await drag('Move', dy)
        await p.waitForTimeout(19)
      }
      await drag('End')
      await cdp.detach()
      await p.waitForTimeout(450)
      assert.notEqual(await state(), initial)
      assert.equal(await p.locator('#effects').getAttribute('data-reach'), current)
      await snapshot('finger')
      // The other three use elevated stems on a compact chart.
      await row(one).tap()
      await picked(one)
      await panel.locator('.cs-head button').tap()
      await hidden()
      await badge.tap()
      await opened()
      await p.touchscreen.tap(16, 360)
      await hidden()
      await p.waitForTimeout(270)
      assert.deepEqual(orders, [])
      return pass('drag scroll, position, tap, close and chart dismissal')
    }
    await click('#rows ' + sel(one))
    await picked(one)
    await badge.click()
    await opened()
    for (const id of [one, two, three, four]) assert.equal(await row(id).count(), 1)
    assert.equal(await list.locator('button').first().getAttribute('data-select'), one)
    assert.match(await row(three).innerText(), /上60 m/)
    await row(two).hover()
    await wait((id) => document.querySelector('#rows [data-stack-focus]')?.dataset.select === id, two)
    await snapshot('formation')
    await picked(one)
    await row(two).click()
    await picked(two)
    await key.down('Control')
    await press(row(three))
    await key.up('Control')
    await p.mouse.up()
    await wait(
      (id) => document.querySelector('#contact-stack [data-slot][data-scan]')?.dataset.select === id,
      three,
    )
    await snapshot('scanning')
    if (!flat) {
      const name = await p.locator('#markers .marker.selected .tag').boundingBox()
      const open = await panel.boundingBox()
      assert(
        name &&
          (name.x + name.width <= open.x ||
            name.x >= open.x + open.width ||
            name.y + name.height <= open.y ||
            name.y >= open.y + open.height),
      )
    }
    await wait((id) => messages.self.sensors?.tracks?.some((t) => t.id === id && !t.left), three)
    await wait(
      (id) => document.querySelector('#contact-stack [data-slot]:not([data-scan])')?.dataset.select === id,
      three,
    )
    await row(three).click({ modifiers: ['Control', 'Shift'] })
    await wait(() => !document.querySelector('#contact-stack [data-slot]'))
    await row(one).click({ modifiers: ['Meta'] })
    await wait((id) => messages.self.sensors?.tracks?.some((t) => t.id === id), one)
    await row(one).click({ modifiers: ['Meta', 'Shift'] })
    await wait(() => !document.querySelector('#contact-stack [data-slot]'))
    const expected = [
      ['lock', three],
      ['unlock', three],
      ['lock', one],
      ['unlock', one],
    ]
    assert.deepEqual(orders, expected)
    await row(four).click({ button: 'right' })
    await wait((id) => document.querySelector('#context:not([hidden])')?.dataset.id === id, four)
    await hidden()
    await key.press('Escape')
    assert.deepEqual(orders, expected)
    await badge.click()
    await opened()
    await key.down('q')
    await key.press('Escape')
    await key.up('q')
    await hidden()
    await p.waitForTimeout(250)
    assert.deepEqual(orders, expected)
    // Keyboard selection and restore of the real, focused scene button.
    const selected = p.locator('#markers .marker.selected:not([hidden])')
    await selected.focus()
    await key.press('ArrowDown')
    await opened()
    await key.press('End')
    assert.equal(await list.locator('button:last-child:focus').count(), 1)
    await key.press('Home')
    assert.equal(await list.locator('button:first-child:focus').count(), 1)
    await key.press('Escape')
    await hidden()
    assert.equal(await p.locator('#markers .marker.selected:focus').count(), 1)
    const [x, y] = await selected.evaluate((n) => [n._bracketX, n._bracketY])
    await p.mouse.move(x, y)
    await opened()
    await row(two).hover()
    await p.mouse.move(24, 65)
    await hidden()
    assert.equal(await p.locator('[data-stack-focus]').count(), 0)
    await badge.click()
    await opened()
    // Drag away and return. A click generated by the browser must not lock.
    await key.down('Control')
    await press(row(one))
    const box = await row(one).boundingBox()
    await p.mouse.move(box.x + 15, box.y + 12)
    await p.mouse.move(box.x + box.width / 2, box.y + 16)
    await p.mouse.up()
    await key.up('Control')
    await p.waitForTimeout(250)
    assert.deepEqual(orders, expected)
    const next = await row(three).boundingBox()
    const lost = await row(one).elementHandle()
    await key.down('Control')
    await press(row(one))
    await seats[0].close()
    seats[0] = null
    await wait((el) => el.disabled, lost)
    await key.up('Control')
    await p.mouse.up()
    assert.equal(await lost.getAttribute('data-select'), null)
    assert.equal((await row(three).boundingBox()).y, next.y)
    await snapshot('lost')
    assert.deepEqual(orders, expected)
    await press(row(three))
    await wait((id) => document.querySelector('#helm-rose:not([hidden])')?.dataset.target === id, three, 2200)
    await key.press('Escape')
    await p.mouse.up()
    await p.waitForTimeout(760)
    assert.deepEqual(orders, expected)
    if (!(await panel.isVisible())) await badge.click()
    await key.down('w')
    await row(two).click()
    await key.up('w')
    await wait((id) => messages.self.action === 'orbit' && messages.self.target === id, two)
    await row(three).dblclick()
    await wait((id) => messages.self.target === id, three)
    await key.down('e')
    await row(four).click()
    await key.up('e')
    await wait((id) => messages.self.action === 'hold' && messages.self.target === id, four)
    await key.down('q')
    await row(two).click()
    await key.up('q')
    await wait((id) => messages.self.target === id, two)
    assert.deepEqual(orders, [
      ...expected,
      ['orbit', two],
      ['approach', three],
      ['hold', four],
      ['approach', two],
    ])
    await p.setViewportSize({ width: 1340, height: 784 })
    await hidden()
    return pass('height, handover, Ctrl, Meta, menu, escape, keyboard, loss, rose and helm')
  },
  { ...seed, prepare, touch, gpu: !flat },
)
