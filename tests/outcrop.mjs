import assert from 'node:assert/strict'
import { outcrop } from '../web/outcrop.js'

// Changing the range budget may add blocks but should not edit a
// surviving triangle. Check the normals, tints and the retreat points.
export function inspectOutcrops(charts, scans) {
  let meshes = 0,
    stable = 0,
    triangles = 0
  for (const c of charts) {
    const kinds = [0, 4]
    if (c.terrain === 3) kinds.push(2)
    if (c.terrain === 2 || c.terrain === 5) kinds.push(3)
    for (const kind of kinds)
      for (let v = 0; v < 4; v++) {
        let previous
        for (const lod of kind === 4 ? [0] : [2, 1, 0]) {
          const g = outcrop(c, kind, lod, v, scans)
          const { position: p, normal: n, fragmentRoot: r, color: t } = g.attributes
          assert.ok(p.count > 0 && p.count % 3 === 0)
          assert.equal(p.count, r.count)
          assert.equal(p.count, n.count)
          assert.equal(p.count, t.count)
          if (previous) {
            for (const [name, attribute] of Object.entries(previous.attributes)) {
              const prefix = g.attributes[name].array.subarray(0, attribute.array.length)
              assert.deepEqual(prefix, attribute.array)
            }
            assert.ok(previous.attributes.position.count < p.count)
            previous.dispose()
            stable++
          }
          let peak = -Infinity
          for (let j = 0; j < p.count; j++) {
            assert.ok(Math.hypot(p.getX(j), p.getZ(j)) <= 1.00001)
            assert.ok(p.getY(j) >= -1.5 && p.getY(j) <= 1)
            assert.ok(Math.abs(Math.hypot(n.getX(j), n.getY(j), n.getZ(j)) - 1) < 1e-5)
            assert.ok(Number.isFinite(t.getX(j) + t.getY(j) + t.getZ(j)))
            const layer = Math.round(r.getW(j))
            if (layer === 0) peak = Math.max(peak, p.getY(j))
            else {
              assert.ok(layer <= 2 - lod && kind !== 4)
              assert.ok(r.getY(j) < 0 && Math.hypot(r.getX(j), r.getZ(j)) < 1)
              assert.ok(p.getY(j) < 0.72)
            }
            if (j % 3) assert.equal(r.getW(j), r.getW(j - 1))
          }
          assert.equal(peak, 1)
          triangles += p.count / 3
          previous = g
          meshes++
        }
        previous.dispose()
      }
  }
  return { meshes, stable, triangles }
}

