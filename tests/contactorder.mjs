import { strict as assert } from 'node:assert'
import { holdPositions } from '../web/contactorder.js'
import { game } from './harness.mjs'

// Repeatable churn. Survivors update in place. Departures carry no action
// or stale telemetry, and no reference to a live remote address.
let seed = 1215
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
let samples = 0
for (let i = 0; i < 50; i++) {
  let prev = []
  for (let frame = 0; frame < 50; frame++) {
    const live = Array.from({ length: 39 }, (_, id) => ({
      id: 'p' + id,
      distance: rand() * 40,
      name: '船' + id,
      frame,
    }))
      .filter(() => rand() > 0.35)
      .sort((a, b) => a.distance - b.distance)
    const liveIds = new Set(live.map((e) => e.id))
    const next = holdPositions(prev, live)
    assert.equal(new Set(next.map((e) => e.id)).size, next.length)
    for (const [i, e] of next.entries()) {
      if (i < prev.length) assert.equal(e.id, prev[i].id)
      if (liveIds.has(e.id)) {
        assert.equal(e.frame, frame)
        assert(!e.lost)
      } else {
        assert.equal(e.lost, true)
        assert(!('distance' in e))
      }
      samples++
    }
    prev = next
  }
}
console.log('Stable rows, observations', samples)
const names = ['u0000000000000001', 'u0000000000000002', 'u0000000000000003']
await game(
  async (pilot, errors, companion) => {
    const { p, wait, click, snapshot } = await pilot(1490, 950, 0)
    const rows = () =>
      p
        .locator('#rows > button')
        .evaluateAll((nodes) =>
          // Use the same entity keys as the overview. The station "port"
          // and the "scope-port" group must keep distinct positions.
          nodes.map(({ dataset: d }) => d.lost ||
            (d.scope ? 'scope-' + d.scope : d.hop ? 'far-' + d.hop : d.select)),
        )
    const exists = async (id) => wait((id) => document.querySelector('#rows [data-select="' + id + '"]'), id)
    const missing = async (id) => wait((id) => !document.querySelector('#rows [data-select="' + id + '"]'), id)
    const flight = await companion(1)
    const fixed = () => p.locator('#overview.fixed-order').count()
    const key = p.keyboard
    await exists(names[1])
    await key.down('Control')
    assert(await fixed())
    let before = await rows()
    assert(before.includes('port') && before.includes('scope-port'))
    // Scheduled traffic can enter while Control freezes old row slots.
    // Only genuine route IDs and the newly joined pilot may be appended.
    const stable = async (pilot) => {
      const after = await rows()
      assert.deepEqual(after.slice(0, before.length), before)
      assert.equal(new Set(after).size, after.length)
      const added = after.slice(before.length)
      if (pilot) assert(added.includes(pilot))
      const routes = await p.evaluate(() => messages.scene.lines?.map((line) => 'pc' + line.code) ?? [])
      for (const id of added) assert(id === pilot || routes.includes(id), 'unexpected arrival ' + id)
      before = after
    }
    const r = p.locator('#rows [data-select="' + names[1] + '"]')
    const distance = () => r.locator('.range').innerText()
    const original = await distance()
    flight.send('move', { x: 18, y: 4 })
    await wait(
      ([id, d]) => document.querySelector('#rows [data-select="' + id + '"] .range').innerText !== d,
      [names[1], original],
    )
    await stable()
    const incoming = await companion(2)
    await exists(names[2])
    await stable(names[2])
    await r.click()
    await wait((id) => document.querySelector('#locks [data-acquiring="' + id + '"]'), names[1])
    assert.equal(await p.locator('#rows .pinned').count(), 0)
    await wait((id) => document.querySelector('#locks [data-locked="' + id + '"]'), names[1])
    assert.equal(await p.locator('#locks [data-locked="' + names[1] + '"]').count(), 1)
    assert.equal(await p.locator('#rows .pinned').count(), 1)
    await flight.close()
    await missing(names[1])
    const ghost = p.locator('#rows [data-lost="' + names[1] + '"]')
    assert(await ghost.isDisabled())
    assert.equal(await p.locator('#locks [data-locked="' + names[1] + '"]').count(), 0)
    assert.equal(await p.locator('#rows .pinned').count(), 0)
    await stable()
    await snapshot('hold-rows')
    await key.up('Control')
    assert.equal(await fixed(), 0)
    assert.equal(await ghost.count(), 0)
    assert(!(await rows()).includes(names[1]))
    // A live arrival can pass the 2 km pilot while Control is held.
    // Sample a single frame. On release the pilot must be present and
    // closer traffic must sort before it, never an arbitrary insertion.
    const sorted = await p.locator('#rows > button').evaluateAll((nodes) => {
      const rows = []
      for (const b of nodes) {
        if (b.dataset.scope && b.dataset.scope !== 'local') break
        if (!b.dataset.select) continue
        const d = b.querySelector('.range')?.innerText.replaceAll(',', '')
        const n = Number.parseFloat(d)
        rows.push([b.dataset.select, d?.includes('km') ? 1000 * n : n])
      }
      return rows
    })
    const slot = sorted.findIndex(([k]) => k === names[2])
    assert(slot >= 0 && sorted[slot][1] > 0, JSON.stringify(sorted))
    for (const [id, metres] of sorted.slice(0, slot)) {
      assert(id.startsWith('pc') && metres <= sorted[slot][1], JSON.stringify(sorted))
    }
    assert(sorted.slice(slot+1).every(([, metres]) => metres >= sorted[slot][1]), JSON.stringify(sorted))
    await click('[data-filter=other]')
    await key.down('q')
    const node = p.locator('#rows [data-select="' + names[2] + '"]')
    const b = await node.boundingBox()
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await p.mouse.down()
    await key.up('q')
    assert.equal(await fixed(), 1)
    await wait((id) => messages.self.target === id, names[2])
    await p.mouse.up()
    await wait(() => !document.querySelector('#overview.fixed-order'))
    await key.down('Shift')
    assert(await fixed())
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    assert.equal(await fixed(), 0)
    await key.up('Shift')
    await key.down('Meta')
    assert(await fixed())
    await key.up('Meta')
    assert.equal(await fixed(), 0)
    await click('#say input')
    await key.down('Control')
    assert.equal(await fixed(), 0)
    await key.up('Control')
    await key.press('Escape')
    await click('[data-filter=system]')
    await key.down('Control')
    assert.equal(await fixed(), 0)
    await key.up('Control')
    await incoming.close()
    assert.deepEqual(errors, [])
    console.log(
      'PASS live additions, departures, modifier release, pointer latch, targeting, blur, input and system directory',
    )
  },
  { states: [{}, { X: 1, Y: 0 }, { X: -2, Y: 0 }], pilotIds: names },
)
