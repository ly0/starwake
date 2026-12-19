// Two regular clients on one private world. The optional film keeps
// their pictures separate and timestamps the header from received data.
import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { game } from './harness.mjs'
import { record, prepare } from './capture.mjs'

const folder = process.env.SW_RUNOFF_FILM
if (!folder) throw Error('set SW_RUNOFF_FILM to a fresh artifact directory')
const dir = resolve(folder)
await game(
  async (pilot) => {
    const pair = await Promise.all([pilot(1200, 948), pilot(1200, 948)])
    const done = Promise.withResolvers(),
      ready = pair.map(() => Promise.withResolvers())
    for (const { p } of pair) {
      await p.keyboard.press('h')
      await p.keyboard.press('h')
      await p.mouse.move(2, 890)
      await p.evaluate(() => {
        const samples = []
        window.raceLog = samples
        const timer = setInterval(() => {
          const { self, scene } = window.messages
          if (!self || !scene || samples.at(-1)?.frame === scene.frame) return
          const here = scene.sector,
            ship = scene.entities.find((q) => q.id === self.id),
            gate = scene.entities.find((q) => q.kind === 'gate')
          samples.push({
            t: (performance.timeOrigin + performance.now()) / 1000,
            frame: scene.frame,
            id: here.id,
            way: here.orbit || 0,
            action: self.action,
            km: gate && ship ? window.testGap(gate, ship) : null,
          })
        }, 24)
        window.stopTrace = () => clearInterval(timer)
      })
    }
    const actions = pair.map(({ p }, i) =>
      record(p, join(dir, '' + i), async (mark) => {
        ready[i].resolve(mark)
        await done.promise
      }),
    )
    const marks = await Promise.all(ready.map((d) => d.promise))
    const both = (f) => Promise.all(pair.map(f))
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    const mark = (name) => {
      for (const log of marks) log(name)
    }
    let departure
    try {
      mark('曙光 · 同一出发港')
      await wait(1860)
      await both(async ({ p, open }, i) => {
        await open('map')
        const input = p.locator('.route-find input')
        await input.fill('晨星湾 落帆门')
        await p.waitForTimeout(970)
        await input.press('Enter')
        assert.equal(await p.locator('.landing-select select').inputValue(), 'o32')
        await p.locator('.route-controls input[type=checkbox]').check()
        await p.locator(`[data-nav=policy][data-id=${i ? 'quick' : 'short'}]`).click()
        if (!i) await p.locator('.terminal-km').selectOption('23')
        await p.mouse.move(4, 868)
      })
      mark('最少跳数与最短用时')
      await wait(3700)
      const start = await both(({ p }) => p.evaluate(() => messages.scene.frame))
      departure = Math.max(...start)
      mark('两舰离港 · 44.19 AU 与 40.00 AU')
      await both(async ({ p, click }) => {
        await click('.route-summary .btn')
        await p.mouse.move(2, 897)
      })
      await both(async ({ wait, p }, i) => {
        await wait(() => messages.self.action === 'cross')
        if (i) mark('航线分离')
        await p.waitForTimeout(3640)
        await p.keyboard.press('h')
        await p.waitForTimeout(4550)
        await p.keyboard.press('h')
      })
      await pair[1].wait(() => messages.scene.sector.id === 48, null, 25000)
      mark('右舰经落帆中转')
      await pair[0].wait(() => messages.scene.sector.id === 80, null, 25000)
      mark('左舰先进入晨星湾 · 距目标门 88.26 AU')
      await both(({ wait }) => wait(() => messages.self.action === 'cross'))
      await pair[1].wait(
        () => messages.scene.sector.id === 80 && messages.scene.sector.orbit === 32,
        null,
        28000,
      )
      mark('右舰抵达终点门 · 12 km 接收区')
      await pair[0].wait(() => messages.scene.sector.orbit === 32, null, 27000)
      mark('左舰折航抵达 · 23 km 落点')
      await wait(3180)
      await both(async ({ p }, i) => {
        const log = await p.evaluate(() => {
          window.stopTrace()
          return window.raceLog
        })
        const end = log.find((x) => x.id === 80 && x.way === 32)
        const last = log.at(-1)
        console.log(i, { departure, end, last })
        assert.equal(last.action, 'idle')
        assert.equal(last.way, 32)
        assert.ok(Math.abs(last.km - (i ? 12 : 23)) < 0.025)
        writeFileSync(join(dir, '' + i, 'trace.json'), JSON.stringify({ departure, log }))
      })
    } finally {
      done.resolve()
      await Promise.all(actions)
    }
  },
  { prepare },
)
