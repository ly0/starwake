import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { basis, dot3, offsetPoint, unitPoint } from '../web/crust.js'
import { localPoint } from '../web/terrainkit.js'
import { exerciseSky } from '../web/fieldsky.js'
import { anchorSun } from '../web/shadowfade.js'
import * as T from 'three'
import assert from 'node:assert/strict'

// Same altitude on either side of the date line, at the selected pad.
// Looking east in the morning and west at dusk must not move the survey.
const plan = {
  chart: {
    sun: [0.12, 0.37],
    sites: [{ at: [0.5, 3.1] }, { at: [-0.37, -3] }, { at: [1.01, -0.1] }],
  },
}
const before = structuredClone(plan)
for (const [i, site] of plan.chart.sites.entries()) {
  const { e, u } = basis(site.at)
  for (const [mode, altitude, side] of [['dawn', 7, 1], ['dusk', -2, -1]]) {
    const { chart } = exerciseSky(plan, mode, i)
    const ray = unitPoint(chart.sun)
    assert.equal(chart.sites, plan.chart.sites)
    assert.equal(chart.sun[0], plan.chart.sun[0])
    assert.ok(Math.abs(chart.sun[1]) <= Math.PI)
    assert.ok(Math.abs(Math.asin(dot3(ray, u)) * 180 / Math.PI - altitude) < 1e-8)
    assert.ok(dot3(ray, e) * side > 0)
  }
}
assert.deepEqual(plan, before)
assert.equal(exerciseSky(plan, 'day'), plan)
assert.equal(exerciseSky(plan, 'unknown'), plan)

// Test the actual Three directional light across poles, a date line,
// and distances long enough to change the tangent plane. Only integer
// pixel translations are allowed. Exercise the overhead sun too.
const light = new T.DirectionalLight()
const { camera, mapSize } = light.shadow
Object.assign(camera, { left: -175, right: 175, top: 175, bottom: -175, far: 780, near: 1 })
camera.updateProjectionMatrix()
mapSize.set(2048, 2048)
let fractional = 0,
  poses = 0
for (const radius of [380000, 7964000, 82000000]) {
  for (const origin of [
    [1.570796, 3.14],
    [-1.570796, 0.7],
    [-0.14, Math.PI - 0.00001],
    [0.42, -0.51],
  ]) {
    for (const star of [origin, [0.52, 0.89]]) {
      const sun = basis(star)
      const place = anchorSun(light, sun)
      const target = offsetPoint(origin, 30, 22, radius)
      let start
      for (let i = 0; i <= 64; i++) {
        const at = offsetPoint(origin, i * 943.77, i * 500.81, radius)
        const frame = basis(at)
        const day = new T.Vector3(dot3(sun.u, frame.e), dot3(sun.u, frame.u), -dot3(sun.u, frame.n))
        const h = 291 + i * 0.117
        place(frame, radius + h, day)
        light.updateMatrixWorld()
        light.target.updateMatrixWorld()
        light.shadow.updateMatrices(light)
        assert.ok(light.target.position.length() < 0.121)
        const ray = light.position.clone().sub(light.target.position).normalize()
        assert.ok(ray.distanceTo(day) < 1e-12)
        const p = localPoint(frame, radius, target, 318)
        p[1] -= h
        const uv = new T.Vector3(...p).applyMatrix4(light.shadow.matrix)
        start ??= uv.clone()
        for (const d of [uv.x - start.x, uv.y - start.y]) {
          const u = d * 2048
          fractional = Math.max(fractional, Math.abs(u - Math.round(u)))
        }
        // Move the fine map to the pier without moving the sky. Check
        // both depth planes and the subpixel phase of the original point.
        const focus = new T.Vector3(2400 + i * 0.105, 751, -3210 + i * 53.7)
        const expected = focus.clone()
        place(frame, radius + h, day, focus)
        assert.ok(focus.equals(expected))
        light.updateMatrixWorld()
        light.target.updateMatrixWorld()
        light.shadow.updateMatrices(light)
        assert.ok(light.target.position.distanceTo(focus) < 0.121)
        const towards = light.position.clone().sub(light.target.position).normalize()
        assert.ok(towards.distanceTo(day) < 1e-12)
        const center = focus.clone().applyMatrix4(light.shadow.matrix)
        assert.ok(Math.abs(center.x - 0.5) <= 0.5 / 2048 && Math.abs(center.y - 0.5) <= 0.5 / 2048)
        assert.ok(center.z > 0.44 && center.z < 0.47)
        const moved = new T.Vector3(...p).applyMatrix4(light.shadow.matrix)
        for (const d of [moved.x - uv.x, moved.y - uv.y]) {
          const shift = d * 2048
          fractional = Math.max(fractional, Math.abs(shift - Math.round(shift)))
        }
        poses++
      }
    }
  }
}
light.dispose()
console.log({ poses, fractional })
assert.ok(fractional < 1e-5)

