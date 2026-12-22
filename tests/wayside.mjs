import assert from 'node:assert/strict'
import * as T from 'three'
import { execFileSync } from 'node:child_process'
import { readFile, rm, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readShelter, waitsAt } from '../web/wayside.js'
import { serviceRoutes, waysides, coachStages, supplyStages, service } from '../web/yardroads.js'
import { servicePose } from '../web/airside.js'
import { flightBlend } from '../web/flightbuffer.js'
const folder = await mkdtemp(join(tmpdir(), 'starwake-wayside-'))
let lanes
try {
  const file = join(folder, 'way.json'),
    binary = process.env.SW_TEST_PROJECTOR
  execFileSync(
    binary || 'go',
    binary
      ? ['-test.run', '^TestTerrainServiceRuns$']
      : ['test', './internal/sim', '-run', '^TestTerrainServiceRuns$', '-count=1'],
    { env: { ...process.env, SW_TEST_SERVICE: file } },
  )
  lanes = JSON.parse(await readFile(file))
} finally {
  await rm(folder, { recursive: true, force: true })
}

const raw = await readFile(new URL('../web/media/descent/wayside.bin', import.meta.url))
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const parts = readShelter(bytes)
const v = new T.Vector3()
let edge = Infinity,
  kerb = Infinity,
  count = 0,
  high = 0,
  triangles = 0
assert.throws(() => readShelter(bytes.slice(0, -8)))
for (const [i, stop] of waysides.entries()) {
  const m = waitsAt(stop)
  const [east, north, top, reach] = stop.bounds
  const bus = lanes[0].find((q) => q.open === 1 && q.stop === stop.stop)
  assert(bus)
  assert(Math.hypot(bus.x - 47.55 * stop.c, bus.z - 47.55 * stop.s) < 0.0001)
  for (const { geometry } of parts) {
    const p = geometry.attributes.position
    if (!i) triangles += geometry.index.count / 3
    for (let k = 0; k < p.count; k++) {
      const { x, y, z } = v.fromBufferAttribute(p, k).applyMatrix4(m)
      assert(Math.hypot(x - east, z + north) <= reach && y <= top)
      high = Math.max(high, y)
      assert(service(x, z), 'untended platform')
      kerb = Math.min(kerb, Math.hypot(x, z))
      for (const [a, b, u, w] of serviceRoutes) {
        const t = Math.max(
          0,
          Math.min(1, ((x - a) * (u - a) + (z - b) * (w - b)) / ((u - a) ** 2 + (w - b) ** 2)),
        )
        const d = Math.hypot(x - a - t * (u - a), z - b - t * (w - b))
        edge = Math.min(edge, d)
      }
      count++
    }
  }
}
assert(edge > 4.15 && kerb > 49.01 && kerb < 49.07)
assert(triangles > 6500 && high > 3.2)
console.log({ edge, kerb, count, high, triangles })
const cam = new T.PerspectiveCamera(51, 1.6, 0.05, 1200)
const chart = { sites: [{ h: 0 }] },
  target = new T.Vector3(),
  frame = new T.Matrix4()
const ray = new T.Ray(),
  point = new T.Vector3(),
  end = new T.Vector3()
const slabs = [
  new T.Box3(new T.Vector3(2.21, 2.81, -6.55), new T.Vector3(7.17, 3.45, -1.04)),
  new T.Box3(new T.Vector3(4.29, 0.2, -6.14), new T.Vector3(7.09, 3.27, -0.62)),
]
const transforms = waysides.map((q) => waitsAt(q).invert())
let blocked = 0,
  poses = 0,
  nearest = Infinity,
  checks = 0,
  first
for (const [i, lane] of lanes.entries()) {
  const order = i ? supplyStages : coachStages
  const state = { surface: { site: 0 }, service: [null] }
  for (const [k, a] of lane.entries()) {
    assert.equal(a.boards[order.indexOf(a.stop)], a.ticks)
    for (const [j, t] of a.boards.entries()) {
      if (t < 0) assert.equal(order[j], a.stop)
      else assert.equal(lane[(k + t) % lane.length].stop, order[j])
      checks++
    }
    state.service[0] = a
    for (let turn = 0; turn < 24; turn++)
      for (const scale of [0.33, 0.72, 1, 2.4]) {
        servicePose(i + 1, state, chart, frame, cam, target, (turn * Math.PI) / 12, -1.1, scale)
        poses++
        for (const inverse of transforms) {
          end.copy(cam.position).applyMatrix4(inverse)
          if (end.x < 2.1 || Math.abs(end.z) > 27) continue
          ray.origin.copy(target).applyMatrix4(inverse)
          ray.direction.subVectors(end, ray.origin).normalize()
          const length = ray.origin.distanceTo(end)
          for (const slab of slabs) {
            nearest = Math.min(nearest, slab.distanceToPoint(end))
            if (ray.intersectBox(slab, point) && point.distanceTo(ray.origin) <= length) {
              blocked++
              first ??= [i, k, turn, scale, ray.origin.toArray(), end.toArray()]
            }
          }
        }
      }
  }
}
console.log({ checks, poses, blocked, nearest, first })
assert.equal(blocked, 0)
assert(nearest > 0.04)
for (const part of parts) part.geometry.dispose()
const serviceTrack = (v) => ({ ref: 7, yaw: 0, at: [0.1, 0.4], surface: { site: 0 }, service: [v] })
let worst = 0,
  defaultPeak = 0,
  maxArc = 0,
  worstAt,
  highStep = 0,
  peakY = 0,
  points = 0
