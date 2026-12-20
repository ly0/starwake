import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(async (pilot, errors) => {
  const { p, snapshot } = await pilot(1366, 860)
  const report = await p.evaluate(async () => {
    const T = await import('three')
    const { postCasting, harborPlates } = await import('/portcast.js')
    const chart = await harborPlates()
    const types = [3, 6, 9, 12].map((n) =>
      chart.articles.find((a) => a.branch === 'fighter' && a.stats.count === n),
    )
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(32, 660 / 406, 0.001, 8)
    const engine = new T.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true })
    engine.setSize(1320, 812)
    const c = engine.domElement
    c.style = 'position:fixed; top:22px; left:22px; z-index:2147483000; display:block'
    document.body.appendChild(c)
    engine.setScissorTest(true)
    engine.setClearColor(0x071421)
    const key = new T.DirectionalLight(0xffebca, 4.6),
      fill = new T.DirectionalLight(0x9bedff, 3.1)
    key.position.set(-2, 1, -1)
    fill.position.set(2, 0.2, 2)
    scene.add(key, fill, new T.HemisphereLight(0xe1f4ff, 0x4b7195, 1.56))
    const result = []
    for (const [i, type] of types.entries()) {
      const hp = type.stats.hp + (type.stats.armor || 0),
        n = type.stats.count
      const actor = { kind: 'drone', variant: type.id, maxHp: n * hp }
      const visual = postCasting(actor, 0.082)
      visual.scale.setScalar(0.082)
      await visual.userData.loaded
      const data = visual.userData
      if (!data.squadronSize) throw Error('Missing squadron for ' + type.id)
      scene.add(visual)
      const records = []
      for (const [range, count] of [
        [3.8, n],
        [1.8, n],
        [0.29, n - 1],
        [0.29, n],
      ]) {
        data.read({ ...actor, maxHp: count * hp }, false)
        data.animate(1, 0.85)
        camera.position.set(-0.32, 0.84, 0.49).normalize().multiplyScalar(range)
        camera.lookAt(0, 0, 0)
        engine.setViewport(660 * (i % 2), 406 * (1 - (i >> 1)), 660, 406)
        engine.setScissor(660 * (i % 2), 406 * (1 - (i >> 1)), 660, 406)
        engine.render(scene, camera)
        const gl = engine.getContext()
        const rgba = new Uint8Array(660 * 406 * 4)
        gl.readPixels(660 * (i % 2), 406 * (1 - (i >> 1)), 660, 406, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
        let lit = 0
        for (let k = 0; k < rgba.length; k += 4)
          if (rgba[k] > 40 || rgba[k + 1] > 50 || rgba[k + 2] > 63) lit++
        records.push([
          data.squadronSize(),
          engine.info.render.calls,
          engine.info.render.triangles,
          lit,
          gl.getError(),
        ])
      }
      result.push({ n, records })
      scene.remove(visual)
      data.release()
    }
    window.releaseFleet = () => engine.dispose()
    return result
  })
  await snapshot('squadron')
  console.log(JSON.stringify(report))
  for (const { n, records } of report) {
    for (const [i, [visible, calls, triangles, lit, glerror]] of records.entries()) {
      assert.equal(visible, i === 2 ? n - 1 : n)
      assert.equal(glerror, 0)
      assert.equal(calls, i < 2 ? 1 : 2)
      if (i === 0) assert.equal(triangles, 12 * n)
      if (i === 1) assert(triangles > 12 * n && triangles < records[3][2] / 4)
      if (i > 1) assert(triangles >= 9000 * visible)
      assert(lit > (i > 1 ? 800 : i === 1 ? 20 : 4))
    }
  }
  await p.evaluate(() => window.releaseFleet())
  assert.deepEqual(errors, [])
  console.log('PASS Chrome fighter formations, LOD changes, attrition and plasma')
})
