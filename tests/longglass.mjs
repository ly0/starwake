import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
const flag = (s) => process.argv.includes('--' + s)
const small = flag('small'),
  flat = flag('flat'),
  gate = flag('gate') || small || flag('near'),
  near = flag('near')
const film = process.env.SW_GLASS
const [x, y, orbit] = gate ? [-7.8, 10.4, 34] : [-7, 5, 0]
const label =
  (small ? 'phone' : flat ? 'flat' : 'pc') + (gate ? '-gate' : '-port') + (near ? '-near' : '')
const ids = ['u0000000000000780', 'u0000000000000781', 'u0000000000000782']
const states = (
  gate
    ? [
        [0, 0, near ? 2 : 100],
        [49, -87, 0],
        [0, -3, 1.6],
      ]
    : [
        [63, -77.66, 0],
        [0, 0, -100],
        [2, -3, -1.2],
      ]
).map(([a, b, z], k) => ({
  Orbit: orbit,
  X: x + a,
  Y: y + b,
  Z: z,
  Career: { chapter: 3, owned: 254, active: [3, 5, 7][k] },
}))
await game(
  async (pilot, errors, companion) => {
    const { p, wait, click, snapshot } = await pilot(...(small ? [390, 844] : [1920, 1080]), 0)
    p.setDefaultTimeout(5200)
    const root = p.locator('#quay')
    const view = () =>
      root.evaluate((el) => ({
        zoom: +el.dataset.zoom,
        tracking: el.dataset.tracking === 'true',
        fov: +el.dataset.fov,
        range: el.querySelector('[data-rd-text=distance]').textContent,
        origin: el.querySelector('.rd-pilot select').value,
        sight: el.querySelector('.rd-match select').value,
      }))
    const key = (k) => p.keyboard.press(k)
    const here = () =>
      p.evaluate(() => {
        const q = messages.scene.entities.find((e) => e.id === messages.self.id)
        return [q.x, q.y, q.z || 0, messages.self.action, messages.scene.sector.orbit || 0]
      })
    const shot = async (tag, hold = 1700) => {
      await p.mouse.move(1, 1)
      await p.waitForTimeout(film ? hold : 315)
      if (errors.length) throw Error(errors[0])
      const m = await view()
      console.log(tag, JSON.stringify(m))
      await snapshot('glass-' + label + '-' + tag)
      return m
    }
    for (let i = 1; i < 3; i++) await companion(i)
    await wait(() => messages.scene.entities.filter((e) => e.kind === 'player').length === 3)
    const start = await here()
    console.log(start)
    const distance = Math.hypot(start[0] - x, start[1] - y, start[2])
    assert(Math.abs(distance - (near ? 2 : 100)) < 0.05)
    const surface = await p.evaluate(() => {
      const list = messages.scene.entities
      const me = list.find(e => e.id === messages.self.id)
      const anchor = list.find(e => e.kind === 'gate' || e.kind === 'station')
      return testGap(me, anchor)
    })
    assert(Math.abs(surface - (distance - (gate ? 1.333 : 0))) < 0.015)
    const fly = async (mark) => {
      await p.waitForTimeout(950)
      await key('Alt+v')
      await root.waitFor({ state: 'visible' })
      await key('Home')
      await key('4')
      mark('两端同框')
      await shot('baseline')
      if (small) await root.locator('[data-mode=glass]').tap()
      else await key('5')
      await wait(() => document.querySelector('#quay').dataset.view === 'glass')
      mark('从舰心望向设施')
      const a = await shot('fit', 2600)
      assert.equal(a.origin, ids[0])
      assert(a.tracking && Number.isFinite(a.fov) && a.fov > 0)
      const shown = parseFloat(a.range) / (/ km$/.test(a.range) ? 1 : 1000)
      assert(Math.abs(shown - surface) < 0.03, a.range)
      if (!near && gate) assert.ok(a.zoom > 4)
      if (!gate) {
        // At 100 km the enlarged port fills the calibrated sensor at
        // nearly unity. Test both the focal setting and its actual FOV.
        assert(Math.abs(a.zoom - 1.003) < .002, JSON.stringify(a))
        assert(Math.abs(a.fov - 49.8862) < .01, JSON.stringify(a))
      }
      if (small) await root.locator('[data-rd=unity]').tap()
      else await key('b')
      const u = await shot('unity')
      assert.equal(u.zoom, 1)
      assert(!u.tracking)
      if (small) {
        const client = await p.context().newCDPSession(p)
        const pinch = (type, xs) =>
          client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: xs.map((x, i) => ({ id: i + 1, x: 195 + x, y: 355 })),
          })
        await pinch('touchStart', [-40, 40])
        for (const k of [50, 66, 91]) await pinch('touchMove', [-k, k])
        await pinch('touchEnd', [])
        await client.detach()
      } else {
        await p.mouse.move(945, 481)
        for (let i = 0; i < 10; i++) {
          await p.mouse.wheel(0, -(near ? 55 : 250))
          if (film) await p.waitForTimeout(60)
        }
      }
      const m = await shot('manual')
      assert(m.zoom > 1.5 && m.fov < u.fov && !m.tracking)
      await key('r')
      await wait(() => document.querySelector('#quay').dataset.tracking === 'true')
      assert.equal((await view()).zoom, a.zoom)
      if (!small) {
        await p.mouse.move(950, 511)
        await p.mouse.down()
        await p.mouse.move(1130, 449, { steps: 8 })
        await p.mouse.up()
        await shot('pan', 700)
        await key('r')
      }
      mark('同一艘船 · 换观测目标')
      await root.locator('.rd-match select').selectOption(ids[2])
      const c = await shot('ship', 2650)
      assert(c.sight === ids[2] && c.origin === ids[0] && c.tracking)
      await key('h')
      await shot('clean')
      await key('h')
      mark('交换观测起点')
      await root.locator('.rd-pilot select').selectOption(ids[2])
      const b = await shot('reverse', 2450)
      assert(b.origin === ids[2] && b.sight === ids[0] && b.range === c.range)
      await root.locator('.rd-match select').selectOption('')
      await shot('inshore')
      await root.locator('.rd-pilot select').selectOption(ids[1])
      mark('从另一端观看')
      await shot('opposite', 2600)
      await key('4')
      await shot('rangetwo')
      await key('Escape')
      await root.waitFor({ state: 'hidden' })
      await p.waitForTimeout(350)
      await snapshot('glass-' + label + '-outside')
      assert.deepEqual(await here(), start)
      console.log('PASS', label, 'optic origin, magnification, ship, exchange, no movement')
    }
    if (film) {
      await key('Shift')
      await record(p, resolve(film), fly)
    } else await fly(() => {})
  },
  { states, pilotIds: ids, touch: small, gpu: !flat, prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'sensor.mp4')
  encode(film, raw, true)
  chapters(
    film,
    raw,
    gate ? 'docs/glassgate.mp4' : 'docs/longglass.mp4',
    gate ? '星潮 · 门架观测' : '星潮 · 百公里舷窗',
  )
}
