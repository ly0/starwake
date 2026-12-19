// Record only the isolated pilot's render and the game's Web Audio graph.
// All changes of heading and service use the regular in-game controls.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { record, prepare, encode, chapters } from './capture.mjs'
import { leg, separation } from '../web/astrometry.js'
import { gateWay } from '../web/galaxy.js'
const film = process.env.SW_LANTERN
const first = gateWay(0, 16),
  receive = gateWay(16, 0)
const settings = {
  states: [{ Docked: true }],
  pilotIds: ['u0000000000000a71'],
  prepare: film ? prepare : undefined,
}
await game(async (pilot, errors) => {
  const u = await pilot(1920, 1080, 0)
  const { p, wait, click, snapshot } = u
  const button = (op) => click('#launch-window [data-lt=' + op + ']')
  const strip = (name) => p.textContent('#flightStrip [data-label=' + name + ']')
  const snap = async (name, ms) => {
    await p.mouse.move(12, 17)
    await p.waitForTimeout(ms)
    if (errors.length) throw Error(errors[0])
    if (name) await snapshot('lantern-' + name)
  }
  const legView = async (mark, n, sys, from, way) => {
    const span = separation(leg(sys, from, way).au)
    await wait(() => messages.self.pilotage?.phase === 'rally')
    await snap('clear-' + n, 1190)
    assert.equal(await strip('main'), span)
    await wait(() => messages.self.action === 'cross')
    mark((n === 1 ? '曙光 III 至 VI' : '信风 IX 至 IV-1') + ' · ' + span)
    await snap('out-' + n, 720)
    await wait(
      () => messages.self.phase > 0.34 && document.querySelector('canvas[data-formation-eye]'),
    )
    mark('双舰同行 · ' + span)
    await snap('pair-' + n, 440)
    assert.equal(await strip('main'), span)
    assert.equal(await p.evaluate(() => messages.self.wing.seats.length), 2)
    await wait(() => messages.self.phase > 0.82)
    await snap('in-' + n, 300)
    await wait(() => messages.self.pilotage?.phase === 'lead')
    mark((n === 1 ? '信风门' : '凝霜冰库') + ' · 距航标 7.8 km')
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit), way)
    await snap('wide-' + n, 690)
    assert.equal(await strip('main'), span)
    await wait(() => document.querySelector('canvas[data-lead]'))
    mark('领航艇先行接近')
    await snap('lead-' + n, 790)
    await wait(() => messages.self.pilotage?.phase === 'lead' && !messages.self.pilotage.ticks)
    await p.locator('#launch-window').waitFor({ state: 'visible' })
    const proof = await p.evaluate(() => {
      const x = messages.self,
        a = x.pilotage,
        s = messages.scene
      const at = (id) => s.entities.find((e) => e.id === id)
      const h = s.entities.find((e) => e.kind === 'gate' || e.kind === 'station')
      const dist = (e) => window.testGap(e, h)
      return [
        s.sector.id,
        s.sector.orbit,
        dist(at(x.id)),
        dist(at(a.boat)),
        a.boat,
        at(a.boat).variant,
        (100 - x.speed) * messages.brief.stats.drive.mass * messages.brief.stats.drive.inertia * 1e-9,
      ]
    })
    console.log('receipt', proof)
    assert.deepEqual(proof.slice(0, 2), [sys, way])
    assert.ok(
      proof[2] < 7.8 && Math.abs(proof[2] + proof[6] - 7.8) < 0.012 &&
      Math.abs(proof[3] - (n === 1 ? 2.12 : 1.48)) < 0.012,
    )
    assert.equal(proof[5], 3)
    return proof[4]
  }
  await wait(() => messages.self.docked)
  await snap(null, 410)
  await click('#call-launch')
  await snap('open', 400)
  await button('close')
  await snap(null, 780)
  const tour = async (mark) => {
    mark('从岚港出发')
    await snap('hangar', 1350)
    await click('#call-launch')
    await snap('list', 1720)
    mark('雁灯 · 离港会合')
    await button('go')
    const ship = await legView(mark, 1, 0, 0, first)
    mark('星门与主星')
    await snap('order', 2600)
    await button('jump')
    await wait(() => messages.self.action === 'jump')
    mark('常规推进 · 2.5 km 内过门')
    await snap('roll', 1160)
    const span = await strip('main')
    assert.equal(span, '0.894041 光年')
    assert.match(await strip('leftRange'), /本舰距门/)
    assert.equal(await strip('rightRange'), '接收门')
    await wait(() => messages.self.pilotage?.phase === 'entry')
    mark('信风 IX · 门外 12 km')
    await snap('arrival', 950)
    assert.equal(await strip('main'), span)
    assert.equal(await strip('leftRange'), '出发门')
    assert.match(await strip('rightRange'), /本舰距门.+12.*km/)
    const entry = await p.evaluate(() => {
      const t = messages.scene
      const g = t.entities.find((e) => e.kind === 'gate')
      const me = t.entities.find((e) => e.id === messages.self.id)
      return [
        t.sector.id,
        t.sector.orbit,
        window.testGap(me, g),
        messages.self.pilotage.boat,
      ]
    })
    console.log('gate', entry)
    assert.deepEqual(entry.slice(0, 2), [16, receive])
    assert.equal(entry[3], ship)
    assert.ok(Math.abs(entry[2] - 12) < 0.012)
    await p.locator('#launch-window').waitFor({ state: 'visible' })
    await click('[data-lt=choose][data-way="18"]')
    await snap('next', 2190)
    await button('go')
    assert.equal(await legView(mark, 2, 16, receive, 18), ship)
    mark('在冰库外请求靠泊')
    await snap('clearance', 1920)
    await button('dock')
    await wait(() => messages.self.action === 'dock')
    mark('进港 · 1 km 内停靠')
    await snap('pier', 1130)
    assert.equal(await strip('main'), '30.29 AU')
    assert.match(await strip('rightRange'), /本舰距站/)
    await wait(() => messages.self.docked)
    mark('抵达信风 IV-1')
    await snap('hangar-ice', 2600)
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit), 18)
    assert.equal(await p.evaluate(() => !!messages.self.pilotage), false)
  }
  if (film) await record(p, resolve(film), tour)
  else await tour((t) => console.log(t))
  assert.deepEqual(errors, [])
}, settings)
if (film) {
  const raw = resolve(film, 'lantern.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/guide-lights.mp4', '星潮 · 雁灯')
}
console.log('PASS one launch, two real orbital legs and a gate between two occupied orbits')