// Hold each formation at a fixed scale while moving one pixel sideways.
// With no screen-space dither, registering the images should remove all
// significant colour differences other than antialiasing at the outline.
export async function facets({ chart, antialias = true }) {
  const T = await import('three')
  const { wilderness } = await import('./arboretum.js')
  const { Crust } = await import('./crust.js')
  const { treeStride } = await import('./stand.js')
  const WIDTH = 660,
    HEIGHT = 300
  const gl = new T.WebGLRenderer({ antialias })
  gl.setSize(WIDTH, HEIGHT, false)
  const scene = new T.Scene()
  const light = new T.DirectionalLight(0xfff7e3, 2.18)
  light.position.set(1, 1, 1)
  scene.add(light, new T.AmbientLight(0xc5d7ff, 1.4))
  const cam = new T.OrthographicCamera(-68.2, 68.2, 60, -2, 1, 400)
  const ctx = gl.getContext()
  const positions = new Float32Array(4 * treeStride)
  const samples = []
  function read() {
    gl.render(scene, cam)
    const p = new Uint8Array(WIDTH * HEIGHT * 4)
    ctx.readPixels(0, 0, WIDTH, HEIGHT, ctx.RGBA, ctx.UNSIGNED_BYTE, p)
    if (ctx.getError() !== ctx.NO_ERROR) throw Error('WebGL read failed')
    return p
  }
  function compare(a, b, step = 0, up = 0) {
    let changed = 0,
      painted = 0
    for (let i = 0; i < a.length; i += 4) {
      if ((i / 4) % WIDTH >= WIDTH - step || i < up * WIDTH * 4) continue
      const offset = i + (step - up * WIDTH) * 4
      let delta = 0,
        bright = 0
      for (let c = 0; c < 3; c++) {
        delta = Math.max(delta, Math.abs(a[offset + c] - b[i + c]))
        bright = Math.max(bright, a[offset + c], b[i + c])
      }
      if (bright > 5) painted++
      if (delta > 12) changed++
    }
    if (painted < 400) throw Error('Missing rock surfaces')
    return { changed, painted }
  }
  for (const [terrain, kind, h, w] of [
    [3, 2, 54, 12],
    [2, 3, 35, 10],
    [5, 3, 35, 10],
    [4, 0, 10, 7.9],
    [5, 4, 21, 13],
    [7, 1, 42, 12],
    [0, 1, 42, 12],
  ]) {
    const c = new Crust({ ...chart, terrain })
    const rocks = wilderness(c, gl)
    scene.add(rocks.root)
    for (let j = 0; j < 4; j++) {
      positions.set([(j - 1.5) * 32, 0, 0, kind, h, w, (j + 0.5) / 4], j * treeStride)
    }
    function place(d, cell) {
      rocks.populate(chart.sites[0].at, positions, new T.Vector2(), 0, -cell)
      rocks.root.matrix.makeTranslation(0, 0, -d)
      rocks.root.matrixWorldNeedsUpdate = true
      cam.position.set(0, 0, 114 - d)
      cam.updateMatrixWorld()
    }
    const checks = [
      [3110, 3110],
      [3320, 3320],
      [3500, 3500],
    ]
    // Inspect the branches and their distant portraits as well as the
    // opaque formations on either side of the cache thresholds.
    checks.push([350, 627], [760, 1060])
    for (const [d, far] of checks) {
      place(d, d)
      cam.clearViewOffset()
      const a = read()
      cam.setViewOffset(WIDTH, HEIGHT, 1, 0, WIDTH, HEIGHT)
      const b = read()
      const pan = compare(a, b, 1)
      cam.setViewOffset(WIDTH, HEIGHT, 0, 1, WIDTH, HEIGHT)
      const tilt = compare(a, read(), 0, 1)
      cam.clearViewOffset()
      place(far, far - 160)
      const before = read()
      place(far, far + 160)
      const after = read()
      const move = compare(before, after, 0)
      samples.push({ terrain, kind, d, pan, tilt, move })
    }
    scene.remove(rocks.root)
    rocks.dispose()
  }
  gl.dispose()
  gl.forceContextLoss()
  return samples
}

// Collapse coincident vertices and require each edge to meet its
// opposite exactly once. This also catches cracks caused by packing
// a narrow lintel or a sliver of a fractured face to 16 bits.
export function shellProfile(terrain, kind) {
  const faces = [],
    topology = []
  for (let style = 0; style < 4; style++) {
    const model = outcrop({ seed: 97, terrain }, kind, 2, style)
    const { position: p, color: a } = model.attributes
    const edge = new Set(),
      vertices = new Map()
    let darkest = Infinity,
      brightest = 0
    for (let i = 0; i < p.count; i += 3) {
      const v = [i, i + 1, i + 2].map((j) => {
        const key = [p.getX(j), p.getY(j), p.getZ(j)].join('/')
        if (!vertices.has(key)) vertices.set(key, vertices.size)
        darkest = Math.min(darkest, a.getX(j))
        brightest = Math.max(brightest, a.getX(j))
        return vertices.get(key)
      })
      for (let k = 0; k < 3; k++) {
        const from = v[k],
          to = v[(k + 1) % 3]
        assert.notEqual(from, to)
        const pair = from * 65536 + to
        assert(!edge.has(pair))
        edge.add(pair)
      }
    }
    for (const pair of edge) assert(edge.has((pair % 65536) * 65536 + Math.floor(pair / 65536)))
    assert(brightest > darkest * 1.86)
    topology.push(vertices.size - edge.size / 2 + p.count / 3)
    faces.push(p.count / 3)
    model.dispose()
  }
  return { faces, topology }
}
