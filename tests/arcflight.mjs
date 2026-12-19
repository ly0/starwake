import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import assert from 'node:assert/strict'
import { gateKey } from '../web/galaxy.js'
const quiet = process.argv.includes('--quiet')
const phone = process.argv.includes('--phone')
const name = quiet ? 'quiet' : phone ? 'phone' : 'desktop'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1750, 1000, 0)
    if (quiet) await p.emulateMedia({ reducedMotion: 'reduce' })
    const sky = p.locator('.route-sky')
    const gate = p.locator('#rows [data-hop="' + gateKey(0, 16) + '"]')
    const launch = await p.evaluate(() => {
      const { entities } = messages.scene
      const ship = entities.find((e) => e.id === messages.self.id),
        port = entities.find((e) => e.kind === 'station')
      return [ship.x - port.x, ship.y - port.y, (ship.z || 0) - (port.z || 0)]
    })
    const initial = Math.hypot(...launch)
    assert.equal(initial.toFixed(4), Math.hypot(7, 5, 2.74).toFixed(4))
    await gate.click({ button: 'right' })
    await click('#context [data-flyto=warp]')
    await wait(() => messages.self.action === 'spool')
    if (phone) await p.setViewportSize({ width: 390, height: 844 })
    await p.keyboard.press('m')
    await click('[data-nav=ships]')
    await wait(() => document.querySelector('.route-sky')?.dataset.watchStage === 'spool')
    await p.mouse.move(4, 9)
    if (phone) await sky.scrollIntoViewIfNeeded()
    const snap = async (tag) => {
      console.log(
        tag,
        await sky.evaluate((n) => {
          const d = n.dataset
          return [
            d.watchStage,
            +d.watchClock,
            d.watchFrame,
            +d.watchSpan,
            +d.watchProgress,
            +d.watchRange,
            d.watchScale,
          ]
        }),
      )
      await snapshot('arcs-' + name + '-' + tag)
    }
    await sky.evaluate((n) => {
      window.sizes = []
      window.launchSamples = []
      function sample() {
        const d = n.dataset
        const box = n.querySelector('canvas').getBoundingClientRect()
        // A vessel is already moving through the alignment phase.
        if (messages.self.action === 'spool' || messages.self.action === 'cross') {
          const entities = messages.scene.entities
          const ship = entities.find((e) => e.id === messages.self.id),
            port = entities.find((e) => e.kind === 'station')
          if (ship && port)
            launchSamples.push([
              messages.self.action,
              Math.hypot(ship.x - port.x, ship.y - port.y, (ship.z || 0) - (port.z || 0)),
              [ship.x - port.x, ship.y - port.y, (ship.z || 0) - (port.z || 0)],
            ])
        }
        const {entities,frame}=messages.scene
        const gate=entities.find(e=>e.kind==='gate')
        const gap=gate ? window.testGap(entities.find(e=>e.id===messages.self.id),gate) : null
        window.sizes.push([
          performance.now(),
          d.watchStage,
          +d.watchClock,
          d.watchFrame,
          +d.watchSpan,
          +d.watchProgress,
          +d.watchRange,
          +d.watchX,
          +d.watchY,
          box.width,
          box.height,
          d.watchWay,
          Number(document.querySelector('#radar').dataset.fraction),
          frame, gap, gate?.rimM, messages.self.speed,
        ])
        // Read after both requestAnimationFrame callbacks have painted.
        if (d.watchWay !== '34' && n.isConnected) requestAnimationFrame(() => setTimeout(sample, 0))
      }
      sample()
    })
    await snap('aligning')
    await wait(()=>messages.self.action==='cross')
    const glide=coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
    for (const phase of [0.02, 0.075, 0.12, 0.165, 0.21, 0.39, 0.8, 0.835, 0.88, 0.925, 0.967]) {
      await wait((t) => {
        // A full-frame capture can consume multiple animation frames.
        // The sample trace advances independently of screenshot encoding.
        return window.sizes.some((s) => s[1] === 'cross' && s[2] >= t)
      }, phase)
      await snap(Math.round(phase * 1000))
    }
    await wait(() => document.querySelector('.route-sky')?.dataset.watchWay === '34')
    await p.waitForTimeout(290)
    await snap('gate')
    const steps = await p.evaluate(() => sizes)
    const travel = steps.filter((r) => r[1] === 'cross')
    const start = steps[0],
      end = steps.at(-1)
    console.log(steps.length, start, end)
    assert.equal(start[11], '0')
    assert.equal(end[11], '34')
    const reference = await p.evaluate(() => launchSamples)
    const aligning = reference.filter(([a]) => a === 'spool')
    const released = reference.find(([a]) => a === 'cross')
    assert.ok(aligning.length && released)
    // The chart interpolates from the previous snapshot. Validate the
    // entire observed sequence against the flight segment and its length.
    const displacement = Math.hypot(...released[2].map((v, i) => v - launch[i]))
    const expected = 1.8 * (2.6 - 1.8 * (1 - Math.exp(-2.6 / 1.8)))
    assert.ok(Math.abs(displacement - expected) < 0.011, JSON.stringify({ displacement, expected }))
    const ranges = steps.filter((s) => s[1] === 'spool').map((s) => s[6])
    assert(
      ranges.every(
        (r) => r >= Math.min(initial, released[1]) - 0.02 && r <= Math.max(initial, released[1]) + 0.02,
      ),
    )
    assert(Math.abs(ranges[0] - released[1]) > 0.1)
    // The orbit chart measures from the survey origin (gate centre).
    const coast=glide(end[13])
    assert.equal(end[15],1333)
    assert.equal(end[16],coast.speed)
    assert.ok(Math.abs(end[14]+coast.km-7.8)<.011)
    assert.ok(Math.abs(end[6]-end[14]-1.333)<1e-9)
    const clipped = steps.filter(
      ([, s, t, f, r, u, d, x, y, w, h]) => x < 0 || y < 0 || x > w || y > h || !(r > 0),
    )
    console.log('outside', clipped.length, clipped.slice(0, 2))
    assert.equal(clipped.length, 0)
    const out = travel.filter((a) => a[3] === 'departure')
    const into = travel.filter((a) => a[3] === 'arrival')
    console.log(
      'out, in, cruise',
      out.length,
      into.length,
      travel.length - out.length - into.length,
      travel[0],
      travel.at(-1),
    )
    assert.ok(travel.some((a) => a[4] > 1e9))
    if (!quiet) {
      const measured = travel.filter((a) => Number.isFinite(a[12]))
      const matched = measured.filter((a, i) =>
        [a, measured[i - 1], measured[i + 1]].some((q) => q && a[12] === q[5]),
      )
      const exact = measured.filter((a) => a[12] === a[5])
      console.log('simultaneous radar alignment', exact.length, matched.length, measured.length)
      assert(measured.length > 40 && matched.length > measured.length * 0.93)
      assert.ok(out.length > 6 && into.length > 6)
      for (const q of [out, into.slice().reverse()])
        for (let i = 1; i < q.length; i++) assert.ok(q[i][4] + 0.001 >= q[i - 1][4])
      assert(Math.abs(travel[0][6] - released[1]) < 0.05)
      assert(Math.abs(travel.at(-1)[6] - end[6]) < 1.5)
    } else {
      assert.equal(out.length, 0)
      assert.equal(into.length, 0)
      assert.equal(new Set(travel.map((a) => a[4])).size, 1)
    }
    assert.deepEqual(errors, [])
    console.log('PASS continuous pilot scale, vessel on screen', name)
  },
  { states: [{ Sector: 0, Orbit: 0, X: 0, Y: 0, Z: 2.74 }], gpu: !phone },
)
