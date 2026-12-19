// A map observer stays at the port. The pilot in a different client takes
// the whole route. Never feed the observer a teleported ship or a roster
// target at the destination before an actual report of arrival.
import { game } from './harness.mjs'
import { leg, KM_AU } from '../web/astrometry.js'
import { gateKey, gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const base = small ? 'phone' : flat ? 'flat' : 'desk'
const ids = [
  'u0000000000000671',
  'u0000000000000672',
  'u0000000000000673',
  'u0000000000000674',
  'u0000000000000675',
  'u0000000000000676',
]
const mid = 33832974
const states = [
  {},
  { X: -0.23, Y: 1.95, Z: 0.62, Career: { chapter: 3, owned: 254, active: 6 } },
  { Orbit: 18 },
  { Sector: 1 },
  { Orbit: mid },
  { Sector: 64 },
]
await game(
  async (pilot, errors) => {
    const pilots = await Promise.all(
      ids.map((id, n) => pilot(n ? 1152 : small ? 390 : 1810, n ? 759 : small ? 844 : 1030, n)),
    )
    const [a, b, c, d, e, f] = pilots
    const { p, click, wait, snapshot } = a
    p.on('pageerror', (err) => console.log('map error', err.stack))
    const mark = (n) => 'crew-' + ids[n]
    const dashboard = p.locator('.route-sky')
    const state = () => dashboard.evaluate((n) => ({ ...n.dataset }))
    const pick = async (n) => {
      const query = '[data-ship-code="' + mark(n) + '"]'
      if (small) {
        await click('.watch-nav [data-ship-action=list]')
        await click('.watch-nav .atlas-choices ' + query)
      } else await click('.ship-roster ' + query)
      await watching(n)
    }
    const watching = async (n) =>
      wait((key) => document.querySelector('.route-sky')?.dataset.watchKey === key, mark(n))
    const on = async (source, way, system = 0) =>
      wait(
        ([source, way, system]) => {
          const d = document.querySelector('.route-sky')?.dataset
          return (
            d?.watchReport === source && Number(d.watchWay) === way && Number(d.watchId) === system
          )
        },
        [source, way, system],
        18000,
      )
    const record = async (name, ms = 980) => {
      await p.mouse.move(9, 95)
      await p.waitForTimeout(ms)
      const info = await dashboard.evaluate((n) => {
        const q = (k) => document.querySelector(k)
        const pane = q('.ship-main'),
          content = q('#content')
        return {
          width: content.scrollWidth - content.clientWidth,
          title: q('.watch-nav .solar-name').innerText,
          status: q('.ship-readout').innerText,
          info: pane.innerText.replaceAll('\n', ' / '),
          orders: !!pane.querySelector('[data-ship-action=orders]'),
          drawing: n.dataset.watchDrawing,
          pos: [n.dataset.watchX, n.dataset.watchY].map(Number),
          stage: n.dataset.watchStage,
          source: n.dataset.watchReport,
          mode: n.dataset.watchKind,
          scale: n.dataset.watchScale,
          away:
            messages.self.action !== 'idle' ||
            messages.scene.sector.id !== 0 ||
            !!messages.scene.sector.orbit,
          private:
            JSON.stringify(messages.fleet).includes('33832974') ||
            !!q('[data-ship-code="crew-u0000000000000675"]'),
        }
      })
      console.log(name, JSON.stringify(info))
      assert.equal(info.away, false)
      assert.equal(info.private, false)
      assert.equal(info.orders, false)
      assert.ok(info.width <= 2)
      assert.ok(info.pos.every(Number.isFinite))
      await snapshot('wings-' + base + '-' + name)
      return info
    }
    try {
      for (const [i, u] of pilots.entries()) {
        await u.p.keyboard.press('f')
        await u.p.fill('#fleetName', '拂晓')
        await u.p.locator('#fleetName').press('Enter')
        await u.wait((n) => messages.fleet?.members.length === n, i + 1)
        if (i) await u.close()
      }
      await wait(() => messages.fleet?.members.length === 6)
      assert.equal(await p.locator('.squadron[data-key="' + ids[4] + '"] .crew-track').count(), 0)
      await click('.squadron[data-key="' + ids[1] + '"] .crew-track')
      await watching(1)
      await on('local', 0)
      const local = await record('close')
      assert.match(local.status, /2.1 km/)
      assert.ok((await p.locator('.ship-roster [data-ship-code^=crew-]').count()) === 4)
      await click('[data-watch-mode=ship]')
      await wait(() =>
        ['mesh', 'outline'].includes(document.querySelector('.route-sky').dataset.watchDrawing),
      )
      await record('hull', 550)
      await click('.watch-nav [data-ship-action=back]')
      await p.fill('.route-find input', '64')
      await p.press('.route-find input', 'Enter')
      const plan = () => p.locator('#planner').evaluate((n) => n._routeState())
      await wait(() => document.querySelector('#planner')._routeState().destination === 64)
      const saved = await plan()
      await click('[data-nav=ships]')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'me')
      await p.evaluate(() => {
        const target = document.querySelector('.route-sky')
        const first = new MutationObserver(() => {
          const d = target.dataset
          if (d.watchReport !== 'beacon' || d.watchWay !== '18') return
          window.firstBeacon = { drawing: d.watchDrawing, mode: d.watchKind }
          first.disconnect()
        })
        first.observe(target, {
          attributes: true,
          attributeFilter: ['data-watch-drawing', 'data-watch-key', 'data-watch-report'],
        })
      })
      await pick(2)
      await on('beacon', 18)
      assert.deepEqual(await p.evaluate(() => window.firstBeacon), {
        drawing: 'beacon',
        mode: 'leg',
      })
      const near = await record('moon')
      assert.ok(near.info.includes('179,311 km'))
      assert.equal(near.drawing, 'beacon')
      assert.equal(near.mode, 'leg')
      assert.ok(near.info.includes('2,053 km'))
      assert.ok(await p.locator('[data-watch-mode=ship]').isDisabled())
      await pick(3)
      await on('beacon', 0, 1)
      const far = await record('region')
      assert.ok(far.info.includes('跨星域') && far.info.includes('12.4270 光年'))
      // An interstellar reading is a survey, never a travel order.
      const peek = async (id, label) => {
        await click('[data-ship-action=network]')
        await wait((id) => +document.querySelector('.route-sky')?.dataset.spanTo === id, id)
        const nav = p.locator('.span-panel')
        assert.equal(await nav.locator('select').count(), 0)
        const data = await state()
        assert.equal(+data.spanFrom, 0)
        assert.equal(+data.spanStops, 1)
        assert.ok((await nav.innerText()).includes('舰队'))
        assert.equal((await plan()).destination, 64)
        await snapshot('wings-' + base + '-' + label)
        return data
      }
      const veryFar = await peek(1, 'across')
      assert.ok(Math.abs(+veryFar.spanAU - 86.0511275) < 1e-6)
      await click('[data-span-mode=fold]')
      await click('[data-span-op=next]')
      await wait(() => +document.querySelector('.route-sky')?.dataset.spanStar === 1)
      await click('[data-span-op=back]')
      await watching(3)
      await pick(5)
      await on('beacon', 0, 64)
      const outside = await record('group')
      assert.ok(outside.info.includes('跨星座') && outside.info.includes('2.0454 光年'))
      await pick(1)
      await on('local', 0)
      await click('[data-watch-mode=auto]')
      await b.click('#tabs [data-filter=system]')
      await b.click('[data-directory="0"]')
      await b.click('#rows [data-address="16"]')
      await b.click('#commands [data-flyto=standby]')
      await b.wait(() => messages.self.action === 'standby' && messages.self.phase === 1)
      await record('ready', 500)
      await b.click('#banner [data-act=commitFold]')
      await b.wait(() => messages.self.action === 'cross')
      await on('estimate', -1)
      const flying = await record('out', 420)
      assert.equal(flying.drawing, 'estimate')
      assert.ok(flying.info.includes('11.55 AU') && flying.status.includes('推算'))
      await wait(() => +document.querySelector('.route-sky').dataset.watchProgress > 0.21)
      const before = await state()
      await record('flight', 260)
      const now = await state()
      assert.ok(+now.watchProgress >= +before.watchProgress)
      // 21% of the distance still leaves the full braking phase. Wait
      // for the real gate handoff instead of the generic 15 s DOM limit.
      await b.wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle', null, 90000)
      await on('beacon', 34)
      const dock = await record('gate')
      assert.equal(dock.drawing, 'beacon')
      assert.ok(dock.info.includes('11.55 AU') && dock.info.includes('9.50 AU'))
      assert.doesNotMatch(dock.info, /过门范围内|距过门范围/)
      assert.equal(dock.mode, 'leg')
      assert.ok(dock.info.includes('门心距 VI 表面') && dock.info.includes('164,375 km'))
      assert.ok(!dock.info.includes('2,053 km'))
      const expected = leg(0, 0, 34).au * KM_AU
      const projected = await state()
      assert.ok(
        Math.abs(Math.hypot(+projected.watchDepth, +projected.watchFlat) - expected) < 0.001,
      )
      await click('.ship-detail [data-ship-action=compare]')
      await wait(() => +document.querySelector('.route-sky').dataset.watchDepth < 0.0001)
      assert.ok(Math.abs(Number((await state()).watchFlat) - expected) < 0.001)
      if (small) await p.locator('.ship-detail').evaluate((n) => (n.scrollTop = 0))
      await record('side')
      await click(small ? '.ship-detail [data-ship-action=orbit]' : '[data-watch-mode=orbit]')
      assert.equal((await record('orbit')).mode, 'orbit')
      await click('[data-watch-mode=site]')
      assert.equal((await record('site')).mode, 'site')
      await click('[data-watch-mode=auto]')
      await b.click('#tabs [data-filter=all]')
      await b.click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await b.p.keyboard.press('d')
      await b.wait(() => messages.scene.sector.id === 16, null, 21000)
      // A companion remains in the team during jump concealment. The
      // chart must lose the old track rather than invent a gate beacon.
      await wait(id => {
        const m=messages.fleet.members.find(x=>x.id===id)
        return m?.sector===16 && m.orbit===-1 && !m.leg && !m.moving &&
          document.querySelector('.route-sky')?.dataset.watchKey==='me' &&
          !document.querySelector('[data-ship-code="crew-'+id+'"]')
      },ids[1])
      assert(await b.p.evaluate(()=>messages.scene.reception?.[messages.self.id]>0))
      await record('unlisted', 140)
      await b.click('#veil-open')
      await b.click('#shade-panel [data-veil=ask]')
      await b.click('#shade-panel [data-veil=reveal]')
      await wait(id => messages.fleet.members.find(x=>x.id===id)?.orbit>0, ids[1])
      await pick(1)
      await on('beacon', gateWay(16, 0), 16)
      const end = await record('other')
      assert.ok(end.info.includes('0.8939 光年') && end.info.includes('同星座'))
      assert.equal((await state()).watchKey, mark(1))
      const received = await peek(16, 'bridge')
      assert.ok(Math.abs(+received.spanAU - 11.546239) < 1e-5)
      assert.ok(Math.abs(+received.spanLength - 0.89389985) < 1e-6)
      await click('[data-span-mode=group]')
      await wait(() => document.querySelector('.route-sky')?.dataset.spanKind === 'group')
      await b.p.keyboard.press('f')
      await b.click('[data-do=leave]')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'me')
      assert.equal(await p.locator('.span-panel').count(), 0)
      assert.equal((await state()).spanFrom, undefined)
      const home = await record('return')
      assert.ok(!home.info.includes('试航员-2'))
      assert.ok(home.info.includes('32,100 km'))
      assert.equal(await p.locator('[data-ship-code="' + mark(1) + '"]').count(), 0)
      await click('.watch-nav [data-ship-action=back]')
      const after = await plan()
      for (const k of ['destination', 'arrival', 'theme', 'showPath', 'scope', 'reference'])
        assert.deepEqual(after[k], saved[k], k)
      assert.deepEqual(errors, [])
      console.log(
        'PASS local contact, satellite port, three stellar ranges, live fold, gate transition, privacy, leave',
        base,
      )
    } catch (err) {
      console.log(
        'diagnostic',
        errors.slice(0, 3),
        await state().catch(() => null),
        await p
          .locator('#content')
          .innerText()
          .then((t) => t.slice(0, 720))
          .catch(() => null),
      )
      await a.snapshot('wings-' + base + '-error')
      throw err
    }
  },
  { gpu: !flat, states, pilotIds: ids },
)
