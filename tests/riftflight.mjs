import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const flat = process.argv.includes('--flat')
const near = process.argv.includes('--near')
const small = process.argv.includes('--touch')
const saver = process.argv.includes('--saver')
const quiet = process.argv.includes('--reduced')
const serial = process.argv.includes('--serial')
const tag =
  'rift-' +
  (serial
    ? 'serial'
    : small
      ? 'phone'
      : flat
        ? 'chart'
        : quiet
          ? 'quiet'
          : saver
            ? 'economy'
            : near
              ? 'near'
              : 'wide')
// In this unvisited sector the first two echoes advance the local serial.
const x = 18 + Math.sin(3.55) * 3,
  y = -30 + Math.cos(3.55) * 3
const state = near ? { X: x + 0.008, Y: y + 0.012, Z: 0.016 } : { X: x + 6.05, Y: y - 8.12, Z: 2.31 }
const prepare = async (p) => {
  // Simulate an ordinary WebGL 2 device without the optional extension.
  // Exercise native synchronous material linking in the same flight.
  if (serial)
    await p.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype
      const query = proto.getExtension
      window.serialRequests = 0
      proto.getExtension = function (name) {
        if (name === 'KHR_parallel_shader_compile') {
          window.serialRequests++
          return null
        }
        return query.call(this, name)
      }
    })
  if (quiet) await p.emulateMedia({ reducedMotion: 'reduce' })
  if (saver)
    await p.addInitScript(() => {
      localStorage.swSaver = 'true'
    })
}
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, action, open, tab } = await pilot(small ? 390 : 1650, small ? 844 : 975, 0)
    const key = (k) => p.keyboard.press(k)
    const pause = (ms) => p.waitForTimeout(ms)
    const shot = async (name, ms = 0) => {
      if (ms) await pause(ms)
      await snapshot(tag + '-' + name)
      console.log(
        tag,
        name,
        ...(await p.evaluate(() => {
          const s = messages.scene,
            a = s.entities.find((e) => e.kind === 'breach'),
            b = s.entities.find((e) => e.id === messages.self.id)
          return [
            s.frame,
            messages.self.action,
            messages.self.speed,
            s.rift?.wave,
            s.rift?.next,
            a?.id,
            a?.x,
            a?.y,
            b.x,
            b.y,
            b.z,
            document.querySelector('#world')?.dataset.rift,
          ]
        })),
      )
    }
    const spin = async (dx, dy = 0) => {
      const [w, h] = await p.evaluate(() => [innerWidth, innerHeight])
      await p.mouse.move(w * 0.5, h * 0.48)
      await p.mouse.down()
      await p.mouse.move(w * 0.5 + dx, h * 0.48 + dy, { steps: 26 })
      await p.mouse.up()
      await p.mouse.move(w * 0.82, h * 0.891)
    }
    try {
      await pause(680)
      await key('F6')
      await wait(() => messages.scene.entities.some((e) => e.kind === 'breach'))
      if (!flat) await wait(() => document.querySelector('#world')?.dataset.rift === 'signal-0')
      await shot('signal', 1240)
      await open('scan')
      await tab('rift')
      const field = p.locator('.pulse-study')
      await field.waitFor({ state: 'visible' })
      for (const [i, radius] of [
        [2, '5.9'],
        [1, '5.3'],
        [0, '4.7'],
      ]) {
        await p.locator('.difficulty button').nth(i).click()
        await wait((radius) => document.querySelector('.pulse-study em')?.textContent.includes(radius), radius)
        assert(await field.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
      }
      assert.match(await field.innerText(), /差 66 m/)
      assert.match(await field.innerText(), /余 3,090 m/)
      await shot('detail', 470)
      await action('launch')
      await p.mouse.move(small ? 150 : 1233, 610)
      await wait(() => messages.scene.rift || messages.self.action === 'breach')
      if (!near) {
        await shot('transit', 2780)
        await shot('pass', 2470)
      }
      await wait(() => messages.scene.rift, null, 30000)
      await shot('start', 730)
      await wait(() => messages.scene.rift?.wave === 1)
      if (!flat) await wait(() => document.querySelector('#world')?.dataset.rift === 'wave-1')
      assert.equal(await p.locator('.echo-vessel').count(), 2)
      await shot('first', 560)
      if (!flat && !small) {
        await key('h')
        await shot('eye', 950)
        await spin(267, -120)
        await shot('west', 905)
        await spin(282, 221)
        await shot('east', 905)
        await spin(235, -98)
        await shot('rim', 930)
        await p.mouse.move(860, 451)
        await p.mouse.wheel(0, 1940)
        await shot('sector', 1200)
        await key('h')
      }
      await shot('late', 470)
      assert.deepEqual(errors, [])
      assert.equal(
        await p.evaluate(
          () => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('/tidewatch.bin')).length,
        ),
        flat ? 0 : 1,
      )
      if (serial) assert((await p.evaluate(() => window.serialRequests)) > 0)
      console.log('PASS', tag, 'rift selection, 3 calibrated levels and changing signals')
    } catch (e) {
      console.log('errors', errors.slice(0, 4))
      await shot('failed')
      throw e
    }
  },
  { states: [state], gpu: !flat, touch: small, prepare },
)
