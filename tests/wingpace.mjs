// Rehearse against a moving pilot. A fixed-centre comparison must
// neither change a live command nor turn a low setting into extra power.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { wingPace, circleBudget, powerNeeded } from '../web/wingpace.js'
import { circlePace } from '../web/governor.js'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const tag = 'wingpace-' + (small ? 'touch' : flat ? 'flat' : 'bridge')
const drive = { mass: 1200000, inertia: 1.5 }
const trial = { me: { x: -5, y: 0, z: 0 }, self: {} }
for (const [n, v] of [
  [1, 1498.0263],
  [25, 1290.949],
  [50, 997.9124],
  [75, 590.5235],
]) {
  const ref = wingPace(trial, { id: 'u', x: 0, y: 0, wake: [0.36, 0.48, 0.8].map((k) => k * n * 180) })
  assert(Math.abs(circlePace(drive, circleBudget(ref, 1800), 5) - v) < 0.001)
  assert.equal(powerNeeded(ref, 1800), n + 1)
}
const states = [
  { X: 12, Y: 41, Z: 26, Face: [9000, 0] },
  { X: 20, Y: 41, Z: 26, Face: [9000, 0] },
]
await game(
  async (pilot, errors, companion) => {
    const b = await companion(1)
    const id = b.self.id
    const { p, wait, click, snapshot } = await pilot(...(small ? [393, 852] : [1728, 984]), 0)
    const key = (k) => p.keyboard.press(k)
    const q = '#rows [data-select="' + id + '"]'
    const read = async (label) => {
      const sample = await p.evaluate((id) => {
        const { scene, self } = messages
        const e = scene.entities.find((t) => t.id === id)
        const me = scene.entities.find((t) => t.id === self.id)
        const advice = document.querySelector('[data-helm=advice]')
        const score = (key) => document.querySelector('.circle-bench [data-cv=' + key + ']')?.innerText
        return {
          frame: scene.frame,
          order: self.action,
          v: self.speed,
          cap: self.helm?.percent,
          gap: Math.hypot(e.x - me.x, e.y - me.y, (e.z || 0) - (me.z || 0)),
          lead: e.wake?.[0] / 10,
          advice: advice.innerText,
          cross: +document.querySelector('[data-helm=cross]').textContent,
          excess: advice.scrollWidth - advice.clientWidth,
          ring: score('speed'),
          rule: score('rule'),
          plane: self.helm?.plane,
        }
      }, id)
      console.log(label, JSON.stringify(sample))
      assert(sample.excess < 2)
      await snapshot(tag + '-' + label)
      return sample
    }
    const checkWidth = async () => {
      const issues = await p
        .locator('.circle-bench')
        .evaluate((b) =>
          [b, ...b.querySelectorAll('button,.cv-rule,.cv-follow,.circle-values>span,footer')]
            .filter(
              (e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 0.5,
            )
            .map((e) => e.textContent),
        )
      assert.deepEqual(issues, [])
    }
    const choose = async () => {
      await click('#drive-console #bearing button')
      await p.locator('.cv-follow [data-cv="switch"]').waitFor()
    }
    await p.locator(q).first().waitFor({ state: 'attached' })
    if (small && !(await p.locator(q).isVisible())) await click('[data-act="collapseList"]')
    await click(q)
    await key('e')
    await wait(() => messages.self.action === 'hold')
    if (small && (await p.locator(q).isVisible())) await click('[data-act="collapseList"]')
    await click('#drive-tab')
    await click('[data-thrust="25"]')
    await wait(() => messages.self.helm?.percent === 25)
    b.send('cruise', { origin: 1, mode: 'along', x: 1, y: 0, z: 0, value: 50 })
    await wait(() => document.querySelector('[data-helm=advice]').classList.contains('shortfall'))
    await p.waitForTimeout(2450)
    const slow = await read('losing')
    assert(slow.lead > 750 && slow.gap > 8.1 && slow.advice.includes('建议'))
    await choose()
    await checkWidth()
    const short = await read('stalled')
    assert.equal(short.ring, '—')
    assert(short.rule.includes('才能环绕'))
    await click('[data-cv="switch"]')
    // The target is still moving. Wait until multiple server updates have
    // replaced the header distance before reading the selected reference.
    await wait((frame) => messages.scene.frame >= frame + 6, short.frame)
    const base = await read('fixed')
    assert.equal(base.ring, '427')
    assert(base.rule.includes('静止'))
    assert.equal(base.cap, 25)
    assert(base.gap > short.gap + 0.12 && base.lead > short.lead)
    assert.equal(await p.locator('[data-cv="switch"]').getAttribute('aria-pressed'), 'false')
    await click('[data-cv="switch"]')
    await wait((frame) => messages.scene.frame >= frame + 3, base.frame)
    const live = await read('tracking')
    assert.equal(live.ring, '—')
    assert(live.rule.includes('才能环绕') && live.cap === 25)
    assert.equal(await p.locator('[data-cv="switch"]').getAttribute('aria-pressed'), 'true')
    await key('Escape')
    await click('[data-thrust="100"]')
    await wait(() => document.querySelector('[data-helm=advice]').textContent.includes('已同速'), null, 37000)
    const matched = await read('caught')
    assert(Math.abs(matched.gap - 8) < 0.025 && Math.abs(matched.v - matched.lead) < 2)
    await key('w')
    await wait(() => messages.self.action === 'orbit' && messages.self.helm?.plane)
    await choose()
    await checkWidth()
    const ring = await read('circle')
    assert(Math.abs(+ring.ring - circlePace(drive, 900, 5)) < 2)
    assert(ring.rule.includes('匀速'))
    await p.locator('#orbitRange').fill('2')
    const tight = await read('two')
    assert(+tight.ring < +ring.ring)
    assert.equal(await p.evaluate(() => messages.self.orbitKm), 5)
    await key('Escape')
    await wait(
      () =>
        Math.abs(+document.querySelector('[data-helm=radial]').textContent) < 3 &&
        +document.querySelector('[data-helm=cross]').textContent > 800,
      null,
      30000,
    )
    const flying = await read('orbit')
    assert(flying.advice.includes('稳态相对') && Math.abs(flying.gap - 5) < 0.04)
    assert(Math.abs(flying.cross - +ring.ring) < 7)
    await key('Space')
    await wait(() => messages.self.action === 'idle' && messages.self.speed > 0)
    assert.deepEqual(errors, [])
    console.log('PASS moving centre, preview, low limit, matching, live orbit and release', tag)
  },
  { states, touch: small, gpu: !flat },
)
