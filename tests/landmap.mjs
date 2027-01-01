import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { rangeBearing } from '../web/crust.js'
const way = orbitalAddress(0, 10)
const fallback = process.argv.includes('--software')
await game(
  async (pilot) => {
    const { p, wait, click } = await pilot(1216, 810, 0)
    await wait(
      (id) =>
        messages.scene?.sector.orbit === id && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready') && messages.descentChart?.chart)
    const plan = await p.evaluate(() => messages.descentChart)
    assert.equal(plan.chart.name, '白鹿径 VI')
    await click('#sw-landing [data-air=close]')
    // Use the actual UI and workers, but a fixed camera and a private
    // navigation callback. Nothing here sends a flight command.
    await p.evaluate(
      async ({ plan, fallback }) => {
        const { chartCache } = await import('./chartcache.js')
        const { chartGlass } = await import('./chartglass.js')
        const { planetMap, pageMap } = await import('./flightatlas.js')
        const { projection, mapGlobe } = await import('./planisphere.js')
        const { Crust } = await import('./crust.js')
        const { landAtlas, makeSurveyMap } = await import('./terrainkit.js')
        const c = new Crust(plan.chart)
        const first = plan.chart.sites[0]
        const state = {
          phase: 'air',
          at: first.at,
          focus: first,
          height: first.h + 110,
          yaw: 0.84,
          log: plan.log,
          target: 0,
        }
        const host = document.createElement('div')
        host.style.cssText =
          'position:fixed;left:0;top:0;width:820px;height:560px;background:black;z-index:2147483000'
        document.body.append(host)
        const root = host.attachShadow({ mode: 'open' })
        const chart = landAtlas(c, 1024)
        const pixels = makeSurveyMap(c, chart)
        const Native = window.Worker
        const context = HTMLCanvasElement.prototype.getContext
        let posts = 0,
          terrain = 0,
          pending,
          hold = false
        let ctrl,
          screen,
          stale,
          held = false,
          issued = 0,
          done = 0,
          point
        // Hold the detailed reply for a distant airport until after returning
        // to the first one. A queued raster must never cover the new view.
        window.Worker = class extends Native {
          constructor(url, options) {
            super(url, options)
            if (String(url).endsWith('/reliefworker.js')) {
              this.addEventListener('message', (event) => {
                terrain++
                if (!hold) return
                pending = () => this.onmessage(event)
                event.stopImmediatePropagation()
              })
            }
            if (!String(url).endsWith('/chartworker.js')) return
            this.addEventListener('message', (event) => {
              done++
              if (!held || event.data.dim.coarse) return
              stale = () => this.onmessage(event)
              event.stopImmediatePropagation()
            })
          }
          postMessage(m, ...rest) {
            if (m.dim) issued++
            if (m.serial && m.cells) posts++
            super.postMessage(m, ...rest)
          }
        }
        const maps = chartCache(c, (chart) => {
          if (fallback) return
          const gl = chartGlass(chart)
          if (!gl) throw Error('WebGL2 projection unavailable')
          return gl
        })
        maps.source(pixels, 1024, 512)
        function open() {
          root.innerHTML =
            '<style>.da-map canvas{width:820px;height:560px;display:block;touch-action:none}.da-map span,.da-tape,.da-sheet-head,aside,.da-caption{display:none}</style>' +
            pageMap(plan, state)
          screen = root.querySelector('.da-map canvas')
          screen.getContext('2d', { willReadFrequently: true })
          ctrl = planetMap(
            root,
            plan,
            c,
            state,
            () => {},
            (p) => (point = p),
            maps,
          )
        }
        function read() {
          return screen.getContext('2d').getImageData(0, 0, 820, 560).data
        }
        let a
        function diff(dx = 0) {
          const b = read()
          let error = 0,
            changed = 0,
            count = 0,
            solid = 0
          for (let y = 50; y < 500; y += 3)
            for (let x = 52; x < 635; x += 3) {
              const i = 4 * (820 * y + x)
              let v = 0
              for (let k = 0; k < 3; k++) v += Math.abs(a[i + k] - b[i + 4 * dx + k])
              error += v / 3
              count++
              if (v > 24) changed++
              if (b[i + 3] === 255) solid++
            }
          return { error: error / count, changed: changed / count, solid: solid / count, issued }
        }
        window.compareMap = {
          open,
          ready: () => issued && issued === done,
          save() {
            a = read()
          },
          diff,
          select(k) {
            const dest = plan.chart.sites[k]
            ctrl.update({ ...state, target: k, focus: dest })
          },
          replace() {
            ctrl.dispose()
            open()
          },
          command(k) {
            ctrl.command(k)
          },
          point: () => point,
          delay() {
            held = true
          },
          held: () => !!stale,
          late() {
            held = false
            stale()
          },
          startSurface() {
            if (fallback)
              HTMLCanvasElement.prototype.getContext = function (type, ...args) {
                return type === 'webgl2' ? null : context.call(this, type, ...args)
              }
            point = undefined
            ctrl.command('locate')
            ctrl.command('proj-relief')
            ctrl.update(state)
          },
          relief: () => ({
            mode: screen.dataset.relief,
            disabled: root.querySelector('[data-air=proj-relief]').disabled,
            posts,
            terrain,
            held: !!pending,
            note: root.querySelector('.da-caption').textContent,
          }),
          freeze() {
            hold = true
          },
          release() {
            hold = false
            pending()
            pending = null
          },
          build(built) {
            plan.chart.ports = {
              built,
              open: built,
              operators: ['', '', ''],
              surfaceVersion: built + 1,
              mills: [built ? 15701 : 0, 0, 0],
            }
            ctrl.update(state)
          },
          verify(mode) {
            const dim = { point: state.at, mode, width: 820, height: 560, zoom: 1 }
            const expected = mapGlobe(c.chart, { xs: 1024, ys: 512, pixels }, dim)
            const current = read()
            const proj = projection(mode, 820, 560, state.at, c.R)
            let n = 0,
              valid = 0,
              error = 0
            for (let y = 63; y < 492; y += 7)
              for (let x = 40; x < 780; x += 7) {
                const k = (820 * y + x) * 4
                if (!proj.pick(x + 0.5, y + 0.5)) continue
                n++
                if (current[k + 3] > 244) valid++
                error += Math.abs(expected[k + 1] - current[k + 1])
              }
            return { mode, coverage: valid / n, error: error / n }
          },
          end() {
            ctrl.dispose()
            maps.dispose()
            window.Worker = Native
            HTMLCanvasElement.prototype.getContext = context
            host.remove()
          },
        }
        for (let i = 0; i < 3; i++) {
          maps.prime(state)
          while (done !== issued) await new Promise(requestAnimationFrame)
        }
      },
      { plan, fallback },
    )
    const frame = () =>
      p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
    const compare = (shift = 0) => p.evaluate((k) => compareMap.diff(k), shift)
    await wait(() => compareMap.ready())
    await p.evaluate(() => compareMap.open())
    await frame()
    await p.evaluate(() => compareMap.save())
    const initial = await compare()
    assert.equal(initial.solid, 1)
    assert.equal(initial.issued, 4)
    await p.evaluate(() => compareMap.replace())
    await frame()
    assert.equal((await compare()).issued, initial.issued)
    await p.mouse.move(280, 240)
    await p.mouse.down()
    await p.mouse.move(400, 240)
    await frame()
    const moved = await compare(120)
    console.log({ fallback, moved })
    assert.ok(moved.error < 3 && moved.changed < 0.12 && moved.solid === 1 && moved.issued === initial.issued)
    await p.mouse.up()
    await p.evaluate(() => compareMap.command('locate'))
    await frame()
    await wait(() => compareMap.ready())
    await p.waitForTimeout(260)
    await p.evaluate(() => {
      compareMap.save()
      compareMap.delay()
      compareMap.select(1)
    })
    await wait(() => compareMap.held())
    assert.ok((await compare()).error > 12)
    await p.evaluate(() => compareMap.select(0))
    await frame()
    await p.evaluate(() => compareMap.late())
    await frame()
    const back = await compare()
    console.log({ back })
    assert.ok(back.error < 1.2 && back.solid === 1)
    for (const mode of ['flat', 'globe']) {
      await p.evaluate((m) => compareMap.command('proj-' + m), mode)
      await frame()
      const test = await p.evaluate((m) => compareMap.verify(m), mode)
      console.log(test)
      assert.ok(test.coverage > 0.997 && test.error < 19)
    }
    await p.evaluate(() => compareMap.command('proj-local'))
    await frame()
    await p.mouse.click(140, 139)
    const before = await p.evaluate(() => compareMap.point())
    assert.ok(before)
    await p.mouse.wheel(0, -383)
    await frame()
    await p.mouse.click(140, 139)
    const after = await p.evaluate(() => compareMap.point())
    assert.ok(rangeBearing(before, after, plan.chart.radius).range < 0.03)
    // The same canvas accepts gestures on the raised terrain. Exercise
    // rollback, a late worker reply and a landing permit changed in flight.
    await p.evaluate(() => compareMap.startSurface())
    if (fallback) {
      await wait(() => compareMap.relief().disabled)
      await frame()
      const value = await p.evaluate(() => compareMap.relief())
      assert.match(value.note, /近地地图/)
      assert.equal(value.mode, undefined)
      await p.mouse.click(140, 139)
      assert(await p.evaluate(() => compareMap.point()))
    } else {
      const ready = async () => {
        await frame()
        await wait(() => {
          const r = compareMap.relief()
          return r.mode === 'ready' && r.posts === r.terrain
        })
        await frame()
      }
      await ready()
      await p.evaluate(() => compareMap.save())
      await p.mouse.move(330, 235)
      await p.mouse.down()
      await p.mouse.move(488, 323, { steps: 9 })
      await p.mouse.up()
      await frame()
      const turned = await compare()
      assert(turned.solid === 1 && turned.changed > 0.06)
      assert.equal(await p.evaluate(() => compareMap.point()), undefined)
      await p.mouse.move(273, 286)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(320, 300, { steps: 4 })
      await p.mouse.up({ button: 'right' })
      await ready()
      assert.equal(await p.evaluate(() => compareMap.point()), undefined)
      await p.mouse.click(310, 255)
      const anchor = await p.evaluate(() => compareMap.point())
      assert(anchor)
      await p.mouse.wheel(0, -67)
      await ready()
      await p.mouse.click(310, 255)
      assert(rangeBearing(anchor, await p.evaluate(() => compareMap.point()), plan.chart.radius).range < 0.03)
      await p.evaluate(() => {
        compareMap.freeze()
        compareMap.select(1)
      })
      await wait(() => compareMap.relief().held)
      await p.evaluate(() => compareMap.select(0))
      await frame()
      await p.evaluate(() => compareMap.release())
      await ready()
      await p.evaluate(() => compareMap.build(0))
      await ready()
      await p.evaluate(() => {
        compareMap.save()
        compareMap.build(1)
      })
      await ready()
      const port = await compare()
      assert(port.solid === 1 && port.changed > 0.04)
      await p.evaluate(() => {
        compareMap.command('proj-flat')
        compareMap.command('proj-relief')
        compareMap.command('proj-local')
      })
      await frame()
      assert.equal(await p.evaluate(() => compareMap.relief().mode), undefined)
      console.log('PASS terrain gestures, worker replacement and construction', { turned, port })
    }
    await p.evaluate(() => compareMap.end())
    console.log('PASS map prefetch, immediate drag, delayed return, projections and wheel')
  },
  {
    school: true,
    states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }],
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
