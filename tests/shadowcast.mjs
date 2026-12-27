// Alternate the independent camera and depth rows with the complete
// union on the very same ground survey. A previous layer may be empty;
// the following draw still has to restore each root and all six heights.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

for (const flag of ['cameraProof', 'cameraProof/coral']) {
  const { chart, routes } = await chartworld(flag)
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1024, 700, 0)
      const report = await p.evaluate(splitShadow, {
        chart,
        state: routes[chart.terrain === 0 ? 9 : 157][10],
      })
      console.log(flag, report)
      assert.equal(report.gl, 0)
      assert.equal(report.control, 0)
      assert(report.frames === 36 && report.stable > 2000000)
      assert(report.casters > 0 && report.visible > 0 && report.skipped > 10000 && report.extra > 0)
      assert.equal(report.different, 0)
      assert(report.brush > 0 && report.brushDepth > 0 && report.skipBrush > 0 && report.skipDepth > 0)
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function splitShadow({ chart, state }) {
  const { forestShadowLayer } = await import('./arboretum.js')
  const { Crust, offsetPoint, rangeBearing } = await import('./crust.js')
  const { riverPoint } = await import('./river.js')
  const { landscape } = await import('./landscape.js')
  const terrain = new Crust(chart),
    curve = terrain.channels[0]
  const coast = chart.terrain === 0
  const site = chart.sites[coast ? 2 : 0]
  const at = coast ? offsetPoint(site.at, 982, 665, terrain.R) : riverPoint(curve, terrain.R, 176)
  const direction = coast ? 1.96 : rangeBearing(at, riverPoint(curve, terrain.R, 182), terrain.R).az
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const view = await landscape(canvas, chart, undefined, 'high')
  const renderer = view.gl,
    gl = renderer.getContext()
  const draw = renderer.renderBufferDirect
  const shadow = view.scene.children.find((q) => q.isDirectionalLight && q.castShadow).shadow.camera
  if (!shadow.layers.isEnabled(forestShadowLayer)) throw Error('missing depth pass')
  let stats
  const r = {
    frames: 0,
    different: 0,
    stable: 0,
    casters: 0,
    visible: 0,
    skipped: 0,
    extra: 0,
    gl: 0,
    control: 0,
    peak: 0,
    brush: 0,
    brushDepth: 0,
    skipBrush: 0,
    skipDepth: 0,
  }
  const poses = [
    [site.at, site.h + 11, 0.1],
    [at, Math.max(0, terrain.level(at)) + 7, direction],
  ]
  const next = () => new Promise(requestAnimationFrame)
  try {
    view.resize(800, 500, 1)
    await new Promise((done) => view.startAtlas(done, 1024))
    const buffers = [0, 1, 2].map(() => new Uint8Array(canvas.width * canvas.height * 4))
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (
        stats &&
        object.isInstancedMesh &&
        geometry.attributes?.lowerRoot &&
        !geometry.attributes.spine &&
        !geometry.attributes.species
      ) {
        const submitted = ((geometry.index?.count ?? geometry.attributes.position.count) * object.count) / 3
        if (camera === shadow) stats.casters += submitted
        if (camera === view.cam) stats.visible += submitted
      }
      if (stats && /^Understory [0-9]+$/.test(object.name) && !geometry.hasAttribute('crownPads')) {
        const submitted = ((geometry.index?.count ?? geometry.attributes.position.count) * object.count) / 3
        if (camera === shadow) stats.brushDepth += submitted
        if (camera === view.cam) stats.brush += submitted
      }
      return draw.call(this, camera, scene, geometry, material, object, group)
    }
    for (const [at, height, yaw] of poses) {
      const pose = {
        ...state,
        at,
        height,
        yaw,
        skids: height - terrain.level(at),
        groundSpeed: 0,
        speed: 0,
        pitch: 0,
        side: 0,
        vs: 0,
        bank: 0,
      }
      await view.prepare(pose, 'max')
      // The full sun camera often covers all the ground plants. Also
      // sweep a narrow depth frame past both sides of a clearing.
      for (let j = -48; j < 18; j++) {
        if (j === -48 || j === 9) {
          shadow.zoom = j === 9 ? 6 : 1
          shadow.updateProjectionMatrix()
        }
        await next()
        const t = 260 + j / 30,
          az = yaw + Math.max(j, 0) * 0.47
        const options = {
          preload: 'max',
          camera: [0, 2.8, 0],
          target: [14 * Math.sin(az), 2.8 - (Math.max(j, 0) % 3) * 6, -14 * Math.cos(az)],
          weather: { seconds: t, preset: 'clear' },
          cut: j === -48,
        }
        if (j < 0) {
          view.render(pose, t, options)
          continue
        }
        const counts = []
        for (let k = 0; k < 3; k++) {
          stats = { casters: 0, visible: 0, brush: 0, brushDepth: 0 }
          if (k === 1) shadow.layers.disable(forestShadowLayer)
          try {
            view.render(pose, t, options)
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buffers[k])
          } finally {
            shadow.layers.enable(forestShadowLayer)
            counts.push(stats)
            stats = null
          }
        }
        const [a, b, c] = buffers
        for (let i = 0; i < a.length; i += 4) {
          let change = 0,
            control = 0
          for (let j = i; j < i + 3; j++) {
            change = Math.max(change, Math.abs(a[j] - b[j]))
            control = Math.max(control, Math.abs(a[j] - c[j]))
          }
          if (control > 1) {
            r.control++
            continue
          }
          r.stable++
          if (change > 1) r.different++
          r.peak = Math.max(r.peak, change)
        }
        r.frames++
        r.brush += counts[0].brush
        r.brushDepth += counts[0].brushDepth
        if (counts[0].brushDepth > counts[1].brushDepth || counts[0].brush > counts[1].brush)
          throw Error('extra understory')
        r.skipBrush += counts[1].brush - counts[0].brush
        r.skipDepth += counts[1].brushDepth - counts[0].brushDepth
        r.casters += counts[0].casters
        r.visible += counts[0].visible
        if (counts[0].casters > counts[1].casters || counts[0].visible > counts[1].visible)
          throw Error('extra rows')
        r.skipped += counts[1].casters - counts[0].casters
        r.extra += counts[1].visible - counts[0].visible
      }
    }
    r.gl = gl.getError()
    return r
  } finally {
    shadow.layers.enable(forestShadowLayer)
    renderer.renderBufferDirect = draw
    view.dispose()
    canvas.remove()
  }
}
