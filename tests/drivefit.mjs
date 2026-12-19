import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { tau, thresholdTime } from '../web/propulsion.js'
const active = 4
const ranks = Array(14).fill(0)
ranks[12] = 3
ranks[13] = 2
const devices = [17, 18, 19, 20, 5]
const small = process.argv.includes('--small')
await game(
  async (pilot, errors) => {
    const { p, wait, open, click, close, action, snapshot } = await pilot(
      small ? 390 : 1728,
      small ? 844 : 1024,
      0,
    )
    const grab = () => p.evaluate(() => messages.brief.stats.drive)
    const base = await grab()
    assert.equal(base.mass, 2090000)
    assert.equal(base.inertia, 1.32 * 0.85)
    assert.equal(base.cost, 30)
    await wait(() => messages.self.docked)
    await open('ship')
    await p.locator('.paneTabs [data-tab=fitting]').click()
    const choose = async (k, i) => {
      await p.locator('.bay').nth(k).click()
      await p
        .locator('.yard .shelf-item')
        .nth(i - 1)
        .click()
      await p.locator('.part-preview .pict').waitFor()
      const url = await p.locator('.part-preview .pict').evaluate((el) => el.style.backgroundImage)
      if (i >= 17) assert(url.includes('drive/' + i + '.webp'), url)
    }
    const simulate = async (k, i) =>
      p.evaluate(
        async ([slot, id]) => {
          const { simulate } = await import('/workshop.js')
          const catalog = await (await fetch('/catalog.json')).json()
          const { self, brief } = messages,
            c = brief.career
          const modules = c.installed[c.active].slice()
          modules[slot] = id
          return simulate({ catalog, self, brief }, c.active, modules).drive
        },
        [k, i],
      )
    for (const [k, i] of devices.entries()) {
      await choose(k, i)
      const expected = await simulate(k, i)
      const graph = p.locator('.drive-profile')
      assert.equal(+(await graph.getAttribute('data-threshold')), thresholdTime(expected))
      if (k === 1 || k === 4) {
        await graph.scrollIntoViewIfNeeded()
        await p.waitForTimeout(600)
        await snapshot('drive-' + (small ? 'phone-' : '') + (k === 1 ? 'stacking' : 'weighted'))
      }
      await action('device')
      await wait((n) => messages.brief.career.devices & (1 << n), i)
      await action('install')
      await wait(([n, j]) => messages.brief.career.installed[4][n] === j, [k, i])
      assert.deepEqual(await grab(), expected)
    }
    const equipped = await grab()
    assert.equal(equipped.cost, 60)
    assert.equal(equipped.mass, base.mass * 1.32)
    assert(equipped.cruise > base.cruise && equipped.peak > base.peak)
    assert(
      Math.abs(equipped.inertia - base.inertia * 0.82 * (1 - 0.13 * Math.exp(-1 / 2.67 ** 2))) < 1e-9,
    )
    assert.equal(await p.evaluate(() => messages.self.credits), 800)
    await close()
    await p.reload()
    await wait(() => window.messages?.brief?.career && messages.self?.docked)
    assert.deepEqual(await grab(), equipped)
    assert.deepEqual(await p.evaluate(() => messages.brief.career.installed[4].slice(0, 5)), devices)
    await p.keyboard.press('5')
    await wait(() => messages.self.action === 'idle' && !messages.self.docked)
    const boost = p.locator('#modules [data-act=boost]')
    await wait(() => document.querySelector('#modules [data-act=boost]')?.title.includes('60 能量'))
    assert((await boost.getAttribute('title')).includes(String(equipped.peak)))
    await click('#drive-tab')
    await click('[data-thrust="100"]')
    await wait(() => messages.self.speed > 100)
    await boost.click()
    const sample = () =>
      p.evaluate(() => ({
        v: messages.self.speed,
        ticks: messages.self.boostTicks,
        energy: messages.self.energy,
      }))
    await wait(() => messages.self.boostTicks > 22)
    const start = await sample()
    assert(start.energy >= 40 && start.energy < 52)
    await wait(() => messages.self.boostTicks <= 14)
    const second = await sample()
    const predict =
      equipped.peak +
      (start.v - equipped.peak) * Math.exp(-(start.ticks - second.ticks) / 5 / tau(equipped, true))
    assert(Math.abs(second.v - predict) < 1, JSON.stringify({ predict, start, second, equipped }))
    await snapshot('drive-' + (small ? 'phone-' : '') + 'boosted')
    assert.deepEqual(errors, [])
    console.log('PASS purchase, five installs, 3/2 skill levels, reconnect, pulse', {
      base,
      equipped,
      start,
      second,
      predict,
    })
  },
  { states: [{ Docked: true, Career: { active, owned: 254, ranks } }], touch: small },
)
