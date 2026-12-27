// Synthetic camera track on a real chart. No pilot actions are injected
// into the simulation and no command changes its clock or flight position.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { measureSwell } from './swell.mjs'
import { sunTrack, measurePenumbra } from './suntrack.mjs'
import { groundWorkers, handover } from './landreserve.mjs'
import { standWorkers } from './standbuffer.mjs'
import { pairedFlight, boostTrack, alternatingHelm, positions, views, unevenTimes } from './flightpair.mjs'
import { compareCharts } from './landcross.mjs'
import { crownFlight } from './crownflight.mjs'
import { pastureFlight } from './pastureflight.mjs'
import { facets } from './outcrop.mjs'
import { checkCoverage, airSweep } from './aircolumn.mjs'
import { formationFlight } from './formationflight.mjs'
import { skyFlight } from './skyflight.mjs'
import { checkStream, entryPixels } from './entryflow.mjs'
import { cameraSurvey } from './chase.mjs'
import { chartSpan } from '../web/heightfield.js'
import { orbitalAddress } from '../web/reach.js'
const way = orbitalAddress(0, 10)
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1412, 794, 0)
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready') && messages.descentChart?.chart)
    const chart = await p.evaluate(() => messages.descentChart.chart)
    assert.equal(chart.name, '白鹿径 VI')
    console.log(cameraSurvey(chart))
    await click('#sw-landing [data-air=close]')
    const jitter = process.argv.includes('--jitter')
    const stalls = process.argv.includes('--stalls')
    if (jitter || stalls || process.argv.includes('--fields')) {
      await checkFields(p, process.argv.includes('--all'), jitter, stalls)
      if (!process.argv.includes('--resume') && !process.argv.includes('--rejoin')) return
    }
    if (process.argv.includes('--resume') || process.argv.includes('--rejoin')) {
      if (process.argv.includes('--resume')) await checkResume(p, chart)
      if (process.argv.includes('--rejoin')) await checkResume(p, chart, true)
      return
    }
    if (process.argv.includes('--slow')) return checkTurns(p, chart, false, true)
    if (process.argv.includes('--turns')) return checkTurns(p, chart, true)
    const passes = [
      { leg: 4, length: 3550, speed: 458, clearance: 93 },
      { leg: 2, length: 4600, speed: 510, clearance: 78 },
    ]
    for (const pass of [...passes, ...passes.map((p) => ({ ...p, bursts: true }))]) {
      const pair = await p.evaluate(pairedFlight, { chart, ...pass })
      console.log({ speed: pass.speed, bursts: !!pass.bursts, pair })
      assert.ok(pair.delivered > 160 && pair.contrast > pair.frames * 0.95)
      assert.ok(pair.offset[1] < 0.01 && pair.offset[0] < 2)
      // No large flicker, either dispersed or in a single 32 px tile.
      assert.ok(pair.peak < 96 && pair.cluster < 24 && pair.total < pair.frames * 5)
    }
    // On the same shoreline the old queue could put the centre 198 m
    // behind the aircraft. Test pixels as well as the scheduler bounds.
    const turn = await p.evaluate(pairedFlight, {
      chart,
      leg: 0,
      length: 3264,
      speed: 510,
      clearance: 55,
      hardTurn: true,
    })
    console.log({ turn })
    assert.equal(turn.frames, 384)
    assert.equal(turn.contrast, turn.frames)
    assert.ok(turn.delivered > 160 && turn.offset[1] < 0.01 && turn.offset[0] < 118)
    assert.ok(turn.peak < 96 && turn.cluster < 24 && turn.total < turn.frames * 5)
    // The accelerator changes the distance travelled during a stall.
    // On the second bank, the old forecast missed the exit by 227 m.
    const departure = await p.evaluate(pairedFlight, {
      chart,
      clearance: 54,
      speed: 540,
      departure: boostTrack(60, 384, 2.29, 540),
    })
    console.log({ departure })
    assert.equal(departure.frames, 384)
    assert.equal(departure.contrast, departure.frames)
    assert.ok(departure.delivered > 140 && departure.offset[1] < 0.01 && departure.offset[0] < 64)
    assert.ok(departure.peak < 64 && departure.cluster < 16 && departure.total < departure.frames * 2)
    // At 510 m/s, reversing every four ticks leaves two sheets 70 m
    // apart on frame 414. The finer layers can already span the gap.
    const steer = alternatingHelm(60, 510, 0.58, 'rudder', 4)
    let east = 121,
      south = 254
    const weave = Array.from({ length: 463 + 60 }, (_, i) => {
      const { bearing, speed } = steer(i)
      if (i) {
        east += (speed / 60) * Math.sin(bearing)
        south += (speed / 60) * Math.cos(bearing)
      }
      return { x: east, z: south, yaw: Math.PI - bearing }
    })
    const bank = await p.evaluate(pairedFlight, { chart, speed: 510, clearance: 70, weave })
    console.log({ bank })
    assert.equal(bank.frames, 463)
    assert.equal(bank.contrast, bank.frames)
    assert.ok(bank.step.every((n) => n < 9))
    assert.ok(bank.offset.every((n) => n < 0.01))
    assert.ok(bank.peak <= 100 && bank.cluster < 24 && bank.total < bank.frames * 4)
    await checkTurns(p, chart)
    // A 512 m arc ends on a sheet edge. Even the reference with
    // next-frame replies used to fall hundreds of metres behind here.
    const edge = await p.evaluate(pairedFlight, {
      chart,
      speed: 510,
      length: 6120,
      clearance: 70,
      edge: true,
    })
    console.log({ edge })
    assert.equal(edge.frames, 1440)
    assert.equal(edge.contrast, edge.frames)
    assert.ok(edge.requests.every((n) => n >= 100 && n <= 320))
    assert.ok(edge.offset[0] < 118 && edge.offset[1] < 0.01)
    assert.ok(edge.peak <= 100 && edge.cluster < 24 && edge.total <= edge.frames * 3)
    const swell = await p.evaluate(measureSwell)
    console.log({ swell })
    assert.ok(swell.crest[0] > 0.4 && swell.crest[1] > 0.34 && swell.crest[2] > 0.17)
    assert.ok(swell.crest[3] === 0 && swell.edge < 0.001 && swell.mid < 0.001)
    assert.ok(swell.pin < 0.0001 && swell.diagonal < 0.001 && swell.halfStep < 0.001 && swell.far === 0)

    // A bright lake exposes an entire row of displaced surface samples
    // when two reserve pages use different spacings on the same edge.
    const charts = await chartworld('terrainProof')
    const [glacier] = charts.find(([c]) => c.name === '远帆海 III-1')
    assert.equal(glacier.terrain, 3)
    for (const [body, leg] of [
      [glacier, 3],
      [chart, 5],
      [chart, 8],
    ]) {
      const views = await p.evaluate(compareCharts, { chart: body, leg })
      console.log({ boundary: body.name, leg, views })
      assert.equal(views.length, 4)
      for (const v of views)
        assert.ok(v.contrast > 35 && v.changed < 620 && v.cluster < 48, JSON.stringify(v))
    }
    const [volcano] = charts.find(([c]) => c.name === '曙光星系 I-2')
    assert.equal(volcano.terrain, 2)
    const lava = await p.evaluate(pairedFlight, {
      chart: volcano,
      leg: 2,
      speed: 510,
      length: 2550,
      clearance: 85,
      bursts: true,
    })
    console.log({ lava })
    assert.ok(lava.delivered > 90 && lava.contrast === lava.frames)
    assert.ok(lava.peak < 55 && lava.cluster < 16 && lava.total < lava.frames * 2)
    console.log(checkCoverage())
    const { pairs: strata, arrival } = await p.evaluate(airSweep, chart)
    assert.ok(arrival.peak < 0.002 && arrival.worst < 2 && arrival.total > 0.08, JSON.stringify(arrival))
    assert.equal(strata.length, 22)
    for (const pair of strata) assert.ok(pair.share < 0.001 && pair.avg < 0.6, JSON.stringify(pair))
    console.log({ arrival, layers: strata.length, change: Math.max(...strata.map((p) => p.share)) })
    checkStream(chart)
    const sky = await p.evaluate(skyFlight, chart)
    console.log({ sky })
    assert.equal(sky.failures, 0)
    assert.equal(sky.buffers, 0)
    assert.equal(sky.resumed, 0)
    assert.equal(sky.afterResize, 0)
    assert.ok(sky.cover > 0.22 && sky.cover < 0.88)
    assert.ok(sky.turned > 10 && sky.slow < 0.5 && sky.moved > 10 && sky.rain > 20)
    assert.ok(sky.coarse < 4)
    const formation = await p.evaluate(formationFlight, chart)
    console.log({ formation })
    assert.deepEqual(formation, [16, 13, 16, 1, 1, 0, 0, 1, 2, 0])
    const flash = await p.evaluate(entryPixels, chart)
    console.log({ flash })
    assert.ok(flash.flare > 1000 && flash.vertical > 800 && flash.turn > 350)
    assert.ok(flash.dim === 0 && flash.idle === 0)
    assert.ok(flash.burn > 300 && flash.burn > flash.rising && flash.rising > 5)
    const sunlight = await p.evaluate(sunTrack, { chart, dusk: false })
    const evening = await p.evaluate(sunTrack, { chart, dusk: true })
    for (const light of [sunlight, evening]) {
      assert.ok(light.fractional < 1e-6, JSON.stringify(light))
      assert.ok(light.clear + light.blocked + light.grazing >= 729)
    }
    assert.ok(sunlight.clear > 1200 && evening.blocked > 400 && sunlight.grazing + evening.grazing < 110)
    assert.ok(sunlight.errors + evening.errors <= 2)
    assert.ok(sunlight.filteredErrors + evening.filteredErrors <= 2)
    assert.ok(evening.shaded > 3500, JSON.stringify(evening))
    console.log({ sunlight, evening })
    const shadow = await p.evaluate(measurePenumbra)
    const { one, wall, slopeSamples, selfShadow } = shadow
    assert.ok(one.high <= 18 && Math.abs(one.sum - 1) < 0.04, JSON.stringify(shadow))
    assert.ok(wall.high === 255 && wall.peak <= 6 && wall.regress <= 1, JSON.stringify(shadow))
    assert.ok(
      wall.edge >= 44 && wall.edge <= 56 && slopeSamples === 15 && selfShadow <= 2,
      JSON.stringify(shadow),
    )
    console.log({ shadow })
    const transfer = await p.evaluate(handover, chart)
    assert.ok(transfer.extra > 0 && transfer.checks >= 8)
    console.log({ transfer })
    const terrain = await p.evaluate(groundWorkers, chart)
    assert.equal(terrain.compared, 96)
    assert.ok(terrain.bytes[9] >= terrain.bytes[7] && terrain.bytes[9] < terrain.bytes[1])
    assert.equal(terrain.bytes[7], terrain.bytes[6])
    assert.equal(terrain.bytes[6], terrain.bytes[5])
    assert.equal(terrain.bytes[5], terrain.bytes[4])
    assert.ok(terrain.outerBytes > 0)
    assert.ok(terrain.bytes[4] >= terrain.bytes[2] && terrain.bytes[4] < terrain.bytes[1])
    assert.ok(terrain.bytes[2] < terrain.bytes[1] && terrain.bytes[2] > terrain.bytes[0])
    console.log({ terrain })
    const packed = await p.evaluate(standWorkers, chart)
    assert.ok(packed.rows > 1000 && packed.bytes >= packed.rows * 26 * 4)
    console.log({ packed })
    for (const antialias of [true, false]) {
      const { draws, frames, margins, skyChecks, roots, steep } = await p.evaluate(crownFlight, {
        chart,
        antialias,
      })
      assert.equal(margins, 16)
      assert.equal(skyChecks.length, 8 * 7 * 3)
      assert.equal(roots, 16)
      assert.equal(steep, 6)
      assert.equal(frames, 246 + 2 * (margins + roots + steep + 3) + 8 * 7 * 4)
      let unstable = 0,
        contrasted = 0
      for (const row of skyChecks) {
        assert.ok(
          row.painted > 2500 && row.changed <= Math.max(8, row.painted * 0.0015),
          JSON.stringify({ antialias, ...row }),
        )
        unstable += row.changed
        contrasted += row.painted
      }
      console.log({ antialias, roots, steep, skyPairs: skyChecks.length, unstable, contrasted })
      assert.equal(draws.length, 8)
      for (const q of draws) {
        assert.ok(q.coverage > (q.angle > 1.5 ? 0.91 : 0.82), JSON.stringify(q))
        assert.ok(q.step < 0.14 && q.light < 0.115, JSON.stringify(q))
        assert.ok(q.residual < 6.5, JSON.stringify(q))
      }
      console.log({
        antialias,
        frames,
        minCover: Math.min(...draws.map((d) => d.coverage)),
        maxStep: Math.max(...draws.map((d) => d.step)),
        maxLight: Math.max(...draws.map((d) => d.light)),
      })
      const pasture = await p.evaluate(pastureFlight, { antialias })
      assert.equal(pasture.frames, 12)
      assert.equal(pasture.peak, 0, JSON.stringify(pasture))
      assert.equal(pasture.cut, 0, JSON.stringify(pasture))
      assert.ok(pasture.full > 8000 && pasture.saved / pasture.full > 0.55)
      console.log({ antialias, pasture })
      const samples = await p.evaluate(facets, { chart, antialias })
      assert.equal(samples.length, 35)
      for (const key of ['pan', 'tilt', 'move']) {
        let changed = 0,
          painted = 0
        for (const sample of samples) {
          const q = sample[key]
          assert.ok(q.changed <= Math.max(8, q.painted * 0.0015), JSON.stringify({ key, antialias, sample }))
          changed += q.changed
          painted += q.painted
        }
        console.log({ antialias, key, changed, painted })
      }
    }
    await p.evaluate(async (chart) => {
      const { landscape } = await import('./landscape.js')
      const { offsetPoint, rangeBearing, smooth, flightSpan } = await import('./crust.js')
      const { chartSpan, gridBasis, planePoint, pitch, morphLo } = await import('./heightfield.js')
      const { apron, vergeEdge, vergeReach } = await import('./stand.js')
      let delayed = false,
        arrivals = 0
      const NativeWorker = window.Worker
      window.Worker = class extends NativeWorker {
        constructor(url, opt) {
          super(url, opt)
          if (!String(url).endsWith('/landworker.js')) return
          this.addEventListener('message', (e) => {
            if (!delayed) return
            e.stopImmediatePropagation()
            const slow = arrivals++ % 7 === 3
            const lag =
              delayed === 'coast' ? (slow ? 590 : 305) : (slow ? 135 : 70) * (delayed === 'boost' ? 2 : 1)
            setTimeout(() => this.onmessage?.(e), lag)
          })
        }
      }
      const canvas = document.createElement('canvas')
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9999999'
      document.body.append(canvas)
      const view = await landscape(canvas, chart)
      view.resize(innerWidth, innerHeight, 1)
      const home = chart.sites[0]
      const ctx = view.gl.getContext()
      await new Promise((ok) => view.startAtlas(() => ok(), 1024))
      function read() {
        const pixels = new Uint8Array(innerWidth * innerHeight * 4)
        ctx.readPixels(0, 0, innerWidth, innerHeight, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels)
        if (ctx.getError() !== ctx.NO_ERROR) throw Error('WebGL read failed')
        return pixels
      }
      function frame(
        x,
        z,
        h,
        force = false,
        yaw = 1.185,
        time = 130,
        moving = false,
        speed = moving ? 422 : 116,
      ) {
        const at = offsetPoint(home.at, x, z, chart.radius)
        view.render(
          {
            phase: 'air',
            at,
            height: h,
            yaw,
            pitch: 0,
            bank: 0,
            gear: 0,
            tilt: 0,
            groundSpeed: speed,
            thrust: 0.47,
            lift: 0.32,
          },
          time,
          { cut: !moving, force },
        )
        return view.terrainStatus()
      }
      frame(0, 0, 259, true)
      function compare(a, b) {
        let jumps = 0,
          bright = 0
        for (let i = 0; i < a.length; i += 4) {
          const v = Math.max(
            Math.abs(a[i] - b[i]),
            Math.abs(a[i + 1] - b[i + 1]),
            Math.abs(a[i + 2] - b[i + 2]),
          )
          if (v > 8) jumps++
          if (v > 32) bright++
        }

        return {
          jumps: (jumps * 400) / a.length,
          bright: (bright * 400) / a.length,
        }
      }
      window.walk = {
        ledge() {
          // At this spur the drop under the keel crosses 250 m while the
          // grass beside the hull is still in frame. Hold the sky, wind,
          // camera and visible footprint identical to float precision.
          // The former spur at (-2392,168) is now under the lake.
          const x = 2056,
            z = 2376
          const at = offsetPoint(home.at, x, z, chart.radius)
          const altitude = view.c.level(at) + 250
          const group = view.scene.getObjectByName('Meadow')
          view.reset()
          view.drag(0.98, 0.55)
          view.zoom(0.76)
          const draw = (dh, force = false) => frame(x, z, altitude + dh, force, 1.01858, 700)
          draw(0, true)
          draw(-1e-8)
          const before = read()
          const first = group.visible && group.children.some((q) => q.visible && q.count)
          draw(1e-8)
          const second = group.visible && group.children.some((q) => q.visible && q.count)
          const image = compare(before, read())
          draw(900)
          const high = group.visible
          view.reset()
          return { first, second, high, ...image }
        },
        direct() {
          // Select a waypoint well beyond the range of a local sheet.
          // Direct entry has no lateral movement and must keep all its rings.
          const focus = chart.sites.find((p) => rangeBearing(home.at, p.at, chart.radius).range > 105000)
          if (!focus) throw Error('Need distant waypoint')
          const samples = []
          for (const height of [12000, 4600, 700, home.h + 92]) {
            view.render(
              {
                phase: 'entry',
                auto: false,
                focus,
                target: chart.sites.indexOf(focus),
                at: home.at,
                height,
                yaw: 0,
                pitch: 0,
                bank: 0,
                groundSpeed: 0,
                gear: 0,
                tilt: 0,
                thrust: 0.26,
                lift: 0.7,
              },
              130,
              { force: true, cut: true },
            )
            const v = view.terrainStatus()
            const [x, z] = planePoint(gridBasis(v.origin), chart.radius, home.at)
            const gap = Math.hypot(x - v.center[0], z - v.center[1])
            if (!view.groundReady() || gap > 1) throw Error('Direct approach streamed wrong terrain')
            samples.push(gap)
          }
          return {
            vertical: samples,
            marker: Math.round(rangeBearing(home.at, focus.at, chart.radius).range),
          }
        },
        ridge() {
          let error = 0,
            gap = Infinity,
            azimuth = 0
          for (const [x, z, rise, yaw, zoom, tilt] of [
            [1060, 1440, 66.627, 3.6652, 4.55, 0],
            [1600, 270, 66.627, 3.6652, 2.5, 0],
            [1060, 1440, 139.627, 3.6652, 4.55, -0.32],
            [1600, 270, 66.627, 3.19, 3.1, -0.34],
          ]) {
            view.reset()
            view.zoom(zoom)
            view.drag(0, tilt)
            const at = offsetPoint(home.at, x, z, chart.radius)
            const h = view.c.level(at) + rise
            frame(x, z, h, true, yaw)
            const v = view.cam.position
            const length = zoom * (75 + 11 * smooth((h - 166) / 3500))
            error = Math.max(error, Math.abs(v.length() - length))
            azimuth = Math.max(azimuth, Math.abs(v.x * Math.cos(yaw) + v.z * Math.sin(yaw)))
            // Trace from both wingtips to the actual camera as well as
            // from the hull centre. Include the camera endpoint itself.
            for (let j = 0; j <= Math.ceil(length); j++) {
              const f = j / Math.ceil(length)
              for (const side of [-1, 0, 1]) {
                const w = flightSpan * side * (1 - f)
                const p = offsetPoint(
                  at,
                  v.x * f + Math.cos(yaw) * w,
                  -v.z * f - Math.sin(yaw) * w,
                  chart.radius,
                )
                gap = Math.min(gap, h + f * v.y - view.c.level(p))
              }
            }
          }
          view.reset()
          frame(0, 0, 259, true)
          return { error, gap, azimuth }
        },
        highland(x, z, level) {
          // Hold the chart fix still. Only the flight altitude changes, so
          // a ground-window handoff cannot conceal a camera cut.
          const at = offsetPoint(home.at, x, z, chart.radius)
          const ground = view.c.level(at)
          const slope = offsetPoint(at, 0, 52, chart.radius)
          const ref = view.c.level(slope)
          view.reset()
          let t = 100
          const look = (h, speed, moving = false) => {
            frame(x, z, h, false, 0, (t += 1 / 60), moving, speed)
            const v = view.cam.position
            return { angle: (Math.asin(v.y / v.length()) * 180) / Math.PI, radius: v.length() }
          }
          frame(x, z, level - 4, true, 0, t, false, 0)
          const speeds = [0, 12, 32, 55, 67, 120, 274].map((speed) => {
            const before = look(level - 0.1, speed)
            const after = look(level + 0.1, speed)
            return {
              speed,
              angle: after.angle,
              step: Math.abs(after.angle - before.angle),
              shift: Math.abs(after.radius - before.radius),
            }
          })
          let last,
            maxPixels = 0,
            frames = 0
          for (let i = 0; i <= 180; i++) {
            look(level - 4 * Math.cos((i * Math.PI) / 90), 0, i > 0)
            const { y } = view.project(slope, ref)
            if (!Number.isFinite(y) || Math.abs(y) >= 1) throw Error('Lost the reference point on the ridge')
            const px = ((1 - y) * innerHeight) / 2
            if (last != null) maxPixels = Math.max(maxPixels, Math.abs(px - last))
            last = px
            frames++
          }
          view.reset()
          frame(0, 0, 259, true)
          return { ground, ref, speeds, frames, maxPixels }
        },
        camera() {
          const beta = []
          for (let speed = 10; speed <= 70; speed++) {
            frame(0, 0, view.c.level(home.at) + 92, false, 3.51, 130, false, speed)
            const v = view.cam.position
            beta.push((Math.asin(v.y / v.length()) * 180) / Math.PI)
          }
          return {
            hold: beta[0],
            flight: beta.at(-1),
            maxStep: Math.max(...beta.slice(1).map((q, i) => Math.abs(q - beta[i]))),
            reversed: beta.slice(1).some((q, i) => q > beta[i] + 1e-6),
          }
        },
        // Reproject identical rays after translating the viewport. Freeze
        // the clock, the chart and the vehicle so only pixel placement
        // changes. WebGL reads pixels from the lower left.
        align(x, z, height, yaw) {
          const w = innerWidth,
            h = innerHeight
          const altitude = view.c.level(offsetPoint(home.at, x, z, chart.radius)) + height
          const shot = (u, v) => {
            view.cam.setViewOffset(w, h, u, v, w, h)
            frame(x, z, altitude, true, yaw, 700)
            return read()
          }
          view.reset()
          try {
            shot(0, 0)
            const origin = shot(0, 0)
            return [
              [1, 0],
              [0, 1],
              [1, 1],
            ].map(([dx, dy]) => {
              const moved = shot(dx, dy)
              let changed = 0,
                bright = 0,
                contrast = 0
              for (let v = dy; v < h; v++)
                for (let u = 0; u < w - dx; u++) {
                  const a = (v * w + u) * 4,
                    b = a + (dx - dy * w) * 4
                  const error = Math.max(
                    Math.abs(origin[b] - moved[a]),
                    Math.abs(origin[b + 1] - moved[a + 1]),
                    Math.abs(origin[b + 2] - moved[a + 2]),
                  )
                  if (error > 12) changed++
                  if (error > 32) bright++
                  if (u && Math.abs(origin[b + 1] - origin[b - 3]) > 12) contrast++
                }
              return { dx, dy, changed, bright, contrast }
            })
          } finally {
            view.cam.clearViewOffset()
            view.reset()
          }
        },
        // Shift the viewport, keeping the terrain, lighting and aircraft
        // still. The half-pixel sample should be close to the midpoint of
        // its neighbours. Report the error separately for X and Y.
        detail(x, z, height, yaw, region) {
          const w = innerWidth,
            h = innerHeight
          const [left, bottom, width, tall] = region.map((f, i) => Math.floor(f * (i % 2 ? h : w)))
          const altitude = view.c.level(offsetPoint(home.at, x, z, chart.radius)) + height
          frame(x, z, altitude, true, yaw, 221.1)
          const capture = (u, v) => {
            view.cam.setViewOffset(w, h, u, v, w, h)
            frame(x, z, altitude, false, yaw, 224.2)
            const a = new Uint8Array(width * tall * 4)
            ctx.readPixels(left, bottom, width, tall, ctx.RGBA, ctx.UNSIGNED_BYTE, a)
            if (ctx.getError() !== ctx.NO_ERROR) throw Error('Detail read failed')
            const luma = new Float32Array(width * tall)
            for (let i = 0; i < luma.length; i++)
              luma[i] = 0.213 * a[4 * i] + 0.715 * a[4 * i + 1] + 0.072 * a[4 * i + 2]
            return luma
          }
          const base = capture(0, 0)
          const errors = [
            [1, 0],
            [0, 1],
          ].map(([a, b]) => {
            const end = capture(a, b),
              mid = capture(a * 0.5, b * 0.5)
            let sum = 0
            for (let i = 0; i < base.length; i++) sum += Math.abs(mid[i] - (base[i] + end[i]) * 0.5)
            return sum / base.length
          })
          view.cam.clearViewOffset()
          return errors
        },
        // Move only the renderer's origin. Read back the same camera and
        // simulation pose on both sides, then follow the entire material fade.
        crossing(long, h) {
          const d = chartSpan(chart.radius)
          const pass = (x, force = true, dt = 0) => frame(x, 0, h, force, 1.185, 157 + dt)
          const path = long ? [-7 * d, -3 * d + 3000, -2 * d + 3900, -d + 4700] : [-4 * d, -d + 8]
          let prior
          for (const x of path) prior = pass(x)
          let lo = path.at(-1),
            hi = d
          for (let i = 0; i < 32; i++) {
            const x = (lo + hi) / 2
            const at = offsetPoint(home.at, x, 0, chart.radius)
            if (rangeBearing(prior.origin, at, chart.radius).range < d) lo = x
            else hi = x
          }
          const x = long ? lo - 3 : 0
          pass(x)
          const before = pass(x, false)
          const a = read()
          pass(x + 16)
          pass(x)
          const after = pass(x, false)
          if (!after.trees || !view.groundReady() || before.origin.join() === after.origin.join())
            throw Error('Missing terrain transition')
          let previous = read()
          const diff = compare(a, previous)
          let peak = 0,
            spike = 0,
            weight = after.formerWeight,
            worst = 0
          for (let i = 1; long && i <= 56; i++) {
            const s = pass(x, false, i * 0.05)
            if (!view.groundReady() || s.formerWeight > weight || !Number.isFinite(s.formerWeight))
              throw Error('Unstable transition')
            worst = Math.max(worst, weight - s.formerWeight)
            weight = s.formerWeight
            const pixels = read()
            const delta = compare(previous, pixels)
            peak = Math.max(peak, delta.jumps)
            spike = Math.max(spike, delta.bright)
            previous = pixels
          }
          return { long, h, x, ...diff, begin: after.formerWeight, end: weight, worst, peak, spike }
        },
        probe(x, move, dx, h = 259) {
          frame(x - dx, 0, h, true)
          const before = frame(x, 0, h)
          const a = read()
          frame(x + move, 0, h, true)
          const after = frame(x, 0, h)
          const b = read()
          return {
            x,
            h,
            anchors: [before.anchor[0], after.anchor[0]],
            trees: [before.trees, after.trees],
            ...compare(a, b),
          }
        },
        async coast() {
          // Start at speed with one held pose, then turn through the
          // next tangent frame. Count every frame, including the first.
          const speed = 510,
            dt = 1 / 60,
            yaw = 0.134
          const dist = chartSpan(chart.radius) - 2100
          let x = dist * Math.sin(yaw),
            z = dist * Math.cos(yaw)
          view.reset()
          frame(chartSpan(chart.radius) * 3, 0, 400, true)
          frame(0, 0, 260, true)
          let changes = 0,
            previous,
            peak = 0,
            frames = 0,
            outside = 0
          delayed = 'coast'
          arrivals = 0
          for (let i = -36; i < 523; i++) {
            await new Promise(requestAnimationFrame)
            const a = yaw + 0.42 * Math.sin((Math.max(0, i - 0.5) * speed * dt - 200) * 0.0018)
            if (i > 0) {
              x += speed * dt * Math.sin(a)
              z += speed * dt * Math.cos(a)
            }
            const at = offsetPoint(home.at, x, z, chart.radius)
            const h = view.c.level(at) + 70
            const v = frame(x, z, h, i === -36, a, 15400 + i * dt, i !== -36, speed)
            if (i < 0) continue
            if (!view.groundReady() || !v.origin || !v.trees || !v.grass) throw Error('Lost coast')
            if (previous && v.origin !== previous) changes++
            previous = v.origin
            const [u, w] = planePoint(gridBasis(v.origin), chart.radius, at)
            const fine = Math.hypot(u - v.center[0], w - v.center[1])
            const tree = Math.hypot(u - v.trees[0], w - v.trees[1])
            const turf = Math.max(Math.abs(u - v.grass[0]), Math.abs(w - v.grass[1]))
            peak = Math.max(peak, fine)
            if (fine > morphLo * pitch(0) || tree > apron || turf > vergeEdge - vergeReach) outside++
            frames++
          }
          delayed = false
          return { frames, changes, arrivals, peak, outside }
        },
        async fly(late = false) {
          const boost = late === 'boost'
          const frames = boost ? 600 : 360
          frame(0, 0, 162, true)
          delayed = late
          arrivals = 0
          const errors = []
          let maxStep = 0,
            viewRange = 0
          let withGrass = 0,
            covered = 0
          let moves = 0,
            plants = 0,
            farthest = 0,
            prev
          for (let i = 0; i <= frames; i++) {
            await new Promise(requestAnimationFrame)
            const t = i / frames
            const seconds = Math.min(i, frames - i) / 60
            const x = seconds * (boost ? 500 : 350)
            const z = boost ? 106 * Math.sin(0.75 * seconds) : 113 * Math.sin(Math.PI * 4 * t)
            const v = frame(
              x,
              z,
              Math.max(
                late ? 75 : 259,
                view.c.level(offsetPoint(home.at, x, z, chart.radius)) + (late ? 48 : 90),
              ),
              false,
              t < 0.5 ? 1.3 : -1.9,
              130 + i / 60,
              true,
              boost ? 508 : 422,
            )
            if (!v.origin || !v.trees || !view.groundReady()) throw Error('Missing coverage')
            if (i >= 90) {
              const spot = offsetPoint(home.at, x, z, chart.radius)
              const [a, b] = planePoint(gridBasis(v.origin), chart.radius, spot)
              errors.push(Math.hypot(a - v.center[0], b - v.center[1]))
              maxStep = Math.max(
                maxStep,
                Math.hypot(v.center[0] - prev.center[0], v.center[1] - prev.center[1]),
              )
              viewRange = Math.max(viewRange, Math.hypot(a - v.trees[0], b - v.trees[1]))
              if (v.grass) {
                withGrass++
                if (Math.max(Math.abs(a - v.grass[0]), Math.abs(b - v.grass[1])) <= vergeEdge - vergeReach)
                  covered++
              }
            }
            if (prev) {
              if (v.anchor[0].join() !== prev.anchor[0].join()) moves++
              if (v.trees.join() !== prev.trees.join()) plants++
            }
            farthest = Math.max(farthest, Math.hypot(x - v.trees[0], z - v.trees[1]))
            prev = v
          }
          delayed = false
          errors.sort((a, b) => a - b)
          return {
            moves,
            maxStep,
            viewRange,
            plants,
            farthest,
            late,
            arrivals,
            withGrass,
            covered,
            p95: errors[Math.floor(errors.length * 0.95)],
            peak: errors.at(-1),
          }
        },
        show(x, z, h, yaw) {
          frame(x, z, h, true, yaw)
          function still() {
            frame(x, z, h, false, yaw)
            window.walk.raf = requestAnimationFrame(still)
          }
          still()
        },
        drain() {
          cancelAnimationFrame(window.walk.raf)
        },
        dispose() {
          window.Worker = NativeWorker
          view.dispose()
          canvas.remove()
        },
      }
    }, chart)
    const ledge = await p.evaluate(() => window.walk.ledge())
    console.log({ ledge })
    assert.ok(ledge.first && ledge.second && !ledge.high)
    assert.ok(ledge.jumps < 0.002)
    const direct = await p.evaluate(() => window.walk.direct())
    console.log(direct)
    assert.ok(direct.vertical.every((d) => d < 1))
    const ridge = await p.evaluate(() => window.walk.ridge())
    console.log(ridge)
    assert.ok(ridge.error < 1e-6 && ridge.gap > 0.5 && ridge.azimuth < 1e-6)
    // Cross 900 m above the neighbouring crest with the same clearance
    // as before the clefts. Repeat over the original, newly cut fix at
    // matching height above ground. Keep the shelf 52 m away in both views.
    for (const [x, z, level, ground, shelf] of [
      [3228, 3080, 900, 777.5, 794.39],
      [3296, 3008, 875.58, 752.37, 779.86],
    ]) {
      const crest = await p.evaluate((fix) => window.walk.highland(...fix), [x, z, level])
      console.log(crest)
      assert.ok(Math.abs(crest.ground - ground) < 0.02 && Math.abs(crest.ref - shelf) < 0.02)
      assert.ok(level - crest.ground > 115 && level - crest.ground < 130)
      assert.equal(crest.frames, 181)
      assert.ok(crest.speeds.every((q) => q.step < 0.002 && q.shift < 0.002))
      assert.ok(crest.speeds[0].angle > 70 && crest.speeds.at(-1).angle < 25)
      assert.ok(crest.maxPixels < 0.3)
    }
    const viewStep = await p.evaluate(() => window.walk.camera())
    console.log(viewStep)
    assert.ok(viewStep.maxStep < 1.5 && viewStep.hold > 70 && viewStep.flight < 20 && !viewStep.reversed)
    for (const [name, args] of [
      ['rock wall', [2880, 0, 111, 0]],
      ['near grove', [320, 0, 75, Math.PI * 1.5]],
      ['cloud edge', [640, -800, 218, Math.PI * 1.5]],
    ]) {
      const pairs = await p.evaluate((args) => window.walk.align(...args), args)
      console.log({ name, pairs })
      for (const pair of pairs) {
        assert.ok(pair.contrast > 2000, JSON.stringify({ name, ...pair }))
        assert.ok(pair.changed < 420 && pair.bright < 36, JSON.stringify({ name, ...pair }))
      }
    }
    for (const [name, args, max] of [
      ['cliff', [-1140, -740, 701, 4.556, [0.75, 0.32, 0.17, 0.37]], 1.23],
      ['ridge', [-700, -860, 412, 4.56, [0.72, 0.57, 0.2, 0.31]], 1.55],
      ['conifers', [-80, -178, 72, 3.51, [0.02, 0.2, 0.26, 0.6]], 3.4],
    ]) {
      const error = await p.evaluate((args) => window.walk.detail(...args), args)
      console.log({ name, error })
      assert.ok(error.every((q) => q > 0.02 && q < max))
    }
    for (const [x, step, prior, alt] of [
      [0, 44, 0, 259],
      [32, 5, 5, 166],
      [80, 5, 5, 259],
      [160, 6, 6, 315],
      [480, 7, 7, 332],
      [-64, 3, 3, 400],
    ]) {
      const r = await p.evaluate((args) => window.walk.probe(...args), [x, step, prior, alt])
      console.log(r)
      assert.ok(r.jumps < 0.8 && r.bright < 0.24)
      if (x === 32) assert.notDeepEqual(r.anchors[0], r.anchors[1])
      if (x === 80) assert.notDeepEqual(r.trees[0], r.trees[1])
    }
    const route = await p.evaluate(() => window.walk.fly())
    console.log(route)
    assert.ok(route.moves > 10 && route.plants >= 5)
    const late = await p.evaluate(() => window.walk.fly(true))
    console.log(late)
    assert.ok(late.moves > 10 && late.plants >= 5 && late.arrivals > 25)
    assert.ok(late.p95 < 20 && late.peak < 120)
    assert.ok(late.withGrass === 271 && late.covered >= 268)
    const boost = await p.evaluate(() => window.walk.fly('boost'))
    console.log(boost)
    assert.ok(boost.moves > 50 && boost.plants > 15 && boost.arrivals > 100)
    assert.ok(boost.maxStep < 26 && boost.p95 < 24 && boost.viewRange < 350)
    assert.equal(boost.withGrass, 511)
    assert.equal(boost.covered, boost.withGrass)
    for (const [id, x, z, h, yaw] of [
      ['pass', 0, 0, 259, 1.185],
      ['line', 32, 0, 166, 1.185],
      ['high', 120, -72, 828, 1.27],
      ['sweep', 840, 80, 407, -1.71],
    ]) {
      if (!process.env.SW_TEST_ARTIFACTS) break
      await p.evaluate((args) => window.walk.show(...args), [x, z, h, yaw])
      await snapshot(id)
      await p.evaluate(() => window.walk.drain())
    }
    for (const [long, h] of [
      [false, 143],
      [false, 248],
      [true, 248],
    ]) {
      const s = await p.evaluate((args) => window.walk.crossing(...args), [long, h])
      console.log(s)
      assert.ok(s.jumps < 0.8 && s.bright < 0.24)
      assert.equal(s.begin, long ? 1 : 0)
      assert.equal(s.end, 0)
      assert.ok(s.worst < 0.03 && s.peak < 1 && s.spike < 0.15)
    }
    const coast = await p.evaluate(() => window.walk.coast())
    console.log({ coast })
    assert.equal(coast.frames, 523)
    assert.equal(coast.changes, 1)
    assert.ok(coast.arrivals > 100)
    assert.equal(coast.outside, 0)
    await p.evaluate(() => window.walk.dispose())
  },
  { school: true, states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Same clock, camera and server track with prompt and delayed worker
// delivery. A late result used to change the rim of the near crater.
async function checkFields(p, all, jitter, stalls) {
  // Landing field, helm trace, camera, frame rate, wider start, intermittent delay.
  const passes = [
    ['rock', 25, 3, 5],
    ['ice', 31, 3, 5],
    ['lava', 27, 9, 15, true],
  ]
  if (all)
    passes.push(
      ['rock', 37, 9, 5, true],
      ['rock', 25, 3, 30],
      ['ice', 17, 10, 5],
      ['ice', 41, 3, 60, true],
      ['lava', 27, 9, 15],
      ['lava', 43, 9, 15],
      ['lava', 43, 9, 30, true],
      ['redsalt', 181, 3, 60, false, true],
      ['valley', 23, 6, 30, false, true],
    )
  // Final column selects a repeatable irregular clock. Include a
  // same-centre vegetation resize and a 700 m/s reversing turn.
  const uneven = [
    ['rock', 7, 3, 24, false, false, 0],
    ['rock', 34, 3, 30, false, false, 0],
    ['rock', 3, 3, 18, true, false, 14],
    ['rock', 27, 3, 90, false, false, 15],
    ['rock', 15, 9, 60, false, false, 14],
    ['rock', 25, 9, 15, true, false, 8],
    ['rock', 39, 9, 48, true, false, 0],
    ['rock', 1, 6, 45, true, false, 7],
  ]
  const interrupted = [
    // The same departure from four viewpoints with a missed frame.
    ...[3, 6, 1, 9].map((mode) => ['rock', 42, mode, 8, 'auto', false, 0]),
    ['rock', 11, 3, 45, 'wide', false, 0],
    ['rock', 39, 9, 24, 'auto', false, 0],
    ['rock', 1, 3, 45, 'auto', false, 0],
    ['redsalt', 92, 3, 8, 'auto', false, 0],
    ['ice', 42, 3, 8, 'auto', false, 0],
    ['rock', 11, 3, 45, 'max', false, 0],
    ['valley', 31, 6, 60, 'max', false, 0, 300],
    ['rock', 31, 3, 24, 'auto', false, 0, 400, 1.25],
    ['rock', 3, 3, 45, 'wide', true, 0, 400, 1.25],
    ['rock', 27, 3, 60, 'max', false, 0, 400, 1.25],
    ['rock', 39, 3, 8, 'wide', true, 0, 400, 1.25],
    ['rock', 27, 9, 24, 'auto', false, 0, 400, 1.25],
    ['ice', 43, 9, 24, 'auto', false, 0, 400, 1.25],
    ['ice', 47, 3, 45, 'wide', true, 0, 400, 1.25],
  ]
  if (!all && !jitter) passes.push(...uneven.slice(0, 3))
  const fields = new Map()
  const selected = stalls ? interrupted : jitter ? uneven : passes
  for (const [
    name,
    id,
    mode,
    hz,
    preload = false,
    bursts = false,
    trial,
    pause = stalls ? 400 : undefined,
    lag = stalls ? 1.1 : 1.25,
  ] of selected) {
    if (!fields.has(name)) fields.set(name, await chartworld('cameraProof/' + name))
    const { chart, routes } = fields.get(name)
    const times = trial === undefined ? undefined : unevenTimes(routes[id], hz, id, trial, pause)
    const frames = positions(routes[id], hz, times)
    const pair = await p.evaluate(pairedFlight, {
      chart,
      weaveHz: hz,
      bursts,
      lag,
      stagger: !!times,
      replay: { frames, view: views[mode], preload, times },
    })
    console.log({ name, id, mode, hz, preload, bursts, trial, pause, lag, pair })
    assert.equal(pair.frames, frames.length)
    assert.ok(pair.delivered > 30 && pair.contrast === pair.frames)
    assert.equal(pair.holds, 0)
    assert.deepEqual(pair.outside, [0, 0])
    assert.ok(Math.max(...pair.offset) < 0.01)
    assert.ok(pair.peak < 35 && pair.cluster < 12 && pair.total < pair.frames * 2)
  }
}

function turnTrack(hz, frames, velocity, course, path, cadence, x = 0, z = 0) {
  const helm = alternatingHelm(hz, velocity, course, path, cadence)
  let u = x,
    v = z
  return Array.from({ length: frames + hz }, (_, i) => {
    const { bearing, speed, side } = helm(i)
    if (i) {
      u += (speed / hz) * Math.sin(bearing)
      v += (speed / hz) * Math.cos(bearing)
    }
    return { x: u, z: v, yaw: Math.PI - bearing, groundSpeed: speed, side }
  })
}

// Compare the first two seconds after drawing resumes with an uninterrupted
// view at the same coordinates. A missing stand can occupy a large patch of
// the screen even when the slope and camera are already in the right place.
async function checkResume(p, chart, frozen = false) {
  const hz = 20
  const pause = { start: 2 * hz, end: 2 * hz + 19 * (hz / 5), frozen }
  const frames = pause.end + 2 * hz
  const passes = [
    [290, 1.977, 'slide', 9, true, 50],
    [510, 0.58, 'bank', 16, false, 100],
    [510, 4.72, 'rudder', 7, true, 150],
    [475, 0.58, 'slide', 7, false, 200],
  ]
  // An interrupted radio never had a chance to prepare the turn.
  // Repeat with the same real workers held much longer after wakeup.
  if (frozen)
    for (const delay of [450, 1250])
      for (const leg of passes.slice(0, 4)) passes.push([...leg.slice(0, 5), delay])
  for (const [velocity, course, path, cadence, bursts, delay] of passes) {
    pause.reply = frozen ? delay : 0
    const pass = await p.evaluate(pairedFlight, {
      chart,
      speed: velocity,
      clearance: 70,
      weave: turnTrack(hz, frames, velocity, course, path, cadence),
      weaveHz: hz,
      bursts,
      stagger: true,
      pause,
    })
    console.log({ velocity, path, bursts, delay: pause.reply, pass })
    assert.equal(pass.frames + pass.holds, 2 * hz)
    if (frozen) {
      assert.ok(
        pass.holds >= Math.round((pause.reply * hz) / 1000) &&
          pass.holds <= Math.round((pause.reply * hz) / 1000) + 4,
      )
    } else assert.equal(pass.holds, 0)
    assert.equal(pass.contrast, pass.frames)
    assert.deepEqual(pass.outside, [0, 0])
    assert.ok(pass.delivered > (frozen ? 60 : 100) && pass.offset.every((v) => v < 0.01))
    assert.ok(pass.peak < 16 && pass.cluster < 8 && pass.total < pass.frames * 2)
  }
  if (!frozen) return
  // Cross the tangent grid boundary during the suspension or while
  // waiting for the first reply. The two grids have independent origins.
  const speed = 475
  for (const distance of [2630, 3130]) {
    const weave = Array.from({ length: frames + hz }, (_, i) => ({
      x: chartSpan(chart.radius) - distance + (i * speed) / hz,
      z: 0,
      yaw: Math.PI / 2,
      groundSpeed: speed,
      side: 0,
    }))
    const handoff = await p.evaluate(pairedFlight, {
      chart,
      speed,
      clearance: 70,
      weave,
      weaveHz: hz,
      stagger: true,
      pause: { ...pause, reply: 1250 },
    })
    console.log({ distance, handoff })
    assert.equal(handoff.frames + handoff.holds, 2 * hz)
    assert.ok(handoff.holds >= 1.25 * hz && handoff.holds <= 1.4 * hz)
    assert.equal(handoff.contrast, handoff.frames)
    assert.deepEqual(handoff.outside, [0, 0])
    assert.ok(handoff.offset.every((v) => v < 0.01))
    assert.ok(handoff.peak < 32 && handoff.cluster < 16)
  }
}

async function checkTurns(p, chart, all = false, slow = false) {
  // A cut from the pad to a held airborne pose, then a turn in
  // which the first stalled 16 m sheet used to lag by 232 m.
  const legs = slow
    ? [
        [5, 61, 510, 4.72, 'bank', 3, 121, 254, true],
        [5, 61, 510, 0, 'rudder', 16, 0, 0, true],
        [8, 84, 510, 0.58, 'rudder', 10, 0, 0, true],
        [5, 61, 475, 0.58, 'slide', 7, 512, 127, true],
        [5, 61, 510, 0.58, 'bank', 16, 512, 127, false],
        [6, 72, 510, 4.72, 'rudder', 7, 0, 0, true],
      ]
    : [
        [45, 191, 475, 3.7906459947295477, 'rudder', 5, 713.9966297149658, -964.4564881324768],
        [60, 555, 510, 0, 'bank', 7, 512, 127],
      ]
  if (all)
    legs.push(
      [24, 218, 510, 0, 'bank', 16, 512, 127],
      [120, 1036, 510, 0, 'bank', 10, 121, 254],
      [45, 441, 490.9953756481409, 3.386378512349072, 'bank', 16, 332.71105909347534, 535.104775428772],
      [120, 743, 510, 6.205799574038896, 'bank', 9, -751.1250886917114, -916.787362575531],
    )
  for (const [i, [hz, frames, velocity, course, path, cadence, x, z]] of legs.entries()) {
    const bursts = slow ? legs[i][8] : i < 2
    const flight = turnTrack(hz, frames, velocity, course, path, cadence, x, z)
    const turn = await p.evaluate(pairedFlight, {
      chart,
      speed: velocity,
      clearance: 70,
      weave: flight,
      weaveHz: hz,
      bursts,
      stagger: true,
    })
    console.log({ hz, path, bursts, turn })
    assert.equal(turn.frames, frames)
    assert.equal(turn.contrast, frames)
    assert.deepEqual(turn.outside, [0, 0])
    assert.ok(turn.delivered > 100 && turn.offset.every((d) => d < (bursts ? 2 : 6)))
    assert.ok(turn.step.every((d) => d < (slow ? (1.08 * velocity) / hz : hz === 24 ? 23 : 12)))
    if (slow) assert.ok(turn.peak < 16 && turn.cluster < 8 && turn.offset.every((v) => v < 0.01))
    assert.ok(turn.peak < 64 && turn.cluster < 16 && turn.total < frames * 2)
  }
}