const way = orbitalAddress(0, 10)
await game(
  async (pilot, errors) => {
    const { p, wait, click } = await pilot(1412, 794, 0)
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready') && messages.descentChart?.chart)
    const chart = await p.evaluate(() => messages.descentChart.chart)
    await click('#sw-landing [data-air=close]')
    const { floor, wing, cast, fade, cloudy } = await p.evaluate(shadows, chart)
    const skies = await p.evaluate(twilight, chart)
    console.log(JSON.stringify({ floor, wing, cast, fade, cloudy, skies }))
    assert.ok(skies[0].sun > skies[1].sun && skies[1].sun > 0 && skies[2].sun === 0)
    for (const sky of skies) {
      assert.ok(sky.lit > 500 && sky.textures > 5 && sky.growth === 0)
    }
    assert.deepEqual(errors, [])
    for (const scene of floor) assert.ok(scene.worst < 450 && scene.shade > 500)
    for (const scene of wing) assert.ok(scene.worst < 100 && scene.shade > 500)
    assert.ok(cast.every((s) => s.pixels > 10000))
    assert.ok(cast[1].x - cast[0].x > 30 && cast[0].x - cast[2].x > 56)
    assert.ok(Math.abs(cast[3].x - cast[0].x) <= 1)
    // The same hull under a moving cloud casts a fainter shadow.
    // Retain the original full-sun thresholds for the unfiltered light.
    assert.ok(cloudy[0] > 100000 && cloudy[0] < fade[0] * 0.75 && cloudy.at(-1) === 0)
    for (let j = 2; j < 6; j++) assert.ok(cloudy[j] < cloudy[j - 1] && cloudy[j] <= fade[j])
    assert.ok(fade[0] > 600000 && fade.at(-1) === 0)
    for (let i = 2; i < 6; i++) assert.ok(fade[i] < fade[i - 1])
    assert.ok(fade[3] > fade[0] * 0.25 && fade[3] < fade[0] * 0.75)
  },
  { school: true, states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function shadows(chart) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint, basis, unitPoint } = await import('./crust.js')
  const { localPoint } = await import('./terrainkit.js')
  const { localRay } = await import('./lowerair.js')
  const view = await landscape(document.createElement('canvas'), chart)
  const width = 1024,
    height = 608
  view.resize(width, height, 1)
  const gl = view.gl.getContext()
  const origin = chart.sites[0].at
  const light = view.scene.children.find((n) => n.isDirectionalLight && n.castShadow)
  const sun = localRay(origin, unitPoint(chart.sun))
  const hull = view.craft.node
  const q = {
    at: origin,
    ref: 1,
    tick: 1,
    phase: 'air',
    height: 0,
    yaw: 0,
    pitch: 0,
    bank: 0,
    speed: 0,
    side: 0,
    groundSpeed: 0,
    thrust: 0,
    gear: 0,
    lift: 0,
    tilt: 0,
    life: [],
  }
  const read = () => {
    const img = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, img)
    if (gl.getError() || gl.isContextLost()) throw Error('Ground shadow pass failed')
    return img
  }
  function compare(a, b, shadow = false) {
    let pixels = 0,
      mass = 0,
      x = 0
    for (let i = 0; i < a.length; i += 4) {
      let high = 0
      for (let j = i; j < i + 3; j++) {
        const d = b[j] - a[j]
        high = Math.max(high, shadow ? d : Math.abs(d))
      }
      if (high > 8) {
        pixels++
        mass += high
        x += (i / 4) % width
      }
    }
    return { pixels, mass, x: Math.round(x / Math.max(1, pixels)) }
  }
  async function prime() {
    view.render(q, 90, { force: true, preload: true })
    for (let i = 0; i < 10; i++) {
      await new Promise(requestAnimationFrame)
      view.render(q, 90, { preload: true })
    }
  }
  function photo(camera, target) {
    view.render(q, 90, { camera, target, preload: true })
    return read()
  }
  try {
    await new Promise((r) => view.startAtlas(r, 512))
    // Cancel the camera movement and keep time fixed. Measure changes
    // through the forest and above the pad with the hull out of view.
    const floor = []
    hull.visible = false
    for (const [x, z] of [
      [0, 0],
      [-970, 1570],
    ]) {
      q.at = offsetPoint(origin, x, z, chart.radius)
      const h = view.c.level(q.at) + 68
      q.height = h
      await prime()
      const paint = (dy) => {
        q.height = h + dy
        return photo([0, 20 - dy, 58], [0, -54 - dy, -25])
      }
      const base = paint(0)
      const delta = [0.05, 0.1, 0.15, 0.179, 0.2, 0.25].map((d) => compare(base, paint(d)).pixels)
      light.shadow.intensity = 0
      const shade = compare(base, paint(0), true).pixels
      light.shadow.intensity = 1
      floor.push({ shade, delta, worst: Math.max(...delta) })
    }
    // Hide only the colour pass of the ship. Its moving silhouette
    // must still reach the ground, cross both sides of the pad and
    // follow a continuous fade before the far plane of its light.
    let fullSun = false,
      receiver
    view.scene.traverse((node) => {
      if (node.material?.uniforms?.cloudLoss) receiver = node.material.uniforms
    })
    if (!receiver?.beamAmount.value) throw Error('No cloud mask')
    view.scene.onBeforeRender = () => {
      if (fullSun) receiver.beamAmount.value = 0
      hull.visible = false
    }
    const h = view.c.level(origin)
    q.at = origin
    q.height = h + 36
    q.gear = 1
    q.yaw = 0.64
    await prime()
    function footprint(dx, d) {
      const v = sun.clone().multiplyScalar(d)
      q.at = offsetPoint(origin, v.x + dx, -v.z, chart.radius)
      q.height = h + v.y
      const ground = localPoint(basis(q.at), chart.radius, origin, h)
      ground[1] -= q.height
      const camera = ground.map((n, i) => n + [0, 90, 33][i])
      hull.visible = true
      const shadow = photo(camera, ground)
      if (hull.visible) throw Error('Hull still in frame')
      const bare = photo(camera, ground)
      return compare(shadow, bare, true)
    }
    const cast = [0, 6, -11, 0].map((dx) => footprint(dx, 45))
    const sweep = () => [250, 300, 320, 350, 375, 400, 422, 440].map((d) => footprint(0, d).mass)
    const cloudy = sweep()
    fullSun = true
    const fade = sweep()
    fullSun = false
    // Look at only the hull, at close range. A ground-fixed pass
    // shared by both objects makes wing shadows crawl over the rivets.
    view.scene.onBeforeRender = () => {
      for (const n of view.scene.children)
        if (n !== hull && !n.isLight && n !== light.target) n.visible = false
    }
    hull.visible = true
    q.at = origin
    q.height = 1800
    await prime()
    const wing = []
    for (const camera of [
      [0, 33, 65],
      [0, 20, 34],
      [46, 16, 0],
      [18, 16, -26],
      [-26, 29, 31],
    ]) {
      const paint = (dy) => {
        q.height = 1800 + dy
        return photo(camera, [0, 4, 0])
      }
      const base = paint(0)
      const worst = Math.max(...[0.03, 0.179, 0.42].map((d) => compare(base, paint(d)).pixels))
      light.shadow.intensity = 0
      const shade = compare(base, paint(0), true).pixels
      light.shadow.intensity = 1
      wing.push({ worst, shade })
    }
    return { floor, wing, cast, fade, cloudy }
  } finally {
    view.dispose()
  }
}

