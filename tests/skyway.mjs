// Match the Blender and server coordinates, then fly the real space
// helm. A landing craft should never launch during this manoeuvre.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import * as T from 'three'
import { liftLookout } from '../web/skyterminal.js'
import { transferLines, transferPose } from '../web/skytrams.js'
import { headhouseFrame, fairway, liftRadius, railway } from '../web/skyliftframe.js'

// The close-up button and the last V stop share the same local pose.
// Pan stays in the apron plane and gently steps away from the rail above it.
// Compare a single wheel detent with a trackpad stream in a rotated frame.
const platform = new T.Group()
assert.equal(liftLookout(platform, 'bay'), null)
platform.userData.passage = true
platform.rotation.set(0.18, -0.72, 1.14)
const direct = liftLookout(platform, 'bay')
const last = liftLookout(platform, 6)
assert.equal(liftLookout(platform, 7), null)
assert.equal(liftLookout(platform, 0).bay, undefined)
assert.equal(direct.index, last.index)
assert(direct.offset.distanceTo(last.offset) < 1e-10)
assert(direct.bay.shift.distanceTo(last.bay.shift) < 1e-10)
assert.equal(direct.bay.limit, 0.0175)
const outward = new T.Vector3(1, 0, 0).applyQuaternion(platform.quaternion)
for (const view of [direct, last]) {
  const { pan, travel } = view.bay
  pan(500, 0, 0.02)
  assert(Math.abs(travel.length() - 0.0106) < 1e-10)
  assert(Math.abs(travel.dot(outward)) < 1e-10)
  pan(5000, 9000, 0.05)
  assert(Math.abs(travel.dot(outward) - 0.0045) < 1e-10)
  assert(Math.abs(travel.dot(view.deckUp) - 0.041) < 1e-10)
  assert(Math.abs(1000 * travel.length() - Math.hypot(55 - (55 - 16) * 0.44, 41, 4.5)) < 1e-8)
}
direct.bay.pullBack(0.0175, 0.092)
for (let m = 35; m < 184; m++) last.bay.pullBack(m / 2000, (m + 1) / 2000)
assert(direct.bay.travel.length() > 0.01)
assert(direct.bay.travel.distanceTo(last.bay.travel) < 1e-10)
last.bay.pullBack(0.092, last.range)
assert.equal(last.bay.travel.length(), 0)
last.bay.pan(-9000, -5000, 0.05)
assert(Math.abs(1000 * last.bay.travel.length() - Math.hypot(16, 2.6)) < 1e-8)

// The beam and overhead lettering need a wider shot. On the return
// stroke, the whole zoom must keep moving out of the workshop.
for (const y of [0, 15, 25, 41]) {
  const camera = liftLookout(platform, 'bay')
  camera.bay.pan(0, y / 1.03, 1)
  const back = new T.Vector3(-Math.sin(camera.yaw) * Math.cos(camera.pitch), Math.sin(camera.pitch),
    Math.cos(camera.yaw) * Math.cos(camera.pitch))
  let prev = camera.bay.limit
  let gap = 0
  for (let m = 175; m <= 1230; m++) {
    const r = m / 1e4
    camera.bay.pullBack(prev, r)
    const eye = new T.Vector3().addScaledVector(back, r)
    camera.bay.frame(eye, r)
    const x = eye.dot(outward)
    assert(x > gap)
    gap = x
    prev = r
  }
}

