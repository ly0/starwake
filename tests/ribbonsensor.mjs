// Compare actual framebuffer changes against independent ray/sphere
// intersections. No screenshots or instrument markings drive the test.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p } = await pilot(1280, 800)
  const report = await p.evaluate(async () => {
    const { fieldAt } = await import('/parallax.js')
    const { neighbourField } = await import('/neighbours.js')
    const { equator } = await import('/panoramic.js')
    const { optics } = await import('/telescope.js')
    const canvas = document.createElement('canvas')
    const model = optics(canvas, () => {}, true)
    const gl = canvas.getContext('webgl2')
    const cases = [
      [0, 0, 16, 7],
      [0, 5, 80, 5],
      [606, 12, 222, 12],
    ]
    const sensor = []
    function read(field, l) {
      model.draw(field, l, 1)
      const bytes = new Uint8Array(l.width * l.height * 4)
      gl.readPixels(0, 0, l.width, l.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      return bytes
    }
    const setups = cases.flatMap(([sector, way, id, body]) => {
      const field = neighbourField(fieldAt(sector, way))
      const sun = field.suns.get(id)
      const target = field.byKey.get('b' + body)
      return [true, false].map((wide) => {
        const lens = equator(sun.n, sun.gate.n, 894, 424, wide)
        read(field, lens)
        return { sector, way, id, field, sun, target, lens, wide }
      })
    })
    await new Promise((done) => setTimeout(done, 1600))
    for (const { sector, way, id, field, sun, target, lens: l, wide } of setups) {
      const sky = read({ ...field, discs: [] }, l)
      const body = read({ ...field, discs: [target] }, l)
      const { width: w, height: h, focal } = l
      let inside = 0,
        coloured = 0,
        outside = 0,
        unchanged = 0,
        rim = 0
      let top = 0,
        low = 0
      // Unproject each pixel centre with a separate spherical formula.
      const x = target.n.reduce((d, v, i) => d + l.r[i] * v, 0)
      const y = target.n.reduce((d, v, i) => d + l.u[i] * v, 0)
      const z = target.n.reduce((d, v, i) => d + l.f[i] * v, 0)
      const az = Math.atan2(x, z),
        el = Math.asin(y)
      const lat0 = Math.sin(el),
        lat1 = Math.cos(el)
      const delta = (p) => Math.max(...[0, 1, 2].map((k) => Math.abs(sky[p + k] - body[p + k])))
      for (let j = 0; j < h; j++) {
        const lat = (j + 0.5 - h * 0.5) / focal
        const a = Math.sin(lat) * lat0,
          b = Math.cos(lat) * lat1
        for (let i = 0; i < w; i++) {
          const lon = (i + 0.5 - w * 0.5) / focal
          const chord = a + b * Math.cos(lon - az)
          const off = Math.acos(Math.max(-1, Math.min(1, chord)))
          const edge = (off - target.half) * focal
          const lit = delta((w * j + i) * 4) > 2
          if (edge < -2) {
            inside++
            if (lit) coloured++
          }
          if (off > target.half * 1.45 + 4 / focal) {
            outside++
            if (!lit) unchanged++
          }
          if (Math.abs(edge) < 2 && lit) rim++
          if (Math.abs(edge) < 2 && j > h * 0.5 && lit) top++
          if (Math.abs(edge) < 2 && j <= h * 0.5 && lit) low++
        }
      }
      const spot = (p) => delta((Math.floor(h / 2) * w + Math.floor(p * w)) * 4)
      const ratio = sun.gap / l.cone
      sensor.push({
        id,
        sector,
        way,
        wide,
        inside,
        coloured,
        outside,
        unchanged,
        rim,
        top,
        low,
        atGate: spot(0.5 + ratio * 0.5),
        atStar: spot(0.5 - ratio * 0.5),
        door: sun.gate.shadow?.disc?.key,
        star: sun.shadow?.disc?.key,
      })
    }
    model.close()
    return sensor
  })
  for (const r of report) {
    console.log('ribbon exposure', JSON.stringify(r))
    assert(r.inside > 1000)
    assert(r.coloured > r.inside * 0.96)
    assert.equal(r.unchanged, r.outside)
    assert(r.rim > 40)
    assert.equal(r.atGate > 2, !!r.door)
    assert.equal(r.atStar > 2, !!r.star)
  }
  console.log('PASS independent planetary limb test, spherical wrap and real occultations')
})
