// Cross from the port, turn the device, reconnect on the other aspect.
// Observe the live WebGL matrix without replacing any of the flight data.
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'

import { checkGateCoast, watchGateArrivals } from './shoreframes.mjs'
const dest = 1,
  way = gateWay(0, dest)
const wide = { width: 1720, height: 980 },
  tall = { width: 390, height: 844 }
await game(async (pilot, errors) => {
  const { p, wait, click, snapshot } = await pilot(wide.width, wide.height)
  const instrument = () =>
    p.evaluate(async () => {
      const { PerspectiveCamera } = await import('three')
      const update = PerspectiveCamera.prototype.updateMatrixWorld
      PerspectiveCamera.prototype.updateMatrixWorld = function (...args) {
        const result = update.apply(this, args)
        // On a narrow viewport the foreground clearance adjusts the near plane.
        // Read the orbit camera, not the previous frame's reversed-Z render copy.
        if (this.far === 1200 && this.view?.enabled && !this.reversedDepth) window.viewCamera = this
        return result
      }
    })
  let parked
  const measure = async (tag) => {
    await wait(() => window.viewCamera?.view?.width === innerWidth)
    await p.waitForTimeout(2030)
    await snapshot('axis-turn-' + tag)
    const r = await p.evaluate(async () => {
      const { Vector3 } = await import('three')
      const { structure } = await import('/dimensions.js')
      const cam = window.viewCamera
      const current = messages.scene,
        me = current.entities.find((e) => e.id === messages.self.id),
        gate = current.entities.find((e) => e.kind === 'gate')
      const project = (x, y, z) => {
        const v = new Vector3(x, z, -y).project(cam)
        return [(1 + v.x) * 0.5, (1 - v.y) * 0.5]
      }
      const plane = structure(current.sector.id, current.sector.orbit, {}).points.map(([x, y, z]) =>
        project(gate.x + x, gate.y - y, (gate.z || 0) + z),
      )
      const pos = new Vector3(me.x, me.z || 0, -me.y)
      const v = cam.position.clone().sub(pos)
      const card = document.querySelector('.arrival-card')
      const rect = card?.getBoundingClientRect()
      return {
        label:
          rect && rect.width
            ? [
                rect.left / innerWidth,
                rect.right / innerWidth,
                rect.top / innerHeight,
                rect.bottom / innerHeight,
              ]
            : null,
        range: v.length(),
        pitch: Math.asin(v.y / v.length()),
        yaw: Math.atan2(-v.x, v.z),
        lo: Math.min(...plane.map((a) => a[0])),
        hi: Math.max(...plane.map((a) => a[0])),
        top: Math.min(...plane.map((a) => a[1])),
        bottom: Math.max(...plane.map((a) => a[1])),
        km: window.testGap(gate, me),
      }
    })
    console.log(tag, r)
    assert(Math.abs(r.km - parked) < 0.009)
    return r
  }
  const same = (a, b) => {
    for (const field of ['range', 'yaw', 'pitch', 'lo', 'hi', 'top', 'bottom'])
      assert(
        Math.abs(a[field] - b[field]) < 0.018,
        'framing differs after rotation at ' + field + ' ' + a[field] + ' ' + b[field],
      )
  }
  await instrument()
  await click('#rows [data-hop="' + gateKey(0, dest) + '"]')
  await click('#commands [data-flyto=warp]')
  await wait(() => messages.self.action === 'cross')
  await wait(
    (w) => messages.scene.sector.orbit === w && messages.self.action === 'idle',
    way,
    32000,
  )
  const first = await checkGateCoast(p, 0, gateKey(0, dest), 7.8)
  assert.equal(first.drop.exit, 100)
  // Compare aspect changes and reconnects at a fixed physical vantage.
  // In idle the ship still coasts for tau * exitSpeed before it stops.
  const drive = await p.evaluate(() => messages.brief.stats.drive)
  parked = 7.8 - first.drop.exit * drive.mass * drive.inertia * 1e-9
  await wait(() => messages.self.speed === 0, null, 20000)
  const A = await measure('wide')
  await p.setViewportSize(tall)
  const B = await measure('portrait')
  await p.reload()
  await wait((w) => messages.scene?.sector?.orbit === w, way)
  await instrument()
  const C = await measure('rejoin')
  await p.setViewportSize(wide)
  const D = await measure('wide-again')
  same(B, C)
  same(A, D)
  for (const m of [A, B, C, D]) {
    assert(m.lo > 0.057 && m.hi < 0.95 && m.top > 0.1 && m.bottom < 0.85)
    assert(m.label, 'information card must remain present')
    const [left, right, top, bottom] = m.label
    assert(
      left > m.hi || right < m.lo || top > m.bottom || bottom < m.top,
      'label intersects the frame',
    )
  }
  // Taking manual control must release the fitted camera.
  await p.mouse.move(508, 259)
  assert.equal(await p.evaluate(() => document.elementFromPoint(508, 259)?.id), 'world')
  await p.mouse.down()
  await p.mouse.move(768, 277, { steps: 11 })
  await p.mouse.up()
  const E = await measure('manual')
  assert(Math.abs(E.yaw - D.yaw) > 0.08)
  await p.setViewportSize(tall)
  const F = await measure('held')
  assert(Math.abs(E.yaw - F.yaw) < 0.016)
  assert.deepEqual(errors, [])
  console.log('PASS default arrival, aspect swap, reconnect and manual release')
}, { prepare: watchGateArrivals })
