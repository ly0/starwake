// Six normal departures from the same star. Each pair flies along the
// link direction. The second hull starts 1.1 km to the side of the axis.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { linkAxis } from '../web/gateaxis.js'
import { flightSite } from '../web/helmwatch.js'
const cases = []
for (const orbit of [32, 33, 34]) {
  const { n, bearing, elevation, tier } = linkAxis(0, orbit)
  const { center, model } = flightSite(0, orbit)
  const dir = [n[0], -n[2], n[1]]
  const side = [Math.cos((bearing * Math.PI) / 180), -Math.sin((bearing * Math.PI) / 180), 0]
  for (const offset of [0, 1.1]) {
    const [X, Y, Z] = center.map((x, i) => x - 6 * dir[i] + side[i] * offset)
    const Face = [Math.round(bearing * 100), Math.round(elevation * 100)]
    cases.push({ state: { Orbit: orbit, X, Y, Z, Face }, dir, tier, center, model, offset })
  }
}
await game(
  async (pilot, errors) => {
    let presented = 0
    for (const [i, c] of cases.entries()) {
      const { p, click, wait, snapshot } = await pilot(1576, 962, i)
      const tag = 'burn-gate-' + c.tier + '-' + (c.offset ? 'frame' : 'clear')
      const shots = []
      p.on('request', (r) => {
        if (r.url().includes('/fairways/site-')) shots.push(r.url().split('/').pop())
      })
      await wait(() => messages.brief?.stats?.drive && !document.querySelector('#drive-tab').hidden)
      await p.waitForTimeout(590)
      const read = () =>
        p.evaluate(() => {
          const { scene, self } = messages
          return {
            f: scene.frame,
            id: scene.sector.id,
            way: scene.sector.orbit,
            mode: self.action,
            speed: self.speed,
            position: self.helm?.position,
            touch: self.helm?.contact,
            forecast: document.querySelector('[data-helm=forecast]').textContent,
            advice: document.querySelector('[data-helm=advice]').textContent,
            warning: document.querySelector('#drive-console').classList.contains('burn-strike'),
          }
        })
      await p.evaluate(() => {
        const a = document.querySelector('.arrival-card')
        const b = document.querySelector('#drive-console')
        const data = (window.cardCheck = { seen: 0, covered: 0 })
        const track = () => {
          if (a && !a.hidden && !b.hidden) {
            const x = a.getBoundingClientRect(),
              y = b.getBoundingClientRect()
            data.seen++
            if (x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom) data.covered++
          }
          requestAnimationFrame(track)
        }
        requestAnimationFrame(track)
      })
      await click('#drive-tab')
      await click('[data-forecast]')
      await p.mouse.move(670, 330)
      await p.mouse.wheel(0, 1140)
      await p.waitForTimeout(600)
      await click('[data-thrust="100"]')
      await p.mouse.move(1150, 873)
      await wait(
        () =>
          messages.self.action === 'cruise' &&
          messages.self.speed > 450 &&
          /m\/s|擦碰/.test(document.querySelector('[data-helm=forecast]').textContent),
      )
      const first = await read()
      assert.equal(first.way, c.state.Orbit)
      assert.deepEqual(shots, ['site-' + c.model + '.bin'])
      assert.equal(first.warning, !!c.offset, JSON.stringify(first))
      await snapshot(tag + '-start')
      if (c.offset) {
        assert(first.advice.includes('门框'))
        const hit = first.f + Math.round(parseFloat(first.forecast) * 5)
        await wait(() => !!messages.self.helm?.strike || !!messages.self.helm?.contact)
        const last = await read()
        assert.match(last.advice, /仍可能/)
        await snapshot(tag + '-late')
        await wait(() => !!messages.self.helm?.contact)
        const after = await read()
        assert.equal(after.f, hit)
        assert.equal(after.mode, 'idle')
        assert(!after.warning)
        console.log(tag, 'frame at', hit, 'speed on deflection', after.speed, after.touch)
        await snapshot(tag + '-contact')
      } else {
        assert(!first.touch)
        await wait((f) => messages.scene.frame >= f + 30, first.f)
        const after = await read()
        assert.equal(after.mode, 'cruise')
        assert(!after.touch && !after.warning && after.speed > 1700)
        const distance = after.position.reduce((s, q, j) => s + (q * 1e-6 - c.center[j]) * c.dir[j], 0)
        assert(distance > 1.8)
        console.log(tag, 'beyond centre km', distance, 'speed', after.speed)
        await snapshot(tag + '-past')
      }
      const end = await read()
      assert.equal(end.id, 0)
      assert.equal(end.way, c.state.Orbit)
      const card = await p.evaluate(() => window.cardCheck)
      console.log(tag, 'destination card', card)
      assert.equal(card.covered, 0)
      presented += card.seen
      await p.close()
    }
    assert(presented > 60)
    assert.deepEqual(errors, [])
    console.log('PASS all three gate passages, support warnings, first contacts and no incidental jumps')
  },
  { states: cases.map((x) => x.state) },
)
