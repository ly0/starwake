// Fly to both ends of the same orbital chord. The only source of positions
// in the browser is the decoded network scene. A second client stays behind.
import { coastFrame } from './coastframe.mjs'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateKey } from '../web/galaxy.js'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const film = process.env.SW_OUTER
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const name = small ? 'phone' : flat ? 'projection' : 'scope'
await game(
  async (pilot, errors, companion) => {
    const { p, click, wait, close, snapshot } = await pilot(
      ...(small ? [390, 844] : [1920, 1080]),
      0,
    )
    p.setDefaultTimeout(5500)
    const observer = await companion(1, 's3')
    const key = (k) => p.keyboard.press(k)
    const shot = async (label, hold = 1250) => {
      if (errors.length) throw Error(errors[0])
      await p.mouse.move(3, 45)
      await p.waitForTimeout(film ? hold : 260)
      await snapshot('outer-' + name + '-' + label)
    }
    const gate = gateKey(0, 16)
    const list = async () => {
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    }
    const local = async (id) => {
      await list()
      await click('#tabs [data-filter=all]')
      const row = p.locator('#rows [data-select="' + id + '"]')
      await row.waitFor({ state: 'visible', timeout: 4500 })
      await row.click()
    }
    const current = () =>
      p.evaluate(() => {
        const e = messages.scene.entities,
          a = e.find((q) => q.id === messages.self.id),
          b = e.find((q) => q.kind === 'station' || q.kind === 'gate')
        return {
          id: a.id,
          at: messages.scene.sector.orbit || 0,
          z: a.z || 0,
          action: messages.self.action,
          frame: messages.scene.frame,
          speed: messages.self.speed,
          distance: window.testGap(a, b),
          gate: b.kind === 'gate',
          x: a.x,
          y: a.y,
        }
      })
    const course = () => p.evaluate(() => [messages.scene, messages.brief.stats.drive]).then(args => coastFrame(...args))
    const go = async (to, lane, km) => {
      await list()
      await click('#tabs [data-filter=system]')
      await click('#directory-tabs [data-directory="' + (to ? 0 : 1) + '"]')
      await click('#rows [data-address="' + (to ? 16 : 0) + '"]')
      await click('#subject [data-flyto=landing]')
      const door = p.locator('#approach-plan')
      await door.waitFor({ state: 'visible', timeout: 4500 })
      assert.equal(await door.locator('input').getAttribute('max'), '100')
      await click('#approach-plan [data-fp-side="' + lane + '"]')
      if (await door.locator('[data-km="' + km + '"]').isVisible())
        await door.locator('[data-km="' + km + '"]').click()
      else await door.locator('input').press('End')
      await wait((k) => document.querySelector('.fp-lane')?.dataset.range === String(k), km)
      assert.equal(await door.locator('output').innerText(), km + ' km')
      await shot('plan' + to, 2400)
      await click('#approach-plan [data-begin]')
      await wait(
        ([lane, km]) =>
          messages.self.action === 'cross' &&
          (messages.self.lane || 0) === lane &&
          messages.self.orbitKm === km,
        [lane, km],
      )
      const coast = await course()
      await wait(() => messages.self.phase > 0.48)
      await shot('cross' + to, 130)
      await wait(
        (way) => messages.self.action === 'idle' && (messages.scene.sector.orbit || 0) === way,
        to,
        30000,
      )
      const q = await current()
      console.log('arrived', q)
      const glide = coast(q.frame)
      assert.equal(q.speed, glide.speed)
      assert.ok(Math.abs(q.distance + glide.km - km) < .012)
      assert.ok(Math.abs(q.z - (lane === 2 ? km + (q.gate ? 1.333 : 0) - glide.km : 0)) < .0051)
      assert.equal(q.gate, !!to)
      assert.equal(q.at || 0, to)
      await shot('site' + to)
      // A bookmark records the actual ship position at the time of
      // saving. Let the idle hull coast to rest before setting one.
      await wait(() => messages.self.speed === 0, null, coast().stopMs + 3000)
      const stop = await current()
      assert.ok(Math.abs(stop.distance + coast().km - km) < .012)
      assert.ok(stop.distance < q.distance)
      return stop
    }
    const measure = async (km, at) => {
      await key('Alt+v')
      await wait(() => !document.getElementById('quay').hidden)
      await key('Home')
      await key('4')
      await wait(() => document.querySelector('#quay [data-mode=range]').ariaPressed === 'true')
      const read = await p.locator('#quay [data-rd-text=distance]').innerText()
      console.log('measured', read)
      assert.ok(Math.abs(parseFloat(read) - km) < 0.025)
      assert.equal(
        await p.locator('#quay [data-rd-text=leg]').innerText(),
        at === 'gate' ? '9.50 AU' : '11.55 AU',
      )
      await shot(at + '-' + km, 1980)
      await key('Escape')
    }
    const fly = async (mark) => {
      await p.waitForTimeout(850)
      mark('岚港 · 选择高轨门')
      await shot('local')
      const q = await go(34, 2, 100)
      mark('信风门正上方 · 100 km')
      assert.ok(!observer.scene.entities.some((e) => e.id === q.id))
      await measure(q.distance, 'gate')
      await local(gate)
      await key('Alt+z')
      await wait(() => !!document.querySelector('#inclination [data-lift=close]'))
      await shot('above')
      await click('#inclination [data-lift=close]')
      await key('Shift+b')
      const title = '门顶百公里'
      await p.fill('#markName', title)
      await p.locator('#markName').press('Enter')
      await wait(() => messages.brief.career.markers?.length === 1)
      const pin = await p.evaluate(() => messages.brief.career.markers[0])
      assert.equal(pin.orbit, 34)
      assert.ok(Math.hypot(pin.x-q.x, pin.y-q.y, pin.z-q.z) < .001)
      mark('保留三维航标')
      await shot('saved')
      await close()
      await local(gate)
      assert.ok(await p.locator('#commands [data-act=slip]').isDisabled())
      await key('s')
      await wait(() => document.querySelector('#toasts').textContent.includes('150 km'))
      assert.equal((await current()).action, 'idle')
      mark('百公里内改用常规推进')
      await key('q')
      await wait(() => messages.self.action === 'approach' && messages.self.speed > 650)
      await shot('approach', 120)
      const closing = await current()
      assert.ok(closing.distance < 100 && closing.distance > 88, JSON.stringify(closing))
      await key('Space')
      await wait(() => messages.self.action === 'idle' && messages.self.speed === 0)
      assert.ok((await current()).distance > 80)
      mark('回到岚港 · 水平 100 km')
      const port = await go(0, 0, 100)
      await wait(() => messages.scene.entities.filter((q) => q.kind === 'player').length === 2)
      const watch = observer.scene.entities.find((e) => e.id === port.id)
      assert.ok(watch && Math.hypot(watch.x - port.x, watch.y - port.y) < 0.02)
      await measure(port.distance, 'port')
      if (!flat) await key('t')
      await wait(() => +document.querySelector('#effects').dataset.reach > 48)
      const reach = await p.locator('#effects').getAttribute('data-reach')
      assert(+reach >= Math.max(Math.abs(port.x), Math.abs(port.y)))
      await shot('tactical')
      assert.equal(await p.locator('#markers .remote-grid.selected').count(), 1)
      if (small) {
        assert.equal(await p.locator('#overview.collapsed').count(), 1)
        const client = await p.context().newCDPSession(p)
        const pinch = (type, xs) =>
          client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: xs.map((x, i) => ({ id: i + 1, x: 195 + x, y: 355 })),
          })
        await pinch('touchStart', [-92, 92])
        for (const k of [76, 62, 46]) await pinch('touchMove', [-k, k])
        await pinch('touchEnd', [])
        await client.detach()
      } else {
        await p.mouse.move(642, 403)
        await p.mouse.wheel(0, 180)
      }
      await wait((k) => +document.querySelector('#effects').dataset.reach > +k, reach)
      await shot('wide', 920)
      const wide = await current()
      assert.deepEqual(wide, {...port, frame: wide.frame})
      if (!flat) await key('t')
      if (small) {
        assert.equal(await p.locator('#overview.collapsed').count(), 0)
        // A new explicit tray choice overrides the automatic restoration.
        await key('t')
        await p.locator('[data-act=collapseChat]').first().tap()
        await key('t')
        assert.equal(await p.locator('#overview.collapsed').count(), 1)
        await p.locator('[data-act=collapseChat]').first().tap()
        await key('t')
        await p.touchscreen.tap(130, 319)
        await wait(() => messages.self.action === 'move')
        await key('Space')
        await wait(() => messages.self.action === 'idle')
      }
      if (!small) {
        mark('沿个人航标返回门顶')
        await key('Shift+b')
        await shot('return-pin', 1520)
        await click('[data-do=moveMark]')
        await wait(
          z => messages.self.action === 'cross' && messages.self.fix?.z === z,
          pin.z,
          30000,
        )
        const saved = await course()
        await wait(
          () => messages.self.action === 'idle' && messages.scene.sector.orbit === 34,
          null,
          20000,
        )
        const again = await current()
        const glide = saved(again.frame)
        assert.equal(again.id,q.id)
        assert.equal(again.speed,glide.speed)
        assert.equal(again.gate,true)
        // A free bookmark doesn't aim the bow at the gate's centre.
        assert.ok(Math.abs(Math.hypot(again.x-pin.x,again.y-pin.y,again.z-pin.z)-glide.km) < .012)
        await shot('return')
        if (!flat) {
          await local(gate)
          await key('Shift+v')
          mark('曙光 VI · 高轨星门')
          await shot('world', 2280)
          await key('Shift+v')
        }
      }
      console.log('PASS', name, '100 km, short slip blocked, normal thrust, observer and 3D bookmark')
    }
    if (film) await record(p, resolve(film), fly)
    else await fly(() => {})
  },
  {
    pilotIds: ['u0000000000000770', 'u0000000000000771'],
    states: [{}, { X: 1.85, Y: -0.73 }],
    touch: small,
    gpu: !flat,
    prepare: film ? prepare : undefined,
  },
)
if (film) {
  const raw = resolve(film, 'cross.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/outerrange.mp4', '星潮 · 门顶百公里')
}
