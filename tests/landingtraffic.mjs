import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
const way = orbitalAddress(0, 7)
await game(
  async (pilot) => {
    const a = await pilot(1380, 888, 0)
    const b = await pilot(1220, 786, 1)
    const start = async (seat) => {
      const { p, wait, click } = seat
      await wait(() => messages.self?.action === 'idle' && messages.scene?.sector && !messages.self.docked)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), way)
      await click('#planet-call')
      await click('#planet-desk [data-globe=descent]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
      await click('#sw-landing [data-air=launch]')
      await wait(() => messages.self.descent?.phase === 'air', null, 46500)
    }
    await start(a)
    await a.p.keyboard.press('f')
    await a.wait(() => messages.self.descent?.phase === 'ground')
    await a.snapshot('harbour')
    await start(b)
    await b.wait(
      () => messages.self.descent.traffic?.length === 1 && messages.self.descent.risk?.includes('占用'),
    )
    await a.wait(() => messages.self.descent.traffic?.[0].phase === 'air')
    const check = await Promise.all(
      [a, b].map(({ p }) =>
        p.evaluate(() => {
          const d = messages.self.descent
          return { id: d.ref, other: d.traffic[0].key, visits: d.log.visits || 0 }
        }),
      ),
    )
    assert.equal(check[0].id, check[1].other)
    assert.equal(check[0].other, check[1].id)
    assert.equal(check[0].visits, 1)
    assert.equal(check[1].visits, 0)
    const signal = ({ p }) =>
      p.evaluate(async () => {
        const { deckSignal } = await import('./approachlights.js')
        const { Crust } = await import('./crust.js')
        const d = messages.self.descent
        const c = new Crust(messages.descentChart.chart)
        return deckSignal(c, 0, d, d.at)
      })
    assert.equal(await signal(a), 'parked')
    assert.equal(await signal(b), 'hold')
    // Check the same contact from two real flight decks. Observe the
    // displayed atlas and the view in ship coordinates, not a debug flag.
    for (const { p } of [a, b]) {
      await p.evaluate(async () => {
        const T = await import('three')
        const { rangeBearing } = await import('./geodesy.js')
        const { Crust } = await import('./crust.js')
        const c = new Crust(messages.descentChart.chart)
        const panel = (window.wingProbe = {})
        window.trafficGap = () => {
          const d = messages.self.descent
          return d.traffic?.length ? rangeBearing(d.at, d.traffic[0].at, c.R).range : 0
        }
        const fill = CanvasRenderingContext2D.prototype.fillText
        CanvasRenderingContext2D.prototype.fillText = function (label, x, y, ...args) {
          if ([1024, 2048].includes(this.canvas.width) && this.canvas.height * 2 === this.canvas.width && x === 902) {
            if (y === 21) panel.state = label
            if (y === 277) panel.range = label
          }
          return fill.call(this, label, x, y, ...args)
        }
        const scene = T.Scene.prototype.onBeforeRender
        T.Scene.prototype.onBeforeRender = function (gl, world, cam, ...args) {
          if (gl.domElement.classList?.contains('da-sky') && !gl.getRenderTarget()) {
            const deck = this.getObjectByName('Sandpiper instruments')
            if (deck?.visible) {
              const ship = deck.parent
              const face = new T.Vector3(-0.192, 0.818, -3.002)
              ship.localToWorld(face).project(cam)
              const r = gl.domElement.getBoundingClientRect()
              panel.x = r.left + ((1 + face.x) * r.width) / 2
              panel.y = r.top + ((1 - face.y) * r.height) / 2
              const look = cam.getWorldDirection(new T.Vector3())
              panel.dir = look.applyQuaternion(ship.quaternion.clone().invert())
            } else if (deck) panel.state = undefined
          }
          return scene.call(this, gl, world, cam, ...args)
        }
      })
    }
    const flight = ({ p }) =>
      p.evaluate(() => {
        const d = messages.self.descent
        return [d.phase, d.target, d.yaw, d.auto, d.traffic[0].key]
      })
    const both = () => Promise.all([flight(a), flight(b)])
    const pair = await both()
    await a.p.keyboard.press('0')
    await a.wait(() => wingProbe.state === '[6]' && wingProbe.dir)
    await a.p.keyboard.press('u')
    const { x, y, range } = await a.p.evaluate(() => wingProbe)
    assert.equal(range, '86m  +86')
    await a.p.mouse.click(x, y)
    await a.wait(() => wingProbe.state === 'LOOK' && wingProbe.dir.y > 0.96)
    await b.p.keyboard.press('0')
    await b.p.keyboard.press('6')
    await b.wait(() => wingProbe.state === 'LOW' && wingProbe.dir?.x > 0.34)
    assert.equal(await b.p.evaluate(() => wingProbe.range), '86m  -86')
    assert.deepEqual(await both(), pair)
    await a.p.keyboard.press('u')
    for (const { p, wait } of [a, b]) {
      await p.keyboard.press('Home')
      await wait(() => wingProbe.state === '[6]' && Math.abs(wingProbe.dir.y + Math.sin(0.231)) < 1e-5)
      await p.keyboard.press('0')
      await wait(() => !wingProbe.state)
    }

    // Both pilots must see the same two service vehicles even though
    // their individual launch clocks differ. Compare the intersection
    // of short timelines to tolerate network and renderer scheduling.
    const watchRoad = ({ p }) =>
      p.evaluate(async () => {
        const samples = new Set()
        const end = performance.now() + 2250
        while (performance.now() < end) {
          const rows = messages.self.descent?.service
          if (!rows || rows.length !== 2) throw Error('missing apron vehicles')
          const staff = messages.self.descent?.crew
          if (staff?.length !== 4 || staff.some((q, i) => q.id !== i + 1 || !Number.isFinite(q.phase)))
            throw Error('missing station attendants')
          const riders = messages.self.descent?.riders
          if (riders?.length !== 2 || riders.some((q, i) => q.id !== i + 1 || !Number.isFinite(q.phase)))
            throw Error('missing shuttle passengers')
          const flock = messages.self.descent?.life?.filter((q) => q.kind === 0)
          if (flock?.length !== 5 || flock.some((q) => !Number.isFinite(q.bank) || !Number.isFinite(q.pitch)))
            throw Error('missing airborne rays')
          const shoal = messages.self.descent?.life?.filter((q) => q.kind === 1)
          if (shoal?.length !== 6 || shoal.some((q) => !Number.isFinite(q.stroke) || q.height >= 0))
            throw Error('missing school')
          const pod = messages.self.descent?.life?.filter((q) => q.kind === 2)
          if (
            pod?.length !== 3 ||
            pod.some((q) => !Number.isFinite(q.breath) || !Number.isFinite(q.stroke) || q.height >= 0) ||
            pod.filter((q) => q.small).length !== 1
          )
            throw Error('missing pod')
          samples.add(JSON.stringify([rows, staff, riders, flock, shoal, pod]))
          await new Promise((resume) => setTimeout(resume, 42))
        }
        return [...samples]
      })
    const [first, second] = await Promise.all([watchRoad(a), watchRoad(b)])
    const shared = first.filter((s) => second.includes(s))
    assert.ok(shared.length >= 2, 'no common moving service feed')
    console.log('Same apron messages', first.length, second.length, shared.length)
    const view = a.p.locator('[data-air=yardcam]')
    assert(await view.isVisible())
    assert(await b.p.locator('[data-air=yardcam]').isHidden())
    assert(await b.p.locator('.da-posts').isHidden())
    for (const [i, stop] of ['塔台', '温室', '航站', '机库'].entries()) {
      const button = a.p.locator('[data-air=watch' + (i + 1) + ']')
      if (i % 2) await button.click()
      else await a.p.keyboard.press(String(i + 1))
      await a.wait(
        (name) => document.querySelector('[data-read=stopclock]').textContent.includes(name + '站'),
        stop,
      )
      assert.equal(await button.getAttribute('aria-pressed'), 'true')
      assert.equal(await a.p.locator('.da-posts button[aria-pressed=true]').count(), 1)
    }
    await a.p.keyboard.press('4')
    await a.wait(() => !document.querySelector('.da-posts button[aria-pressed=true]'))
    await a.p.keyboard.press('1')
    await a.wait(() => document.querySelector('[data-air=watch1][aria-pressed=true]'))
    await a.p.keyboard.press('z')
    await a.wait(() => document.querySelector('[data-air=yardcam][aria-pressed=true]'))
    await a.wait(() => document.querySelector('.da-scope').hidden === true)
    assert.match(
      await a.p.locator('[data-read=stopclock]').textContent(),
      /^接驳车.+(停靠|驶向).+秒后(发车|抵达)$/,
    )
    await a.p.keyboard.press('z')
    await a.wait(() => document.querySelector('[data-air=yardcam] span')?.textContent === '返回舰船')
    await a.wait(() => document.querySelector('.da-scope').hidden === true)
    assert.match(
      await a.p.locator('[data-read=stopclock]').textContent(),
      /^货运车.+(停靠|驶向).+秒后(发车|抵达)$/,
    )
    await a.p.keyboard.press('Home')
    await a.wait(() => document.querySelector('[data-air=yardcam][aria-pressed=false]'))
    await a.wait(() => document.querySelector('.da-scope').hidden === false)
    assert.equal(await a.p.locator('[data-read=stopclock]').textContent(), '')
    const review = b.p.locator('.da-keyline [data-air=gear]')
    assert.match(await review.getAttribute('aria-label'), /占用/)
    assert.match(await review.innerText(), /复核/)
    assert(await review.isEnabled())
    await b.p.keyboard.press('f')
    await b.wait(() => messages.self.descent?.message?.includes('拒绝着陆'))
    await b.p.waitForTimeout(420)
    await b.snapshot('occupied')
    // Follow the same key through a vertical departure. The view should
    // leave the instrument once the contact clears the canopy sill.
    await b.p.keyboard.press('0')
    await b.p.keyboard.press('6')
    await b.wait(() => wingProbe.state === 'LOW')
    await a.p.keyboard.press('Y')
    await a.wait(() => messages.self.descent.target >= 13 && messages.self.descent.target < 16)
    await a.p.keyboard.press('o')
    await a.wait(() => document.querySelector('.da-watching'))
    await a.p.waitForTimeout(500)
    await a.snapshot('observation')
    await a.p.keyboard.press('Escape')
    await a.p.keyboard.press('f')
    await a.wait(() => messages.self.descent.phase === 'air')
    await a.p.keyboard.down('w')
    // Y has selected a ray hundreds of metres from the pad. The selected
    // target range can already exceed 190 m while both aircraft coincide.
    try {
      await a.wait(() => trafficGap() > 190)
    } finally {
      await a.p.keyboard.up('w')
    }
    await a.p.keyboard.press('x')
    await b.wait(() => !messages.self.descent.risk)
    assert.equal(await review.getAttribute('aria-label'), '着陆')
    await b.wait(() => wingProbe.state === 'LOOK' && wingProbe.dir.z < -0.98)
    await b.p.mouse.move(200, 200)
    await b.p.mouse.down()
    await b.p.mouse.move(362, 220, { steps: 6 })
    await b.p.mouse.up()
    await b.wait(() => wingProbe.state === '[6]' && wingProbe.dir.x < -0.28)
    await b.p.keyboard.press('0')
    await b.wait(() => !wingProbe.state)
    console.log('PASS shared flight deck, opposite height signs, blocked view, flying contact and release')
    assert.equal(await signal(b), 'clear')
    await b.p.keyboard.press('f')
    await b.wait(() => messages.self.descent?.phase === 'ground')
    assert.equal(await signal(b), 'parked')
    await b.snapshot('cleared')
    // On a short screen the camera switch used to cover the compass.
    // At laptop widths its shortcut could wrap over the departure time.
    const yard = b.p.locator('[data-air=yardcam]')
    await yard.click()
    await b.wait(() => document.querySelector('[data-read=stopclock]').textContent.includes('接驳车'))
    for (const width of [1110, 1024, 390, 320]) {
      await b.p.setViewportSize({ width, height: width < 700 ? 844 : 720 })
      const overlap = await b.p.evaluate(async () => {
        await document.fonts.ready
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const extent = (sel) => document.querySelector('#sw-landing ' + sel).getBoundingClientRect()
        const panel = extent('.da-audio')
        return ['.da-tally', '.da-bearing'].filter((sel) => {
          const area = extent(sel)
          return (
            panel.left < area.right &&
            panel.right > area.left &&
            panel.top < area.bottom &&
            panel.bottom > area.top
          )
        })
      })
      assert.deepEqual(overlap, [], 'apron buttons at ' + width)
      assert(await yard.isVisible())
    }
    await yard.click()
    await b.wait(() => document.querySelector('[data-read=stopclock]').textContent.includes('货运车'))
    await b.p.keyboard.press('f')
    await b.wait(() => messages.self.descent.phase === 'air')
    await b.wait(
      () =>
        document.querySelector('[data-air=yardcam]').hidden && !document.querySelector('.da-scope').hidden,
    )
    assert.equal(await b.p.locator('[data-read=stopclock]').textContent(), '')
    assert.equal(await yard.getAttribute('aria-pressed'), 'false')
    console.log('PASS shared arrival, mutual transponders, protected pad, release, separate log')
  },
  {
    school: true,
    states: [
      { Orbit: way, X: 0, Z: 1 },
      { Orbit: way, X: 19, Z: 23 },
    ],
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
