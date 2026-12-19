import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const tall = process.argv.includes('--small')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, action, close } = await pilot(tall ? 390 : 1680, tall ? 844 : 980, 0)
    const key = (k) => p.keyboard.press(k)
    const pause = (ms) => p.waitForTimeout(ms)
    const active = () => wait(() => document.querySelector('#world').dataset.grains === messages.self.id)
    const quiet = () => wait(() => !document.querySelector('#world').hasAttribute('data-grains'))
    const settings = async () => {
      if (tall) {
        await click('#pilot')
        await click('#content [data-go=settings]')
      } else await click('[data-page=settings]')
    }
    const flip = async (op) => {
      await settings()
      await action(op)
      await close()
    }
    const shot = async (name) => {
      await p.mouse.move(tall ? 347 : 1314, tall ? 629 : 760)
      await snapshot('dust-' + (tall ? 'small-' : '') + name)
      console.log(
        name,
        await p.evaluate(() => [
          messages.self.speed,
          messages.self.helm?.motion,
          document.querySelector('#world').dataset.grains === messages.self.id,
        ]),
      )
    }
    const ahead = async () => {
      await key('Alt+a')
      await click('[data-thrust="100"]')
      await key('Alt+a')
    }
    await wait(() => messages.self.speed === 0)
    await quiet()
    await ahead()
    await wait(() => messages.self.speed > 1050)
    await active()
    await shot('departure')
    if (!tall) {
      await p.mouse.move(742, 479)
      await p.mouse.down()
      await p.mouse.move(1014, 444, { steps: 29 })
      await p.mouse.up()
    }
    await key('h')
    await wait(() => messages.self.speed > 1450)
    await active()
    await shot('beam')
    await key('h')
    await key('Alt+a')
    await click('[data-aim="reverse"]')
    await key('Alt+a')
    await wait(() => messages.self.helm.motion[0] < -600000)
    await active()
    await shot('reverse')
    await key('3')
    await wait(() => messages.self.speed > 2100)
    await key('Space')
    await wait(
      () => messages.self.action === 'idle' && messages.self.speed > 450 && !messages.self.helm?.percent,
    )
    await active()
    await shot('coast')
    assert.ok(await p.evaluate(() => messages.self.speed > 100))
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await quiet()
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await ahead()
    await active()
    await key('t')
    await wait(() => document.body.classList.contains('tactical'))
    await quiet()
    await key('t')
    await active()
    await flip('saver')
    await quiet()
    await flip('saver')
    await active()
    await flip('flightDust')
    await quiet()
    assert.equal(await p.evaluate(() => localStorage.swFlightDust), 'false')
    await p.reload()
    await wait(() => messages.self && messages.brief && document.querySelector('#dossier button'))
    if (await p.evaluate(() => !messages.self.helm?.percent)) await ahead()
    await wait(() => messages.self.speed > 500)
    await pause(670)
    assert.equal(await p.locator('#world').getAttribute('data-grains'), null)
    await settings()
    assert.equal((await p.locator('#content [data-do=flightDust]').innerText()).trim(), '关闭')
    await action('flightDust')
    assert.equal(await p.evaluate(() => localStorage.swFlightDust), 'true')
    await close()
    await active()
    await key('Space')
    await wait(() => messages.self.speed < 10, null, 22000)
    await quiet()
    await shot('still')
    if (!tall) {
      const observer = await pilot(1440, 820, 1)
      await observer.click('#rows [data-select="t1"]')
      await observer.p.keyboard.press('v')
      await observer.wait(() => document.querySelector('#world').dataset.grains === 't1')
      assert.equal(await observer.p.evaluate(() => messages.self.speed), 0)
      await observer.snapshot('dust-merchant')
      await observer.p.keyboard.press('v')
      await observer.wait(() => !document.querySelector('#world').hasAttribute('data-grains'))
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS parallax in 3D, acceleration and coast, camera modes, reduced motion, setting persistence and rest',
      tall ? 'phone' : 'desktop + merchant',
    )
  },
  {
    states: [
      { X: 13, Y: -52, Z: 32, Face: [4000, 350] },
      { X: -9, Y: 5, Z: 2, Face: [7100, 550] },
    ],
    touch: tall,
  },
)
