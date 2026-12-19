// Observe the orthographic chart itself, with and without the GPU.
// Infer the radius of the corresponding plane intersection from the
// projected normal. Do not use the renderer or the map picking helper
// to decide where the projected edges belong.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const flat = process.argv.includes('--flat')
await game(
  async (pilot) => {
    const { p } = await pilot(1210, 750)
    const cases = await p.evaluate(async (flat) => {
      const [
        { worldPlate },
        { observer, ephemeris, orbitView },
        { stars },
        { plate },
        { worlds },
        { globe },
      ] = await Promise.all(
        ['worldplate', 'orbitalframe', 'galaxy', 'skycontrol', 'regions', 'orrery'].map(
          (n) => import('/' + n + '.js'),
        ),
      )
      const out = document.createElement('canvas')
      const w = (out.width = 850),
        h = (out.height = 596)
      const ctx = out.getContext('2d', { willReadFrequently: true })
      const results = []
      for (const [id, way] of [
        [0, 34],
        [52, 19],
        [13, 0],
        [6, 0],
        [3982, 0],
      ]) {
        const s = stars[id],
          path = ephemeris(s).sites[way],
          i = path.host + 5,
          m = s.ways[i][4]
        const img = plate(worlds[m].map)
        await img.decode()
        const tilt = 0.4 * Math.cos(id * 73 + 51 * i)
        const pole = [Math.sin(tilt), 0, Math.cos(tilt)]
        for (const [orientation, frame, x, y, r] of [
          ['pole', observer(Math.PI / 2, tilt), 431.25, 292.25, 121.75],
          ['oblique', orbitView(path), 462, 298, 120],
          ['side', observer(0, 0.5 * Math.PI), 454, 333, 133],
          ['clipped', observer(0.52, 0.7), -60.4, 289.3, 173.6],
          ['rim', observer(1.4, 0.2), -237.5, 410, 111.4],
        ]) {
          ctx.clearRect(0, 0, w, h)
          if (!flat) {
            if (!worldPlate(ctx, s, i, frame, x, y, r, w, h, () => {}))
              throw Error('GL plate unavailable')
          } else globe(ctx, x, y, r, m, img, 0, { star: s, i, frame })
          const a = ctx.getImageData(0, 0, w, h).data
          const [u, v, z] = frame.project(pole)
          let inside = 0,
            holes = 0,
            haze = 0,
            outside = 0,
            extra = 0,
            sum = 0
          const edge = Math.abs(z) < 1e-7
          for (let j = 0; j < h; j++)
            for (let k = 0; k < w; k++) {
              const dx = (k + 0.5 - x) / r,
                dy = (j + 0.5 - y) / r
              const rho = dx * dx + dy * dy
              if (rho < 1.36 ** 2) continue
              const opacity = a[4 * (j * w + k) + 3] / 255
              if (opacity > 0.05) haze++
              const extension = edge ? Infinity : Math.abs((dx * u + dy * v) / z)
              const span = Math.sqrt(rho + extension * extension)
              if (span > 2.21 + 2.6 / r / Math.abs(z) || edge) {
                outside++
                if (opacity > (flat ? 0.2 : 0.02)) extra++
              }
              if (span > 1.403 && span < 1.58) {
                inside++
                sum += opacity
                if (opacity < 0.15) holes++
              }
            }
          results.push({
            id,
            orientation,
            z,
            inside,
            holes,
            haze,
            outside,
            extra,
            alpha: sum / Math.max(1, inside),
          })
        }
      }
      return results
    }, flat)
    console.log(cases.filter((q) => q.extra || q.holes || q.id === 0))
    let total = 0,
      inside = 0
    for (const row of cases) {
      const id = JSON.stringify(row)
      assert.ok(row.holes < (flat ? 0.02 : 0.001) * row.inside + 1, id)
      assert.ok(row.extra === 0, id)
      if (row.orientation === 'pole') {
        assert.ok(row.inside > 12500, id)
        assert.ok(row.alpha > 0.33, id)
      }
      if (row.orientation === 'rim') assert.ok(row.haze > 25, id)
      if (!flat && row.orientation === 'side') assert.equal(row.haze, 0)
      total += row.outside
      inside += row.inside
    }
    console.log('PASS inclined, edge-on, clipped and pole-on equatorial charts', {
      flat,
      total,
      inside,
    })
  },
  { gpu: !flat },
)
