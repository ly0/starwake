// Three coloured channels separate the primary, the planet and a deck
// light. The source, a box and the receiver form an exactly soluble test.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot, errors) => {
  const { p } = await pilot(1370, 860)
  const sample = await p.evaluate(async () => {
    const T = await import('three')
    const { yard, createStation, createGate } = await import('/architecture.js')
    const { exposeStructures, shadowData, guardWidth, releaseSun } = await import('/sundial.js')
    const { linkAxis, mountGate } = await import('/gateaxis.js')
    const renderer = new T.WebGLRenderer({ antialias: false })
    const W = 1024
    renderer.setSize(W, W)
    const camera = new T.OrthographicCamera(-1.024, 1.024, 1.024, -1.024, 0.1, 20)
    camera.up.set(0, 0, -1)
    camera.position.set(0, 5, 0)
    camera.lookAt(0, 0, 0)
    const scene = new T.Scene()
    const rgb = new T.WebGLRenderTarget(W, W)
    renderer.setRenderTarget(rgb)
    const key = new T.DirectionalLight(0xff0000, 4)
    const blue = new T.DirectionalLight(0x0000ff, 0.7)
    blue.position.set(0, 1, 0)
    scene.add(blue, key)
    const make = yard(30868)
    make.metal.box(0, -50, 0, 1600, 100, 1400, 0xededed)
    make.metal.box(0, 300, 0, 120, 100, 180, 0xededed)
    make.light.box(-300, 4, -44, 40, 5, 20, 0x00ff00)
    make.lamp([420, 30, -400], 0xffffff, 2)
    const model = make.finish()
    const steel = model.children[0].children[0]
    steel.material.map = null
    steel.material.emissiveMap = null
    steel.material.emissive.set(0)
    scene.add(model)
    const at = (x, z = 0) => {
      const out = new Uint8Array(4)
      renderer.readRenderTargetPixels(
        rgb,
        Math.floor(512 + x / 2),
        Math.floor(512 - z / 2),
        1,
        1,
        out,
      )
      return [...out.slice(0, 3)]
    }
    const data = []
    function draw(x, theta = 0, compact = false) {
      key.position.set(x, 1, 0)
      const cell = exposeStructures(renderer, scene, key, { half: theta, compact })
      if (renderer.getRenderTarget() !== rgb) throw Error('wrong target')
      renderer.render(scene, camera)
      const line = new Uint8Array(401 * 4)
      renderer.readRenderTargetPixels(rgb, 312, 510, 401, 1, line)
      const red = [...line].filter((_, i) => i % 4 === 0)
      const halo = red.slice(30, 114).filter((r) => r > 6 && r < red[0] - 6).length
      data.push({
        x,
        theta,
        runs: cell.passes,
        left: at(-300),
        right: at(300),
        lamp: at(-300, -44),
        min: Math.min(...red),
        halo,
      })
    }
    draw(1)
    camera.position.set(0.15, 5, 0.2)
    camera.lookAt(0, 0, 0)
    draw(1)
    camera.position.set(0, 5, 0)
    camera.lookAt(0, 0, 0)
    draw(-1)
    draw(1, 0.08)
    draw(1, 0, true)
    key.intensity = 0
    draw(1)
    key.intensity = 4
    scene.remove(model)
    const models = []
    const { stationDesignCount: yardCount } = await import('/harbours.js')
    for (const i of Array.from({length: yardCount + 3}, (_, i) => i)) {
      const body = i < yardCount ? createStation(i) : createGate(i - yardCount)
      if (i >= yardCount) mountGate(body, linkAxis(0, 34))
      else body.rotation.set(i * 0.0127, i * 0.31, i * 0.048)
      scene.add(body)
      key.position.set(Math.sin(i * 0.125), 0.74, Math.cos(i * 0.952))
      const cell = exposeStructures(renderer, scene, key, { half: 0.00435 })
      let n = 0,
        coord = 0,
        normal = 0
      body.traverse((mesh) => {
        const u = shadowData(mesh.material)
        if (!u) return
        n++
        const pos = mesh.geometry.attributes.position
        const point = new T.Vector3()
        const m = new T.Matrix4().extractRotation(mesh.matrixWorld)
        const source = u.sourceLocal.value.clone().transformDirection(m)
        normal = Math.max(normal, source.distanceTo(key.position.clone().normalize()))
        for (let k = 0; k < pos.count; k++) {
          point.fromBufferAttribute(pos, k).applyMatrix3(u.sunProjection.value)
          coord = Math.max(coord, Math.abs(point.x), Math.abs(point.y), Math.abs(point.z))
        }
        if (
          u.stellarIndex.value !== 1 ||
          !u.sunDepth.value.isDepthTexture ||
          !(guardWidth(mesh.geometry) > 100)
        )
          throw Error('incomplete structure rig')
      })
      renderer.render(scene, camera)
      const err = renderer.getContext().getError()
      models.push({ i, n, coord, normal, err, seen: cell.registered })
      scene.remove(body)
      body.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
    }
    releaseSun(renderer)
    rgb.dispose()
    renderer.dispose()
    return { data, models }
  })
  console.log(JSON.stringify(sample.data))
  const [left, rolled, right, wide, saver, dark] = sample.data
  assert.deepEqual(
    sample.data.map((r) => r.runs),
    [1, 1, 2, 3, 4, 4],
  )
  for (const row of [left, rolled, wide, saver]) {
    assert.ok(row.left[0] + 60 < row.right[0])
    assert.ok(row.left[2] > 30)
    assert.ok(row.lamp[1] > 180)
  }
  assert.ok(right.left[0] > right.right[0] + 60)
  assert.ok(dark.right[0] === dark.left[0] && dark.right[0] <= 1)
  assert.ok(dark.lamp[1] > 180 && dark.left[2] > 35 && dark.left[2] < 250)
  assert.ok(Math.abs(left.left[2] - dark.left[2]) < 2)
  assert.ok(wide.halo > left.halo)
  for (const m of sample.models) {
    assert.equal(m.err, 0)
    assert.ok(m.coord < 0.49 && m.normal < 1e-6 && m.n === 1 && m.seen === 1, JSON.stringify(m))
  }
  console.log('PASS', sample.models.length, 'models, filtered solar beam and independent work lights')
  assert.deepEqual(errors, [])
})
