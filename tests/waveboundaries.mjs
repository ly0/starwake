// Test small-scale and unlisted waypoints with real folds. Leave old
// servers on the original stationary-only receiver workflow.
import { game } from './harness.mjs'
import { gateKey, stars } from '../web/galaxy.js'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'

const legacy = process.argv.includes('--legacy')
const serverBinary = legacy
  ? resolve(process.argv[process.argv.indexOf('--legacy') + 1])
  : undefined

await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1460, 820)
    p.on('pageerror', (e) => console.log(e.stack.slice(0, 200)))
    const key = (k) => p.keyboard.press(k)
    const observed = async () => await p.evaluate(() => messages.echoes)
    const read = async (i) => {
      await wait(
        (j) =>
          messages.echoes?.ride?.to === j &&
          !messages.echoes?.problem &&
          document.querySelector('#longwave')?.dataset.measures > 0,
        i,
        6000,
      )
      return observed()
    }
    const shot = async (name) => {
      await p.mouse.move(0, 1)
      await p.waitForTimeout(240)
      await snapshot('riding-' + name)
      assert.deepEqual(errors, [])
    }
    const land = async (i) => {
      await wait(
        (j) =>
          (messages.scene.sector.orbit || 0) === j &&
          messages.self.action === 'idle' &&
          document.querySelector('#longwave').dataset.flight === 'landed',
        i,
        24000,
      )
      await shot(i === 0 ? 'home' : i === 18 ? 'moon' : 'mark')
      await key('Escape')
    }
    await click('#tabs [data-filter=system]')
    await click('[data-directory="1"]')
    await click('#rows [data-address="18"]')
    await click('#commands [data-flyto=warp]')
    await wait(() => messages.self.action === 'cross')
    await key('Shift+d')
    if (legacy) {
      await shot('fallback')
      assert.equal(await p.locator('#longwave[open]').count(), 0)
      assert.equal(await p.locator('#passage [data-act=longwave]').count(), 0)
      assert.ok(!(await observed()))
      await wait(() => messages.scene.sector.orbit === 18)
      await key('Shift+d')
      await wait(() => messages.echoes?.way === 18)
      assert.ok(!(await observed()).problem)
      assert.equal(await p.locator('#longwave [data-type="3"]').count(), 0)
      console.log('PASS legacy fold controls and local measurement after crossing')
      return
    }
    const lunar = await read(18)
    assert.ok(lunar.rangeKm > 70000 && lunar.rangeKm < 80000)
    const inside = stars[0].ways.flatMap((w, i) =>
      Math.hypot(w[0] - lunar.eye[0], w[1] - lunar.eye[1], w[6] - lunar.eye[2]) <= lunar.rangeKm
        ? [i]
        : [],
    )
    assert.deepEqual(lunar.beacons, inside)
    assert.ok(!inside.some((i) => stars[0].gates.includes(i)))
    console.log('lunar', lunar.rangeKm, inside)
    await shot('short')
    await land(18)
    await click('#tabs [data-filter=all]')
    await p.locator(`#rows [data-hop="${gateKey(0, 224)}"]`).click({ button: 'right' })
    await click('#context [data-flyto=warp]')
    await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.41)
    await key('Shift+b')
    await wait(() => messages.brief.career.markers?.length === 1)
    const i = await p.evaluate(() => messages.brief.career.markers[0].orbit)
    assert.ok(i >= 2 ** 25)
    await key('Shift+d')
    const go = await read(35)
    assert.equal(go.way, 18)
    const sel = p.locator('#longwave [data-fix]')
    await sel.selectOption('18')
    await click('#longwave [data-width="40"]')
    await wait(() => messages.echoes?.angle === 40 && messages.echoes?.aim === 18)
    const aft = await observed()
    assert.equal(aft.ride.to, 35)
    assert.ok(!aft.beacons.includes(35))
    await shot('astern')
    await land(35)
    await key('Shift+b')
    await p.locator('.pin-lens canvas').waitFor()
    await click('[data-do=moveMark]')
    await wait(() => messages.self.action === 'cross')
    await key('Shift+d')
    const back = await read(i)
    assert.equal(back.way, 35)
    assert.ok(!back.beacons.includes(i))
    assert.match(await p.locator('#longwave .ls-route').innerText(), /私人航标/)
    await shot('private')
    await land(i)
    assert.deepEqual(await p.evaluate(() => messages.scene.entities.map((e) => e.kind)), ['player'])
    await key('5')
    await wait(() => messages.self.action === 'cross')
    await key('Shift+d')
    const home = await read(0)
    assert.equal(home.way, i)
    assert.ok(!home.beacons.includes(i))
    await shot('return')
    // Use the existing command for a homeward leg, which may dock
    // automatically. No historical reading is treated as a contact.
    await wait(() => !messages.scene.sector.orbit && messages.self.action !== 'cross', null, 26000)
    await p.waitForTimeout(350)
    if (await p.evaluate(() => messages.self.docked))
      assert.equal(await p.locator('#longwave[open]').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      'PASS close-scale lunar receiver, aft direction, moving to and from private marks, no private signal',
    )
  },
  { serverBinary },
)
