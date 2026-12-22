import assert from 'node:assert/strict'
import * as T from 'three'
import { fromPlane, gridBasis } from '../web/heightfield.js'
import { contactField, contactLand, contactSize, localPoint } from '../web/terrainkit.js'
import { apron, treeStride } from '../web/stand.js'
import { packStand, plantingFrame } from '../web/standbuffer.js'

// Elevation changes a point's local x and z, but not its chart address.
// Place a tree and a rock on the same two rays at two different heights.
// Moving the texture origin by one stand must preserve the shared texels.
function inspectContactGrid() {
  const c = { R: 524000, chart: { sun: [0.4, -0.3] } }
  const rows = [
    [0.71, 0.32, -0.56],
    [-1.56, -2.1, 1.15],
    [Math.PI / 2, 0, 0],
  ]
  const step = contactLand / contactSize
  let pixels = 0
  for (const origin of rows) {
    const frame = gridBasis(origin)
    const x = 7520,
      z = -2240
    function stamp(h, projected, dx = 0) {
      const items = []
      for (const [u, v, kind] of [
        [-22, 37, 1],
        [42, -43, 2],
      ]) {
        const at = fromPlane(frame, c.R, x + u, z + v)
        items.push(...localPoint(frame, c.R, at, h), kind, 31, 8)
      }
      return contactField(c, origin, new Float32Array(items), x + dx, z, 6, projected)
    }
    const sea = stamp(0, true)
    const high = stamp(1460, true)
    const ahead = stamp(1460, true, 160)
    const legacy = stamp(1460, false)
    let sensitivity = 0,
      peak = 0
    for (let j = 0; j < sea.length; j++) {
      if (!sea[j] && !high[j] && !legacy[j]) continue
      const v = high[j]
      if (v) pixels++
      peak = Math.max(peak, v)
      assert.ok(Math.abs(sea[j] - v) <= 1)
      assert.equal(ahead[j - 160 / step], v)
      sensitivity = Math.max(sensitivity, Math.abs(v - legacy[j]))
    }
    assert.ok(peak > 90 && sensitivity > 60)
  }
  return pixels
}

