// Draw through the station and gate materials in Chrome, including a
// named berth and a kilometre-scale inhabited deck on the night side.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(826, 534, 0)
    const p = await surfaceKit(live, errors)
    const files = []
    p.on('request', (r) => {
      const f = new URL(r.url()).pathname.split('/').pop()
      if (['shielding.webp', 'belly.webp', 'quarters.webp'].includes(f)) files.push(f)
    })
    const result = await p.evaluate(async () => {
      const T = await import('three')
      const { createStation, createGate } = await import('./architecture.js')
      const { exposeStructures, releaseSun } = await import('./sundial.js')
      const { plateStock } = await import('./casttextures.js')
      const { preparePlates } = await import('./rolledplate.js')
      const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
      const w = 832,
        h = 542
      renderer.setSize(w, h)
      const ctx = renderer.getContext()
      const scene = new T.Scene(),
        cam = new T.PerspectiveCamera(48, w / h, 0.00003, 18)
      const sun = new T.DirectionalLight(0xffe5c3, 3.4)
      sun.position.set(-1, 1.36, 1.73)
      scene.add(sun, new T.HemisphereLight(0xcddfff, 0x484056, 0.69))
      if (!(await plateStock().ready).every(Boolean)) throw Error('missing plates')
      async function build(group, size) {
        const mesh = group.children[0].children
        const shell = mesh.find((o) => o.geometry?.attributes.swPress)
        const lamps = mesh.find((o) => o.geometry?.attributes.swBank)
        const m = shell.material,
          compile = m.onBeforeCompile
        const shader = {}
        m.onBeforeCompile = (key, ...args) => {
          compile(key, ...args)
          Object.assign(shader, key.uniforms)
        }
        const [detail, body] = await Promise.all([group.userData.detail, m.userData.ready])
        if (!detail || body.length !== size || !body.every(Boolean)) throw Error('missing assembly')
        const axis = shell.geometry.attributes.swAxis
        for (let i = 0; i < axis.count; i += 4) {
          const a = axis.getX(i),
            b = axis.getY(i)
          if (Math.abs(a) + Math.abs(b) !== 1) throw Error('no deck axis')
          for (let j = 1; j < 4; j++)
            if (axis.getX(i + j) !== a || axis.getY(i + j) !== b) throw Error('partial deck rotation')
        }
        const { swBank, uv } = lamps.geometry.attributes
        let names = 0,
          lights = 0
        for (let i = 0; i < swBank.count; i += 4) {
          const board = swBank.getZ(i) === -1
          if (board) names++
          else lights++
          for (let j = i; j < i + 4; j++) {
            if (board !== Boolean(uv && (uv.getX(j) || uv.getY(j))))
              throw Error('name board masked by lighting')
            if (swBank.getZ(i) !== swBank.getZ(j)) throw Error('bank mismatch')
          }
        }
        group.userData.animate(20, 0)
        return { group, shell, lamps, shader, names, lights }
      }
      function free(view) {
        const obj = view.group
        scene.remove(obj)
        obj.traverse((o) => {
          o.material?.dispose()
          o.geometry?.dispose()
        })
      }
      const take = () => {
        renderer.render(scene, cam)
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
      function place(view, near) {
        scene.add(view.group)
        cam.position.set(-0.85, 0.83, 1.83)
        cam.lookAt(0, 0, 0)
        cam.updateMatrixWorld()
        scene.updateMatrixWorld()
        if (near) {
          const ray = new T.Raycaster()
          ray.setFromCamera(new T.Vector2(-0.027, -0.116), cam)
          const hit = ray.intersectObject(view.shell)[0]
          const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
          const side = cam.position.clone().sub(hit.point).normalize()
          if (n.dot(side) < 0) n.negate()
          cam.position.copy(hit.point).addScaledVector(n.lerp(side, 0.42).normalize(), 0.017)
          cam.lookAt(hit.point)
        }
        exposeStructures(renderer, scene, sun, { half: 0.006 })
        renderer.render(scene, cam)
      }
      function compare(view) {
        const full = take()
        const s = view.shader.swSheets.value,
          c = view.shader.swCabins.value
        const prev = c.x
        c.x = 0
        const shut = take()
        s.set(0, 0, 0)
        const bare = take()
        s.set(1, 1, 0)
        c.x = prev
        const repeat = take()
        return [diff(full, shut), diff(shut, bare), diff(full, repeat)]
      }
      const gate = await build(createGate(0), 2)
      place(gate, false)
      const relay = compare(gate)
      if (gate.shader.swQuarters.value) throw Error('uninhabited gate fetched living quarters')
      scene.remove(gate.group)
      const berth = await build(createStation(0, '第一航站'), 3)
      const reserve = await build(createStation(1, '第二航站'), 3)
      const rock = await build(createStation(2), 3)
      place(berth, true)
      const deck = compare(berth)
      const name = berth.lamps.material.map
      berth.group.userData.postName('外环 · 展望台')
      if (name !== berth.lamps.material.map || name.name !== '展望台') throw Error('stale or replaced sign')
      const maps = ['swShield', 'swBelly', 'swQuarters'].map((k) => berth.shader[k].value)
      const queued = new Set()
      preparePlates((t) => queued.add(t))
      await Promise.resolve()
      if (!maps.every((t) => queued.has(t))) throw Error('incomplete upload queue')
      const closes = []
      for (const map of maps) map.addEventListener('dispose', () => closes.push(map.name))
      free(berth)
      place(rock, false)
      const rockSkin = compare(rock)
      free(rock)
      const held = closes.length
      free(reserve)
      const retained = maps.map((t) => t.image.width)
      free(gate)
      const end = maps.map((t) => t.image.width)
      releaseSun(renderer)
      renderer.dispose()
      return {
        relay,
        deck,
        rockSkin,
        boards: berth.names,
        lights: berth.lights,
        held,
        closes,
        retained,
        end,
      }
    })
    console.log(result)
    assert.deepEqual(files.sort(), ['belly.webp', 'quarters.webp', 'shielding.webp'])
    assert(result.boards > 0 && result.lights > 0)
    assert(result.deck[0] > 2048)
    assert.equal(result.relay[0], 0)
    for (const [, panels, repeat] of [result.relay, result.deck, result.rockSkin]) {
      assert(panels > 512)
      assert.equal(repeat, 0)
    }
    assert.equal(result.held, 0)
    assert.deepEqual(result.retained, [1254, 1254, 0])
    assert.deepEqual(result.end, [0, 0, 0])
    assert.deepEqual(result.closes.sort(), files)
    // Some recessed decks have single-sided covers. Compare against a
    // separate intersectObjects query with the real station materials.
    const checked = await p.evaluate(async () => {
      const T = await import('three')
      const { createStation } = await import('./architecture.js')
      const { fixturePoint } = await import('./hardpoints.js')
      const ray = new T.Raycaster()
      let count = 0
      for (const type of [10, 15, 16]) {
        const port = createStation(type)
        const body = new T.Group()
        body.add(port)
        body.userData.solid = port
        await port.userData.detail
        body.position.set(-22.288, 13, 2.51)
        body.rotation.set(0.275, 1.788, 0.076)
        body.scale.setScalar(1.86)
        body.updateMatrixWorld()
        const solid = []
        port.traverseVisible((node) => {
          if (node.isMesh && node.material.visible && !node.material.transparent && node.material.depthWrite)
            solid.push(node)
        })
        const span = new T.Box3().setFromObject(port).getSize(new T.Vector3()).length()
        for (let k = 0; k < 10; k++) {
          const y = (2 * (k + 0.5)) / 10 - 1
          const r = Math.sqrt(1 - y * y)
          const axis = new T.Vector3(Math.cos(k * 2.399) * r, y, Math.sin(k * 2.399) * r)
          const source = body.position.clone().addScaledVector(axis, Math.max(20, 4 * span))
          const point = new T.Vector3(),
            normal = new T.Vector3()
          if (!fixturePoint({}, body, source, axis, false, point, normal))
            throw Error('Missed station ' + type)
          ray.set(source, point.clone().sub(source).normalize())
          const first = ray.intersectObjects(solid, false)[0]
          if (!first || first.point.distanceTo(point) > 1e-6 || normal.dot(ray.ray.direction) > 1e-6)
            throw Error('Contact on a hidden face of station ' + type + ' from direction ' + k)
          count++
        }
        port.traverse((obj) => {
          obj.material?.dispose()
          obj.geometry?.dispose()
        })
      }
      return count
    })
    assert.equal(checked, 30)
    console.log('PASS visible station contacts', checked)
    await p.route('**/quarters.webp', (r) =>
      r.fulfill({ status: 200, contentType: 'image/webp', body: 'broken' }),
    )
    const fallback = await p.evaluate(async () => {
      const { createStation } = await import('./architecture.js')
      const g = createStation(0)
      const flags = await g.children[0].children[0].material.userData.ready
      g.traverse((o) => {
        o.material?.dispose()
        o.geometry?.dispose()
      })
      return flags
    })
    assert.deepEqual(fallback, [true, true, false])
    await p.close()
    assert.deepEqual(errors, [])
    console.log('PASS station rooms, armour, signage, gate, bedrock and shared bitmap lifetimes')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
