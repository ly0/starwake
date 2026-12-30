// Verify the real start gesture through the launcher and the exercise frame.
// A camera cut must not start another recording of the same battle.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { openLobby } from '../output/作战训练/lobby.mjs'

const lobby = await openLobby(0)
const errors = []
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  for (const [key, theme] of [
    ['quarry', 'forge'],
    ['landfall', 'entry'],
    ['armada', 'corona'],
  ]) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 840 }, locale: 'zh-CN' })
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push([key, r.status(), new URL(r.url()).pathname])
    })
    await p.addInitScript(() => {
      const make = AudioContext.prototype.createMediaElementSource
      window.tracks = []
      AudioContext.prototype.createMediaElementSource = function (m) {
        const source = make.call(this, m)
        const meter = this.createAnalyser()
        source.connect(meter)
        window.tracks.push({ m, meter })
        return source
      }
    })
    await p.goto(lobby.origin + '/?yard=' + key)
    await p.click('#embark:enabled')
    await p.waitForSelector('#stage[data-ready=true]', { timeout: 40000 })
    const f = p.frames().find((f) => f !== p.mainFrame())
    const heard = (name) =>
      f.waitForFunction(
        (name) =>
          window.tracks.some(({ m, meter }) => {
            if (
              !m.src.endsWith('/music/' + name + '.ogg') ||
              m.paused ||
              meter.context.state !== 'running' ||
              m.currentTime < 0.42
            )
              return false
            const data = new Float32Array(meter.fftSize)
            meter.getFloatTimeDomainData(data)
            return data.some((v) => Math.abs(v) > 0.0001)
          }),
        name,
        { timeout: 54000 },
      )
    await heard(theme)
    assert.equal(await f.evaluate(() => window.tracks.length), 1)
    if (key === 'landfall') {
      await f.click('#sw-landing.da-ready [data-air=launch]:enabled')
      await heard('canopy')
    }
    if (key === 'armada') {
      const time = await f.evaluate(() => window.tracks[0].m.currentTime)
      await p.mouse.move(166, 148)
      await p.click('[data-shot=flag]')
      await f.waitForSelector('#world[data-flag-deck]')
      await p.click('[data-shot=seat]')
      await f.waitForSelector('#world[data-flag-deck]', { state: 'detached' })
      await heard(theme)
      assert.equal(await f.evaluate(() => window.tracks.length), 1)
      assert.ok(await f.evaluate((t) => window.tracks[0].m.currentTime > t, time))
      await p.mouse.move(125, 190)
    }
    console.log(
      'PASS exercise music',
      key,
      await f.evaluate(() =>
        window.tracks.map((t) => new URL(t.m.src || location.href).pathname.split('/').at(-1)),
      ),
    )
    await p.click(key === 'armada' ? '#quit-battle' : '#exit')
    if (await p.isVisible('#confirm')) await p.click('#confirm')
    await p.waitForSelector('#embark:enabled')
    await p.close()
  }
  assert.deepEqual(errors, [])
  console.log('PASS launcher, surface transition and continuous bridge mix', browser.version())
} finally {
  await browser?.close()
  await lobby.close()
}