// Use the original local tangent construction as an independent reference
// for packed poses, including the pole and a rotated projection.
export function inspectStandBuffers() {
  let poses = 0,
    layers = 0
  const radius = 6300000
  for (const at of [
    [0, 0],
    [0.8, -2.17, 0.3],
    [1.5707963267948966, 0],
    [-1.5707, 3.14, -1.2],
  ]) {
    const basis = gridBasis(at)
    const north = new T.Vector3(basis.e[1], basis.u[1], -basis.n[1])
    function reference(x, y, z, r, w, h, d = w) {
      const up = new T.Vector3(x, radius + y, z).normalize()
      const e = new T.Vector3().crossVectors(north, up)
      if (e.lengthSq() < 1e-20) e.set(1, 0, 0)
      e.normalize()
      const s = new T.Vector3().crossVectors(e, up)
      const a = e.clone().multiplyScalar(Math.cos(r)).addScaledVector(s, -Math.sin(r)).multiplyScalar(w)
      const b = e.clone().multiplyScalar(Math.sin(r)).addScaledVector(s, Math.cos(r)).multiplyScalar(d)
      return new Float32Array(
        new T.Matrix4().makeBasis(a, up.multiplyScalar(h), b).setPosition(x, y, z).elements,
      )
    }
    const place = plantingFrame(radius, at)
    const target = new Float32Array(16)
    for (let i = 0; i < 32; i++) {
      const point = [i * 612, i * 34, -i * 715, i * 0.1, 1 + i * 0.2, 17, 9.25]
      place(target, 0, ...point)
      const ref = reference(...point)
      for (let k = 0; k < 16; k++) assert.equal(target[k] + 0, ref[k] + 0)
      poses++
    }
    // Include the newly reserved roots in both branch ranges, with
    // one probe on the boundary and another 25 cm beyond it.
    for (const buffer of [0, 80, 320]) {
      const near = 401 + apron + buffer,
        middle = 834 + apron + buffer
      const points = [2356, middle + 0.25, middle, near + 0.25, near, 201, 37]
      const input = new Float32Array(points.length * 4 * treeStride)
      for (let type = 1; type <= 4; type++) {
        for (const [j, x] of points.entries()) {
          input.set(
            [x, 13, 0, type, 31, 8, 0.625, 11, 12, 13, 14, 15, 16],
            ((type - 1) * points.length + j) * treeStride,
          )
        }
      }
      const data = packStand(radius, at, input, 0, 0, buffer)
      const moved = structuredClone(data, { transfer: [data.buffer] })
      assert.equal(data.buffer.byteLength, 0)
      const totals = []
      let length = 0
      for (const layer of moved.layers) {
        layers++
        const { key, kind, lod, matrix, color, lower, upper, bounds, count } = layer
        // A survey root encodes five sample slots and a full revolution
        // within each slot. 0.625 is the fourth specimen, 1/8 turn in.
        assert.equal(key, kind === 4 ? 403 : kind * 100 + lod * 10 + 2)
        assert.equal(!!bounds, kind === 1 && lod < 2)
        totals.push([kind, lod, count])
        for (const a of [matrix, color, lower, upper, bounds].filter(Boolean)) {
          assert.equal(a.buffer, moved.buffer)
          assert.equal(a.byteOffset, length)
          length += a.byteLength
        }
        for (let j = 0; j < count; j++) {
          const x = matrix[16 * j + 12]
          assert.ok(points.includes(x))
          if (bounds && j) assert.ok(matrix[16 * (j - 1) + 12] < x)
          const ref = reference(x, 13, 0, (kind === 4 ? 3.125 : 0.625) * Math.PI * 2, 8, 31)
          assert.deepEqual(matrix.subarray(j * 16, j * 16 + 16), ref)
          const shade = 0.76 + 0.625 * 0.42
          assert.deepEqual(
            color.subarray(3 * j, 3 * j + 3),
            kind === 4
              ? new Float32Array([1, 1, 1])
              : new Float32Array([shade, shade * (0.95 + 0.14 * 0.625), shade * (0.98 + 0.096 * 0.625)]),
          )
          assert.deepEqual(Array.from(lower.subarray(3 * j, 3 * j + 3)), [11, 12, 13])
          const tier = kind === 4 ? 3 : lod === 1 && x > near ? 4 : lod === 2 && x > middle ? 5 : lod
          assert.deepEqual(Array.from(upper.subarray(4 * j, 4 * j + 4)), [14, 15, 16, tier])
          if (bounds)
            assert.ok(
              Math.abs(
                bounds[j] - (Math.hypot(31 * 0.6, 8) + (3 * Math.hypot(x, radius + 13)) / (radius + 13) + 1),
              ) < 0.00001,
            )
          poses++
        }
      }
      assert.deepEqual(totals.sort(), [
        [1, 0, 3],
        [1, 1, 5],
        [1, 2, 7],
        [2, 0, 3],
        [2, 1, 2],
        [2, 2, 2],
        [3, 0, 3],
        [3, 1, 2],
        [3, 2, 2],
        [4, 0, 7],
      ])
      assert.equal(length, moved.buffer.byteLength)
      assert.equal(packStand(radius, at, new Float32Array(), 0, 0, buffer).layers.length, 0)
      // Near the edge of a small world's chart the same ray through a
      // hillside can have a projected displacement of several metres.
      const world = 524000
      for (const base of [-7500, 7500]) {
        const x = (base + Math.sign(base) * (near - 9)) * (1 + 1350 / world)
        const high = new Float32Array([x, 1350, 0, 1, 29, 9, 0.1, 1350, 1350, 1350, 1350, 1350, 1350])
        assert.ok(Math.abs(x - base) > near)
        assert.equal(packStand(world, at, high, base, 0, buffer).layers.length, 3)
        assert.equal(packStand(world, at, high, base, 0).layers.length, buffer ? 2 : 3)
      }
    }
  }
  return { poses, layers, contactPixels: inspectContactGrid() }
}

