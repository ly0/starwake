// Compare closed silhouettes at the four actual LOD thresholds. Crop a
// 2576 x 1610 view around the tracked subject without changing the FOV.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const cases = [
  {
    name: 'bristle',
    bands: [
      [0, 1, 77],
      [0, 1, 94],
      [1, 2, 218],
      [1, 2, 275],
    ],
  },
  {
    name: 'tine',
    bands: [
      [0, 1, 76],
      [0, 1, 93],
      [1, 2, 214],
      [1, 2, 267],
    ],
  },
  {
    name: 'pinion',
    bands: [
      [0, 1, 119],
      [0, 1, 153],
      [1, 2, 345],
      [1, 2, 441],
    ],
  },
  {
    name: 'baleen',
    bands: [
      [0, 1, 224],
      [0, 1, 287],
      [1, 2, 658],
      [1, 2, 812],
    ],
  },
  {
    name: 'pennant',
    bands: [
      [0, 1, 85],
      [0, 1, 107],
      [1, 2, 277],
      [1, 2, 349],
    ],
  },
  {
    name: 'windray',
    bands: [
      [0, 1, 146],
      [0, 1, 182],
      [1, 2, 466],
      [1, 2, 583],
    ],
  },
]
await game(
  async (pilot, errors) => {
    const { p: page } = await pilot(1152, 768, 0)
    for (const test of cases) {
      const result = await page.evaluate(async ({ name, bands }) => {
        const T = await import('three')
        const lib = await import('./' + name + '.js')
        const model = await lib[name + 'Mesh']()
        const life = lib[name](model, null, false)
        const { rig } = life
        const N = 432,
          span = 2576,
          h = 1610
        const s = new T.Scene(),
          cam = new T.PerspectiveCamera(48, span / h, 0.33, 460000)
        const r = new T.WebGLRenderer({ preserveDrawingBuffer: true, antialias: false })
        r.setSize(N, N)
        let original = rig.material
        rig.material = new T.MeshBasicMaterial({ color: 0xffffff })
        s.add(rig)
        cam.setViewOffset(span, h, (span - N) / 2, (h - N) / 2, N, N)
        cam.updateProjectionMatrix()
        const gl = r.getContext(),
          pixels = new Uint8Array(4 * N * N)
        function sample(level) {
          rig.geometry = model.levels[level]
          r.render(s, cam)
          gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          const v = new Uint8Array(N * N)
          for (let i = 0; i < v.length; i++) v[i] = pixels[4 * i] ? 1 : 0
          if (gl.getError()) throw Error('WebGL error')
          return v
        }
        const test = []
        for (const [a, b, d] of bands) {
          let all = 0,
            disagree = 0,
            beyond = 0,
            wide = 0,
            top = 0,
            far = 0,
            worst = 0
          for (let j = 0; j < 192; j++) {
            const angle = j * 0.787,
              el = [0.02, 0.464, 1.4, 0.19, -0.22, -0.756, -0.098, 1.551][Math.floor(j / 4) % 8]
            const x = Math.cos(el) * Math.cos(angle),
              z = Math.cos(el) * Math.sin(angle)
            cam.position.set(x * d, Math.sin(el) * d, z * d)
            cam.lookAt(0, 0, 0)
            life.pose(17.136 + j * 0.419, { id: 29, speed: 28 })
            const A = sample(a),
              B = sample(b)
            let area = 0,
              changed = 0,
              odd = 0,
              remote = 0
            for (let i = 0; i < A.length; i++) {
              if (!(A[i] || B[i])) continue
              const x = i % N,
                y = (i / N) | 0
              if (x < 8 || y < 8 || x + 8 > N || y + 8 > N) throw Error('framing')
              area++
              if (A[i] === B[i]) continue
              changed++
              const miss = A[i] ? B : A
              let nearest = 7
              for (let dy = -5; dy <= 5; dy++)
                for (let dx = -5; dx <= 5; dx++) {
                  if (miss[i + dy * N + dx]) nearest = Math.min(nearest, Math.max(Math.abs(dx), Math.abs(dy)))
                }
              if (nearest > 1) odd++
              if (nearest > 3) remote++
            }
            if (!area) throw Error('empty')
            all += area
            disagree += changed
            beyond += odd
            wide += remote
            if (!j || remote > far || (remote === far && changed / area > top)) {
              top = changed / area
              far = remote
              worst = j
            }
          }
          test.push({ d, all, delta: disagree / all, beyond, wide, top, far, worst })
        }
        rig.material.dispose()
        rig.material = original
        life.dispose()
        model.levels.forEach((v) => v.dispose())
        r.dispose()
        return test
      }, test)
      console.log(test.name, result)
      assert(result.every((q) => q.delta < 0.02 && q.wide < 4 && q.beyond / q.all < 0.0001))
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
