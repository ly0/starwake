import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
import { coastFrame } from './coastframe.mjs'
import { shipModel } from '../web/shipkeys.js'
const which = [199, 100, 162, 191]
const states = which.map((i) => {
  const fleet = Array(Math.ceil((catalog.hulls.length - 8) / 32)).fill(0)
  fleet[(i - 8) >> 5] = 2 ** ((i - 8) % 32)
  return {
    Sector: 1,
    Orbit: 0,
    Docked: true,
    Hull: catalog.hulls[i].armor,
    Shield: catalog.hulls[i].shield,
    Career: { chapter: 3, owned: 254, active: i, fleet },
  }
})
await game(
  async (pilot, errors) => {
    for (const [k, hull] of which.entries()) {
      const { p, wait, snapshot, click } = await pilot(1440, 900, k)
      await wait((n) => messages.self?.class === n && messages.self.docked, hull)
      await p.keyboard.press('d')
      await wait(() => !messages.self.docked)
      await wait((m) => document.querySelector('#world').dataset.hull === String(m), shipModel(hull))
      await p.mouse.move(0, 1)
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
        [1000, 705],
        [1920, 1080],
      ]) {
        await p.setViewportSize({ width, height })
        if (width < 900 && !(await p.locator('#overview.collapsed').count()))
          await click('[data-act=collapseList]')
        await p.waitForTimeout(1450)
        const probe = await p.evaluate(() => {
          const { scene, self } = messages
          const own = scene.entities.find((e) => e.id === self.id)
          const port = scene.entities.find((e) => e.kind === 'station')
          const freight = scene.entities.filter((e) => e.id.startsWith('pc')).map((e) => testGap(own, e))
          const mark = document.querySelector('.marker.station')
          const label = mark?.querySelector('.tag')?.getBoundingClientRect()
          return {
            gap: testGap(own, port),
            freight,
            ship: [own.x, own.y, own.z, own.rimM, ...(own.face || [])],
            port: [port.x, port.y, port.z],
            label: label && [label.x, label.y, label.width, label.height],
            stow: mark?.hasAttribute('data-stow'),
          }
        })
        console.log('exit', hull, width, JSON.stringify(probe))
        await snapshot('port-' + hull + '-' + width)
        assert(probe.gap > 0.1)
        assert(probe.freight.every((d) => d > 0.05))
      }
      if (hull === 199) {
        const row = p.locator('#rows [data-hop="' + gateKey(1, 33) + '"]')
        if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
        await row.click({ button: 'right' })
        await click('#context [data-flyto=warp]')
        await wait(() => messages.self.action === 'spool')
        await wait(() => messages.self.action === 'cross', null, 290000)
        const glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
        const end = await p.evaluate(() => messages.self.drop)
        console.log('landing', end?.x, end?.y, end?.z)
        assert(end && !end.shiftM)
        await wait(() => messages.self.action === 'idle', null, 180000)
        const actual = await p.evaluate(() => {
          const { scene, self } = messages
          const q = scene.entities.find((e) => e.id === self.id)
          return {
            frame: scene.frame,
            speed: self.speed,
            x: q.x,
            y: q.y,
            z: q.z || 0,
            d: testGap(
              q,
              scene.entities.find((e) => e.kind === 'gate'),
            ),
          }
        })
        console.log('arrival', actual)
        const drift = glide(actual.frame)
        assert.equal(actual.speed, drift.speed)
        assert(Math.abs(actual.d + drift.km - 7.8) < 0.015)
        const offset = Math.hypot(...['x', 'y', 'z'].map((v) => (end[v] || 0) - actual[v]))
        assert(Math.abs(offset - drift.km) < 0.01)
        // The jump is over but a titan can coast for several minutes.
        // Compare the saved position to the actual end of the braking arc.
        const brake = glide()
        await wait(([last]) => messages.scene.frame >= last && !messages.self.speed,
          [brake.frame + brake.stopMs / 200], brake.stopMs + 30000)
        console.log('coast', brake, drift)
        const stationary = await p.evaluate(() => testGap(
          messages.scene.entities.find((e) => e.id === messages.self.id),
          messages.scene.entities.find((e) => e.kind === 'gate')))
        assert(Math.abs(stationary + brake.km - 7.8) < 0.015)
        await p.waitForTimeout(1200)
        await snapshot('gate-' + hull)
        await p.reload()
        await wait(
          () => messages.self?.class === 199 && messages.scene?.entities.some((e) => e.kind === 'gate'),
        )
        await p.waitForTimeout(1800)
        await snapshot('restored-' + hull)
        const restored = await p.evaluate(() => {
          const { scene, self } = messages
          return testGap(
            scene.entities.find((e) => e.id === self.id),
            scene.entities.find((e) => e.kind === 'gate'),
          )
        })
        assert(Math.abs(restored - stationary) < 0.015)
        console.log('restored at', restored)
      }
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log('PASS capital exit, packet lanes, published endpoint and receiver')
  },
  { states },
)
