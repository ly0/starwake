// Compare a GPU ringed image to the same image without rings. Measure
// elliptical annuli by intersecting each ray with a physical equatorial
// plane, including projection across the back of the all-sky camera.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p } = await pilot(1152, 744)
  const report = await p.evaluate(async () => {
    const { fieldAt } = await import('/parallax.js')
    const { skyEllipse } = await import('/hammer.js')
    const { optics } = await import('/telescope.js')
    const canvas = document.createElement('canvas')
    const view = optics(canvas, () => {}, 'hammer')
    const gl = canvas.getContext('webgl2')
    const w = 1072,
      h = 536
    const read = (f, l, bands) => {
      view.draw(f, l, 1, 1, null, bands)
      const data = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
      return data
    }
    const cases = []
    for (const [id, way] of [
      [64, 27],
      [0, 34],
      [64, 0],
      [0, 33],
    ]) {
      const field = fieldAt(id, way),
        q = field.byKey.get(field.home)
      const f = { ...field, discs: [q] }
      for (const cut of [false, true]) {
        const l = skyEllipse(q.yaw + (cut ? Math.PI : 0), w, cut || q.half > 0.5 ? 1 : 2)
        cases.push({ id, way, q, f, l, cut })
        read(f, l, null)
      }
    }
    await new Promise((r) => setTimeout(r, 1250))
    const report = []
    for (const { id, way, q, f, l, cut } of cases) {
      const a = read(f, l, null),
        b = read(f, l, true)
      const angle = 0.4 * Math.cos(id * 73 + 51 * q.way)
      const up = Math.cos(angle),
        side = Math.sin(angle)
      const distance = (q.n[0] * side + q.n[1] * up) * q.distance
      let band = 0,
        changed = 0,
        wrong = 0,
        west = 0,
        east = 0,
        extra = 0
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const pix = 4 * ((h - j - 1) * w + i)
          const delta =
            Math.abs(a[pix] - b[pix]) +
            Math.abs(a[pix + 1] - b[pix + 1]) +
            Math.abs(a[pix + 2] - b[pix + 2])
          if (delta > 3) extra++
          const ray = l.ray(i + 0.5, j + 0.5)
          if (!ray) continue
          const cos = ray[0] * q.n[0] + ray[1] * q.n[1] + ray[2] * q.n[2]
          if (cos > Math.cos(q.half + 0.02)) continue
          const d = distance / (ray[0] * side + ray[1] * up)
          const ratio = Math.hypot(...ray.map((v, k) => v * d - q.n[k] * q.distance)) / q.radius
          if (d > 0 && ratio > 1.39 && ratio < 1.59) {
            band++
            if (delta > 4) {
              changed++
              if (i < w / 2) west++
              else east++
            }
          } else if (delta > 4 && (d < 0 || ratio > 2.22 || ratio < 1.22)) wrong++
        }
      report.push({ id, way, cut, terrain: q.terrain, band, changed, west, east, extra, wrong })
    }
    view.close()
    return report
  })
  for (const t of report) {
    console.log(t.id, t.way, t.cut, t.band, t.changed, t.extra, t.wrong, t.west, t.east)
    assert.equal(t.wrong, 0)
    if (t.terrain === 7) assert.equal(t.extra, 0)
    else {
      assert.ok(t.band > 20 && t.changed > 0.95 * t.band)
      if (t.cut) assert.ok(t.west > 12 && t.east > 12)
    }
  }
  console.log('PASS all-sky annuli, centre, magnification, meridian, near field, clear comparison')
})
