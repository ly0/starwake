// Covers are removable render skins, never holes in the collision mesh.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { headhouseFrame, liftRadius, fairway } from '../web/skyliftframe.js'
import { roomPlan, readLining, readDockGear } from '../web/lockrooms.js'

const { panels, points } = headhouseFrame()
assert.equal(points.length / 9, 99828)
const zones = { lock: 0, drum: 0, brake: 0, lantern: 0, carriage: 0 }
let cursor = 0,
  worst = 0
for (const { lining, first, angle, radius, width, x, length, count = 6 } of panels) {
  assert(first >= cursor && !(first % 3))
  cursor = first + count
  zones[lining]++
  if (lining === 'lantern' || lining === 'carriage') {
    assert(lining === 'lantern' ? count === 300 : count === 228 || count === 144)
    for (let i = first; i < cursor; i++) {
      const p = new Vector3().fromArray(points, 3 * i).multiplyScalar(liftRadius)
      assert(Math.abs(p.x - Math.sign(x) * 8900) < 592.01)
      const b = Math.atan2(p.z, p.y - fairway)
      assert(Math.abs(Math.sin(b - angle)) < 0.087)
    }
    continue
  }
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const corners = [
    [1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]
  for (const [i, [u, v]] of corners.entries()) {
    const corner = new Vector3(
      x + u * length * 0.5,
      fairway + c * radius - s * v * width * 0.5,
      s * radius + c * v * width * 0.5,
    )
    const actual = new Vector3().fromArray(points, (first + i) * 3).multiplyScalar(liftRadius)
    worst = Math.max(worst, corner.distanceTo(actual))
  }
}
assert.deepEqual(zones, { lock: 93, drum: 64, brake: 128, lantern: 22, carriage: 44 })
assert(worst < 0.001)

// Test against the original clipped support, including the two
// angled ribs on its flanks and the small clearance for the optics.
function checkHardware(key, u, y, z) {
  const r = 2251 - z
  const within = (x, y, z, dx, dy, dz, trim = 0) => {
    const a = dx * 0.5 - Math.abs(x),
      b = dy * 0.5 - Math.abs(y)
    return a >= -0.015 && b >= -0.015 && a + b >= trim - 0.015 && Math.abs(z) <= dz * 0.5 + 0.015
  }
  if (key === 'carriage' || key === 'balcony') {
    const x = u + 296
    if (
      within(x, r - 2396, y, 974, 229, 324, 22) ||
      within(x - 493, r - 2330, y, 168, 102, 180) ||
      within(x - 582, r - 2330, y, 19, 34, 104)
    )
      return true
    for (const a of [0.054, -0.054]) {
      const depth = Math.cos(a) * r + Math.sin(a) * y,
        offset = Math.cos(a) * y - Math.sin(a) * r
      if (within(x, depth - 2297, offset, 724, 119, 39) || within(x, depth - 2388, offset, 838, 94, 133))
        return true
    }
    return false
  }
  if (key === 'bookend' || key === 'workshop') return within(u + 513.75, r - 2407, y, 1160, 312, 88, 42)
  if (key === 'beacon' || key === 'shutters') {
    return [0, -358, 358].every(
      (k) =>
        within(u + k, r - 2407, y, 1160, 312, 88, 42) ||
        within(u + k, r - 2246, y, 997, 16, 86) ||
        within(u, r - 2237, y, 101, 14, 52),
    )
  }
  return true
}

const bytes = await readFile(new URL('../web/media/linings.bin', import.meta.url))
const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const stock = readLining(data)
const layout = roomPlan(panels)
assert.throws(() => readLining(data.slice(0, -4)))
const raised = data.slice(0)
// A valid vertex count with a forged Z coordinate must not open the lock.
new DataView(raised).setInt16(8 + 36 + 4, 24500, true)
assert.throws(() => readLining(raised))
const counts = {},
  p = new Vector3()
let checked = 0,
  labels = 0
for (const [key, rows] of Object.entries(layout)) {
  counts[key] = rows.length
  const { pos } = stock.get(key)
  const hardware = ['carriage', 'balcony', 'beacon', 'shutters', 'bookend', 'workshop'].includes(key)
  for (let i = 0; i < pos.length; i += 3) {
    if (hardware) assert(checkHardware(key, pos[i], pos[i + 1], pos[i + 2]), key + ' exceeds the sealed hull')
  }
  for (const { seat, socket, mark } of rows) {
    assert(seat.determinant() > 0)
    if (key === 'shield' && mark >= 0) {
      assert(Number.isInteger(mark) && mark < 16)
      labels++
    }
    for (let i = 0; i < pos.length; i += 3) {
      p.fromArray(pos, i).applyMatrix4(seat)
      assert(socket.containsPoint(p))
      p.multiplyScalar(liftRadius)
      // No room reaches the open shipping lane or either train.
      if (hardware) {
        assert(Math.abs(Math.abs(p.x) - 8900) <= 592.01)
        assert(Math.hypot(p.y - fairway, p.z) > 2229.98)
      } else if (Math.abs(p.x) > 4000) assert(Math.hypot(p.y - fairway, p.z) > 2517.99)
      else {
        assert(Math.abs(Math.abs(p.x) - 527) > 75)
        assert(Math.hypot(p.y - fairway, p.z) > 2765.64)
      }
      checked++
    }
  }
}
assert.equal(
  counts.shield + counts.gallery + counts.bellows + counts.brake + counts.socket + counts.deflector,
  884,
)
assert.equal(counts.beacon, 110)
assert.equal(counts.bookend, 44)
assert.equal(counts.carriage, 44)
assert.equal(counts.workshop, counts.bookend)
// The fitted parts live at their parent's 44 actual seats. Test all
// vertices against both the cut corners and the original traffic lane.
const revision = stock.get('bookend').revision
const gearBytes = await readFile(new URL('../web/media/dockgear.bin', import.meta.url))
const gearData = gearBytes.buffer.slice(gearBytes.byteOffset, gearBytes.byteOffset + gearBytes.byteLength)
const gear = readDockGear(gearData, revision)
assert.throws(() => readDockGear(gearData, revision + 1))
assert.throws(() => readDockGear(gearData.slice(0, -1), revision))
const misplaced = gearData.slice(0)
new DataView(misplaced).setInt16(16 + 8 + 36 + 4, 320, true)
assert.throws(() => readDockGear(misplaced, revision), /outside its socket/)
assert(gear.index.length / 3 > 30000 && gear.light.length === (gear.pos.length / 3) * 4)
const channels = [0, 0, 0, 0]
for (let k = 0; k < gear.light.length; k++) if (gear.light[k] > 6) channels[k % 4]++
assert(channels.every((k) => k > 330))
let fitted = 0
for (let k = 0; k < gear.pos.length; k += 3) {
  assert(checkHardware('workshop', gear.pos[k], gear.pos[k + 1], gear.pos[k + 2]))
  for (const { seat, socket } of layout.workshop) {
    p.fromArray(gear.pos, k).applyMatrix4(seat)
    assert(socket.containsPoint(p))
    p.multiplyScalar(liftRadius)
    assert(Math.abs(Math.abs(p.x) - 8900) <= 592.01 && Math.hypot(p.y - fairway, p.z) > 2229.98)
    fitted++
  }
}
console.log('Fitted deck', { fitted, channels, revision })
assert.equal(counts.shutters, counts.beacon)
assert.equal(counts.balcony, counts.carriage)
assert.equal(counts.yoke, counts.deflector)
assert.equal(counts.rack, counts.shield)
assert.equal(counts.pumps, counts.bellows)
assert.equal(counts.platform, counts.gallery)
assert.equal(counts.switches, counts.brake)
assert(labels > 48)
console.log('Lining check', zones, counts, { checked, labels, worst })
await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(884, 568, 0)
    const p = await surfaceKit(live, errors)
    let requests = 0
    const trials = {}
    for (const part of ['baylight', 'dockgear']) {
      trials[part] = 0
      await p.route('**/media/' + part + '.bin', (r) => {
        if (++trials[part] === 1)
          return r.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.alloc(64) })
        return r.continue()
      })
    }
    await p.route('**/media/linings.bin', (r) => {
      if (++requests <= 3)
        return r.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from('SWCP') })
      return r.continue()
    })
    const far = await p.evaluate(async () => {
      const { skyTerminal } = await import('./skyterminal.js')
      const hall = skyTerminal()
      const ok = await hall.userData.lining
      hall.userData.release()
      return ok
    })
    assert.equal(far, false)
    assert.equal(requests, 0)
    const closed = await p.evaluate(async () => {
      const { skyTerminal } = await import('./skyterminal.js')
      const hall = skyTerminal({ face: [36000, 9000] })
      const shell = hall.getObjectByName('Tidal lift / Freight bore')
      const state = [
        await hall.userData.lining,
        shell.geometry.attributes.passivation.version === 0,
        shell.geometry.attributes.position.count,
        !!hall.getObjectByName('Tidal lift / Service rooms'),
      ]
      hall.userData.release()
      return state
    })
    assert.deepEqual(closed, [false, true, 99828 * 3, false])
    assert.equal(requests, 3)
    assert.deepEqual(trials, { baylight: 0, dockgear: 0 })
    const result = await p.evaluate(async () => {
      const T = await import('three')
      const { skyTerminal } = await import('./skyterminal.js')
      const { exposeStructures, releaseSun } = await import('./sundial.js')
      const { plateStock } = await import('./casttextures.js')
      const make = () => skyTerminal({ face: [36000, 9000] })
      const cancelled = make(),
        hall = make()
      cancelled.userData.release()
      if (await cancelled.userData.lining) throw Error('late stock installed')
      const shell = hall.getObjectByName('Tidal lift / Freight bore')
      const finish = shell.geometry.attributes.passivation
      const original = finish.array.slice()
      const ready = await Promise.all([
        hall.userData.lining,
        hall.userData.fittings,
        hall.userData.ready,
        plateStock().ready,
        shell.material.userData.ready,
      ])
      if (!ready.flat().every(Boolean)) throw Error('missing hardware')
      const branch = hall.getObjectByName('Tidal lift / Service rooms')
      const paint = branch.children[0].material
      if (!(await paint.userData.ready).every(Boolean)) throw Error('missing thermal finish')
      const compile = paint.onBeforeCompile
      let film, wear, sockets, pool
      paint.onBeforeCompile = (shader, renderer) => {
        compile.call(paint, shader, renderer)
        film = shader.uniforms.swScuff.value
        wear = shader.uniforms.swWorn.value
        sockets = shader.uniforms.swLit
        pool = shader.uniforms.swPool.value
      }
      const w = 878,
        h = 540
      const scene = new T.Scene(),
        cam = new T.PerspectiveCamera(49, w / h, 0.003, 150)
      const gl = new T.WebGLRenderer({ antialias: true })
      gl.setSize(w, h)
      const ctx = gl.getContext()
      const key = new T.DirectionalLight(0xffe5c3, 3.6)
      key.position.set(-1, 1.1, 1.73)
      hall.scale.setScalar(16.384)
      hall.quaternion.identity()
      scene.add(hall, key, new T.HemisphereLight(0xcddfff, 0x484056, 0.75))
      scene.updateMatrixWorld()
      const observe = (x, y, z, a, b, c) => {
        cam.position.set(x, y, z)
        cam.lookAt(a, b, c)
        cam.updateMatrixWorld()
      }
      const frame = () => {
        exposeStructures(gl, scene, key, { half: 0.006 })
        gl.render(scene, cam)
        const pixels = new Uint8Array(w * h * 4)
        ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels)
        if (ctx.getError() || ctx.isContextLost()) throw Error('invalid room frame')
        return pixels
      }
      const difference = (a, b) => {
        let hits = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >= 4)
            hits++
        return hits
      }
      hall.userData.animate(30)
      const hidden = finish.array.slice()
      const changes = [],
        renders = [],
        samples = []
      let covers = 0
      for (let i = 0; i < hidden.length; i += 2) if (hidden[i] < 0) covers++
      for (const where of [
        [1.16, 6.045, 1.59, 0.31, 6.48, 2.13],
        [10.38, 6.015, -1.983, 5.15, 5.728, -2],
        [8.7, 4.34, -1.85, 9.11, 4.52, -2.55],
        [8.15, 5.24, -1.86, 9.46, 4.975, -2.93],
        [9.58, 5.912, -2.12, 9.467, 5.905, -2.168],
      ]) {
        observe(...where)
        const actual = frame()
        renders.push([gl.info.render.calls, gl.info.render.triangles])
        if (wear?.x !== 1 || film?.image.width !== 1254) throw Error('missing ceramic scan')
        wear.x = 0
        const clean = frame()
        samples.push(difference(actual, clean))
        wear.x = 1
        branch.visible = false
        finish.copyArray(original)
        finish.needsUpdate = true
        const flat = frame()
        finish.copyArray(hidden)
        finish.needsUpdate = true
        branch.visible = true
        const same = frame()
        changes.push([difference(actual, flat), difference(actual, same)])
      }
      if (!(await paint.userData.lights) || !(await paint.userData.outfit)) throw Error('unlit deck')
      const fitted = branch.getObjectByName('Socket / dockgear')
      const trays = ['bookend', 'workshop'].map((k) => branch.getObjectByName('Socket / ' + k))
      if (pool.image.width !== 2048 || !sockets.value) throw Error('wrong light field')
      for (const { geometry: g } of trays) {
        const coords = g.attributes.lightUV
        if (coords.count !== g.attributes.position.count || !coords.array.some(Boolean)) throw Error('lost charts')
      }
      observe(9.481031, 5.905997, -2.174063, 9.46495, 5.905001, -2.180893)
      const lit = frame()
      if (fitted.count !== 1) throw Error('unresolved dolly ' + fitted.count)
      sockets.value = 0
      const local = difference(lit, frame())
      sockets.value = 1
      const count = fitted.geometry.index.count
      fitted.geometry.setDrawRange(0, 0)
      const gear = difference(lit, frame())
      fitted.geometry.setDrawRange(0, count)
      if (difference(lit, frame())) throw Error('unstable lamp pass')
      const counts = () => branch.children.reduce((n, m) => n + (m.visible ? m.count : 0), 0)
      observe(0, 4.75, 0, 0, 7.58, 0)
      frame()
      const near = counts()
      if (fitted.count || fitted.visible) throw Error('remote short-range gear')
      observe(0, 4.75, -67, 0, 4.75, 0)
      frame()
      const distant = counts()
      observe(0, 4.75, -141, 0, 4.75, 0)
      const remote = frame()
      const exterior = counts()
      finish.copyArray(original)
      finish.needsUpdate = true
      const farDiff = difference(remote, frame())
      finish.copyArray(hidden)
      finish.needsUpdate = true
      cam.zoom = 3
      cam.updateProjectionMatrix()
      frame()
      const resolved = counts()
      cam.zoom = 1
      cam.updateProjectionMatrix()
      observe(0, 4.75, -67, 0, 4.75, -100)
      frame()
      const behind = counts()
      const before = gl.info.memory.geometries
      let removed = 0
      for (const m of branch.children) {
        m.addEventListener('dispose', () => removed++)
        m.geometry.addEventListener('dispose', () => removed++)
      }
      branch.children[0].material.addEventListener('dispose', () => removed++)
      hall.userData.release()
      releaseSun(gl)
      const after = gl.info.memory.geometries
      if (film.image.width || pool.image.width) throw Error('surface leak')
      gl.dispose()
      return {
        changes,
        renders,
        local,
        gear,
        samples,
        near,
        distant,
        exterior,
        farDiff,
        resolved,
        behind,
        covers,
        removed,
        before,
        after,
      }
    })
    console.log(result)
    assert.equal(requests, 4)
    assert.equal(result.covers, 285 * 6 + 22 * (300 + 228 + 144))
    for (const [pixels, repeat] of result.changes) assert(pixels > 500 && repeat === 0)
    assert(result.samples.every((x) => x > 120))
    assert.deepEqual(trials, { baylight: 2, dockgear: 2 })
    assert(result.local > 10000 && result.gear > 2800)
    assert.equal(result.removed, 2 * (stock.size + 1) + 1)
    assert.equal(result.distant, 884 + 110 + 44 + 44)
    assert.equal(result.exterior, 0)
    assert.equal(result.farDiff, 0)
    assert.equal(result.resolved, 1082)
    assert.equal(result.behind, 0)
    assert(result.near > 0 && result.near < 884)
    assert(result.after < result.before)
    await p.close()
    assert.deepEqual(errors, [])
    console.log('PASS sealed inspection covers, grip and race clearance, retry, part culling and release')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
