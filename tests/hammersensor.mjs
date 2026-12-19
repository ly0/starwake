// Compare the actual offscreen camera with a pixel-by-pixel algebraic
// inversion of the area ellipse. Exercise the cut, poles and tilted zoom.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot) => {
  const { p } = await pilot(1360, 780)
  const samples = await p.evaluate(async () => {
    const { fieldAt } = await import('/parallax.js')
    const { skyEllipse } = await import('/hammer.js')
    const { optics } = await import('/telescope.js')
    const canvas = document.createElement('canvas')
    const engine = optics(canvas, () => {}, 'hammer')
    const gl = canvas.getContext('webgl2')
    const W = 912,
      H = 456
    function expose(eye, l, discs) {
      engine.draw({ ...eye, discs }, l, 1)
      const pixels = new Uint8Array(4 * W * H)
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    const setups = []
    for (const [id, way, b, views] of [
      [0, 0, 7, ['centre', 'pole', 'cut', 'zoom']],
      [0, 5, 5, ['centre', 'cut']],
      [606, 12, 12, ['pole', 'cut']],
      [0, 34, 10, ['centre', 'cut']],
      [80, 29, 11, ['zoom', 'pole']],
    ]) {
      const eye = fieldAt(id, way)
      const target = eye.byKey.get('b' + b)
      for (const type of views) {
        const yaw = target.yaw + (type === 'cut' ? Math.PI : 0)
        const pitch =
          type === 'pole'
            ? target.pitch - Math.PI / 2
            : type === 'cut'
              ? -target.pitch
              : target.pitch
        const l = skyEllipse(yaw, W, type === 'zoom' ? 4 : 1, pitch)
        setups.push({ id, way, eye, target, l, type })
        expose(eye, l, [target])
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1350))
    const output = []
    for (const { id, way, eye, target, l, type } of setups) {
      const a = expose(eye, l, []),
        b = expose(eye, l, [target])
      const x = target.n.reduce((s, n, i) => s + n * l.r[i], 0)
      const y = target.n.reduce((s, n, i) => s + n * l.u[i], 0)
      const z = target.n.reduce((s, n, i) => s + n * l.f[i], 0)
      let inside = 0,
        changed = 0,
        wrong = 0,
        margin = 0,
        west = 0,
        east = 0,
        empty = 0
      for (let py = 0; py < H; py++) {
        const v = ((py + 0.5 - H / 2) * Math.SQRT2 * 2) / H / l.zoom
        for (let px = 0; px < W; px++) {
          const u = ((px + 0.5 - W / 2) * Math.SQRT2 * 4) / W / l.zoom
          const base = 4 * (py * W + px)
          const da =
            Math.abs(a[base] - b[base]) +
            Math.abs(a[base + 1] - b[base + 1]) +
            Math.abs(a[base + 2] - b[base + 2])
          const rho = (u * u) / 8 + (v * v) / 2
          if (rho > 1) {
            if (da > 2) empty++
            continue
          }
          const k = Math.sqrt(1 - 0.5 * rho)
          const t = k * v
          // Double the longitude half angle via the rational identity.
          const m = (u * k) / (2 - 2 * rho)
          const w = Math.sqrt(Math.max(0, 1 - t * t)) / (1 + m * m)
          const dot = 2 * m * w * x + t * y + (1 - m * m) * w * z
          const angle = Math.acos(Math.max(-1, Math.min(1, dot)))
          const edge = (angle - target.half) * l.focal
          if (edge < -2) {
            inside++
            if (da > 3) {
              changed++
              if (px < W / 2) west++
              else east++
            }
          }
          if (Math.abs(edge) < 1.2 && da > 3) margin++
          if (angle > 1.44 * target.half + 4 / l.focal && da > 3) wrong++
        }
      }
      output.push({ id, way, type, inside, changed, wrong, empty, margin, west, east })
    }
    engine.close()
    return output
  })
  for (const q of samples) {
    console.log(
      q.id,
      q.way,
      q.type,
      q.changed,
      q.inside,
      q.wrong,
      q.empty,
      q.margin,
      q.west,
      q.east,
    )
    assert.ok(q.inside > 100 && q.changed > q.inside * 0.92)
    assert.equal(q.wrong, 0)
    assert.equal(q.empty, 0)
    if (q.type === 'cut') assert.ok(q.west > 150 && q.east > 150)
    assert.ok(q.margin > 35)
  }
  console.log(
    'PASS',
    samples.length,
    'GPU all-sky sightlines, split limbs, tilt, zoom and polar caps',
  )
})
