import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const small = process.argv.includes('--small')
const ids = ['u0000000000003070', 'u0000000000003071']
const tag = 'pass-lens-' + (small ? 'touch' : 'bridge')
const waitMsg = () => document.querySelector('.local-pair')?.textContent.includes('航迹 · 现距')
await game(
  async (pilot, errors, companion) => {
    const a = await companion(1)
    const { p, wait, snapshot } = await pilot(small ? 390 : 1540, small ? 844 : 935, 0)
    const choose = async (q) => (small ? p.locator(q).first().tap() : p.locator(q).first().click())
    const hit = (key) => p.keyboard.press(key)
    const open = async () => {
      if (await p.locator('#overview.collapsed').count()) await choose('[data-act=collapseList]')
    }
    await open()
    await choose('#rows [data-select="' + ids[1] + '"]')
    await choose('.meet-link')
    const scene = () => {
      const p = messages.scene.entities.find((e) => e.id === 'u0000000000003071')
      return [p?.x, p?.y, p?.z]
    }
    const start = await p.evaluate(scene)
    assert(start[0] > 6)
    a.send('cruise', { origin: 1, value: 40, mode: 'along', x: -1, y: 0, z: 0 })
    await wait(() => document.querySelector('[data-pass=match]:enabled'))
    await choose('[data-path=matched]')
    await choose('[data-pass=trails]')
    await wait(waitMsg)
    if (small) assert(await p.locator('#overview.collapsed').count())
    await wait(() => plotTags.some((t) => t.t === '+6.0 s' && t.actual === t.row))
    await p.waitForTimeout(1420)
    await snapshot(tag + '-approach')
    await open()
    await choose('[data-path=current]')
    if (small) await choose('#overview [data-act=collapseList]')
    await wait(() => parseFloat(document.querySelector('[data-path=current] span:nth-child(3)').textContent) > 0)
    await wait(() => parseFloat(document.querySelector('[data-path=current] span:nth-child(3)').textContent) < 1.1)
    await snapshot(tag + '-near')
    await wait(() => +document.querySelector('[data-observed=radial]').textContent >= 460)
    await p.waitForTimeout(520)
    await snapshot(tag + '-past')
    const end = await p.evaluate(scene)
    assert(end[0] < 2.7)
    assert(Math.abs(start[2] - end[2]) < 0.02)
    const tags = await p.evaluate(() => plotTags)
    assert(tags.length > 5)
    assert(
      tags.every((t) => t.row === t.actual),
      JSON.stringify(tags.filter((t) => t.row !== t.actual).slice(0, 2)),
    )
    assert(tags.every((t) => t.x >= 0 && t.x <= t.w && t.y >= 0 && t.y <= t.h))
    console.log(tag, 'crossing from', start, 'to', end, 'compared', tags.length, 'chart/scene forecasts')
    await open()
    await choose('[data-pass=pair]')
    await wait(
      () =>
        document.querySelector('[data-pass=pair]').getAttribute('aria-pressed') === 'true' &&
        !document.querySelector('.local-pair')?.textContent.includes('航迹 · 现距'),
    )
    await hit('Shift+v')
    await wait(() => !document.querySelector('#world').dataset.wing)
    assert.equal(await p.locator('[data-pass=pair]').getAttribute('aria-pressed'), 'false')
    await hit('Shift+v')
    await wait(() => document.querySelector('#world').dataset.wing)
    await wait(() => document.querySelector('[data-pass=pair]').getAttribute('aria-pressed') === 'true')
    await hit('Escape')
    await wait(() => document.querySelector('#passing').hidden && !document.querySelector('#world').dataset.wing)
    // Open a native editor while the course key is down, then release.
    // Neither release nor the following click may execute a stale course.
    await p.keyboard.down('q')
    await hit('Alt+o')
    await wait(() => document.querySelector('#watch-editor[open]'))
    await p.keyboard.up('q')
    await hit('Escape')
    await wait(() => !document.querySelector('#watch-editor[open]'))
    await choose('#rows [data-select=g1]')
    await choose('.meet-link')
    await hit('Shift+v')
    await wait(() => document.querySelector('.local-pair')?.innerText.includes('鹭巡'))
    await p.waitForTimeout(550)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      tag,
      'trail camera, passing above another ship, same data in both displays, mode changes, guard view, modal isolation',
    )
    await a.close()
  },
  {
    states: [
      { X: 3, Y: 12, Z: 2 },
      { X: 8.5, Y: 12, Z: 2.45 },
    ],
    pilotIds: ids,
    gpu: true,
    touch: small,
    prepare: (p) =>
      p.addInitScript(() => {
        window.plotTags = []
        const draw = CanvasRenderingContext2D.prototype.fillText
        let pending
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...args) {
          const out = draw.apply(this, [text, x, y, ...args])
          if (pending && pending.canvas === this.canvas) {
            const row = document.querySelector('#passing [data-path][aria-pressed=true] span:last-child')
            if (row)
              window.plotTags.push({
                row: row.textContent,
                actual: text,
                t: pending.t,
                x,
                y,
                w: innerWidth,
                h: innerHeight,
              })
            pending = null
          }
          if (typeof text === 'string' && /^\+\d\.\d s$/.test(text)) pending = { canvas: this.canvas, t: text }
          return out
        }
      }),
  },
)
