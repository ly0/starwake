// Independent WebGL framebuffer readback. Verify camera motion in pixels,
// with the line, star and UI layers excluded from the observation.
import assert from 'node:assert/strict'
export async function readPlume(p) {
  const r = await p.evaluate(async () => {
    const { drawPlume } = await import('/stardust.js')
    const { stars } = await import('/galaxy.js')
    const w = 512,
      h = 416,
      ox = 256,
      oy = 208,
      k = 0.5
    const panel = document.createElement('canvas')
    panel.width = w
    panel.height = h
    const ctx = panel.getContext('2d', { alpha: false, willReadFrequently: true })
    function paint(spin = 0, pitch = 0, opts = {}) {
      ctx.clearRect(0, 0, w, h)
      if (
        !drawPlume(
          ctx,
          {
            w,
            h,
            ox,
            oy,
            k,
            pixel: 1,
            spin,
            pitch,
            theme: 'depth',
            depthFocus: stars[0],
            depthLimit: 6,
            universe: true,
            ...opts,
          },
          () => {},
        )
      )
        throw Error('no 3D chart')
      return ctx.getImageData(0, 0, w, h).data
    }
    function compare(a, b, translate) {
      let energy = 0,
        diff = 0,
        count = 0,
        max = 0
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const [s, t] = translate(x, y)
          if (s < 0 || s >= w || t < 0 || t >= h) continue
          for (let j = 0; j < 3; j++) {
            const old = a[4 * (w * y + x) + j],
              next = b[4 * (w * t + s) + j]
            energy += old
            diff += Math.abs(old - next)
            max = Math.max(max, Math.abs(old - next))
            count++
          }
        }
      return { energy: energy / count, delta: diff / energy, max }
    }
    const top = paint()
    const pan = compare(top, paint(0, 0, { ox: ox + 31, oy: oy - 7 }), (x, y) => [x + 31, y - 7])
    const turn = compare(top, paint(Math.PI), (x, y) => [w - x - 1, h - y - 1])
    const tilt = paint(0.73, 1.025)
    const orbit = compare(tilt, paint(0.73, 1.025, { ox: ox - 14, oy: oy + 17 }), (x, y) => [
      x - 14,
      y + 17,
    ])
    const polar = paint(0.36, Math.PI / 2)
    const keep = compare(polar, paint(0.36, Math.PI / 2), (x, y) => [x, y])
    let outer = 0,
      inner = 0
    // At exactly 90 degrees Y is minus elevation. The whole chart
    // from -104 to +96 must fit into a 100px band.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const index = 4 * (w * y + x)
        const v = polar[index] + polar[index + 1] + polar[index + 2]
        if (y < oy - 48 || y >= oy + 52) outer += v
        else inner += v
      }
    function channels(d) {
      const c = [0, 0, 0]
      for (let j = 0; j < d.length; j += 4) for (let k = 0; k < 3; k++) c[k] += d[j + k]
      return c
    }
    const layers = [...stars].sort((a, b) => a.z - b.z)
    const warm = channels(paint(0, 0, { depthFocus: layers[0] }))
    const cool = channels(paint(0, 0, { depthFocus: layers.at(-1) }))
    const clear = channels(paint(0, 0, { ox: w * 2 }))
    return { pan, turn, orbit, keep, outer, inner, warm, cool, clear }
  })
  console.log('GPU', r)
  for (const k of ['pan', 'turn', 'orbit', 'keep']) {
    assert(r[k].energy > 0.1, k)
    assert(r[k].delta < 0.003, k)
  }
  assert(r.inner > 10000)
  assert.equal(r.outer, 0)
  assert.deepEqual(r.clear, [0, 0, 0])
  assert(r.warm[0] > r.warm[2] * 1.4 && r.cool[2] > r.cool[0] * 1.4)
}
