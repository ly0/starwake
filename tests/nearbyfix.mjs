// A v1 halfway address and a v3 distance cell can share the same origin.
// Both reference frames are private. Only the actual local offsets tell
// the pilot and the camera where the destination is.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { aimAt, transferAt } from '../web/sightline.js'
import { flightEnvelope } from '../web/foldspeed.js'
import { arc } from '../web/endpoints.js'
import { stars, wayAt } from '../web/galaxy.js'
const a = 1, b = 2
const original = 2 ** 25 + a * 2 ** 19 + b * 2 ** 13
const recent = 2 ** 39 + (b * (b - 1) / 2 + a) * 9 * 2 ** 27 + 2 ** 26
assert.deepEqual(wayAt(stars[0], original), wayAt(stars[0], recent))
const path = arc(0, original, recent, [0, 0, 0], [0, 96, 128])
const inbound = { ...flightEnvelope(160000, 3, 300), metres: 160000 }
assert.equal(aimAt(0, original, recent), null)
assert.equal(transferAt(0, original, recent, 0, .5, null, inbound), null)
for (const t of [0, .2, .6, 1]) {
  const move = transferAt(0, original, recent, 0, t, path, inbound)
  assert.deepEqual(move.n, [0, .8, .6])
  assert.ok(Math.abs(move.remaining + move.travelled - 160) < 1e-6)
  assert.ok(move.observer.every(Number.isFinite))
}
const marks = [
  { id: 0, orbit: recent, x: 10, y: 0, z: 0, name: '近点' },
  { id: 0, orbit: recent, x: 0, y: -96, z: 128, name: '远点' },
  { id: 0, orbit: original, x: 0, y: 0, z: 0, name: '归途' },
  { id: 0, orbit: recent, x: 149.999, y: 0, z: 0, name: '差一米' },
  { id: 0, orbit: recent, x: 150, y: 0, z: 0, name: '临界点' },
]
const states = [{ Orbit: original, X: 0, Y: 0, Z: 0, Career: { chapter: 4, markers: marks } }]
await game(async (pilot, errors) => {
  const { p, click, wait, snapshot } = await pilot(1536, 960, 0)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit), original)
  const choose = async (i) => {
    await click('.markerrow[data-index="' + i + '"]')
    await wait((name) => document.querySelector('.pin-title h3')?.textContent === name,marks[i].name)
    const text = await p.locator('.pin-detail').innerText()
    console.log(marks[i].name, text.split('本星系直距').at(-1).split('距天梯')[0].trim())
    return text
  }
  const open = async () => {
    await p.keyboard.press('Shift+b')
    await wait(() => document.querySelectorAll('.markerrow').length === 5)
  }
  await open()
  const go = p.locator('[data-do=moveMark]')
  for (const i of [0, 3]) {
    assert.match(await choose(i), /不足 150 km/)
    assert.ok(await go.isDisabled())
  }
  assert.match(await choose(4), /折航 · [1-9]/)
  assert.ok(await go.isEnabled())
  for (const i of [1, 2]) {
    if (i === 2) await open()
    const fix = marks[i]
    assert.match(await choose(i), /折航 · [1-9]/)
    assert.ok(await go.isEnabled())
    await click('[data-do=moveMark]')
    await wait(() => messages.self.action === 'cross')
    const info = await p.evaluate(() => messages.self.inbound)
    assert.ok(info.metres > 150000 && info.metres < 162000, JSON.stringify(info))
    await wait(() => messages.self.action === 'cross' && messages.self.phase >= .36)
    const message = await p.locator('#banner').innerText()
    console.log(info.metres, info.ticks, message)
    assert.doesNotMatch(message, /NaN|Infinity/)
    await snapshot('private-cross-' + i)
    if (errors.length) throw Error(errors[0])
    await wait((w) => messages.self.action === 'idle' && messages.scene.sector.orbit === w, fix.orbit, info.ticks * 200 + 4000)
    const end = await p.evaluate(() => messages.scene.entities.find(e => e.id === messages.self.id))
    assert.ok(Math.hypot(end.x - fix.x, end.y - fix.y, (end.z || 0) - fix.z) < .2)
  }
  console.log('PASS round trip between overlapping origin pages')
}, { states })