// Exercises with low or no sunlight enter with empty
// maps. They still need complete depth textures on the first draw.
async function twilight(input) {
  const { landscape } = await import('./landscape.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const results = []
  for (const sky of ['dawn', 'dusk', 'night']) {
    const { chart } = exerciseSky({ chart: input }, sky)
    const site = chart.sites[0]
    const view = await landscape(document.createElement('canvas'), chart)
    try {
      view.resize(480, 320, 1)
      const gl = view.gl.getContext()
      const q = {
        at: site.at,
        phase: 'air',
        height: site.h + 70,
        yaw: 0,
        pitch: 0,
        bank: 0,
        speed: 0,
        side: 0,
        groundSpeed: 0,
        thrust: 0,
        gear: 1,
        lift: 0,
        tilt: 0,
      }
      const light = view.scene.children.find((n) => n.isDirectionalLight && n.castShadow)
      view.render(q, 100, { force: true })
      const sample = new Uint8Array(480 * 320 * 4)
      gl.readPixels(0, 0, 480, 320, gl.RGBA, gl.UNSIGNED_BYTE, sample)
      if (gl.getError() || gl.isContextLost()) throw Error('No cold-start texture')
      let lit = 0
      for (let i = 0; i < sample.length; i += 4)
        if (Math.max(sample[i], sample[i + 1], sample[i + 2]) > 16) lit++
      await view.prepare(q)
      for (let i = 0; i < 4; i++) view.render(q, 101 + i / 20)
      const textures = view.gl.info.memory.textures
      for (let i = 0; i < 20; i++) {
        q.gear = i / 20
        view.render(q, 102 + i / 20)
      }
      if (gl.getError() || gl.isContextLost()) throw Error('Unstable twilight')
      results.push({
        sky,
        lit,
        textures,
        sun: light.intensity,
        growth: view.gl.info.memory.textures - textures,
      })
    } finally {
      view.dispose()
    }
  }
  return results
}