// Compare two actual module workers. Older open tabs expect the raw
// positions. New tabs request the full display rows once, at startup.
export async function standWorkers(chart) {
  const { packStand } = await import('./standbuffer.js')
  const origin = chart.sites[0].at
  const workers = [
    new Worker('./landworker.js', { type: 'module' }),
    new Worker('./landworker.js', { type: 'module' }),
  ]
  let rows = 0,
    bytes = 0
  function sample(worker, ref, format, meadow = false, shore = 0, projected = false, relative = false) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Survey worker timed out')), 8000)
      worker.onerror = (e) => {
        clearTimeout(timer)
        reject(Error(e.message))
      }
      worker.onmessage = ({ data }) => {
        clearTimeout(timer)
        if (data.ref !== ref) reject(Error('Unexpected stand'))
        else resolve(data.payload)
      }
      const message = meadow
        ? { ref, trees: 2, origin, x: [0, 64, 128][ref], z: ref === 2 ? 64 : 0 }
        : { ref, trees: true, origin, x: [0, 160, 960, 0][ref], z: -160 }
      if (!meadow && projected) {
        message.wide = ref === 1 || ref === 2
        message.rapid = ref === 2
      }
      if (!ref) {
        message.chart = chart
        if (projected) message.contactFormat = 1
        if (relative) message.localRoots = 1
        if (shore) message.shoreFormat = message.terrainFormat = 1
        if (format) message[meadow ? 'meadowFormat' : 'standFormat'] = format
      }
      worker.postMessage(message)
    })
  }
  try {
    for (const [shore, projected] of [
      [0, false],
      [1, false],
      [1, true],
    ])
      for (let ref = 0; ref < 4; ref++) {
        const [raw, payload] = await Promise.all(
          workers.map((w, i) => sample(w, ref, i, false, shore, projected)),
        )
        if (raw.display || payload.instances || !raw.instances || !payload.display)
          throw Error('Mismatched survey protocol')
        if (raw.projected !== projected || payload.projected !== projected)
          throw Error('Mismatched contact projection')
        if (raw.x !== payload.x || raw.z !== payload.z) throw Error('Mismatched survey centre')
        if (raw.buffer !== payload.buffer || raw.buffer !== (projected ? [0, 80, 320, 0][ref] : 0))
          throw Error('Wrong tree apron')
        const local = packStand(chart.radius, origin, raw.instances, raw.x, raw.z, raw.buffer)
        const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
        if (
          !same(raw.shade, payload.shade) ||
          !same(new Uint8Array(local.buffer), new Uint8Array(payload.display.buffer))
        )
          throw Error('Local and remote stand differ')
        if (
          !!raw.soundings !== !!payload.soundings ||
          (raw.soundings && !same(raw.soundings.points, payload.soundings.points))
        )
          throw Error('Lost survey')
        for (const layer of payload.display.layers) {
          if (layer.matrix.buffer !== payload.display.buffer) throw Error('Split survey buffer')
          rows += layer.count
        }
        bytes += local.buffer.byteLength
      }
    // A pilot in an already open tab can create a new worker after a
    // rollout. Verify both first replies and both strip shapes.
    const strips = []
    for (let ref = 0; ref < 3; ref++) {
      const pair = await Promise.all(workers.map((w, i) => sample(w, ref, i, true)))
      const sizes = pair.map((v) => v.cells.length)
      if (sizes[0] !== [81, 9, 17][ref] || sizes[1] !== [169, 13, 25][ref]) throw Error('Wrong meadow extent')
      strips.push(sizes)
      if (ref) continue
      for (const cell of pair[0].cells) {
        const found = pair[1].cells.find((q) => q.x === cell.x && q.z === cell.z)
        if (
          !found ||
          found.instances.length !== cell.instances.length ||
          cell.instances.some((q, i) => q !== found.instances[i])
        )
          throw Error('Grass placement changed between tabs')
      }
    }
    // The 13-cell reply from a previous worker uses absolute positions.
    // The new worker can send local roots without changing the payload size.
    let roots = 0
    for (let ref = 0; ref < 3; ref++) {
      const [legacy, local] = await Promise.all(workers.map((w, i) => sample(w, ref, 1, true, 0, false, !!i)))
      if (legacy.cells.length !== local.cells.length) throw Error('Lost meadow strip')
      for (const [i, cell] of local.cells.entries()) {
        const old = legacy.cells[i]
        if (!cell.relative || old.relative || old.x !== cell.x || old.z !== cell.z)
          throw Error('Invalid cell reference')
        const a = cell.instances,
          b = old.instances
        if (a.length !== b.length) throw Error('Lost meadow roots')
        for (let j = 0; j < a.length; j += 6) {
          if (Math.abs(a[j] + cell.x - b[j]) > 0.00005 || Math.abs(a[j + 2] + cell.z - b[j + 2]) > 0.00005)
            throw Error('Moved meadow root')
          if (
            a[j + 1] !== b[j + 1] ||
            a[j + 3] !== b[j + 3] ||
            a[j + 4] !== b[j + 4] ||
            a[j + 5] !== b[j + 5]
          )
            throw Error('Changed blade')
          roots++
        }
      }
    }
    // Keep the old replies above intact for a tab from before the
    // forest floor update. The next format covers the full 204 m fade.
    for (let ref = 0; ref < 3; ref++) {
      const next = await sample(workers[1], ref, 2, true, 0, false, true)
      if (next.cells.length !== [289, 17, 33][ref]) throw Error('Incomplete forest floor strip')
    }
    if (roots < 1000) throw Error('Empty root transfer')
    return { rows, bytes, strips, roots }
  } finally {
    for (const w of workers) w.terminate()
  }
}
