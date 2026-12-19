// Complete an actual old flight and reload its sealed checkpoint under
// the current engine. Without an older executable use the anonymised
// game state captured with a pre-hub or pre-feeder chart, respectively.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { game } from './harness.mjs'
import { stars, midRoute, surveyChart } from '../web/galaxy.js'
import { restorePair } from '../web/triangulation.js'
import { leg, KM_AU } from '../web/astrometry.js'
const feeder = process.argv.includes('--feeder')
const old = feeder ? process.env.SW_GATE_ENGINE : process.env.SW_ARCHIVE_ENGINE
const id = feeder ? 701 : 2505,
  gate = feeder ? 23 : 17,
  star = feeder ? 557 : 2329
const hub = stars[id]
const archived = surveyChart(id, feeder ? 'feeder' : 'port')
const pilotId = 'u404af092019cfff1'
const state = old
  ? { Sector: id }
  : JSON.parse(
      readFileSync(new URL(feeder ? './feeder-state.json' : './zenith-state.json', import.meta.url)),
    )
const seeded = [state]
const waitFor = async (f, seat, errors, timeout = 17000) => {
  const by = Date.now() + timeout
  let next = Date.now()
  while (!f()) {
    if (Date.now() >= next) {
      seat.send('brief')
      next = Date.now() + 450
    }
    if (errors.length || Date.now() > by) {
      console.warn(
        'survey state',
        seat.scene?.sector?.id,
        seat.scene?.sector?.orbit,
        seat.self?.action,
        seat.self?.phase,
        seat.brief?.career?.serial,
        seat.brief?.career?.exposure,
        seat.self?.events,
      )
      throw Error('waiting for ' + f + ' ' + errors.join(' '))
    }
    await new Promise((resolve) => setTimeout(resolve, 31))
  }
}
await game(
  async (pilot, errors, companion, upgrade) => {
    if (old) {
      const seat = await companion(0)
      const until = (f, t) => waitFor(f, seat, errors, t)
      await until(() => seat.brief?.career)
      console.log('starting at', seat.scene.sector.id, seat.self.action, seat.brief.career.serial)
      const observe = (mode) =>
        seat.send('parallax', {
          origin: id + 1,
          item: (seat.scene.sector.orbit || 0) + 1,
          value: star + 1,
          ref: 1,
          mode,
        })
      observe('first')
      await until(() => seat.brief.career.exposure?.a, 7000)
      console.log('measured in the previous chart', seat.brief.career.exposure)
      seat.send('transferOrbit', { item: 0, origin: id + 1, value: gate })
      await until(() => seat.self.action === 'cross' && seat.self.phase >= 0.35)
      seat.send('bookmark', {
        origin: id + 1,
        item: 0,
        value: gate,
        mode: 'pass',
        note: feeder ? '远离星落' : '离开晨钟',
      })
      await until(() => seat.brief.career.markers?.length)
      console.log('midpoint', seat.brief.career.markers[0].orbit)
      await until(() => seat.scene.sector.orbit === gate && seat.self.action === 'idle')
      observe('second')
      await until(() => seat.brief.career.exposure?.b, 7500)
      console.log('gate reading', seat.brief.career.exposure)
      const [saved] = await upgrade()
      assert.equal(saved.Sector, id)
      console.log('upgraded, game fields', Object.keys(saved).join(' '))
      if (process.env.SW_CAPTURE_LEGACY_STATE)
        writeFileSync(process.env.SW_CAPTURE_LEGACY_STATE, JSON.stringify(saved, null, 2) + '\n', {
          flag: 'wx',
        })
    }
    const actor = await companion(0)
    await waitFor(() => actor.brief?.career?.exposure?.b, actor, errors)
    const c = actor.brief.career
    const mark = c.markers[0]
    const d = midRoute(hub, mark.orbit)
    const flight = c.travel.legs[0]
    const angle = restorePair(c.exposure)
    console.log('stored after restart', mark.orbit, flight, angle.milliarcs, actor.scene.sector.orbit)
    assert.equal(d.historic, !feeder)
    assert.equal(d.feeder, feeder)
    if (feeder) assert.ok(d.oldB && !d.oldA)
    assert.equal(actor.scene.sector.orbit, gate)
    assert.equal(angle.mask, 0)
    if (feeder) {
      assert.equal(angle.a.field.historical, false)
      assert.equal(angle.b.field.historical, 'feeder')
      assert.ok(flight.currentHub && !flight.currentGate)
    } else assert.equal(angle.a.field.historical, 'port')
    const distance = (w) => Math.hypot(...[0, 1, 6].map((k) => w.ways[0][k] - w.ways[gate][k]))
    assert.ok(Math.abs(flight.au * KM_AU - distance(archived)) < 0.00001)
    assert.ok(Math.abs(flight.au * KM_AU - distance(hub)) > 100)
    console.log('PASS preserved journey and new star chart', distance(archived), distance(hub))
    actor.close()
    const { p, wait, action, click, close, snapshot } = await pilot(1860, 1060, 0)
    const key = (k) => p.keyboard.press(k)
    const shot = async (n, t = 580) => {
      await p.mouse.move(5, 40)
      await p.waitForTimeout(t)
      await snapshot((feeder ? 'feeder-old-' : 'zenith-') + n)
    }
    try {
      await wait((i) => messages.scene.sector.orbit === i && !!messages.brief.career?.travel, gate)
      await key('Alt+m')
      await wait(() => document.querySelector('.tl-plate canvas')?.width > 260)
      await shot('archive')
      const metrics = await p.locator('.tl-focus').innerText()
      console.log('archive', metrics.slice(0, 308))
      assert.match(metrics, /原址航程/)
      if (feeder) {
        assert.match(metrics, /星门原址/)
        assert.match(metrics, /3,748,886,633/)
        assert.match(metrics, /598,291,375/)
        assert.match(metrics, /现址 III 高轨/)
        await action('tReview')
        await wait(() => document.querySelector('.tr-map canvas')?.width > 260)
        assert.match(await p.locator('.tr-focus').innerText(), /原址/)
        await shot('review')
        await action('tReviewExit')
      } else {
        assert.match(metrics, /III 行星 · 当时高度 32,100 km/)
        assert.match(metrics, /现址高度 4,785 km/)
        assert.match(metrics, /971,144,171/)
        assert.match(metrics, /971,124,284/)
      }
      await action('tInspect')
      await wait(() => document.querySelector('.local-sky canvas')?.width > 230)
      await shot('present')
      await close()
      await key('Alt+t')
      await wait(() => document.querySelector('.ps-film canvas')?.dataset.rendered === 'map')
      await shot('exposure')
      console.log('first reading', (await p.locator('.ps-office').innerText()).slice(0, 182))
      assert.match(await p.locator('.ps-office').innerText(), feeder ? /星门原址/ : /空间站原址/)
      await click('[data-do=psLens][data-eye="' + (feeder ? 1 : 0) + '"]')
      await wait(() => document.querySelector('#observatory')?.dataset.observer === 'plate')
      await shot('recorded', 900)
      await key('Escape')
      await close()
      await key('Shift+b')
      await click('.markerrow[data-index="0"]')
      await wait(() => document.querySelector('.pin-lens canvas')?.dataset.renderer === 'chord')
      await shot('waypoint')
      assert.match(await p.locator('.pin-detail').innerText(), /原址/)
      await click('[data-do=moveMark]')
      await wait(() => messages.self.action === 'cross')
      await wait(
        (w) => messages.self.action === 'idle' && messages.scene.sector.orbit === w,
        mark.orbit,
        29000,
      )
      await shot('deep')
      await key('5')
      await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, 35000)
      await shot('now')
      const updated = await p.evaluate(() => messages.brief.career.travel)
      assert.ok(updated.legs.some((x) => x.currentHub))
      if (feeder) assert.ok(updated.legs.some((x) => x.currentGate))
      assert.equal(updated.legs.at(-1).au, flight.au)
      console.log(
        'restored',
        updated.legs.map((v) => [v.from, v.to, v.au, v.currentHub]),
      )
      await p.reload()
      await wait(() => messages.self?.docked && messages.brief?.career?.travel?.legs?.length >= 3)
      await key('Alt+m')
      await wait(() => document.querySelector('.tl-plate canvas')?.width > 260)
      await shot('current-log')
      assert.doesNotMatch(await p.locator('.tl-focus').innerText(), /原址航程/)
      console.log('PASS old and current passages, optical exposure, restored midpoint and docking')
    } catch (e) {
      console.log('ui state', (await p.locator('body').innerText()).slice(-600), errors)
      await shot('failure')
      throw e
    }
  },
  { gpu: !process.argv.includes('--flat'), states: seeded, pilotIds: [pilotId], serverBinary: old },
)
