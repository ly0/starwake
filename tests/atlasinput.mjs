import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { KM_UNIT } from '../web/astrometry.js'
import { stars } from '../web/galaxy.js'
import { observer, waypoint } from '../web/orbitalframe.js'
const reduced = process.argv.includes('--instant')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1620, 986, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' })
    const scope = (name) => click('[data-nav=scope][data-id="' + name + '"]')
    const depth = async (stage, way = 34, id = 0) => {
      await wait(
        ([stage, way, id]) => {
          const d = document.querySelector('.route-sky')?.dataset
          return (
            d?.atlasId === String(id) &&
            d.atlasWay === String(way) &&
            d.atlasPhase === stage &&
            d.atlasSpan
          )
        },
        [stage, way, id],
        5900,
      )
      const actual = await p.locator('.route-sky').evaluate((s) => ({ ...s.dataset }))
      assert.ok(Number(actual.atlasSpan) > 0)
      console.log('depth', stage, id, way, Math.round(+actual.atlasSpan))
    }
    const canvas = p.locator('.route-sky > canvas')
    const lens = () => p.locator('#planner').evaluate((n) => n._routeState()?.atlas)
    const control = (op) => click('.atlas-navigation [data-solar="' + op + '"]')
    const key = (k) => canvas.press(k)
    const point = async (i) => {
      const v = await lens()
      assert(v)
      const q = observer(v.angle, v.tilt).project(waypoint(stars[v.id].ways[i]))
      const r = await canvas.boundingBox()
      return [
        r.x + r.width / 2 + (q[0] / KM_UNIT - v.x) * v.k,
        r.y + r.height / 2 + (q[1] / KM_UNIT - v.y) * v.k,
      ]
    }
    await p.keyboard.press('m')
    await click('.route-sky [data-nav=here]')
    await p.waitForTimeout(670)
    const b = await canvas.boundingBox(),
      X = b.x + b.width * 0.5,
      Y = b.y + b.height * 0.5
    await p.mouse.move(X, Y)
    for (let j = 0; j < 5; j++) {
      await p.mouse.wheel(0, -300)
      await p.waitForTimeout(92)
      if (await p.locator('.atlas-depth').count()) break
    }
    await depth('disc')
    await snapshot('wheel-sky')
    const [x, y] = await point(34)
    await p.mouse.move(x, y)
    await wait(() => document.querySelector('.sky-tip:not([hidden])')?.innerText.includes('信风门'))
    await p.mouse.click(x, y)
    await wait(() => document.querySelector('.atlas-choices:not([hidden])'))
    const count = await p.locator('.atlas-choices [data-solar-choose]').count()
    assert(count > 1 && count < stars[0].ways.length)
    await snapshot('wheel-contacts')
    await control('close')
    await p.mouse.move(x, y)
    await p.mouse.wheel(0, -400)
    await depth('family')
    await key('Enter')
    await depth('local')
    const current = await lens()
    await p.mouse.move(X, Y)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(X + 117, Y - 103, { steps: 14 })
    await p.mouse.up({ button: 'right' })
    const after = await lens()
    assert(Math.abs(after.angle - current.angle) > 0.5)
    assert(Math.abs(after.tilt - current.tilt) > 0.5)
    await snapshot('wheel-orbit')
    await key('Enter')
    await depth('site')
    await key('Enter')
    await depth('model')
    await key('Backspace')
    await depth('site')
    await key('Home')
    await depth('disc')
    await control('list')
    await click('[data-solar-choose="35"]')
    await depth('disc', 35)
    await key('Enter')
    await depth('site', 35)
    await key('Enter')
    await depth('model', 35)
    await snapshot('wheel-deep')
    await key('ArrowLeft')
    await depth('model', 34)
    await key('Backspace')
    await depth('site', 34)
    await key('Home')
    await depth('disc')
    await p.mouse.move(X, Y)
    await p.mouse.wheel(0, 410)
    await wait(() => !document.querySelector('.atlas-depth'))
    await p.waitForTimeout(reduced ? 50 : 760)
    await key('Enter')
    await depth('disc')
    await scope('diagram')
    await wait(
      () =>
        !document.querySelector('.atlas-depth') &&
        document.querySelector('.atlas-navigation').hidden,
    )
    await scope('detail')
    await depth('disc')
    await scope('galaxy')
    await wait(
      () =>
        !document.querySelector('.atlas-depth') &&
        document.querySelector('.atlas-navigation').hidden,
    )
    await p.waitForTimeout(600)
    await snapshot('wheel-galaxy')
    assert.equal(await p.evaluate(() => messages.self.docked), true)
    assert.deepEqual(errors, [])
    console.log('PASS wheel, hit tests, overlap chooser, keyboard, pivot and plane return')
  },
  { states: [{ Docked: true }], gpu: !reduced },
)
