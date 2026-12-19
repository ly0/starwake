// One uninterrupted trip on a local server with an initially empty cell.
// No clock changes or telemetry edits after the pilot enters the system.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
import { prepare, record, encode, chapters } from './capture.mjs'

const dir = process.env.SW_DRAW_FILM
await game(
  async (pilot, errors) => {
    const { p, open, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const shot = async (t, label) => {
      await p.mouse.move(51, 833)
      await p.waitForTimeout(dir ? t : Math.min(t, 450))
      if (label) await snapshot('drawfilm-' + label)
    }
    const select = async (code, cost) => {
      await click('#rows [data-hop="' + code + '"]')
      await p.locator('#subject .dc-chip[data-draw="' + cost + '"]').waitFor()
    }
    const check = async (cost) => {
      await click('#subject .dc-chip')
      await wait(
        (v) => document.querySelector('#drive-check[open]')?.dataset.draw === String(v),
        cost,
      )
    }
    const arrived = (way) =>
      wait(
        (to) => (messages.scene.sector.orbit || 0) === to && messages.self.action === 'idle',
        way,
        22000,
      )
    const cross = () => wait(() => messages.self.action === 'cross', null, 18500)
    const stats = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.energy,
        messages.self.action,
      ])
    const commit = () => click('#drive-check [data-dc=commit]')
    await key('h')
    await key('h')
    await p.waitForTimeout(420)
    const fly = async (mark) => {
      mark('岚港 · 低电量出发')
      await select(gateKey(0, 224), 54)
      await shot(1100, 'target')
      await check(54)
      mark('深空门 · 39.71 AU · 消耗 54')
      await shot(2950, 'budget')
      const expected = await p.locator('[data-dc=landed]').textContent()
      await commit()
      await wait(() => document.querySelector('#banner').textContent.includes('等待电容'))
      mark('等候充能')
      await shot(1980, 'charging')
      await wait(() => messages.self.action === 'spool')
      console.log('calibrating', await stats())
      await shot(1040, 'spool')
      await cross()
      console.log('cross', await stats())
      mark('扣费 · 长夜之冠门')
      await shot(3470, 'debit')
      await key('h')
      await wait(() => messages.self.phase > 0.68)
      await shot(380, 'out')
      await arrived(35)
      const [system, way, energy] = await stats()
      assert.deepEqual([system, way], [0, 35])
      assert(Math.abs(Number(expected) - energy) <= 4)
      console.log('prediction', expected, 'arrival', energy)
      mark('曙光星系 · 深空门')
      await shot(2370, 'gate')
      await key('h')
      await select('port', 0)
      await shot(1520, 'port')
      await check(0)
      mark('同一段航程 · 中心港返程免耗')
      await shot(3270, 'return')
      await commit()
      await cross()
      assert.equal((await stats())[2], 100)
      mark('飞回岚港')
      await shot(1860, 'free')
      await key('h')
      await arrived(0)
      await shot(2900, 'arrival')
      await key('h')
      await select('o18-port', 6)
      await check(6)
      mark('月面精炼所 · 179,311 km · 消耗 6')
      await shot(2820, 'moon')
      await key('Escape')
      await select(gateKey(0, 16), 28)
      await check(28)
      mark('信风门 · 11.55 AU · 消耗 28')
      await shot(2850, 'wind')
      await key('Escape')
      await open('map')
      await p.locator('.route-controls input[type=checkbox]').check()
      const find = p.locator('.route-find input')
      await find.fill('#110')
      await find.press('Enter')
      await p.locator('.landing-select select').selectOption('0')
      await click('.dc-schedule summary')
      mark('雪原石林 · 四跳航线')
      await shot(3390, 'plan')
      await click('[data-nav=policy][data-id=quick]')
      mark('多过一道门 · 单段最高消耗 56')
      await shot(3630, 'quicker')
      assert.match(await p.locator('.dc-schedule summary').textContent(), /56 点/)
      const au = await p.evaluate(() => messages.brief.career.travel.au)
      assert(Math.abs(au - 79.423371966) < 1e-7)
      assert.deepEqual(errors, [])
      console.log('PASS two directions, same separation, different charge, empty at start', au)
    }
    if (dir) await record(p, dir, fly)
    else await fly(() => {})
  },
  { states: [{ Energy: 0 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/foldcharge.mp4', '星潮 · 从岚港到深空门的电容开销')
}
