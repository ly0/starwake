// Inspect the actual WebGL → Canvas composite. The camera changes,
// not the source positions or the test material.
import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p } = await pilot(1440, 890)
  const readings = await p.evaluate(async () => {
    const [{ worldPlate }, { observer }, { stars }, { plate }, { worlds }] = await Promise.all(
      ['worldplate', 'orbitalframe', 'galaxy', 'skycontrol', 'regions'].map(
        (k) => import('/' + k + '.js'),
      ),
    )
    const output = document.createElement('canvas')
    const w = (output.width = 360),
      h = (output.height = 288)
    const c = output.getContext('2d', { willReadFrequently: true })
    const all = []
    for (let k = 0; k < worlds.length; k++) {
      const s = stars.find((a) => a.bodies.some((_, i) => a.ways[i + 5][4] === k))
      const n = s.bodies.findIndex((_, i) => s.ways[i + 5][4] === k)
      const img = plate(worlds[k].map)
      await img.decode()
      const [x, y, z] = s.bodies[n],
        len = Math.hypot(x, y, z)
      const bright = observer(Math.atan2(-x, -y), Math.acos(-z / len))
      const dim = observer(Math.atan2(x, y), Math.acos(z / len))
      function sample(frame, r = 111, x = 184, y = 147) {
        c.clearRect(0, 0, w, h)
        const ok = worldPlate(c, s, n + 5, frame, x, y, r, w, h, () => {}, false)
        if (!ok) throw Error('unavailable GPU plate for ' + k)
        const data = c.getImageData(0, 0, w, h).data
        let pixels = 0,
          luma = 0,
          outside = 0,
          holes = 0,
          count = 0,
          hash = 0
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const u = i + 0.5 - x,
              v = j + 0.5 - y
            const rr = Math.hypot(u, v)
            const b = 4 * (j * w + i)
            const alpha = data[b + 3]
            if (rr < r - 2 && alpha < 235) holes++
            if (rr > r * 1.24 + 2 && alpha !== 0) outside++
            if (alpha >= 128) pixels++
            if (rr <= 0.74 * r) {
              luma += data[b] * 0.239 + data[b + 1] * 0.666 + data[b + 2] * 0.095
              count++
            }
            for (let l = 0; l < 4; l++) hash = Math.imul(hash ^ data[b + l], 16777619)
          }
        return { pixels, outside, holes, luma: luma / Math.max(1, count), hash }
      }
      const day = sample(bright),
        again = sample(bright),
        night = sample(dim)
      const cut = sample(bright, 124, 0, 142)
      const fill = sample(dim, 15000, 300, -140)
      const micro = sample(bright, 18, 49, 244)
      all.push({ k, day, again, night, cut, fill, micro })
    }
    return all
  })
  let pixels = 0
  for (const { k, day, again, night, cut, fill, micro } of readings) {
    assert.deepEqual(day, again, 'cached frame ' + k)
    assert.notEqual(day.hash, night.hash)
    assert.ok(day.luma > night.luma * 1.15, JSON.stringify({ k, day, night }))
    for (const [s, a] of [
      [day, Math.PI * 111 ** 2],
      [night, Math.PI * 111 ** 2],
      [cut, 0.5 * Math.PI * 124 ** 2],
      [fill, 360 * 288],
      [micro, Math.PI * 18 ** 2],
    ]) {
      assert.equal(s.outside, 0)
      assert.equal(s.holes, 0)
      assert.ok(
        Math.abs(s.pixels / a - 1) < (s === micro ? 0.17 : 0.055),
        JSON.stringify({ k, a, s }),
      )
      pixels += s.pixels
    }
    console.log('material', k, day.luma.toFixed(1), night.luma.toFixed(1), cut.pixels)
  }
  console.log(
    'PASS measured GPU lit and night hemispheres, cache identity, clipped limbs, full frame and chart scale',
    pixels,
  )
})
