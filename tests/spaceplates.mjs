// Verify the developed surfaces in metres, then fly a camera alongside
// each use of the stock. The distant atmospheric silhouette is tested
// before entering the orbital grid to catch accidental prefetch.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { headhouseFrame, liftRadius } from '../web/skyliftframe.js'
import { Vector3 } from 'three'

const { points, plateMetres } = headhouseFrame()
assert.equal(plateMetres.length * 3, points.length * 4)
const a = new Vector3(),
  b = new Vector3(),
  c = new Vector3()
let min = 1,
  max = 1
for (let i = 0, j = 0; i < points.length; i += 9, j += 12) {
  for (let k = j; k < j + 12; k += 4) {
    assert(
      Math.abs(plateMetres[k]) <= plateMetres[k + 2] && Math.abs(plateMetres[k + 1]) <= plateMetres[k + 3],
    )
    assert.equal(plateMetres[k + 2], plateMetres[j + 2])
    assert.equal(plateMetres[k + 3], plateMetres[j + 3])
  }
  a.fromArray(points, i)
  b.fromArray(points, i + 3).sub(a)
  c.fromArray(points, i + 6).sub(a)
  const real = b.cross(c).length() * liftRadius * liftRadius
  const u = (k) => plateMetres[j + k * 4] - plateMetres[j],
    v = (k) => plateMetres[j + k * 4 + 1] - plateMetres[j + 1]
  const area = Math.abs(u(1) * v(2) - v(1) * u(2))
  const density = area / real
  assert(Number.isFinite(density) && density > 0)
  min = Math.min(min, density)
  max = Math.max(max, density)
}
console.log('Developed area over physical', min, max, points.length / 9)
assert(min > 0.97 && max < 1.03)
await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(854, 524, 0)
    const p = await surfaceKit(live, errors)
    const files = []
    p.on('request', (r) => {
      const f = new URL(r.url()).pathname.split('/').pop()
      if (['belly.webp', 'shielding.webp'].includes(f)) files.push(f)
    })
    await p.evaluate(async () => {
      const { skyTerminal } = await import('./skyterminal.js')
      const far = skyTerminal()
      const loaded = await far.userData.ready
      far.userData.release()
      if (!loaded) throw Error('missing far shadow')
    })
    assert.deepEqual(files, [])
    const result = await p.evaluate(async () => {
      const T = await import('three')
      const { skyTerminal } = await import('./skyterminal.js')
      const { exposeStructures, releaseSun } = await import('./sundial.js')
      const { plateStock } = await import('./casttextures.js')
      const gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
      const w = 842,
        h = 516
      gl.setSize(w, h)
      const ctx = gl.getContext()
      const world = new T.Scene(),
        cam = new T.PerspectiveCamera(49, w / h, 0.003, 190)
      const make = () => skyTerminal({ face: [36000, 9000] })
      const hall = make(),
        other = make()
      const shell = hall.getObjectByName('Tidal lift / Freight bore')
      const [near, second, fixed, fittings, otherArm, secondary] = await Promise.all([
        hall.userData.ready,
        other.userData.ready,
        plateStock().ready,
        hall.userData.fittings,
        other.userData.fittings,
        shell.material.userData.ready,
      ])
      if (!near || !second || !fixed.every(Boolean) || !fittings || !otherArm || !secondary.every(Boolean))
        throw Error('Missing orbital stock')
      const uniforms = {}
      const compile = shell.material.onBeforeCompile
      shell.material.onBeforeCompile = (shader, ...args) => {
        compile(shader, ...args)
        Object.assign(uniforms, shader.uniforms)
      }
      hall.quaternion.identity()
      hall.scale.setScalar(16.384)
      world.add(hall, new T.HemisphereLight(0xcddfff, 0x484056, 0.69))
      const primary = new T.DirectionalLight(0xffe5c3, 3.6)
      primary.position.set(-1, 1.1, 1.73)
      const fill = new T.DirectionalLight(0xffdab0, 2.14)
      fill.position.set(-1, 0.34, -1.23)
      world.add(primary, fill)
      hall.userData.animate(20)
      const capture = () => {
        gl.render(world, cam)
        const data = new Uint8Array(w * h * 4)
        ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, data)
        if (ctx.getError()) throw Error('capture error')
        return data
      }
      function diff(a, b) {
        let count = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >= 4)
            count++
        return count
      }
      const places = {
        joint: [15.118, -3.16, 2.12, 14.77, -3.65, 0.03],
        transfer: [1.16, 6.045, 1.59, 0.31, 6.48, 2.13],
        bore: [10.38, 6.015, -1.983, -3.14, 5.728, -1.1],
        shadow: [-3.82, -17.1, 7.1, 0, -4.88, 0.12],
      }
      const sweeps = {}
      for (const [id, [x, y, z, u, v, q]] of Object.entries(places)) {
        cam.position.set(x, y, z)
        cam.lookAt(u, v, q)
        world.updateMatrixWorld()
        exposeStructures(gl, world, primary, { half: 0.006 })
        gl.render(world, cam)
        const current = capture(),
          flags = uniforms.swSheets.value
        flags.x = 0
        const noIvory = capture()
        flags.y = 0
        const neither = capture()
        flags.x = flags.y = 1
        sweeps[id] = [diff(current, noIvory), diff(noIvory, neither), diff(current, capture())]
      }
      let closed = 0
      const maps = [uniforms.swShield.value, uniforms.swBelly.value]
      for (const t of maps) t.addEventListener('dispose', () => closed++)
      hall.userData.release()
      const live = closed
      other.userData.release()
      const released = maps.map((t) => t.image.width)
      releaseSun(gl)
      gl.dispose()
      return { sweeps, live, closed, released }
    })
    console.log(result)
    for (const [first, second, repeat] of Object.values(result.sweeps)) {
      assert(first > 1024 && second > 1024)
      assert.equal(repeat, 0)
    }
    assert.equal(result.live, 0)
    assert.equal(result.closed, 2)
    assert.deepEqual(result.released, [0, 0])
    assert.deepEqual(files.sort(), ['belly.webp', 'shielding.webp'])
    let attempts = 0
    await p.route('**/media/yards/belly.webp', (r) => {
      attempts++
      return r.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from('RIFF') })
    })
    const fallback = await p.evaluate(async () => {
      const { skyTerminal } = await import('./skyterminal.js')
      const model = skyTerminal({ face: [36000, 9000] })
      const hull = model.getObjectByName('Tidal lift / Freight bore')
      const ok = await hull.material.userData.ready
      const data = [...ok, await model.userData.ready, await model.userData.fittings]
      model.userData.release()
      return data
    })
    assert.deepEqual(fallback, [true, false, true, true])
    assert.equal(attempts, 3)
    await p.unroute('**/media/yards/belly.webp')
    // Leave during decoding. The next arrival should not inherit detached
    // bitmaps from the abandoned load.
    const late = await p.evaluate(async () => {
      const { orbitalStock } = await import('./surfacestock.js')
      const { MeshStandardMaterial } = await import('three')
      const m = new MeshStandardMaterial()
      const unloaded = orbitalStock(m)
      m.dispose()
      const next = new MeshStandardMaterial()
      const replacement = orbitalStock(next)
      const results = await Promise.all([m.userData.ready, next.userData.ready])
      results.push([unloaded.swSheets.value.x, replacement.swSheets.value.x])
      next.dispose()
      return results
    })
    assert.deepEqual(late, [
      [false, false],
      [true, true],
      [0, 1],
    ])
    await p.close()
    assert.deepEqual(errors, [])
    console.log('PASS metre coordinates, two orbital skins, stable shading and shared bitmap release')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
