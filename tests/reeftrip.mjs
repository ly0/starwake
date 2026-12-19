// Film and verify ordinary play only. No camera scripting or world-state overrides.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import { leg, separation } from '../web/astrometry.js'
const film = process.env.SW_REEF_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(film ? ms : Math.min(ms, 460))
    const move = () => p.mouse.move(19, 875)
    const arrival = (way) =>
      wait((w) => messages.scene.sector.orbit === w && messages.self.action === 'idle', way, 32000)
    const tab = (k) => click('#tabs [data-filter=' + k + ']')
    const locate = async (id, from, to) => {
      const row = '#rows [data-hop="' + id + '"]'
      await click(row)
      await move()
      const range = await p.locator(row + ' .range').innerText()
      console.log('bearing', from, to, range)
      assert.equal(range, separation(leg(0, from, to).au))
      await hold(2000)
    }
    const hull = async () => {
      await key('h')
      await hold(4400)
      await key('h')
    }
    const scene = async (s) => {
      console.log('turn', s)
      if (!film) await snapshot('reef-' + s)
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(1150)
    const voyage = async (mark) => {
      try {
        mark('曙光 III · 从岚港出发')
        await hold(1750)
        await tab('asteroid')
        await hold(630)
        await locate('way-2', 0, 2)
        mark('向霜环折航 · 3.44 AU')
        await click('[data-flyto=depart]')
        await move()
        await arrival(2)
        mark('曙光 IV · 蓝冰矿带')
        await hold(2100)
        await scene('arrival')
        await tab('all')
        await click('#rows [data-select=o2-t1]')
        await move()
        await hold(800)
        await key('v')
        mark('跟拍 IM-24 礁鲸')
        await wait(() =>
          performance.getEntriesByType('resource').some((e) => e.name.endsWith('/hulls/16.bin')),
        )
        await scene('pursuit')
        await wait(
          () => messages.scene.entities.find((e) => e.id === 'o2-t1')?.action === 'mine',
          null,
          35000,
        )
        mark('双臂采集 · 满舱 24 份')
        await hold(650)
        await hull()
        await wait(
          () => messages.scene.entities.find((e) => e.id === 'o2-t1')?.units === 24,
          null,
          18000,
        )
        await scene('full')
        await hold(1390)
        await key('r')
        await hold(1180)
        await tab('asteroid')
        await click('#rows [data-select=o2-a5]')
        await move()
        await hold(1000)
        const hp = () => p.evaluate(() => messages.scene.entities.find((e) => e.id === 'o2-a5').hp)
        const before = await hp()
        const loaded = () => p.evaluate(() => messages.self.cargo + (messages.self.freight || 0))
        const initial = await loaded()
        mark('接近矿脉 · 两公里采集圈')
        await key('F2')
        await wait(() => messages.self.action === 'mine')
        await wait(
          (cargo) =>
            messages.self.mining?.target === 'o2-a5' &&
            messages.self.mining.taken > 0 &&
            messages.self.mining.held >= messages.self.mining.taken &&
            messages.self.cargo + (messages.self.freight || 0) > cargo,
          initial,
          63000,
        )
        await scene('dig')
        mark('装载蓝冰')
        await hold(1150)
        await hull()
        await hold(1230)
        await click('#banner [data-act=stop]')
        await wait(() => messages.self.action === 'idle')
        assert.ok((await loaded()) > initial)
        assert.ok((await hp()) < before)
        mark('飞往 IV-1 凝霜冰库 · 659,760 km')
        await tab('base')
        await locate('o20-port', 2, 20)
        await scene('port')
        await click('#commands [data-flyto=warp]')
        await move()
        await arrival(20)
        await hold(1040)
        mark('卫星上空 · 冰库外港')
        await key('Shift+v')
        await wait(() => document.querySelector('#world').dataset.pair === '0/20')
        await p.waitForTimeout(1650)
        await scene('close')
        await hull()
        await hold(1350)
        assert.deepEqual(errors, [])
        console.log('PASS one continuous trip from Dawn III via the ice field to IV-1')
      } catch (e) {
        console.log(
          await p.evaluate(() => [
            messages.scene.sector.orbit,
            messages.self.action,
            document.querySelector('#subject').innerText,
            document.querySelector('#banner').innerText,
            document.querySelector('#rows').innerText.slice(-335),
          ]),
        )
        await snapshot('reef-failed')
        throw e
      }
    }
    if (film) await record(p, resolve(film), voyage)
    else await voyage(() => {})
  },
  { gpu: true, states: [{ Sector: 0 }], prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'composite.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/frost-run.mp4', '星潮 · 霜环作业')
}
