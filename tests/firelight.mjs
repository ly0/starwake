import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const calm = process.argv.includes('--calm')
const low = process.argv.includes('--saver')
const world = await chartworld('arsenal')
world.pilotNames = ['南汐', '迟砚']
const [captain, other] = world.pilotIds
world.prepare = async (p) => {
  if (calm) await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.addInitScript((low) => {
    localStorage.swSaver = String(low)
    const stats = (window.drawBars = { events: [], personal: [], ribbons: 0, draws: 0, counts: {}, views: [] })
    const watch = WebGL2RenderingContext.prototype
    const arrays = watch.drawArraysInstanced
    watch.drawArraysInstanced = function (mode, first, count, instances) {
      if (instances < 17) stats.counts[instances] = (stats.counts[instances] || 0) + 1
      return arrays.call(this, mode, first, count, instances)
    }
    const issue = watch.drawElementsInstanced
    watch.drawElementsInstanced = function (mode, count, type, offset, instances) {
      if (count === 6 && instances === 64) stats.ribbons++
      stats.draws++
      // All three castings are larger than a ribbon. The new indexed
      // flash quads can also have exactly six live instances on either
      // client. They carry no information about the fitted guns.
      if (count > 192 && instances < 17) stats.counts[instances] = (stats.counts[instances] || 0) + 1
      return issue.call(this, mode, count, type, offset, instances)
    }
    const seen = new Set()
    window.testOnSnapshot = (m) => {
      if (m.type === 'scene')
        for (const e of m.effects || []) {
          if (seen.has(e.seq)) continue
          seen.add(e.seq)
          stats.events.push(e)
        }
      if (m.type === 'battle') stats.personal.push(...m.rows)
    }
  }, low)
}
const gap = async (u, n = 2) =>
  u.p.evaluate(async (count) => {
    for (let i = 0; i < count; i++) await new Promise((r) => requestAnimationFrame(() => r()))
  }, n)
const study = async (u) =>
  u.p.evaluate(() => ({
    ...drawBars,
    events: drawBars.events.map((e) => [e.seq, e.effect, e.amount, e.parts]),
    personal: drawBars.personal.map((e) => [e.n, e.effect, e.hp, e.fire?.group]),
  }))
async function take(u, name) {
  if (!process.env.SW_TEST_ARTIFACTS) return
  await u.snapshot(name)
}
await game(async (pilot, errors) => {
  const [a, b] = await Promise.all([pilot(1600, 960, 0), pilot(1440, 900, 1)])
  const select = (u, id) =>
    u.p
      .locator('#rows [data-select="' + id + '"]')
      .first()
      .click()
  const key = (n) => a.p.keyboard.press('F' + n)
  const focus = async (u) => {
    await u.p.mouse.move(730, 392)
    await u.p.mouse.down()
    await u.p.mouse.move(u === a ? 529 : 825, 510, { steps: 12 })
    await u.p.mouse.up()
    await u.p.mouse.wheel(0, u === a ? -514 : -385)
    await gap(u, 12)
  }
  try {
    await Promise.all([select(a, other), select(b, captain)])
    await a.p.keyboard.press('l')
    await b.p.keyboard.press('h')
    await Promise.all([focus(a), focus(b)])
    await a.wait(() => document.querySelector('#locks [data-locked]'))
    await take(a, 'array')
    await take(b, 'defender')
    await key(3)
    await a.wait(() => drawBars.personal.some((r) => r.fire?.group === 4))
    await Promise.all([take(a, 'prism'), take(b, 'shield')])
    await key(3)
    await key(2)
    await a.wait(() => messages.scene.signals?.length)
    await gap(a, 4)
    await take(a, 'launch')
    await a.wait(() => drawBars.personal.some((r) => r.fire?.group === 2))
    await key(2)
    await key(1)
    await a.wait(() => drawBars.personal.some((r) => r.fire?.group === 1))
    await take(a, 'salvo')
    await b.wait(() => drawBars.personal.some((r) => r.hp[1] > 0), null, 22000)
    await Promise.all([take(b, 'armor'), take(a, 'reticle')])
    await gap(b, 4)
    await take(b, 'spall')
    await b.wait(() => drawBars.personal.some((r) => r.hp[2] > 0), null, 18000)
    await key(1)
    await take(b, 'breach')
    await b.wait(() => drawBars.ribbons > 0)
    await gap(b, 6)
    await take(b, 'vent')
    await b.p.keyboard.press('h')
    await a.p.keyboard.press('Shift+k')
    await b.p.keyboard.press('Shift+k')
    await take(a, 'report')
    await take(b, 'losses')
    const [x, y] = await Promise.all([study(a), study(b)])
    console.log(JSON.stringify({ saver: low, calm, attacker: x, defender: y }))
    assert(x.personal.length >= 5)
    for (const [n, e, hp, k] of x.personal) {
      if (!k) continue
      const received = y.personal.find((r) => r[0] === n)
      assert(received && received[3] === undefined)
      assert.deepEqual(hp, received[2])
      const publicHit = y.events.find((r) => r[0] === n)
      assert.deepEqual(publicHit, [n, e, hp.reduce((a, b) => a + b, 0), hp])
    }
    assert(x.ribbons > 0 && y.ribbons > 0)
    if (!low)
      assert(
        x.counts[6] > 0 && x.counts[2] > 0 && y.counts[2] > 0 && !y.counts[6],
        JSON.stringify([x.counts, y.counts]),
      )
    assert.deepEqual(errors, [])
    console.log('PASS real hits, animated separated mounts and public/private layer totals')
  } catch (e) {
    for (const [n, u] of [a, b].entries()) {
      console.error(n, JSON.stringify(await study(u)))
      await take(u, 'failure-' + n)
    }
    console.error(errors.slice(0, 4))
    throw e
  }
}, world)
