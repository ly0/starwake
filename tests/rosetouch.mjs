import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const sent = []
const prepare = (p) =>
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const { op, target, value } = JSON.parse(payload)
      if (['approach', 'lock', 'hold', 'slip', 'orbit', 'dock'].includes(op)) sent.push([op, target, value])
    }),
  )
const gestures = !process.argv.includes('--tap')
await game(
  async (pilot, errors) => {
    const { p, snapshot, wait } = await pilot(390, 844)
    const tap = (q) => p.locator(q).first().tap({ timeout: 3400 })
    const dial = p.locator('#helm-rose')
    const state = (mode) =>
      p.locator('#helm-rose[data-mode=' + mode + ']').waitFor({ state: 'visible', timeout: 3200 })
    const hide = () => dial.waitFor({ state: 'hidden', timeout: 2200 })
    const rows = '#rows [data-select=port]'
    if (await p.locator('#overview.collapsed').count()) await tap('[data-act=collapseList]')
    await tap('#tabs [data-filter=base]')
    await tap(rows)
    await snapshot('expanded')
    await tap('#rose-open')
    await state('click')
    const within = async () => {
      const issue = await dial.evaluate((d) => {
        const bad = []
        const box = (n) => n.getBoundingClientRect()
        const keys = [...d.querySelectorAll('.cr-slot,.cr-center,.cr-set button,.cr-set input,.cr-info')]
        for (const item of keys) {
          const { top, left, bottom, right, width, height } = box(item)
          if (!width || !height) continue
          const el = document.elementFromPoint(left + width / 2, top + height / 2)
          if (
            top < 0 ||
            bottom > innerHeight ||
            left < 0 ||
            right > innerWidth ||
            !item.contains(el) ||
            (item.tagName === 'BUTTON' && item.scrollWidth > item.clientWidth + 2)
          )
            bad.push([
              item.className,
              item.textContent,
              top,
              bottom,
              left,
              right,
              item.clientWidth,
              item.scrollWidth,
            ])
        }
        return bad
      })
      assert.deepEqual(issue, [])
    }
    await within()
    await tap('#helm-rose [data-op=hold]')
    await within()
    await tap('#helm-rose [data-delta="1"]')
    const km = Number(await dial.getAttribute('data-km'))
    await snapshot('pinned')
    await tap('.cr-confirm')
    await hide()
    await wait((n) => messages.self.action === 'hold' && messages.self.orbitKm === n, km)
    assert.deepEqual(sent, [['hold', 'port', km]])
    if (gestures) {
      const client = await p.context().newCDPSession(p)
      const touch = (type, x, y) =>
        client.send('Input.dispatchTouchEvent', {
          type: 'touch' + type,
          touchPoints: x == null ? [] : [{ x, y, id: 1, radiusX: 3, radiusY: 3, force: 0.6 }],
        })
      const port = p.locator(rows)
      await port.scrollIntoViewIfNeeded()
      let x, y
      const start = async (gesture = true) => {
        const pos = await port.boundingBox()
        x = Math.round(pos.x + 0.5 * pos.width)
        y = Math.round(pos.y + pos.height / 2)
        await touch('Start', x, y)
        if (gesture) {
          await state('hold')
          assert.equal(await dial.getAttribute('data-target'), 'port')
        }
      }
      await start()
      await touch('End')
      await state('click')
      await tap('.cr-center')
      await hide()
      await start()
      await touch('Move', x + 59, y + 59)
      assert.equal(await dial.getAttribute('data-active'), 'orbit')
      await snapshot('drag')
      await touch('End')
      await hide()
      await wait(() => messages.self.action === 'orbit' && messages.self.orbitKm === 5)
      assert.deepEqual(sent, [
        ['hold', 'port', km],
        ['orbit', 'port', 5],
      ])
      await start()
      await touch('Move', x, y - 90)
      await touch('Cancel')
      await hide()
      await start(false)
      await touch('Move', x, y - 56)
      await p.waitForTimeout(450)
      await touch('End')
      await hide()
      assert.equal(sent.length, 2)
      console.log('PASS native tap, single-contact hold, drag, pointer cancellation and early scroll')
    }
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [844, 390],
      [920, 415],
      [1024, 768],
      [1280, 720],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(185)
      if (await p.locator('#overview.collapsed').count()) await tap('[data-act=collapseList]')
      await tap('#rose-open')
      await state('click')
      await tap('#helm-rose [data-op=orbit]')
      await within()
      await snapshot('width-' + width)
      await tap('.cr-center')
      await hide()
      assert.deepEqual(errors, [])
      console.log('PASS range controls', width, height)
    }
  },
  { touch: true, gpu: process.argv.includes('--gpu'), prepare },
)
