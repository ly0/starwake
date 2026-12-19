// Follow the orbit-height readout outward from an occupied station
// to a high gate. Only the regular public UI controls the journey.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { gateArrival } from './coastframe.mjs'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg } from '../web/astrometry.js'
import { gateKey } from '../web/galaxy.js'

const dir = process.env.SW_LANDFALL_FILM
const transfer = leg(0, 0, 34)
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, tab, snapshot } = await pilot(1920, 1080)
    const cmd = (k) => click('#inclination [data-lift="' + k + '"]')
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, tag) => {
      await p.mouse.move(2, 2)
      await p.waitForTimeout(dir ? ms : Math.min(ms, 575))
      if (tag && !dir) await snapshot('landfall-' + tag)
    }
    const scene = () =>
      p.evaluate(() => {
        const { sector, entities } = messages.scene
        const actor = entities.find((q) => q.id === messages.self.id)
        const gate = entities.find((q) => q.kind === 'gate')
        return [
          sector.id,
          sector.orbit || 0,
          messages.self.action,
          entities.filter((q) => q.kind === 'station').length,
          entities.filter((q) => q.kind === 'gate').length,
          gate ? Number(window.testGap(gate, actor).toFixed(1)) : 0,
        ]
      })
    const atPort = [0, 0, 'idle', 1, 0, 0]
    const atGate = [0, 34, 'idle', 0, 1]
    const openTrack = async (way) => {
      await key('Alt+z')
      await cmd('radial')
      await rest(2350, way ? 'gate-panel' : 'port-panel')
      await cmd('subpoint')
      await settled(way)
      assert.equal(await p.locator('#observatory').getAttribute('data-observer'), 'ship')
    }
    const settled = async (way) => {
      await wait((w) => {
        const e = document.querySelector('#observatory')
        return (
          e.open &&
          e.querySelector('[data-subfocus]')?.dataset.subfocus === w &&
          !e.hasAttribute('data-focusing') &&
          !!e.querySelector('[data-surface-arc]')
        )
      }, String(way))
    }
    const arc = async () => Number(await p.locator('.gt-pair').getAttribute('data-arc'))
    const read = async (k) =>
      Number(await p.locator('.gt-open [data-' + k + ']').getAttribute('data-' + k))
    const home = async () => {
      await key('Escape')
      await cmd('close')
      assert.equal(await p.locator('#observatory').isVisible(), false)
    }
    const run = async (mark) => {
      assert.deepEqual(await scene(), atPort)
      mark('曙光 III · 岚港空间站')
      await rest(2810, 'quay')
      await key('h')
      await rest(1120)
      mark('岚港上空 · 高度与星下点')
      await openTrack(0)
      assert(Math.abs((await read('subheight')) - 32100.13) < 0.01)
      assert(Math.abs((await read('subrange')) - 32106.96) < 0.01)
      assert(Math.abs((await arc()) - 4298.61) < 0.01)
      await rest(3210, 'lights')
      mark('地表弧长 4,299 公里 · 航标直距 32,272 公里')
      await click('.gt [data-sub-wide]')
      await settled(0)
      await rest(3190, 'arc')
      mark('远望号天梯 · 从港区斜望')
      await key('n')
      await settled(1)
      await rest(2580, 'lift')
      await home()
      assert.deepEqual(await scene(), atPort)
      await open('map')
      await tab('orbits')
      await click('.pg-open')
      await click('[data-pair="0-34"]')
      assert.match(await p.locator('.pg-info').innerText(), /1,727,292,779 km/)
      mark('到信风门 · 11.55 AU')
      await rest(4230, 'distance')
      await click('.pg-actions [data-do=setOrbit]')
      await rest(360)
      const yes = p.locator('#checkAction [data-do=yes]')
      if (await yes.isVisible()) await yes.click()
      await wait(() => messages.self.action === 'cross')
      const atRim = await gateArrival(p)
      mark('折航 · 离开曙光 III')
      await rest(1580, 'away')
      await key('h')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.63)
      mark('接近曙光 VI')
      await rest(300, 'approach')
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        24000,
      )
      mark('信风门 · 从距门缘 7.8 公里处滑行减速')
      await rest(3280, 'arrival')
      assert.deepEqual((await scene()).slice(0,5), atGate)
      await atRim()
      await key('h')
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await rest(1980, 'address')
      await atRim(true)
      mark('云顶上方 164,375 公里')
      await openTrack(34)
      assert(Math.abs((await read('subheight')) - 164375.05) < 0.01)
      await rest(3380, 'jet')
      await key('r')
      mark('曙光 VI · 氨云巨行星')
      await rest(2790, 'wide')
      await click('.ob-specimens [data-object=b7]')
      await click('.gt [data-subpoint="0"]')
      await wait(() => document.querySelector('.gt-open')?.dataset.subvisible === 'false')
      assert.match(await p.locator('.gt-row').first().innerText(), /背面/)
      mark('回望曙光 III · 岚港在背面')
      await rest(3460, 'beyond')
      await home()
      await key('h')
      await rest(2530, 'final')
      assert.deepEqual((await scene()).slice(0,5), atGate)
      await atRim()
      const logged = await p.evaluate(() => messages.brief.career.travel.au)
      assert(Math.abs(logged - transfer.au) < 1e-8)
      assert.deepEqual(errors, [])
      console.log(
        'PASS station, lift, distant gate, gas cloud tops, opposite hemisphere, actual waypoint and logged AU',
        logged,
        await scene(),
      )
    }
    await key('h')
    await p.waitForTimeout(2210)
    if (dir) await record(p, dir, run)
    else await run(() => {})
  },
  { prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/landfall.mp4', '星潮 · 从岚港夜面飞往信风门')
}
