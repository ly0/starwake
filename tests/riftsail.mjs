import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { flightOut } from '../web/pulsecourse.js'
import { range3 } from '../web/spatial.js'
const flat = process.argv.includes('--flat'),
  touch = process.argv.includes('--touch')
const start = { X: 18 + Math.sin(3.55) * 3 + 0.013, Y: -30 + Math.cos(3.55) * 3 - 0.014, Z: 0.003 }
const state = { ...start, Level: 7, Face: [11300, 2350], Career: { owned: 8, active: 3 } }
const tag = 'abyss-' + (touch ? 'touch' : flat ? 'chart' : 'gl')
const alive = (wave) => messages.scene.rift?.wave === wave && document.querySelector('.echo-vessel')
const seat = async (pilot, errors) => {
  const { p, click, open, tab, action, wait, snapshot } = await pilot(touch ? 390 : 1650, touch ? 844 : 975, 0)
  const key = (k) => p.keyboard.press(k)
  const shot = async (name) => {
    await snapshot(tag + '-' + name)
    console.log(
      name,
      ...(await p.evaluate(() => [
        messages.scene.frame,
        messages.self.action,
        messages.self.speed,
        messages.self.shield,
        document.querySelector('.echo-bridge')?.innerText.replaceAll('\n', ' '),
      ])),
    )
  }
  try {
    await key('6')
    await wait(() => messages.scene.entities.some((e) => e.kind === 'breach'))
    await open('scan')
    await tab('rift')
    await action('launch')
    await wait(() => messages.scene.rift)
    await wait(() => document.querySelector('.echo-clock')?.innerText.includes('集结'))
    assert.ok(!(await p.locator('.echo-clock').innerText()).includes('第 0 波'))
    await wait(alive, 1)
    const selected = async (role) => {
      const btn = p.locator('.echo-vessel' + role).first()
      await btn.waitFor({ state: 'visible' })
      const id = await btn.getAttribute('data-rift-contact')
      const before = await p.evaluate(() => [
        document.querySelector('#tabs .active')?.dataset.filter,
        messages.self.action,
        messages.self.fire,
      ])
      const who = await p.evaluate((id) => messages.scene.entities.find((e) => e.id === id).name, id)
      if (touch) await btn.tap()
      else await btn.click()
      await wait(
        (id) => document.querySelector('.echo-vessel[aria-pressed=true]')?.dataset.riftContact === id,
        id,
        3000,
      )
      assert.equal(await p.locator('#subject b').first().textContent(), who)
      assert.equal(await p.locator('#tabs .active').getAttribute('data-filter'), before[0])
      if (before[1] === 'idle') assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      return id
    }
    const meet = async (role = '') => {
      const id = await selected(role)
      await key('1')
      await wait((id) => messages.self.fire === id || messages.self.target === id, id, 4500)
      const deadline = Date.now() + 36000
      let last = 0
      while (Date.now() < deadline) {
        const stat = await p.evaluate((id) => {
          const m = messages.self
          return [messages.scene.entities.some((e) => e.id === id), m.shield / m.maxShield, m.energy, m.docked]
        }, id)
        assert(!stat[3])
        if (!stat[0]) return
        if (stat[1] < 0.57 && stat[2] >= 52 && Date.now() - last > 2100) {
          last = Date.now()
          await key('4')
        }
        await p.waitForTimeout(180)
      }
      throw Error('contact remained ' + id)
    }
    assert.equal(await p.locator('.echo-vessel').count(), 2)
    assert.equal(await p.locator('#tabs .active').getAttribute('data-filter'), 'signal')
    await shot('opening')
    await meet()
    await meet()
    await wait(alive, 2)
    assert.equal(await p.locator('#tabs .active').getAttribute('data-filter'), 'signal')
    await selected('.mender')
    await shot('second')
    await meet('.mender')
    await meet()
    await wait(alive, 3)
    await selected('')
    await key('Space')
    await shot('warden')
    await p.evaluate(() => {
      window.riftFrames = []
      window.testOnSnapshot = (m) => {
        if (m.type !== 'scene' || riftFrames.length >= 177) return
        const r = m.rift,
          a = messages.self,
          me = m.entities.find((e) => e.id === a.id)
        riftFrames.push({
          at: m.frame,
          a: { action: a.action, boostTicks: a.boostTicks, speed: a.speed, helm: a.helm },
          me: { x: me.x, y: me.y, z: me.z, face: me.face },
          r,
        })
      }
    })
    await wait(() => document.querySelector('.echo-pulse.hot button') && messages.scene.rift.pulse > 10)
    if (!flat) await wait(() => document.querySelector('#world')?.dataset.rift === 'pulse-3', null, 2000)
    await shot('first-pulse')
    await key('3')
    const turn = p.locator('.echo-pulse [data-act=turnOut]')
    if (touch) await turn.tap()
    else await turn.click()
    await wait(() => messages.self.action === 'cruise' && messages.self.boostTicks > 0, null, 2900)
    await shot('out')
    await wait(() => !messages.scene.rift?.pulse)
    await shot('clear')
    await p.waitForTimeout(345)
    await shot('surge')
    await key('Space')
    const { frames, d } = await p.evaluate(() => ({ frames: riftFrames, d: messages.brief.stats.drive }))
    const f = frames.find((m) => m.a.action === 'cruise' && m.r.pulse > 0 && m.a.boostTicks)
    assert(f)
    const end = frames.find((m) => !m.r.pulse && m.at > f.at)
    assert(end)
    assert.equal(f.at + f.r.pulse, end.at)
    const predict = flightOut(d, f.a, f.me, f.r)
    const margin = (range3(end.me, f.r) - f.r.radius) * 1000
    console.log('outcome', JSON.stringify({ f, end, predict, margin, d }))
    assert.ok(margin > 0)
    assert(Math.abs(margin - predict.margin) < 0.05, 'live burn forecast')
    await meet()
    await wait(() => !messages.scene.rift && !document.querySelector('.echo-bridge'))
    assert.deepEqual(errors, [])
    assert.equal(await p.evaluate(() => messages.self.docked), false)
    await shot('post')
    console.log('PASS', tag, 'three waves, stable personal filter and helm, manual pulse burn and withdrawal')
  } catch (e) {
    console.log(errors.slice(0, 5))
    await shot('failed')
    throw e
  }
}
await game(seat, { states: [state], touch, gpu: !flat })
