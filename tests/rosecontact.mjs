// A departing ship must never redirect an outstanding order to the next
// row. Keep actual sockets live while testing focus changes and input.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const ids = ['u0000010010010001', 'u0000010010010002', 'u0000010010010003']
const states = [
  { X: 8, Y: 3 },
  { X: 1, Y: -3 },
  { X: 1, Y: 2 },
]
const sent = []
const prepare = (p) =>
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const { op, target } = JSON.parse(payload)
      if (['approach', 'hold', 'orbit', 'lock', 'slip', 'dock', 'stop', 'cruise', 'move'].includes(op))
        sent.push([op, target])
    }),
  )
await game(
  async (pilot, errors, companion) => {
    const { p, click, wait, snapshot } = await pilot(1512, 945, 0)
    const dial = p.locator('#helm-rose')
    const fixed = (on) => wait((on) => !!document.querySelector('#overview.fixed-order') === on, on, 3300)
    const show = (id) =>
      wait(
        (id) => {
          const d = document.querySelector('#helm-rose')
          return !d.hidden && d.dataset.target === id
        },
        id,
        3000,
      )
    const hide = () => dial.waitFor({ state: 'hidden', timeout: 3000 })
    const row = (i) => '#rows [data-select="' + ids[i] + '"]'
    const hold = async (q) => {
      const node = p.locator(q)
      await node.waitFor({ state: 'visible' })
      const box = await node.boundingBox()
      const x = Math.round(box.x + box.width * 0.5),
        y = Math.round(box.y + box.height * 0.5)
      await p.mouse.move(x, y)
      await p.mouse.down()
      return (dx, dy) => p.mouse.move(x + dx, y + dy)
    }
    const peer = await companion(1)
    await click('[data-filter=other]')
    const move = await hold(row(1))
    await show(ids[1])
    await fixed(true)
    await move(-58, 58)
    assert.equal(await dial.getAttribute('data-active'), 'hold')
    const next = await companion(2)
    await wait((sel) => !!document.querySelector(sel), row(2))
    assert.equal(await dial.getAttribute('data-target'), ids[1])
    await snapshot('joining')
    peer.close()
    await hide()
    await p.mouse.up()
    await fixed(false)
    await p.waitForTimeout(340)
    assert.deepEqual(sent, [])
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    assert.equal(await p.locator(row(1)).count(), 0)
    const away = await hold(row(2))
    await show(ids[2])
    await away(62, 62)
    await p.setViewportSize({ width: 1550, height: 968 })
    await hide()
    await p.mouse.up()
    await fixed(false)
    await p.waitForTimeout(240)
    assert.deepEqual(sent, [])
    console.log('PASS live order retains ship through arrival, cancels on target loss or resize')
    await click('[data-filter=all]')
    await click('#rows [data-select=port]')
    const marker = '#markers [data-entity=port]'
    await p.waitForTimeout(560)
    await hold(marker)
    await show('port')
    await p.keyboard.press('Escape')
    await p.mouse.up()
    await hide()
    await hold('#subject b')
    await show('port')
    await p.keyboard.press('Escape')
    await p.mouse.up()
    await hide()
    await click('#say input')
    await p.keyboard.press('Backquote')
    await hide()
    assert.equal(await p.inputValue('#say input'), String.fromCharCode(96))
    await p.fill('#say input', '')
    await p.keyboard.press('Escape')
    await click('#rows [data-select=port]')
    await p.keyboard.down('q')
    await hold(row(2))
    await p.keyboard.up('q')
    await p.waitForTimeout(560)
    await hide()
    await p.mouse.up()
    await fixed(false)
    await wait((id) => messages.self.action === 'approach' && messages.self.target === id, ids[2])
    assert.deepEqual(sent, [['approach', ids[2]]])
    next.close()
    assert.deepEqual(errors, [])
    console.log('PASS world marker, subject, chat input and modified gesture precedence')
  },
  { states, pilotIds: ids, prepare, gpu: !process.argv.includes('--flat') },
)
