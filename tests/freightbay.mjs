import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { readFreight } from '../web/freightbay.js'
import { Crust, rangeBearing, scatter } from '../web/crust.js'

const raw = await readFile(new URL('../web/media/descent/freightbay.bin', import.meta.url))
const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const kit = readFreight(data)
assert.ok(data.byteLength < 1e6)
assert.throws(() => readFreight(data.slice(0, -2)))
for (const [from, n] of [
  [44, 2],
  [50, 3],
  [57, 1],
]) {
  const bad = data.slice(0)
  const block = new Uint8Array(bad, from, n)
  block.fill(from === 57 ? 3 : 0)
  if (from === 44) block[1] = 127
  assert.throws(() => readFreight(bad))
}
let triangles = 0,
  points = 0
for (const [key, { pos, index, code }] of kit) {
  const count = key === 'lockset' ? 7 : 1
  triangles += (index.length * count) / 3
  points += (pos.length * count) / 3
  if (key === 'lockset') assert.ok(code.includes(1))
  else assert.ok(code.includes(2))
}
assert.equal(triangles, 38728)
const charts = await chartworld('terrainProof')
for (const [chart, rows] of charts) {
  const c = new Crust(chart)
  const at = chart.sites[0].at
  const check = (o) => {
    const { az, range } = rangeBearing(at, o.at, c.R)
    assert.ok(Math.hypot(range * Math.sin(az) - 74, range * Math.cos(az) - 42) < 0.00001)
    assert.deepEqual([o.rise, o.width], [26, 19])
  }
  const bay = (o) => o.kind === 5 && o.salt === 1
  check(rows[0][4].find(bay))
  const visible = []
  scatter(c, at, 136, (o) => {
    if (bay(o)) visible.push(o)
  })
  assert.equal(visible.length, 1)
  check(visible[0])
}
const chart = charts.find(([c]) => c.terrain === 7)[0]
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1152, 734, 0)
    let requests = 0
    p.on('request', (r) => {
      if (r.url().endsWith('/freightbay.bin')) requests++
    })
    const result = await p.evaluate(async (chart) => {
      const T = await import('three')
      const { surveyPort, portMesh } = await import('./rangeport.js')
      const { Crust } = await import('./crust.js')
      const check = (ok, label) => {
        if (!ok) throw Error(label)
      }
      const scene = new T.Scene()
      scene.add(new T.HemisphereLight(0xd7edff, 0x836c5d, 1.2))
      const gl = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
      const width = 432,
        height = 252
      gl.setSize(width, height, false)
      gl.toneMapping = T.ACESFilmicToneMapping
      const ctx = gl.getContext()
      const cam = new T.PerspectiveCamera(39, width / height, 0.041, 5000)
      const pieces = await portMesh()
      const cabPiece = pieces.find((q) => q.name === 'tug')
      check(cabPiece.geometry.index.count === 132, 'cab shell')
      const c = new Crust(chart)
      const site = chart.sites[0]
      const state = { at: site.at, height: site.h + 80, phase: 'air', skids: 73, surface: { site: 0 } }
      const sky = {
        storm: { value: new T.Vector4() },
        daylight: { value: new T.Vector3(0.65, 0.673, 0.277) },
        skyLevel: { value: 1 },
        flurry: {
          value: new T.Vector4(0, 0, 0, 210),
          mantleMap: { value: null },
          adhesion: { value: new T.Vector2() },
        },
      }
      const port = surveyPort(c, pieces, (t) => gl.initTexture(t), sky)
      scene.add(port.root)
      const part = (key) => port.root.getObjectByName('Hangar / ' + key)
      const cab = part('cab')
      const steel = cab.material
      let u
      const compile = steel.onBeforeCompile
      steel.onBeforeCompile = function (s, ...args) {
        compile.call(this, s, ...args)
        u = s.uniforms
      }
      await port.prime(state)
      await steel.userData.ready
      function pose(h = 80, t = 0, zoom = 1) {
        port.update(site.at, site.h + h, t, state, true, 0.54, zoom)
        port.root.matrix.identity()
        port.root.children[0].position.y = 0
        port.yardFrame.value.identity()
        port.root.updateMatrixWorld(true)
      }
      pose(980)
      check(!part('load deck') && cab.castShadow && !steel.transparent, 'far shell')
      pose(520)
      check(part('load deck')?.visible === false, 'hangar preloaded for a cold approach')
      const pending = port.freight.start()
      check(
        pending === port.freight.start() && (await pending).every(Boolean),
        'shared bay assembly and occlusion',
      )
      const deck = part('load deck'),
        crane = part('reeving')
      check(!deck.visible && !crane.visible && cab.material === steel, 'dormant stock')
      pose(315)
      check(deck.visible && crane.visible && cab.material.transparent && !cab.castShadow, 'detailed cabin')
      pose(348)
      check(deck.visible, 'band out')
      pose(370)
      check(!deck.visible && cab.material === steel && cab.castShadow, 'coarse again')
      pose(348)
      check(!deck.visible, 'band in')
      pose(980, 0, 5)
      check(deck.visible && crane.visible, 'lens at a distance')
      pose()
      const glass = cab.material
      let clearance = 19,
        total = 0
      for (const item of [deck, crane]) {
        const g = item.geometry
        total += g.index.count / 3
        check(g.index.array instanceof Uint16Array && g.attributes.position.count < 65536, '16 bit indices')
        const pos = g.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const reach = Math.abs(pos.getX(i)) + (item === crane ? 4.61 : 0)
          clearance = Math.min(clearance, 19 - Math.hypot(reach, pos.getZ(i)), 26 - pos.getY(i))
        }
      }
      const at = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(deck.matrixWorld)
      function aim(x, y, z, X, Y, Z, fov) {
        cam.position.copy(at(x, y, z))
        cam.lookAt(at(X, Y, Z))
        cam.fov = fov
        cam.updateProjectionMatrix()
      }
      function shoot() {
        gl.render(scene, cam)
        const a = new Uint8Array(width * height * 4)
        ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, a)
        check(!ctx.getError(), 'GL')
        return a
      }
      function diff(a, b) {
        let pixels = 0
        for (let i = 0; i < a.length; i += 4)
          if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) pixels++
        return pixels
      }
      aim(-14.26, 2.98, -0.26, -2.336, 1.71, -0.773, 40)
      const floor = shoot()
      const mask = u.bayGrid.value
      check(mask.isData3DTexture && mask.image.data.length === 192 * 96 * 160, 'contact field')
      u.bayState.value.x = 0
      const contact = diff(floor, shoot())
      u.bayState.value.x = 1
      check(diff(floor, shoot()) === 0, 'contact repeat')
      u.bayState.value.set(1, 0, -1, 0)
      const sweep = diff(floor, shoot())
      pose()
      deck.visible = false
      const equipment = diff(floor, shoot())
      deck.visible = true
      aim(-9.51, 2.61, -1.65, -4.56, 2.331, -2.191, 15)
      const cabView = shoot()
      cab.material = steel
      const glassPixels = diff(cabView, shoot())
      cab.material = glass
      check(!diff(cabView, shoot()), 'glass repeat')
      // Frame only the bonnet and grille under the roof. A wide lens
      // also sees the exposed yard through gaps behind the tractor.
      aim(-9.31, 1.672, -1.98, -6.41, 1.385, -1.98, 18)
      const dry = shoot()
      sky.flurry.value.y = 1
      sky.storm.value.z = 1
      const covered = diff(dry, shoot())
      sky.flurry.value.y = sky.storm.value.z = 0
      aim(-24, 13, 2, -10, 6, 1, 49)
      const exterior = shoot()
      sky.flurry.value.y = 1
      sky.storm.value.z = 1
      const exposed = diff(exterior, shoot())
      sky.flurry.value.y = sky.storm.value.z = 0
      aim(-11, 7.42, 1.27, 0, 9.6, 0.41, 31)
      const chain = shoot()
      const world = new T.Vector3()
      for (let i = 0; i <= 12; i++) {
        const t = (i * Math.PI) / (0.219 * 6)
        pose(80, t)
        const d = 4.61 * Math.sin(0.219 * t)
        check(crane.getWorldPosition(world).distanceTo(at(d, 0, 0)) < 0.0001, 'drum follows track')
      }
      pose(80, 6)
      const travel = diff(chain, shoot())
      pose()
      check(!diff(chain, shoot()), 'track repeat')
      let freed = 0
      for (const item of [glass, deck.geometry, crane.geometry, mask])
        item.addEventListener('dispose', () => freed++)
      port.dispose()
      check(freed === 4 && !deck.parent && !crane.parent && !u.bayGrid.value, 'dispose')
      gl.dispose()

      // Isolate a cold request. A broken download leaves the existing
      // glass and all coarse pieces intact, including in a workerless tab.
      const { hangar } = await import('./freightbay.js?retry')
      const fetchModel = window.fetch,
        worker = window.Worker
      const blank = new T.Group(),
        hoist = new T.Group()
      const skin = new T.MeshStandardMaterial()
      const windshield = new T.Mesh(undefined, skin)
      let failed = 0
      function approach() {
        const bay = hangar(blank, skin)
        bay.attach(windshield)
        bay.update(hoist, 65, 0, 3)
        return bay
      }
      try {
        window.Worker = undefined
        window.fetch = (url, opts) => {
          if (String(url).endsWith('/freightbay.bin')) {
            failed++
            return Promise.resolve(new Response(new Uint8Array(133)))
          }
          return fetchModel(url, opts)
        }
        const stale = approach()
        check((await stale.start()).every((v) => !v) && failed === 3, 'bad download')
        check(
          windshield.material === skin && !blank.children.length && !hoist.children.length,
          'restore coarse',
        )
        stale.dispose()
        window.fetch = fetchModel
        const pending = approach()
        const late = pending.start()
        pending.dispose()
        check(
          (await late).every((v) => !v) && !blank.children.length && !hoist.children.length,
          'late delivery',
        )
        const fresh = approach()
        const [field, parts] = await fresh.start()
        check(
          !field && parts && blank.children.length === 1 && hoist.children.length === 1,
          'workerless recovery',
        )
        fresh.dispose()
        skin.dispose()
        windshield.geometry.dispose()
      } finally {
        window.fetch = fetchModel
        window.Worker = worker
      }
      return {
        total,
        clearance,
        contact,
        sweep,
        equipment,
        glassPixels,
        covered,
        exposed,
        travel,
        freed,
        failed,
      }
    }, chart)
    console.log({ triangles, points, requests, ...result })
    assert.equal(triangles, result.total)
    assert.ok(result.clearance > 3)
    assert.equal(requests, 2)
    assert.ok(result.contact > 4000 && result.equipment > 6000 && result.sweep > 60)
    assert.ok(result.glassPixels > 8000 && result.travel > 1600)
    assert.ok(result.exposed > 10000 && result.covered === 0)
    assert.deepEqual(errors, [])
    console.log('PASS cargo doors, wheel contacts, weather cover, cab glass, crane travel and late disposal')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
