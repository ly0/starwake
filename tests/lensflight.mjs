// A round trip inside one solar system. The distant site can be
// photographed, but it must never be targetable until the ship arrives.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg } from '../web/astrometry.js'
import { gateKey } from '../web/galaxy.js'
const dir = process.env.SW_LENS_FILM
const phone = process.argv.includes('--phone')
const context = process.argv.includes('--context')
const gate = 34,
  system = 0
const span = leg(system, 0, gate).au
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(...(phone ? [393, 852, 0] : [1920, 1080, 0]))
    const key = (k) => p.keyboard.press(k)
    const root = p.locator('#way-glass')
    const tap = (k) => click('#way-glass [data-glass=' + k + ']')
    const tag = phone ? 'touch-' : context ? 'menu-' : ''
    const hold = async (ms, label) => {
      await p.mouse.move(8, 9)
      await p.waitForTimeout(dir ? ms : Math.min(ms, label ? 1150 : 370))
      if (label && !dir) await snapshot('long-' + tag + label)
    }
    const frame = async (way) => {
      await wait((n) => {
        const r = document.querySelector('#way-glass:not([hidden])')
        return +r?.dataset.tele === -1 && !r.dataset.adjusting && Number(r.dataset.scaleWay) === n
      }, way)
      const nav = await root.evaluate((el) => [
        el.dataset.hostView,
        el.querySelector('output').textContent,
        el.querySelector('[data-glass=list]').innerText.replaceAll('\n', ' '),
      ])
      console.log('at lens', way, nav)
      assert(nav[2].includes('11.55 AU'))
      assert(nav[0].startsWith(way ? '曙光星系 VI /' : '曙光星系 III /'))
      assert(!nav[1].includes('遮挡'))
    }
    const local = async (way, docked = false) => {
      if (way || docked) {
        await wait(() => messages.self.action === 'cross', null, 27000)
        await root.waitFor({ state: 'hidden' })
        await wait(
          ([way, docked]) =>
            messages.scene.sector.id === 0 &&
            (messages.scene.sector.orbit || 0) === way &&
            messages.self.action === (docked ? 'docked' : 'idle'),
          [way, docked],
          44000,
        )
        // The scene and the career ledger arrive in different packets.
        // Both must settle before validating the exact totals below.
        await wait((n) => (messages.brief.career?.travel?.folds || 0) >= n, way ? 1 : 2, 4500)
      }
      const data = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.scene.entities
          .filter((e) => ['gate', 'station'].includes(e.kind))
          .map((e) => e.kind),
        messages.brief.career?.travel?.folds || 0,
        messages.brief.career?.travel?.jumps || 0,
      ])
      assert.deepEqual(data, [0, way, [way ? 'gate' : 'station'], way ? 1 : docked ? 2 : 0, 0])
      console.log('location', data)
    }
    const menu = async (way) => {
      await click('#sky-index')
      await click('#sky-menu [data-sk-row="' + way + '"]')
      assert.match(await p.locator('#sky-menu .sk-buttons').innerText(), /长焦/)
      await hold(1900, way ? 'entry' : 'return')
      await click('#sky-menu [data-sky-op=tele]')
      await frame(way)
    }
    const run = async (mark) => {
      mark('曙光 III · 岚港空间站')
      await hold(3200, 'port')
      await local(0)
      mark('查找 11.55 AU 外的信风门')
      if (context) {
        const id = gateKey(0, 16)
        const row = p.locator('#rows [data-hop="' + id + '"]')
        await row.scrollIntoViewIfNeeded()
        await row.click({ button: 'right' })
        await hold(1200, 'entry')
        await click('#context [data-flyto=tele]')
        await frame(gate)
      } else await menu(gate)
      mark('曙光 VI · 高轨门址与行星')
      await hold(3600, 'host')
      await local(0)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      if (context || phone) {
        await key('Escape')
        await wait(() => !document.querySelector('#way-glass').dataset.tele)
        await key('Escape')
        await root.waitFor({ state: 'hidden' })
        await local(0)
        return
      }
      mark('缩回普通视场 · 门体低于分辨率')
      await click('#way-glass [data-power="1"]')
      await wait(
        () =>
          document.querySelector('#way-glass')?.dataset.tele === '1' &&
          !document.querySelector('#way-glass').dataset.adjusting,
      )
      await hold(2040, 'naked')
      mark('按视角重新同框')
      await click('#way-glass [data-power="-1"]')
      await frame(gate)
      await hold(1960)
      mark('只到门前 · 不穿越星门')
      await tap('warp')
      await local(gate)
      if (await root.isVisible()) await key('Alt+n')
      await hold(3250, 'gate')
      mark('从门前回望 17.27 亿公里外的岚港')
      await menu(0)
      await hold(4700, 'reverse')
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      mark('返航 · 折航并停靠')
      await tap('warp')
      await local(0, true)
      await hold(2980, 'dock')
      mark('航迹簿 · 两次折航，零次过门')
      await key('Alt+m')
      await p.locator('.travel-book').waitFor()
      await hold(3700, 'book')
      const data = await p.evaluate(() => messages.brief.career.travel)
      console.log('log', data.au, data.ly, data.folds, data.jumps)
      assert.equal(data.ly, 0)
      assert(Math.abs(data.au - 2 * span) < 1e-10)
    }
    try {
      await key('h')
      await key('h')
      await p.waitForTimeout(2200)
      if (dir) await record(p, resolve(dir), run)
      else await run(() => {})
      assert.deepEqual(errors, [])
      console.log('PASS high orbit from local flight controls and unaltered navigation', tag)
    } catch (err) {
      console.log(errors.slice(0, 2))
      await snapshot('long-' + tag + 'fail')
      throw err
    }
  },
  { states: [{ Sector: 0 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/longlook.mp4', '星潮 · 从岚港看信风门')
}
