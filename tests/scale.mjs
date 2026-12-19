import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import {
  stars,
  gateWay,
  gateKey,
  gateDest,
  portList,
  edgeLength,
  warpSpeed,
} from '../web/galaxy.js'
import {
  separation,
  leg,
  profile,
  orbitPoint,
  orbitalAltitude,
  solarRange,
  KM_AU,
} from '../web/astrometry.js'
import { courseReport } from '../web/graph.js'
const fixed = stars[0]
assert.equal(fixed.planets, 8)
assert.equal(fixed.bodies.length, 27)
assert.equal(portList(0).length, 6)
assert.equal(fixed.gates.length, 7)
const euclidean = (x, y) => Math.hypot(...x.map((p, i) => p - y[i]))
let n = 0
for (const s of stars) {
  const ids = new Set(s.gates)
  assert.equal(ids.size, s.links.length)
  for (const i of s.gates) {
    assert(i >= 5 + s.bodies.length && i < s.ways.length)
    assert.equal(s.ways[i][5], 0)
    const target = gateDest(s, i)
    assert.equal(gateWay(s.id, target), i)
    const link = gateWay(target, s.id)
    assert.equal(gateDest(stars[target], link), s.id)
    const back = courseReport(s.id, i, [target, s.id])
    assert.equal(back.warps, 0)
    assert.equal(back.length, 2 * edgeLength(s, stars[target]))
    const alt = orbitalAltitude(s, i)
    if (alt) assert.ok(alt.altitude > 0 && alt.center / alt.radius > 3)
    assert.ok(solarRange(s, i) > 0.25)
    const ship = s.id % warpSpeed.length
    for (const port of portList(s.id)) {
      const { au, time, rate } = leg(s.id, port, i, ship)
      assert.ok(au >= 0.5 && time >= 5.8)
      assert(Math.abs(au - euclidean(orbitPoint(s.id, port), orbitPoint(s.id, i))) < 1e-8)
      const sec = time - 2.6
      let prev = -1
      for (const phase of [0, 0.1, 0.5, 0.7, 0.99, 1]) {
        const { at, speed } = profile(au, sec, rate, phase)
        assert(at > prev && at <= au + 1e-9 && speed >= 0 && speed <= rate + 0.00001)
        if (phase === 1) assert(Math.abs(at - au) < 1e-10 && speed < 1e-7)
        prev = at
      }
      n++
    }
  }
}
assert.equal(n, 42990)
assert.equal(separation(10000 / KM_AU), '10,000 km')
const a = gateWay(0, 224),
  b = gateWay(0, 16)
const primary = leg(0, 0, a)
const berthReport = courseReport(0, 0, [224], 0, 0)
assert.equal(berthReport.warps, 2)
assert.equal(berthReport.au, primary.au + leg(224, gateWay(224, 0), 0).au)
assert.equal(berthReport.delay, primary.time + berthReport.landing.time)
assert.equal(separation(primary.au), '39.71 AU')
console.log(
  'PASS 3D heliocentric positions, independent reciprocal grids,',
  n,
  'real station-gate pairs and hull-dependent trajectory curves',
)
if (process.argv.includes('--unit')) process.exit(0)
await game(async (pilot) => {
  const { p, wait, snapshot, click } = await pilot(1568, 928)
  const state = () =>
    p.evaluate(() => ({
      id: messages.scene.sector.id,
      way: messages.scene.sector.orbit || 0,
      kinds: messages.scene.entities.map((q) => q.kind),
    }))
  assert.equal((await state()).kinds.includes('gate'), false)
  await wait(() => document.querySelector('[data-hop]'))
  const far = (target) => '#rows [data-hop="' + gateKey(0, target) + '"]'
  assert.equal(await p.locator(far(224) + ' .range').textContent(), '39.71 AU')
  assert.equal(await p.locator('#rows [data-hop].gate').count(), 7)
  await p.waitForTimeout(1100)
  await snapshot('scale-berth')
  await p.keyboard.press('h')
  await p.waitForTimeout(220)
  await snapshot('scale-port')
  await p.keyboard.press('h')
  await p.keyboard.press('.')
  await wait(() => document.querySelector('.local-sky canvas'))
  const tool = (k) => click('[data-lens="' + k + '"]')
  const sel = (k) => click('.orbital-row[data-exit="' + k + '"]')
  const see = async (name) => {
    await p.mouse.move(110, 140)
    await p.waitForTimeout(540)
    await snapshot('scale-' + name)
  }
  await see('default')
  await tool('range')
  await click('.sky-filter [data-changes*="ports"]')
  await click('.orbital-row[data-way="18"]')
  await tool('linear')
  await p.waitForTimeout(430)
  await tool('center')
  await wait(() => document.querySelector('.orbit-mode').textContent.includes('km'))
  await wait(() => document.querySelector('.orbit-ruler').textContent.includes('179,311 km'))
  await see('portscale')
  await tool('reset')
  await p.waitForTimeout(380)
  await tool('linear')
  await click('.sky-filter [data-changes*="gates"]')
  await sel(224)
  await wait(() => document.querySelector('.orbit-ruler').textContent.includes('39.71 AU'))
  await see('gate')
  await tool('linear')
  await wait(() => document.querySelector('.orbit-mode').textContent.includes('AU'))
  await see('linear')
  assert.match(await p.locator('.orbit-target').innerText(), /2\.5 km/)
  assert.match(await p.locator('.orbit-separation').innerText(), /39\.71 AU/)
  await tool('range')
  await tool('range')
  await sel(16)
  const pair = separation(leg(0, a, b).au)
  await wait((x) => document.querySelector('.orbit-ruler').innerText.includes(x), pair)
  await see('pair')
  await tool('center')
  await wait(() => document.querySelector('.orbit-mode').textContent.includes('km'))
  await see('family')
  await tool('plus')
  await see('near')
  await tool('reset')
  await tool('range')
  await tool('linear')
  await see('high')
  await p.setViewportSize({ width: 388, height: 796 })
  await see('phone')
  await p.setViewportSize({ width: 1568, height: 928 })
  await p.keyboard.press('Escape')
  const row = p.locator(far(16))
  await row.click({ button: 'right' })
  await click('#context [data-flyto=warp]')
  await wait(() => messages.self.action === 'spool')
  await wait(() => messages.self.action === 'cross')
  await wait((i) => messages.scene.sector.orbit === i && messages.self.action === 'idle', b, 25000)
  const arrival = await state()
  assert.equal(arrival.id, 0)
  assert.equal(arrival.kinds.filter((k) => k === 'gate').length, 1)
  assert(!arrival.kinds.some((k) => ['asteroid', 'station'].includes(k)))
  assert.equal(await p.locator(far(224) + ' .range').textContent(), pair)
  await see('arrival')
  const port = '#rows [data-hop=port]'
  await click(port)
  assert.equal(await p.locator(port + ' .range').innerText(), '11.55 AU')
  await see('pass')
  await click('#commands [data-flyto=depart]')
  await wait(() => messages.self.action === 'cross')
  const descent = await p.evaluate(()=>messages.scene.owner.inbound.ticks*200)
  await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, descent+28000)
  assert(!(await state()).kinds.includes('gate'))
  assert.equal(await p.locator(far(224) + ' .range').textContent(), '39.71 AU')
  console.log(
    'PASS measured radius, linear map, direct ruler',
    pair,
    'port → manual gate flight → no jump → fold back and dock',
  )
})
