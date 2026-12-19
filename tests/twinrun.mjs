// A complete local time trial. Every split must be issued by the server
// and all three installations must be reached on distinct grids.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg, KM_AU } from '../web/astrometry.js'
const dir = process.env.SW_INTERCHANGE_FILM
const path = [0, 19, 20, 0]
const labels = ['曙光环区 · 孤灯之冠', 'IV 高轨 · 避风塘门', 'IV 高轨 · 松针洲门', '回到中心港']
const legs = path.slice(1).map((w, i) => leg(160, path[i], w))
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, action, close } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const rest = async (dt, name) => {
      await p.mouse.move(4, 6)
      await p.waitForTimeout(dir ? dt : Math.min(dt, 270))
      if (name && !dir) await snapshot('lap-' + name)
    }
    const verify = async (i) => {
      await wait(
        ([n, way]) =>
          messages.scene.sector.id === 160 &&
          (messages.scene.sector.orbit || 0) === way &&
          messages.self.action === 'idle' &&
          (!n || messages.brief.trial?.count === n),
        [i, path[i]],
        28500,
      )
      const state = await p.evaluate(() => {
        const gates = messages.scene.entities
          .filter((e) => e.kind === 'gate')
          .map((e) => e.variant - 1)
        const ports = messages.scene.entities.filter((e) => e.kind === 'station').length
        return { gates, ports, km: messages.brief.trial?.km, split: messages.brief.trial?.split }
      })
      assert.deepEqual(state.gates, [[], [128], [192], []][i])
      assert.equal(state.ports, i === 0 || i === 3 ? 1 : 0)
      if (i > 0)
        assert.equal(
          state.km,
          legs.slice(0, i).reduce((v, l) => v + Math.round(l.au * KM_AU), 0),
        )
      console.log(labels[i], state)
    }
    const lap = async (mark) => {
      mark(labels[0])
      await verify(0)
      await rest(2000, 'origin')
      await key('m')
      const input = p.locator('.route-find input')
      await input.fill('孤灯之冠 双门')
      await rest(1350, 'choose')
      await input.press('Enter')
      await wait(() => document.querySelector('.local-sky[data-space]'))
      mark('孤灯之冠 IV · 两门相隔 16,511 km')
      await rest(3480, 'overview')
      await close()
      await key('Alt+y')
      await click('.race-menu [data-cup="8"]')
      await wait(() => document.querySelector('.race-hero h2')?.textContent === '孤灯双门')
      mark('折光杯 · 孤灯双门')
      await rest(2680, 'course')
      await action('regJoin')
      await wait(() => messages.brief.trial?.stage === 'waiting')
      await rest(1400, 'departure')
      await close()
      await rest(1220, 'ready')
      for (let i = 1; i <= 3; i++) {
        mark(
          i === 2
            ? '沿第四行星高轨换门'
            : i === 1
              ? '中心港到避风塘门 · 5.18 AU'
              : '返回中心港 · 5.18 AU',
        )
        await click('#raceReadout [data-act=runNext]')
        await p.mouse.move(4, 6)
        await wait(() => messages.self.action === 'cross')
        if (i === 2) {
          await wait(() => document.querySelector('#world').dataset.orbitalPass === '160/19/20')
          mark('孤灯之冠 IV · 最低高度 6,226 km')
          await wait(() => messages.self.phase >= 0.4375)
          if (!dir) await snapshot('lap-tangent')
        } else {
          await wait(() => messages.self.phase >= 0.5)
          if (!dir) await snapshot('lap-cruise-' + i)
        }
        await verify(i)
        mark(labels[i])
        await rest(1150, 'arrival-' + i)
      }
      const r = await p.evaluate(() => messages.brief.trial)
      assert.equal(r.stage, 'finished')
      assert.equal(r.folds, 3)
      assert.equal(r.jumps, 0)
      assert.equal(r.uly, 0)
      const duration=legs.map(x=>Math.round(5*x.time))
      assert.deepEqual(duration,[100,58,100])
      assert.equal(r.split[0],duration[0])
      for (const [j,time] of duration.entries()){
        const elapsed=r.split[j]-(r.split[j-1]||0)
        assert.ok(elapsed>=time && elapsed<=time+(dir?65:10))
      }
      assert.equal(r.ticks,r.split[2])
      assert.ok(r.earned >= 2700)
      console.log(r.ticks / 5 + ' s', r.km + ' km', r.earned + ' CR')
      await rest(990, 'finish')
      await key('Alt+y')
      await wait(() => document.querySelector('.ranking.self'))
      mark('完赛 · 三段计时')
      await rest(2900, 'podium')
      await close()
      await key('h')
      await rest(1840, 'end')
      return r
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(1400)
    if (dir) await record(p, resolve(dir), lap)
    else await lap(() => {})
    const ticks = await p.evaluate(() => messages.brief.trial.ticks)
    await p.reload()
    await wait(() => messages.brief?.career?.times?.[8])
    assert.equal(await p.evaluate(() => messages.brief.career.times[8].ticks), ticks)
    assert.deepEqual(errors, [])
    console.log('PASS three separate grids, both gate endpoints and personal best after reconnect')
  },
  {
    states: [{ Sector: 160 }],
    pilotIds: ['u62c186c0b2ff0804'],
    prepare: dir ? prepare : undefined,
  },
)
if (dir) {
  const temp = resolve(dir, 'master.mp4')
  encode(dir, temp, true)
  chapters(dir, temp, 'docs/gatelight.mp4', '星潮 · 孤灯双门')
}
