// Optional cinematic proof of the same start, two different drop distances.
import { game } from './harness.mjs'
import { record, prepare, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { leg } from '../web/astrometry.js'
const film = process.env.SW_CLOCK_FILM
await game(
  async (pilot) => {
    const { p, wait, click, action, snapshot, close } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const rest = (ms) => p.waitForTimeout(film ? ms : Math.min(ms, 520))
    const seconds=leg(0,0,34).time
    const done = () => wait(() => messages.brief?.trial?.stage === 'finished',null,seconds*1000+5500)
    const far = async () => {
      await p.mouse.move(55, 1038)
    }
    const shot = async (name, ms = 920) => {
      await far()
      await rest(ms)
      if (name) await snapshot('clock-' + name)
    }
    const desk = () => key('Alt+y')
    const start = async (km) => {
      await action('regJoin')
      await wait(() => messages.brief.trial?.stage === 'waiting')
      if (km) await p.locator('.terminal-km').selectOption('' + km)
      assert.equal(await p.locator('.terminal-km').inputValue(), '' + km)
    }
    const launch = async () => {
      await click('.route-summary .btn')
      await far()
    }
    const line = async () => {
      await click('#raceReadout [data-act=viewLine]')
      await wait(() => document.getElementById('world').dataset.watchLane === 'race')
      await far()
      await p.waitForTimeout(1100)
    }
    await key('h')
    await key('h')
    await rest(1200)
    async function tour(mark) {
      mark('岚港 · 离门 11.55 AU')
      await shot('harbour', 1720)
      mark('折光杯 · 栈桥试翼')
      await desk()
      await click('[data-do=regSelect][data-cup="0"]')
      await shot('race', 2820)
      mark('第一轮 · 选择 23 km')
      await start(23)
      await shot('first', 2360)
      await close()
      await line()
      mark('起点 · 12.5 km 信标范围')
      await shot('pier', 2140)
      await click('#raceReadout [data-act=viewLine]')
      await shot('launch', 1400)
      await desk()
      await action('regPlan')
      await p.locator('.terminal-km').selectOption('23')
      await shot('', 1170)
      mark('站外起表 · 11.55 AU')
      await launch()
      await wait(() => messages.self.action === 'cross')
      await shot('fold', 1600)
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        25000,
      )
      mark('距信风门 23 km · 还差 10.5 km')
      await shot('rim', 2340)
      await line()
      await shot('boundary', 2180)
      await key('t')
      await shot('plot', 2160)
      mark('接近信风门 · 穿过计时线')
      await key('t')
      await rest(570)
      await click('#raceReadout [data-act=runNext]')
      await shot('closing', 2010)
      await done()
      await shot('through', 1140)
      const first = await p.evaluate(() => messages.brief.trial)
      console.log('First', first)
      assert.ok(first.ticks > 5*32 && first.ticks > seconds*5)
      assert.equal(first.earned, 800)
      await desk()
      await shot('bronze', 2870)
      mark('返回岚港 · 停在信标外 3 km')
      await action('regStart')
      assert.equal(await p.locator('.terminal-km').inputValue(), '3')
      await shot('back', 1730)
      await launch()
      await wait(() => messages.self.action === 'cross')
      await key('h')
      await wait(() => !messages.scene.sector.orbit && messages.self.action === 'idle', null, 25000)
      await shot('home', 2090)
      await key('h')
      mark('第二轮 · 选择标准落点')
      await desk()
      await shot('again', 1320)
      await start(0)
      await shot('normal', 1920)
      mark('再次离港')
      await launch()
      await wait(() => messages.self.action === 'cross')
      await shot('', 2980)
      await done()
      mark('7.8 km · 到达即完赛')
      await shot('gold', 1970)
      const last = await p.evaluate(() => messages.brief.trial)
      console.log('Second', last)
      assert.equal(last.earned, 800)
      assert.equal(last.previous, first.ticks)
      assert.equal(last.ticks, Math.round(5*seconds))
      assert.equal(last.km, first.km)
      await desk()
      await wait((time) => document.querySelector('.ranking.self')?.innerText.includes(time),seconds.toFixed(1))
      mark('折光杯 · 升档补差')
      await shot('scores', 3400)
      const credit = await p.evaluate(() => messages.self.credits)
      assert.equal(credit, 30100)
      await close()
      await key('h')
      await shot('exit', 1700)
      console.log('PASS same trip to gate, two finish times and tier upgrade')
    }
    if (film) await record(p, resolve(film), tour)
    else await tour(() => {})
  },
  { states: [{}], prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'race.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/finishline.mp4', '星潮 · 折光杯　起点与计时线')
}
