import assert from 'node:assert/strict'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { pierServices } from '../web/pierservice.js'

const { chart } = await chartworld('cameraProof/terminal')
const plan = chart.terminal

// These fittings can be added to an existing shipway but cannot change
// the protected outline. Inspect vertices in the surveyed local axes.
function checkClearance() {
  const point = new T.Vector3(),
    pose = new T.Object3D()
  const up = new T.Vector3(0, 1, 0)
  const block = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 10)
  const drum = new T.CylinderGeometry(0.5, 0.5, 1, 40)
  let parent,
    accepted,
    vertices = 0
  function inspect(geo) {
    pose.updateMatrix()
    const positions = geo.attributes.position
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(pose.matrix)
      assert(accepted(point), parent.kind + ' extends into flight lane ' + point.toArray().join(','))
      vertices++
    }
  }
  function box(_, x, y, z, w, h, d, style, angle = 0) {
    pose.position.set(x, y, z)
    pose.rotation.set(0, angle, 0)
    pose.scale.set(w, h, d)
    inspect(block)
  }
  function pipe(_, x, y, z, w, h) {
    pose.position.set(x, y, z)
    pose.rotation.set(0, 0, 0)
    pose.scale.set(w, h, w)
    inspect(cylinder)
  }
  function ring(_, r, y, h) {
    pose.position.set(0, y, 0)
    pose.rotation.set(0, 0, 0)
    pose.scale.set(r * 2, h, 2 * r)
    inspect(drum)
  }
  function bar(_, a, b, w, d) {
    const start = new T.Vector3().fromArray(a)
    const ray = new T.Vector3().fromArray(b).sub(start)
    const height = ray.length()
    pose.position.copy(start).addScaledVector(ray, 0.5)
    pose.quaternion.setFromUnitVectors(up, ray.normalize())
    pose.scale.set(w, height, d)
    inspect(block)
  }
  function radial(c, r, y, w, h, d, n, style, offset = 0) {
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * (j + offset)) / n
      box(c, r * Math.sin(a), y, r * Math.cos(a), w, h, d, style, a)
    }
  }
  const fit = pierServices({ box, pipe, ring, bar, radial })
  for (parent of plan.parts) {
    const {
      kind,
      size: [w, h, d],
      center,
    } = parent
    accepted = (p) =>
      Math.abs(p.x) <= w * 0.5 + 0.001 && Math.abs(p.z) <= d * 0.5 + 0.001 && Math.abs(p.y) <= h * 0.5 + 0.001
    if (kind === 'silo') fit.corners(w, d, h / 2, center[1] + h / 2)
    if (kind === 'span') fit.track(w, h, d, Math.ceil(w / 155))
    if (['head', 'bell', 'drum', 'crown'].includes(kind)) {
      accepted = (p) => Math.hypot(p.x, p.z) <= w * 0.5 + 0.001 && Math.abs(p.y) <= h * 0.5 + 0.001
      fit.sills(w * 0.5, h)
      fit.parapet(w * 0.5, h, kind === 'drum', kind === 'head')
    }
    if (kind === 'dynamo') {
      accepted = (p) => Math.hypot(p.x, p.z) <= w * 0.5 + 0.001 && Math.abs(p.y) <= h * 0.5 + 0.001
      for (let j = 0; j < 40; j++) fit.blade((Math.PI * j) / 20)
    }
    if (kind === 'kiln') {
      const shells = plan.parts.filter(
        (item) => ['kiln', 'collector'].includes(item.kind) && item.center[0] === center[0],
      )
      accepted = (p) =>
        shells.some(
          (q) =>
            Math.abs(p.y + center[1] - q.center[1]) <= q.size[1] * 0.5 &&
            Math.hypot(p.x, p.z) <= q.size[0] * 0.5,
        )
      fit.liner()
    }
  }
  assert(vertices > 95000)
  console.log('PASS service floor geometry', vertices)
}
checkClearance()

