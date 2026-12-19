import { game } from './harness.mjs'
import { gateWay, gateKey, stars, gateDest, gateType, edgeLength } from '../web/galaxy.js'
import { receivingOptic, landingSite } from '../web/receiver.js'
import assert from 'node:assert/strict'
import { angle, offset } from '../web/parallax.js'
import { separation, leg } from '../web/astrometry.js'
const pairs = [
  [0, 16],
  [0, 1],
  [0, 224],
  [16, 0],
  [0, 64],
  [5, 2853],
  [2, 210],
  [6, 54],
  [0, 80],
  [118, 6],
  [3082, 74],
  [170, 138],
  [122, 10],
]
let n = 0,
  high = 0,
  deep = 0
const kinds = new Set()
for (const a of stars) {
  for (let i = 0; i < a.gates[0]; i++) assert.equal(receivingOptic(a.id, i), null)
  for (const i of a.gates) {
    const s = receivingOptic(a.id, i)
    const b = stars[gateDest(a, i)]
    assert.equal(s.id, b.id)
    assert.equal(s.back, gateWay(b.id, a.id))
    const arrival = landingSite(s.id, s.back)
    assert.ok(arrival.arrived)
    assert.equal(arrival.returnName, a.name)
    assert.equal(arrival.id, s.id)
    assert.equal(arrival.portAU, s.portAU)
    assert.equal(s.kind, gateType(a, b))
    assert.equal(s.ly, edgeLength(a, b))
    assert.equal(s.portAU, leg(b.id, s.back, 0).au)
    const parent = b.ways[s.back][2]
    assert.equal(s.subject.key, parent ? 'b' + (4 + parent) : 'sun')
    assert.equal(s.deep, !parent)
    assert.equal(s.subject.shadow?.full ?? false, false)
    assert.ok(offset(s.subject.n, s.view.f) < 1e-12)
    assert.ok(
      Math.abs(offset(s.subject.n, s.view.unproject(1 + s.fraction, 1)) - s.subject.half) < 1e-12,
    )
    kinds.add(s.subject.kind)
    n++
    if (s.deep) deep++
    else high++
  }
}
assert.deepEqual([n, high, deep], [11088, 8214, 2874])
console.log(
  'PASS all paired gates, host/star, true angular size and route to receiving port',
  n,
  kinds.size,
)
if (process.argv.includes('--unit')) process.exit(0)
const states = pairs.map(([Sector, id]) => ({
  Sector,
  Orbit: gateWay(Sector, id),
  X: -3.12,
  Y: 4.16,
}))
await game(
  async (pilot) => {
    for (const [i, [id, dest]] of pairs.entries()) {
      const { p, wait, click, snapshot } = await pilot(1712, 998, i)
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(0, 1710))
      })
      const gate = gateKey(id, dest)
      const data = receivingOptic(id, gateWay(id, dest))
      const pick = '#rows [data-select="' + gate + '"]'
      await click(pick)
      await wait(() => document.querySelector('#world').dataset.projection)
      const shot = async (n) => {
        await p.mouse.move(12, 28)
        await p.waitForTimeout(1280)
        await snapshot('receiver-' + id + '-' + dest + '-' + n)
      }
      assert.equal(await p.locator('#world').getAttribute('data-projection'), data.subject.key)
      assert.equal(await p.locator('#world').getAttribute('data-receiver'), dest + '/' + data.back)
      console.log('projection', stars[id].name, stars[dest].name, data.gate, data.subject.kind)
      const card = p.locator('.arrival-card')
      const text = await card.innerText()
      assert.ok(text.includes(data.subject.kind), text)
      assert.ok(text.includes(angle(data.cone)), text)
      assert.ok(text.includes(data.ly.toFixed(3)), text)
      assert.ok(text.includes(separation(data.portAU)), text)
      assert.equal(await card.getAttribute('data-subject'), data.subject.key)
      await shot('select')
      if (i === 0) {
        await card.click()
        await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('31.94 AU'))
        await shot('destination')
        assert.match(await p.locator('.local-label h3').innerText(), /信风/)
        assert.match(await p.locator('.orbit-target').innerText(), /岚港空间站/)
        assert.deepEqual(
          await p.evaluate(() => [
            messages.scene.sector.id,
            messages.scene.sector.orbit,
            messages.self.action,
          ]),
          [0, 34, 'idle'],
        )
        await p.keyboard.press('Escape')
      }
      await p.keyboard.press('v')
      await shot('close')
      assert.ok(await card.isVisible())
      if (!i || i === 9) {
        const sizes = i
          ? [
              { w: 320, h: 650 },
              { w: 390, h: 845 },
              { w: 920, h: 733 },
            ].map((o) => [o.w, o.h])
          : [
              [1440, 885],
              [1100, 720],
              [960, 620],
              [910, 756],
              [840, 800],
              [740, 390],
              [390, 844],
              [360, 738],
              [320, 650],
            ]
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(460)
          const page = await card.evaluate((node) => {
            const b = node.getBoundingClientRect()
            const inside = [...node.querySelectorAll('p,div,section,footer')]
            const over = inside.map((el) => el.scrollWidth - el.clientWidth)
            return {
              hidden: node.hidden,
              x: Math.round(b.x),
              y: Math.round(b.y),
              bottom: b.bottom,
              right: b.right,
              over: Math.max(...over),
            }
          })
          console.log(width, page.hidden ? 'hidden' : [page.x, page.y, page.over])
          assert.ok(!page.hidden)
          assert.ok(page.bottom <= height && page.x >= 0 && page.right <= width && page.over <= 2)
          await snapshot((i ? 'receiver-primary-' : 'receiver-phone-') + width)
        }
        await p.setViewportSize({ width: 1712, height: 998 })
        await p.waitForTimeout(830)
      }
      await p.keyboard.press('h')
      await shot('bare')
      assert.equal(await card.isVisible(), false)
      if (!i) {
        await p.keyboard.press('h')
        await p.keyboard.press('r')
        await p.keyboard.press('t')
        await wait(
          () =>
            document.body.classList.contains('tactical') &&
            document.querySelector('.arrival-card').hidden,
        )
        await p.keyboard.press('t')
        await card.waitFor({ state: 'visible' })
      }
      await p.close()
    }
  },
  { states },
)