const { points, grips, lights } = headhouseFrame()
assert.equal(points.length / 9, 99828)
assert.equal(grips.length, 23)
assert.equal(lights.length / 5, 647)
const raw = await readFile(new URL('../web/media/grips.bin', import.meta.url))
assert.equal(raw.toString('ascii', 0, 4), 'FRY1')
let offset = 32
for (let i = 0; i < 7; i++) {
  const length = raw.readUInt32LE(4 + i * 4)
  if (i < 3) {
    const n = raw.readUInt32LE(offset),
      size = raw.readUInt32LE(offset + 4)
    assert.equal(length, 8 + 20 * n + size * 2)
    assert.equal(size / 3, [54831, 11803, 2963][i])
    const xyz = []
    let lamps = 0
    for (let j = 0; j < n; j++) {
      const k = offset + 8 + 20 * j
      const x = raw.readInt16LE(k) / 25,
        y = raw.readInt16LE(k + 2) / 25,
        z = raw.readInt16LE(k + 4) / 25 - 214
      if (raw[k + 19] === 255) lamps++
      const normal = Math.hypot(...[6, 8, 10].map((a) => raw.readInt16LE(k + a)))
      assert(Math.abs(normal - 32767) < 2, 'surface normals')
      xyz.push([x, y, z])
    }
    if (i < 2) assert(lamps > 80)
    for (const { anchor, u, v, w, k } of grips) {
      for (const [x, y, z] of xyz) {
        const tx = anchor[0] + k * (u[0] * x + v[0] * y + w[0] * z)
        const ty = anchor[1] + k * (u[1] * x + v[1] * y + w[1] * z)
        const tz = anchor[2] + k * (u[2] * x + v[2] * y + w[2] * z)
        assert(Math.hypot(tx, ty, tz) < liftRadius)
        assert(Math.hypot(ty - fairway, tz) > 2200, 'intrusion into the clear bore')
      }
    }
  } else if (i < 6) {
    assert.equal(raw.readUInt16BE(offset), 0xffd8)
    assert.equal(raw.readUInt16BE(offset + length - 2), 0xffd9)
  } else {
    const record = JSON.parse(raw.toString('utf8', offset, offset + length))
    assert(record.AIGC && record.process.includes('Tripo'))
  }
  offset += length
}
assert.equal(offset, raw.length)

// Prove the full car envelope fits behind the pressurised skin.
// Intermediate points run over every pane, including wrapped angles.
const frame = new T.BufferGeometry()
frame.setAttribute('position', new T.BufferAttribute(points, 3))
frame.computeVertexNormals()
const { train, glaze, move } = transferLines(frame, 98804)
assert.equal(train.count, 56)
const basis = new T.Matrix4()
const position = new T.Vector3()
const corners = []
for (let j = 0; j < 8; j++) {
  const { min, max } = train.geometry.boundingBox
  corners.push(new T.Vector3(j & 1 ? min.x : max.x, j & 2 ? min.y : max.y, j & 4 ? min.z : max.z))
}
for (let t = 0; t < 158; t += 0.39) {
  move(t)
  for (let i = 0; i < train.count; i++) {
    train.getMatrixAt(i, basis)
    for (const c of corners) {
      position.copy(c).applyMatrix4(basis).multiplyScalar(liftRadius)
      assert(Math.abs(Math.abs(position.x) - railway) < 73)
      const r = Math.hypot(position.y - fairway, position.z)
      assert(r > 2625 && r < 2862 * Math.cos(Math.PI / 64))
    }
  }
}
const a = new T.Vector3(),
  b = new T.Vector3()
for (const i of [0, 28]) {
  a.setFromMatrixPosition(transferPose(0, i, basis))
  b.setFromMatrixPosition(transferPose(0.01, i, basis))
  const v = (b.distanceTo(a) * liftRadius) / 0.01
  assert(Math.abs(v - (i ? 138 : 111)) < 0.01)
  assert(Math.sign(b.z - a.z) === (i ? -1 : 1))
}
train.dispose()
for (const mesh of [train, glaze]) {
  mesh.geometry.dispose()
  mesh.material.dispose()
}
frame.dispose()