for (const [i, line] of lanes.entries()) {
  for (let turn = 0; turn < 12; turn++)
    for (const scale of [0.43, 1, 1.9]) {
      let last,
        dy = 0
      for (let k = 0; k < line.length - 1; k++) {
        const a = serviceTrack(line[k]),
          b = serviceTrack(line[k + 1])
        for (let j = 0; j < 12; j++) {
          const t = flightBlend(a, b, j / 12)
          servicePose(i + 1, t, chart, frame, cam, target, (turn * Math.PI) / 6, 0, scale)
          const p = cam.position
          const pitch = Math.atan2(p.y - target.y, Math.hypot(p.x - target.x, p.z - target.z))
          if (last) {
            const dh = p.y - last.y
            const arc = (Math.abs(pitch - last.pitch) * 180) / Math.PI
            if (Math.abs(dh) > worst) {
              worst = Math.abs(dh)
              worstAt = [i, turn, scale, k, j]
            }
            maxArc = Math.max(maxArc, arc)
            highStep = Math.max(highStep, Math.abs(dh - dy))
            if (turn === 0 && scale === 1) defaultPeak = Math.max(defaultPeak, arc)
            dy = dh
          }
          last = { y: p.y, pitch }
          peakY = Math.max(peakY, p.y)
          points++
        }
      }
    }
}
console.log({ points, peakY, worst, worstAt, defaultPeak, maxArc, highStep })
assert(points > 400000)
assert(maxArc < 0.72 && defaultPeak < 0.48 && worst < 0.17 && highStep < 0.093)
console.log('PASS')

// Verify a complete day's selection of stops on a real CanvasTexture.
// A failed model must never poison the request shared by approaching pilots.
const { game } = await import('./harness.mjs')
await game(
  async (pilot) => {
    const { p } = await pilot(1180, 760)
    const result = await p.evaluate(async (lanes) => {
      const { stopClocks, waysideMesh, waitingMesh } = await import('./wayside.js')
      const { coachStages, supplyStages } = await import('./yardroads.js')
      const check = (condition, why) => {
        if (!condition) throw Error(why)
      }
      const fetch = window.fetch
      let attempts = 0
      window.fetch = async (url, opts) => {
        if (String(url).endsWith('/wayside.bin') && ++attempts < 4) return new Response(new Uint8Array(5))
        return fetch.call(window, url, opts)
      }
      try {
        const failed = await Promise.allSettled([waysideMesh(), waysideMesh()])
        check(failed.every((v) => v.status === 'rejected') && attempts === 3, 'failed attempts')
        const [a, b] = await Promise.all([waysideMesh(), waysideMesh()])
        check(a === b && attempts === 4, 'shared retry')
        let instances = 0
        for (const { geometry } of a) {
          const mesh = waitingMesh(geometry)
          instances += mesh.count
          check(mesh.boundingSphere.radius < 56 && mesh.boundingSphere.radius >= 47, 'bounds')
          mesh.dispose()
          mesh.material.dispose()
        }
        const clocks = stopClocks(),
          mesh = clocks.mesh
        const uv = mesh.geometry.attributes.uv,
          map = mesh.material.map,
          first = map.version
        let disposed = 0
        for (const part of [map, mesh.material, mesh.geometry])
          part.addEventListener('dispose', () => disposed++)
        const layer = map.image,
          ctx = layer.getContext('2d')
        const pixels = ctx.getImageData(0, 0, layer.width, layer.height)
        check(
          pixels.data.some((n, i) => i % 4 === 0 && n > 224),
          'empty schedule',
        )
        check(!clocks.paint(-1, {}, 0) && !mesh.visible, 'stale clock')
        let faces = 0,
          uploads = 0,
          reads = 0
        const state = { service: [null, null] }
        for (let site = 0; site < 3; site++) {
          for (let k = 0; k < 487; k++) {
            for (let v = 0; v < 2; v++)
              state.service[v] = { ...lanes[v][k % lanes[v].length], id: site * 2 + v + 1 }
            const before = uv.version
            if (clocks.paint(site, state, 75)) uploads++
            check(mesh.visible && !clocks.paint(site, state, 75), 'repeated paint')
            check(uv.version <= before + 1 && map.version === first, 'stamp upload')
            let index = 0
            const verify = (x, y) => {
              const dx = Math.abs(uv.getX(index) * layer.width - 2 - x),
                dy = Math.abs((1 - uv.getY(index)) * layer.height - 2 - y)
              check(dx < 0.01 && dy < 0.01, 'wrong atlas tile ' + [k, site, x, y, index, dx, dy])
              index += 4
            }
            for (const [i, stop] of coachStages.entries())
              for (let face = 0; face < 2; face++) {
                verify((i % 2) * 384, (i >> 1) * 576)
                verify(967, 243 + site * 68)
                for (const [r, pos] of [i, supplyStages.indexOf(stop)].entries()) {
                  if (pos < 0) continue
                  const t = state.service[r].boards[pos]
                  verify(768, t < 0 ? 366 : 303)
                  const sec = Math.ceil(Math.abs(t) / 5)
                  for (const number of [Math.floor(sec / 10), sec % 10]) {
                    verify(768 + (number % 5) * 74, 484 * r + Math.floor(number / 5) * 116)
                  }
                  reads++
                }
                faces++
              }
            check(index === uv.count, 'board layout')
          }
        }
        check(clocks.paint(2, {}, 54) && !clocks.paint(2, {}, 55), 'feed fallback')
        check(clocks.paint(2, state, 55), 'resume after loss')
        check(!clocks.paint(2, state, 280) && !mesh.visible, 'distant boards')
        clocks.dispose()
        return { attempts, instances, uploads, faces, reads, disposed }
      } finally {
        window.fetch = fetch
      }
    }, lanes)
    console.log(result)
    assert.equal(result.instances, 12)
    assert.equal(result.faces, 11688)
    assert.equal(result.reads, 17532)
    assert.equal(result.disposed, 3)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
