// The only flight orders and warehouse transfers in this check are
// explicit clicks in the normal station and orbital windows.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { record, prepare, encodeMemory, chapters } from './capture.mjs'
import { stationName, portAt } from '../web/galaxy.js'
import { resolve } from 'node:path'
const folder = process.env.SW_SEARCH_FILM,
  buffers = []
const stock = Array(18).fill(0)
stock[2] = 24
const states = [{ Docked: true, Career: { items: stock } }]
const ice = 20,
  away = portAt(0, ice)
await game(
  async (pilot, errors) => {
    const u = await pilot(1760, 1000, 0),
      { p, snapshot, click, action, close, wait } = u
    const key = (t) => p.keyboard.press(t)
    const pause = (t) => p.waitForTimeout(folder ? t : Math.min(t, 230))
    const hide = () => p.mouse.move(1642, 960)
    const picture = async (name, ms = 1320) => {
      await hide()
      await pause(ms)
      await snapshot('coldchain-' + name)
      const m = await p.evaluate(() => ({
        orbit: messages.scene.sector.orbit || 0,
        action: messages.self.action,
        speed: messages.self.speed,
        docked: messages.self.docked,
        cargo: messages.brief.career.items[2],
      }))
      console.log(name, m.orbit, m.action, m.speed, m.docked, m.cargo)
    }
    async function search(text, code) {
      await key('Control+k')
      await wait(() => document.querySelector('#pan-search').open && document.activeElement.id === 'pan-query')
      await pause(400)
      await p.locator('#pan-query').fill(text)
      await wait((k) => document.querySelector('.pan-result[aria-selected=true]')?.dataset.code === k, code, 5000)
    }
    async function read(tab, i = 0) {
      await click('[data-action-index="' + i + '"]')
      await wait((tab) => document.querySelector('#dialog[open]')?.dataset.tab === tab, tab, 3500)
    }
    async function visit(label, code, goal) {
      await search(label, code)
      await picture(goal ? 'station' : 'return', 1500)
      await pause(1460)
      assert.ok(await p.evaluate(() => messages.self.docked))
      await read('orbits')
      await wait((i) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(i), goal)
    }
    async function fly(goal) {
      await action('mooring')
      await hide()
      await wait(() => messages.self.action === 'cross', null, 12000)
      await picture(goal ? 'departure' : 'departure-back', 2380)
      await wait((i) => messages.scene.sector.orbit === i || (!i && !messages.scene.sector.orbit), goal, 27000)
      await picture(goal ? 'inbound' : 'inbound-back', 860)
      await wait(() => messages.self.docked, null, 30000)
    }
    async function trip(mark) {
      mark('岚港 · 随舰物资')
      await picture('port', 980)
      await search('货舱:蓝冰', 'hold-2')
      await picture('cargo')
      await pause(1350)
      await key('Escape')
      mark('曙光 IV-1 · 凝霜冰库')
      await visit('本星系 凝霜冰库', 'w0-20', ice)
      await picture('orbits', 1740)
      await pause(1830)
      mark('从中心港到卫星轨道')
      await fly(ice)
      await picture('harbour')
      await pause(1310)
      mark('寄存蓝冰')
      await search('货舱:蓝冰', 'hold-2')
      await pause(1120)
      await read('hold')
      await wait(() => document.querySelector('#moveQty')?.value === '24')
      await picture('store')
      await action('move')
      await wait(
        (n) =>
          messages.exchange?.sector === n && messages.exchange?.vault[2] === 24 && !messages.brief.career.items[2],
        away,
      )
      await pause(1050)
      await close()
      mark('返航 · 核对仓库')
      await visit(stationName(0, 0), 'w0-0', 0)
      await pause(1200)
      await fly(0)
      await picture('home', 1380)
      await pause(850)
      if (!folder) {
        await p.reload()
        await wait(() => messages.self?.docked && messages.brief?.career && !messages.scene.sector.orbit)
      }
      await search('仓库:蓝冰', 'stock' + away + '-2')
      await picture('asset', 1230)
      await pause(1400)
      await read('assets')
      await wait(() => /蓝冰/.test(document.querySelector('.vault .found-stock')?.textContent))
      assert.equal(await p.evaluate(() => messages.exchange.vault[2]), 0)
      assert.equal(await p.evaluate(() => messages.self.credits), 28500)
      await picture('receipt', 1570)
      await pause(1170)
      await close()
      await search('仓库:蓝冰', 'stock' + away + '-2')
      await pause(1400)
      await read('planner', 1)
      await wait((i) => {
        const t = document.querySelector('#planner')?._routeState?.()
        return t?.destination === 0 && t.arrival === i
      }, ice)
      await picture('plan', 1740)
      await pause(2460)
      assert.ok(await p.evaluate(() => messages.self.docked && !messages.scene.sector.orbit))
      assert.deepEqual(errors, [])
      console.log(
        'PASS orbital station search, 24 blue ice in port',
        away,
        'home vault empty, exact retrieval plan, no implicit travel or charge',
      )
    }
    await p.waitForTimeout(1350)
    await hide()
    if (folder) await record(p, resolve(folder), trip, buffers)
    else await trip(console.log)
  },
  { states, pilotIds: ['u00000000000005e4'], pilotNames: ['青崖'], prepare },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, 'docs/coldchain.mp4', '星潮 · 去凝霜冰库')
}