await game(
  async (pilot) => {
    const { p } = await pilot(1280, 790)
    const result = await p.evaluate(async (plan) => {
      const T = await import('three')
      const { assembleTerminal } = await import('./foundry.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const { castMask } = await import('./yardshade.js')
      const { coverSheet } = await import('./piercover.js')
      const { floodlights } = await import('./docklight.js')
      const rain = { value: new T.Vector4(0, 0, 0, 0) }
      const paint = foundryPaint(rain)
      const feed = paint.shared
      const yard = assembleTerminal(plan, paint.mat)
      const mask = castMask(yard.cast, feed.portMask, paint.mat)
      const spare = foundryPaint(rain)
      const late = castMask(yard.cast, spare.shared.portMask, spare.mat)
      spare.dispose()
      const world = new T.Scene()
      const key = new T.DirectionalLight(0xffe6cd, 3.8)
      key.position.set(-5, 7, 6)
      feed.keyDir.value.copy(key.position).normalize()
      world.add(yard.root, key, new T.HemisphereLight(0xd3e4ff, 0x7288ab, 1.39))
      const cam = new T.PerspectiveCamera(49, 1.7, 0.1, 50000)
      cam.position.set(487, 386, -874)
      cam.lookAt(957, 487, -1476)
      cam.updateMatrixWorld()
      yard.bays.update(new T.Matrix4(), cam)
      feed.yardFlux.value = floodlights(yard.marks, yard.fixtures, yard.carriers)
      feed.drivePose.value = yard.flywheel.matrix
      const ready = await paint.mat.userData.ready
      const lit = await mask
      if (!lit || (await late) || spare.shared.portMask.value) throw Error('incomplete or late mask')
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true })
      const w = 816,
        h = 480
      gl.setSize(w, h, false)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setRenderTarget(target)
      function render() {
        gl.render(world, cam)
        const pixels = new Uint8Array(w * h * 4)
        gl.readRenderTargetPixels(target, 0, 0, w, h, pixels)
        if (gl.getContext().getError()) throw Error('dock wall GL')
        return pixels
      }
      const grid = feed.portMask.value
      const cells = grid.image.data
      const tower = feed.swTower.value
      const relief = feed.hullTile.value
      const salt = feed.oxidation.value
      const rooms = feed.swRooms.value
      const widths = [tower, relief, salt, rooms].map((map) => map.image.width)
      let disposed = 0
      for (const map of [tower, relief, salt, rooms, grid]) map.addEventListener('dispose', () => disposed++)
      let filled = 0
      for (const byte of cells) if (byte > 127) filled++
      const original = render()
      function count(other) {
        let n = 0
        for (let i = 0; i < other.length; i += 4) {
          if (
            Math.abs(original[i] - other[i]) +
              Math.abs(original[i + 1] - other[i + 1]) +
              Math.abs(original[i + 2] - other[i + 2]) >
            3
          )
            n++
        }
        return n
      }
      rain.value.set(1, 1, 1, 1)
      const wet = count(render())
      rain.value.set(0, 0, 0, 0)
      const repeat = count(render())
      feed.swLevels.value.x = 0
      const shafts = count(render())
      feed.swLevels.value.x = 1
      feed.swLevels.value.y = 0
      const jacket = count(render())
      feed.swLevels.value.y = 1
      feed.swLevels.value.z = 0
      const brine = count(render())
      feed.swLevels.value.z = 1
      feed.portMask.value = null
      const shade = count(render())
      feed.portMask.value = grid
      const clean = count(render())
      // The coarse depth test must reject work, not trim a hole in the
      // visible deck. Read the actual mask and compare both colour passes.
      const cover = coverSheet(yard.cast, feed)
      const draw = gl.render
      let covered = 0,
        coarse = 0
      gl.render = function (layer, ...rest) {
        draw.call(this, layer, ...rest)
        if (layer === world) return
        const { width, height } = this.getRenderTarget()
        const ctx = this.getContext()
        const data = new Uint8Array(width * height * 4)
        ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, data)
        for (let i = 0; i < data.length; i += 4) if (data[i] > 0) covered++
        coarse = data.length / 4
      }
      cover.draw(gl, cam, yard.root.matrix)
      if (feed.swCover.value || gl.getRenderTarget() !== target)
        throw Error('auxiliary view acquired coverage')
      gl.setRenderTarget(null)
      cover.draw(gl, cam, yard.root.matrix)
      if (!feed.swScale.value.x || !feed.swCover.value || gl.getRenderTarget()) throw Error('no coverage')
      gl.render = draw
      gl.setRenderTarget(target)
      const trim = count(render())
      cover.clear()
      if (feed.swScale.value.x) throw Error('dependent camera inherited coverage')
      gl.setRenderTarget(null)
      gl.setSize(w - 1, h - 7, false)
      cover.draw(gl, cam, yard.root.matrix)
      const resized = feed.swCover.value.image
      if (resized.width !== Math.ceil((w - 1) / 3) || resized.height !== Math.ceil((h - 7) / 3))
        throw Error('stale mask')
      cover.dispose()
      if (feed.swScale.value.x || feed.swCover.value) throw Error('coverage not released')
      yard.dispose()
      paint.dispose()
      gl.setRenderTarget(null)
      target.dispose()
      gl.dispose()
      return {
        ready,
        filled,
        wet,
        repeat,
        shafts,
        widths,
        jacket,
        brine,
        shade,
        clean,
        covered,
        coarse,
        trim,
        disposed,
        closed: tower.image.width + relief.image.width + salt.image.width + rooms.image.width,
        held: gl.info.memory.textures,
      }
    }, plan)
    console.log('Pier finishes', result)
    assert(result.ready.length === 7 && result.ready.every(Boolean))
    assert.deepEqual(result.widths, [1254, 2048, 1254, 2048])
    assert(result.jacket > 10000 && result.brine > 5000)
    assert(result.filled > 360000 && result.filled < 620000)
    assert(result.wet > 14000 && result.shafts > 4300 && result.shade > 2800)
    assert(result.repeat < 32 && result.clean < 32)
    assert(result.coarse === 272 * 160 && result.covered > 1024 && result.trim < 32)
    assert(result.disposed === 5 && !result.closed && !result.held)
    console.log('PASS structure light, surface separation, rain and teardown')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
