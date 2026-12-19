import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { separateContacts, spread } from '../web/skycontacts.js'
import { leg, separation, KM_AU } from '../web/astrometry.js'
import { stars } from '../web/galaxy.js'
import { waypoint, observer } from '../web/orbitalframe.js'
// All projected contacts must survive, even at an angle where their
// line of sight and a whole planetary orbit agree.
let total = 0,
  rows = 0,
  multi = 0,
  stationGates = 0
for (const star of stars) {
  const k = 325 / Math.max(...star.ways.map((w) => Math.hypot(...waypoint(w))))
  const frame = observer(
    (star.id % 157) * 0.04,
    ((star.id % 5 === 0 ? 90 : (star.id * 23) % 90) * Math.PI) / 180,
  )
  const points = star.ways.map((w, i) => {
    const [x, y] = frame.project(waypoint(w))
    return { i, w, x: x * k, y: y * k, rad: 6 }
  })
  const pins = separateContacts(points, (p) => (p.w[5] ? 5 : star.gates.includes(p.i) ? 3 : 1))
  const seen = new Set()
  total += points.length
  for (const { head, members } of pins) {
    rows++
    let hasPort = false,
      hasGate = false
    for (const p of members) {
      assert.ok(!seen.has(p.i))
      seen.add(p.i)
      assert.ok(Math.hypot(head.x - p.x, head.y - p.y) <= 21)
      if (p.w[5]) hasPort = true
      if (star.gates.includes(p.i)) hasGate = true
    }
    if (members.length < 2) continue
    multi++
    const { km, from, to } = spread(members)
    assert.ok(km > 0 && from !== to)
    assert.ok(Math.abs(km - leg(star.id, from, to).au * KM_AU) < 0.00004)
    if (hasPort && hasGate) {
      assert.ok(km > KM_AU * 0.5)
      stationGates++
    }
  }
  assert.equal(seen.size, points.length)
}
console.log('Projected contact bins', { total, rows, multi, stationGates })
assert.ok(stationGates > 0)
await game(async (pilot) => {
  const { p, wait, click, snapshot } = await pilot(1650, 940)
  const level = (k) => click('[data-scale=' + k + ']')
  const hold = async () => {
    await p.mouse.move(27, 32)
    await p.waitForTimeout(730)
  }
  const capture = async (key) => {
    await hold()
    await snapshot('contacts-' + key)
  }
  await p.keyboard.press('.')
  await level('space')
  await capture('all')
  const index = async () =>
    p
      .locator('.contact-tags button')
      .evaluateAll((btn) => btn.map((e) => e.dataset.ways.split(' ').map(Number)))
  const open = async () => {
    const bins = await index()
    console.log('visible bins', bins)
    assert.ok(bins.length)
    const widest = bins.sort((a, b) => b.length - a.length)[0]
    await click('.contact-tags [data-more="' + widest[0] + '"]')
    const card = p.locator('.contact-choice')
    await card.waitFor()
    const members = await card
      .locator('[data-contact]')
      .evaluateAll((list) => list.map((e) => Number(e.dataset.contact)))
    assert.deepEqual(new Set(members), new Set(widest))
    const [i, j] = (await card.locator('.contact-span').getAttribute('data-span'))
      .split('-')
      .map(Number)
    const au = leg(0, i, j).au
    for (const a of members) for (const b of members) assert.ok(au >= leg(0, a, b).au - 1e-6)
    assert.ok((await card.locator('.contact-span').innerText()).includes(separation(au)))
    return { i, j, au, members }
  }
  await open()
  await capture('list')
  await p.keyboard.press('Escape')
  await wait(() => document.querySelector('.contact-choice')?.hidden)
  await wait(() => document.querySelector('.local-sky') !== null)
  const { i, j, au } = await open()
  await click('.contact-span')
  await wait(
    (t) => document.querySelector('.orbit-ruler')?.innerText.includes('当前投影 ' + t),
    separation(au),
  )
  await capture('side')
  assert.equal(await p.locator('.orbital-row.chosen').getAttribute('data-way'), String(j))
  assert.equal(await p.locator('.spin-deck').getAttribute('data-tilt'), '90')
  console.log('selected', i, j, separation(au))
  await click('.orbit-ruler')
  await level('system')
  await hold()
  const { members } = await open()
  const n = members[members.length - 1]
  await click('.contact-choice [data-contact="' + n + '"]')
  await wait((n) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(n), n)
  await capture('picked')
  for (const width of [820, 390, 320]) {
    await p.setViewportSize({ width, height: width < 350 ? 680 : 860 })
    await level('system')
    await hold()
    await open()
    await capture('phone-' + width)
    const fit = await p.evaluate(() => {
      const parent = document.querySelector('.local-sky').getBoundingClientRect()
      const card = document.querySelector('.contact-choice')
      const q = card.getBoundingClientRect()
      return (
        q.left >= parent.left &&
        q.right <= parent.right &&
        q.top >= parent.top &&
        q.bottom <= parent.bottom &&
        card.scrollWidth <= card.clientWidth + 1
      )
    })
    assert.ok(fit, 'contact screen ' + width)
    await click('.contact-choice [data-hide]')
  }
  const state = await p.evaluate(() => [
    messages.scene.sector.id,
    messages.scene.sector.orbit || 0,
    messages.self.action,
  ])
  assert.deepEqual(state.slice(0, 2), [0, 0])
  assert.notEqual(state[2], 'cross')
  console.log('PASS projection disambiguation, full group coverage and longest span view')
})
