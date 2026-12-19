// Compare the composited framebuffer with analytic rays and the individual
// layers of the same renderer. Exercise real ports, including a planet
// clipping its sun, a moon clipping a gas giant and a detached ring system.
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
await game(
  async (pilot) => {
    const { p } = await pilot(850, 620, 0)
    const rows = await p.evaluate(async (catalog) => {
      const T = await import('three')
      const { pier } = await import('/pier.js')
      const { pierWindow } = await import('/pierwindow.js')
      const { fieldAt } = await import('/parallax.js')
      const { createSky } = await import('/cosmos.js')
      const w = 512,
        h = 320
      const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true })
      renderer.setSize(w, h)
      const gl = renderer.getContext()
      function color(r, g, b) {
        const q = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
        q.needsUpdate = true
        return q
      }
      const dark = color(0, 0, 0),
        land = color(192, 163, 120)
      const flight = createSky(new T.Scene(), null, null, renderer)
      const scene = new T.Scene()
      const cam = new T.PerspectiveCamera(35, w / h, 0.08, 154)
      const view = pierWindow(
        scene,
        (name, repeat) => (repeat && !['meridian', 'intertide'].includes(name) ? land : dark),
        flight.stellarChart,
      )
      const sky = scene.getObjectByName('Orbital sky')
      function read(include = () => true) {
        for (const o of scene.children)
          o.visible = o === sky || (!!o.userData.body && include(o.userData.body))
        renderer.render(scene, cam)
        const out = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
        if (gl.getError()) throw Error('GL error')
        return out
      }
      // Independent latitude/longitude lookup, including the seam.
      function lookup(plate, n) {
        const { data, width, height } = plate.image
        const u = (0.5 + Math.atan2(n.x, -n.z) / (2 * Math.PI)) * width - 0.5
        const v = (0.5 + Math.asin(n.y) / Math.PI) * height - 0.5
        let sum = 0
        for (let j = Math.floor(v); j <= Math.floor(v) + 1; j++)
          for (let i = Math.floor(u); i <= Math.floor(u) + 1; i++) {
            const b = 4 * (((i + width) % width) + width * Math.max(0, Math.min(height - 1, j)))
            sum +=
              (1 - Math.abs(i - u)) * (1 - Math.abs(j - v)) * (data[b] + data[b + 1] + data[b + 2])
          }
        return sum
      }
      const results = []
      const scenarios = [
        [0, 0, null, 0],
        [0, 18, null, 0.045],
        [2892, 20, 'b8', 0.032],
        [2054, 17, 'b8', 0.06],
        [4002, 16, 'b8', -0.028],
        [1073, 16, 'b8', 0.045],
        [2000, 5, 'sun', 0],
        [3293, 5, 'sun', 0.002],
        [494, 5, 'sun', 0.035],
      ]
      for (const [id, way, key, yaw] of scenarios) {
        const site = pier(id, way, catalog),
          field = fieldAt(id, way)
        const host = field.byKey.get(field.home),
          second = key && field.byKey.get(key)
        view.align(site)
        const plate = sky.material.uniforms.chart.value
        if (plate !== flight.stellarChart(id, way)) throw Error('different charts')
        cam.position.set(0.47, 1.31, -9.7)
        cam.rotation.set(0.013, yaw, 0)
        cam.setViewOffset(w, h, w * 0.016, -h * 0.02, w, h)
        const layers = scene.children.filter((o) => o.visible && o !== sky)
        const list = layers.map((o) => field.byKey.get(o.userData.body))
        const sorted = list.every(
          (q, i) =>
            !i ||
            (list[i - 1].distance >= q.distance &&
              layers[i].renderOrder > layers[i - 1].renderOrder),
        )
        if (!list.includes(host) || (second && !list.includes(second)))
          throw Error('layer omitted ' + site.slot)
        const whole = read(),
          noHost = read((k) => k !== host.key)
        const front = read((k) => k === host.key),
          background = read(() => false)
        const select = key && layers.find((o) => o.userData.body === key)
        let bare = null
        if (select && select.material.uniforms.dust.value > 0) {
          select.material.uniforms.dust.value = 0
          bare = read()
        }
        sky.material.uniforms.chart.value = dark
        const off = read(() => false)
        const before = new T.Vector3(...host.n)
        const east = new T.Vector3(...host.light).cross(before).normalize()
        const day = before.clone().cross(east)
        const aim = host.half - Math.min(0.036, host.half * 0.15)
        const forward = before
          .clone()
          .multiplyScalar(Math.cos(aim))
          .addScaledVector(day, Math.sin(aim))
        const right = east.clone().negate().applyAxisAngle(forward, site.roll)
        const up = right.clone().cross(forward)
        const local = new T.Vector3(),
          ray = new T.Vector3()
        function distance(a, b, p) {
          return (
            Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2])
          )
        }
        const cos1 = Math.cos(host.half - 0.004),
          cos2 = key && Math.cos(second.half - 0.004)
        const next = key && new T.Vector3(...second.n)
        let near = 0,
          leak = 0,
          overlap = 0,
          exposed = 0,
          rings = 0,
          dots = 0,
          holes = 0,
          stray = 0
        let signal = 0,
          residual = 0
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const k = (i + j * w) * 4
            local
              .set(((i + 0.5) * 2) / w - 1, ((j + 0.5) * 2) / h - 1, 0.36)
              .unproject(cam)
              .sub(cam.position)
              .normalize()
            ray
              .copy(right)
              .multiplyScalar(local.x)
              .addScaledVector(up, local.y)
              .addScaledVector(forward, -local.z)
            const occult = ray.dot(before) > cos1
            const bright = lookup(plate, ray),
              diff = distance(background, off, k)
            if (bright > 60) dots++
            if (bright > 60 && diff < 2) holes++
            if (bright < 1 && diff > 45) stray++
            signal += bright
            residual += Math.abs(diff - bright)
            if (occult) {
              near++
              if (distance(whole, front, k) > 3) leak++
              if (
                next &&
                ray.dot(next) > cos2 &&
                distance(noHost, background, k) > 26 &&
                distance(whole, noHost, k) > 26
              )
                overlap++
            } else if (next && ray.dot(before) < Math.cos(host.half + 0.014)) {
              if (ray.dot(next) > cos2 && distance(whole, front, k) > 32) exposed++
              if (
                bare &&
                ray.dot(next) < Math.cos(second.half * 1.12) &&
                distance(whole, bare, k) > 20
              )
                rings++
            }
          }
        view.leave()
        if (
          layers.some((o) => o.visible || o.material.uniforms.relief.value) ||
          sky.material.uniforms.chart.value
        )
          throw Error('stale texture')
        results.push({
          id,
          way,
          sorted,
          near,
          leak,
          overlap,
          exposed,
          rings,
          dots,
          holes,
          stray,
          signal,
          error: residual / signal,
        })
      }
      renderer.dispose()
      return results
    }, catalog)
    console.table(rows)
    for (const r of rows) {
      assert.ok(r.sorted && r.near > 10000)
      assert.equal(r.leak, 0)
      if ([2000, 3293, 4002, 1073].includes(r.id)) assert.ok(r.overlap > 150)
      if ([494, 2892, 2054].includes(r.id)) assert.ok(r.exposed > 1000)
      if ([2892, 2054].includes(r.id)) assert.ok(r.rings > 150)
    }
    const all = (field) => rows.reduce((n, row) => n + row[field], 0)
    assert.ok(all('dots') > 70)
    assert.equal(all('holes') + all('stray'), 0)
    assert.ok(rows.reduce((n, r) => n + r.signal * r.error, 0) / all('signal') < 0.18)
    console.log(
      'PASS mapped star chart, sun and moon contacts, projected dust rings, full occlusion and release',
    )
  },
  { states: [{ Docked: true }] },
)
