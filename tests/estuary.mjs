// One actual transfer from a sea world to a gate above another planet.
// All motion after launch goes through the regular multiplayer server.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { gateArrival } from './coastframe.mjs'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { fieldAt, angle } from '../web/parallax.js'
import { leg } from '../web/astrometry.js'
import { gateKey, stars } from '../web/galaxy.js'

const dir = process.env.SW_ESTUARY_FILM
const transfer = leg(1707, 0, 20)
const [home, destination] = [0, 20].map((i) => stars[1707].ways[i])
// Measure the chord between the two official beacons, not the
// planet's centre and not the retired high-orbit berth.
const direct = Math.hypot(...[0, 1, 6].map((k) => home[k] - destination[k]))
const expected = Math.round(direct).toLocaleString('en-US') + ' km'
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, open, tab } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, tag) => {
      await p.mouse.move(3, 3)
      await p.waitForTimeout(dir ? ms : Math.min(ms, 520))
      if (tag && !dir) await snapshot('estuary-' + tag)
    }
    const scene = () =>
      p.evaluate(() => {
        const { entities, sector } = messages.scene
        const pilot = entities.find((e) => e.id === messages.self.id)
        const gate = entities.find((e) => e.kind === 'gate')
        const d = gate
          ? window.testGap(gate, pilot)
          : 0
        return {
          id: sector.id,
          way: sector.orbit || 0,
          stations: entities.filter((e) => e.kind === 'station').length,
          gates: entities.filter((e) => e.kind === 'gate').length,
          action: messages.self.action,
          range: Math.round(d * 10) / 10,
        }
      })
    const observe = async (way, object) => {
      await wait(
        ([w, b]) => {
          const e = document.querySelector('#observatory')
          return e.open && e.dataset.way === String(w) && e.dataset.object === b
        },
        [way, object],
      )
      const body = fieldAt(1707, way).byKey.get(object)
      const diameter = angle(2 * body.half)
      const text = await p.locator('#observatory').innerText()
      assert(text.includes(diameter), diameter + ' missing for ' + object)
      console.log(body.name, Math.round(body.distance), diameter)
    }
    const port = { id: 1707, way: 0, stations: 1, gates: 0, range: 0, action: 'idle' }
    const end = { id: 1707, way: 20, stations: 0, gates: 1, action: 'idle' }
    await key('h')
    await p.waitForTimeout(2240)
    const wide = async (tag) => {
      await click('[data-opt=wide]')
      await wait(() => document.querySelector('.ob-range')?.innerText.includes('60.00°'))
      await rest(2920, tag)
    }
    const run = async (mark) => {
      mark('荒烬冶炼厂 · 静水港 III')
      assert.deepEqual(await scene(), port)
      await rest(3130, 'sea')
      await key('h')
      await rest(1970, 'bridge')
      await key('/')
      await observe(0, 'b7')
      await rest(1170, 'near')
      await wide('sea-wide')
      mark('静水港 V · 放大 1.84 角秒的圆面')
      await click('.ob-specimens [data-object="b9"]')
      await observe(0, 'b9')
      await rest(2670, 'far')
      mark('港区 · 以 60° 视场看静水港 V')
      await wide('far-wide')
      await key('Escape')
      await open('map')
      await tab('orbits')
      await click('.pg-open')
      await click('[data-pair="0-20"]')
      assert.ok((await p.locator('.pg-info').innerText()).includes(expected), expected)
      mark('前往墨玉院门 · 15.26 AU')
      await rest(3570, 'board')
      assert.deepEqual(await scene(), port)
      await click('.pg-actions [data-do=setOrbit]')
      await rest(360)
      const yes = p.locator('#checkAction [data-do=yes]')
      if (await yes.isVisible()) {
        await rest(1680)
        await yes.click()
      }
      await wait(() => messages.self.action === 'cross')
      const atRim = await gateArrival(p)
      const checkGate = async () => {
        const { id, way, stations, gates, action } = await scene()
        assert.deepEqual({id, way, stations, gates, action}, end)
        await atRim()
      }
      mark('离开静水港 III')
      await rest(1990, 'leaving')
      await key('h')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.62)
      mark('静水港 V · 接近高轨门')
      await rest(250, 'flight')
      await wait(
        () => messages.scene.sector.orbit === 20 && messages.self.action === 'idle',
        null,
        24000,
      )
      mark('高轨 · 从距门缘 7.8 公里处滑行减速')
      await rest(4200, 'gate')
      await checkGate()
      await key('h')
      await click('#rows [data-select="' + gateKey(1707, 1675) + '"]')
      await rest(2130, 'lock')
      await atRim(true)
      await key('/')
      await observe(20, 'b9')
      mark('绿洲行星 · 近看 36.31 度')
      await rest(1970, 'oasis')
      mark('门区 · 同样以 60° 视场看静水港 V')
      await wide('oasis-wide')
      await click('.ob-specimens [data-object="b7"]')
      await observe(20, 'b7')
      mark('回望静水港 III · 953.41 毫角秒')
      await rest(1890, 'return')
      await wide('return-wide')
      await key('Escape')
      await key('h')
      await rest(2440, 'last')
      await checkGate()
      const travelled = await p.evaluate(() => messages.brief.career.travel.au)
      assert(Math.abs(travelled - transfer.au) < 1e-8)
      assert.deepEqual(errors, [])
      console.log(
        'PASS station and gate have different primary planets, no co-location or jump',
        travelled,
        await scene(),
      )
    }
    if (dir) await record(p, dir, run)
    else await run(() => {})
  },
  {
    states: [{ Sector: 1707, Orbit: 0 }],
    pilotIds: ['u00000000000005e4'],
    prepare: dir ? prepare : undefined,
  },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/estuary.mp4', '星潮 · 从海洋行星飞向绿洲高轨星门')
}