const dir = await mkdtemp(join(tmpdir(), 'bore-'))
const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'world')
try {
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'charter']))
  await game(
    async (pilot, errors) => {
      const { p, wait, hit, shortcut, pick, snapshot } = await charter(pilot, 0, 1512, 944)
      const seat = p.locator('[data-act=helmSeat]').first()
      const launch = p.locator('#sw-landing [data-air=skyway]')
      const key = (k) => p.keyboard.press(k)
      await p.evaluate(async () => {
        const T = await import('three')
        const old = T.Scene.prototype.onAfterRender
        const log = (window.runCheck = { levels: [0, 0, 0], frames: 0, arms: 0, cast: false, light: false })
        T.Scene.prototype.onAfterRender = function (...args) {
          const obj = this.getObjectByName('Tidal lift / Capture arms')
          if (obj?.parent?.parent?.visible) {
            const used = obj.children.map((o) => (o.visible ? o.count : 0))
            log.arms = used.reduce((s, v) => s + v, 0)
            for (let i = 0; i < used.length; i++) log.levels[i] = Math.max(log.levels[i], used[i])
            const m = obj.children[0].material
            log.cast =
              m.map?.image.width === 2048 &&
              m.normalMap?.image.height === 2048 &&
              m.metalnessMap === m.roughnessMap
            const frame = obj.parent.getObjectByName('Tidal lift / Freight bore')
            log.light = frame.geometry.attributes.foundry.version > 0
            const gear = obj.parent.getObjectByName('Socket / dockgear')
            if (gear?.visible && gear.count) {
              const eye = args[2].getWorldPosition(new T.Vector3())
              obj.parent.worldToLocal(eye).multiplyScalar(16384)
              const tug = new T.Vector3(9464.95, 5905.001, -2180.893)
              log.gap = eye.distanceTo(tug)
              log.eye = eye.toArray()
              log.outfit = gear.count
            } else log.gap = null
            log.frames++
          }
          return old.apply(this, args)
        }
      })
      await shortcut('planet', 'p')
      await pick('chooseBody', data.stops[0].planet)
      await wait((n) => messages.workshop?.pages.planet?.planet === n, data.stops[0].planet)
      await hit('landTab', '军团产线')
      await hit('millVisit')
      await launch.waitFor({ state: 'visible', timeout: 40500 })
      for (const [width, height] of [
        [390, 844],
        [680, 390],
        [1512, 944],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(350)
        assert(
          await launch.evaluate((b) => {
            const r = b.getBoundingClientRect()
            return (
              r.x >= 0 &&
              r.y >= 0 &&
              r.right <= innerWidth &&
              r.bottom <= innerHeight &&
              b.contains(document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5)) &&
              b.querySelector('span').offsetWidth > 0
            )
          }),
          'orbital access at ' + width,
        )
        await snapshot('orbital-prep-' + width)
      }
      await launch.click()
      await wait(() => messages.self.action === 'move' && messages.self.helm?.point?.at)
      await wait(() => document.querySelector('[data-act=helmSeat][aria-pressed=true]'))
      assert(!(await p.evaluate(() => messages.self.descent)))
      const lookout = p.locator('#commands [data-act=bayLookout]')
      await lookout.click({ timeout: 12000 })
      await wait(() => document.querySelector('canvas[data-watch-lane=hoist]') && window.runCheck.gap > 115)
      assert.equal(await seat.getAttribute('aria-pressed'), 'false')
      assert.equal(await p.evaluate(() => messages.self.action), 'move')
      await key('r')
      await wait(() => !document.querySelector('canvas[data-watch-lane=hoist]'))
      await key('0')
      await wait(() => document.querySelector('[data-act=helmSeat][aria-pressed=true]'))
      await key('Control+F9')
      await wait(() => document.body.matches('.clean-view.cinema'))
      await wait(() => window.runCheck.arms === 23 && window.runCheck.light, null, 27000)
      await snapshot('orbital-approach')
      await wait(() => window.runCheck.levels[0] > 0, null, 49000)
      await snapshot('orbital-shoulder')
      // V only moves the observer. Visit each shelf without taking over
      // the craft, return, and re-enter its live cockpit.
      for (const label of ['port', 'grab', 'rim', 'transfer', 'cable', 'lamps', 'platform']) {
        await key('v')
        await wait(() => document.querySelector('canvas[data-watch-lane=hoist]'))
        await p.waitForTimeout(300)
        assert.equal(await seat.getAttribute('aria-pressed'), 'false')
        assert.equal(await p.evaluate(() => messages.self.action), 'move')
        await snapshot('orbital-' + label)
      }
      await p.mouse.move(801, 538)
      await p.mouse.wheel(0, -2000)
      await p.waitForTimeout(938)
      console.log('Dolly at sill', await p.evaluate(() => window.runCheck))
      await wait(() => Math.abs(window.runCheck.gap - 17.5) < 0.22, null, 12000)
      await p.mouse.wheel(0, -600)
      await p.waitForTimeout(332)
      const bay = await p.evaluate(() => window.runCheck)
      assert(bay.outfit > 0 && bay.outfit < 4 && Math.abs(bay.gap - 17.5) < 0.22)
      assert.equal(await p.evaluate(() => messages.self.action), 'move')
      assert.equal(await seat.getAttribute('aria-pressed'), 'false')
      await snapshot('orbital-dolly')
      await p.mouse.move(518, 476)
      await p.mouse.down()
      await p.mouse.move(1000, 476, { steps: 12 })
      await p.mouse.up()
      await wait((z) => window.runCheck.eye[2] - z > 6, bay.eye[2])
      assert.equal(await p.evaluate(() => messages.self.action), 'move')
      await snapshot('orbital-pan')
      await p.mouse.wheel(0, 1113)
      await wait(() => window.runCheck.gap > 110)
      await key('v')
      await wait(() => !document.querySelector('canvas[data-watch-lane=hoist]'))
      await key('0')
      await wait(() => document.querySelector('[data-act=helmSeat][aria-pressed=true]'))
      await wait(() => messages.self.action === 'idle', null, 112000)
      const stats = await p.evaluate(() => window.runCheck)
      assert.equal(stats.arms, 23)
      assert(stats.cast && stats.light && stats.frames > 45 && stats.levels.every((x) => x > 0))
      assert(!(await p.evaluate(() => messages.self.descent)))
      await key('Control+F9')
      await wait(() => !document.body.matches('.cinema'))
      await key('0')
      assert.equal(await seat.getAttribute('aria-pressed'), 'false')
      // A low landscape viewport hides the regular camera reset. Open
      // both ways from the same slot without leaving the drawer on top.
      const drawer = p.locator('#overview [data-act=collapseList]')
      const home = p.locator('#commands [data-act=bayReturn]')
      for (const [width, height] of [[844, 390], [390, 844]]) {
        await p.setViewportSize({ width, height })
        await wait(() => document.querySelector('#overview.collapsed'))
        await drawer.click()
        await lookout.click()
        await wait(() => document.querySelector('#overview.collapsed') && window.runCheck.gap > 115)
        await drawer.click()
        await home.click()
        await wait(() => document.querySelector('#overview.collapsed') && !document.querySelector('canvas[data-watch-lane=hoist]'))
        assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      }
      await p.setViewportSize({ width: 1512, height: 944 })
      await lookout.waitFor({ state: 'visible' })
      await key('a')
      await wait(() => messages.self.action === 'move' && messages.self.helm?.point?.at)
      await snapshot('orbital-reverse')
      await key('Space')
      await wait(() => messages.self.action === 'idle')
      // No PBR packets on a high-altitude pass. A deliberately truncated
      // packet on the orbital grid leaves both fallback and collision visible.
      let attempts = 0
      await p.route('**/media/grips.bin', (r) => {
        attempts++
        return r.fulfill({
          status: 200,
          contentType: 'application/octet-stream',
          body: Buffer.from('FRY1'),
        })
      })
      const fallback = await p.evaluate(async () => {
        const { skyTerminal } = await import('./skyterminal.js')
        const high = skyTerminal()
        const low = skyTerminal({ face: [36000, 9000] })
        const result = [
          await high.userData.fittings,
          await low.userData.fittings,
          !!high.getObjectByName('Tidal lift / Cross transfer'),
          low.getObjectByName('Tidal lift / Freight bore').geometry.attributes.position.count,
          !!low.getObjectByName('Tidal lift / Capture arms'),
        ]
        high.userData.release()
        low.userData.release()
        return result
      })
      assert.deepEqual(fallback, [false, false, false, 99828 * 3, false])
      assert.equal(attempts, 3)
      await p.unroute('**/media/grips.bin')
      assert.deepEqual(errors, [])
      console.log('PASS orbital passage, PBR, bore, light, LOD, control and return', stats)
    },
    { ...data, serverBinary },
  )
} finally {
  await rm(dir, { recursive: true, force: true })
}
