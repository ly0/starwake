import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { leg } from '../web/astrometry.js'

const dir = process.env.SW_MOON_FILM
const sector = 647,
  port = 22,
  gate = 37,
  planet = 13
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(dir ? ms : Math.min(560, ms))
    const panel = p.locator('#observatory')
    const out = () => p.mouse.move(9, 1055)
    // Compare the same fixed reference point before and after real flight.
    // The full header includes local/remote state, so sample the optical plate.
    const frame = () =>
      p.screenshot({ type: 'png', clip: { x: 430, y: 128, width: 1050, height: 812 } })
    const shot = async (tag, ms) => {
      await out()
      await hold(ms)
      await p.locator('#observatory[data-focusing]').waitFor({ state: 'hidden' })
      if (tag) await snapshot('moon-' + tag)
    }
    const here = async (way) => {
      const [id, i, kinds] = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit,
        messages.scene.entities.map((e) => e.kind),
      ])
      assert.equal(id, sector)
      assert.equal(i, way)
      assert.equal(kinds.filter((k) => k === 'station').length, Number(way === port))
      assert.equal(kinds.filter((k) => k === 'gate').length, Number(way === gate))
    }
    const target = async () => {
      await key('/')
      await click('#observatory [data-family=planet]')
      await click('.ob-specimens [data-object=b13]')
      assert.equal(await panel.getAttribute('data-object'), 'b' + planet)
    }
    const transfer = leg(sector, port, gate)
    assert.ok(Math.abs(transfer.au - 25.04683306) < 1e-7)
    console.log('flight', transfer)
    await key('h')
    await key('h')
    await shot('', 1550)
    async function tour(mark) {
      await here(port)
      mark('夕岚巢 IV-1 · 凝霜冰库')
      await shot('launch', 1750)
      await key('h')
      await shot('port', 2450)
      await key('h')
      mark('距夕岚巢 IX 约 25 AU · 视直径 3.07″')
      await target()
      await shot('deep', 2410)
      assert.equal(await panel.locator('[data-apparent]').textContent(), '3.07″')
      await click('[data-opt=rings]')
      await shot('ice', 2610)
      const iceFrame = await frame()
      mark('IX-3 · 影心')
      await click('[data-aim-shadow]')
      await shot('farspot', 2580)
      assert.equal(+(await panel.locator('[data-illum]').getAttribute('data-illum')), 0)
      mark('切至门区视点 · 舰船仍在港外')
      await click('[data-from-shadow="37"]')
      await shot('preview', 2450)
      const gateFrame = await frame()
      assert.equal(await panel.locator('[data-apparent]').textContent(), '25.29°')
      await here(port)
      await click('[data-opt=observerOrbit]')
      await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '37')
      await shot('route', 2080)
      assert.match(await p.locator('.orbit-target').innerText(), /25\.05 AU/)
      mark('折航 25.05 AU · 前往流云墓园门')
      await click('.orbit-target [data-do=setOrbit]')
      await out()
      await wait(() => messages.self.action === 'cross')
      await hold(3170)
      await snapshot('moon-cross')
      await wait(
        () => messages.scene.sector.orbit === 37 && messages.self.action === 'idle',
        null,
        30000,
      )
      await here(gate)
      mark('飞抵第九行星高轨 · 距球心 127,511 km')
      await shot('arrival', 2310)
      await key('h')
      await shot('exterior', 4230)
      await key('h')
      mark('从门区观测 · 视直径 25.29°')
      await target()
      await shot('close', 2320)
      await click('[data-opt=rings]')
      await shot('near', 2110)
      assert.ok(gateFrame.equals(await frame()), 'the gate preview and the actual gate disagree')
      await click('[data-aim-shadow]')
      await shot('nearspot', 3260)
      assert.equal(+(await panel.locator('[data-illum]').getAttribute('data-illum')), 0)
      await key('r')
      await shot('', 1440)
      mark('两处视点 · 凝霜冰库与星门')
      await click('[data-from-shadow="22"]')
      await shot('compare', 2510)
      assert.ok(iceFrame.equals(await frame()), 'the port view and remote observation disagree')
      await click('[data-from-shadow="37"]')
      await shot('', 2260)
      await key('Escape')
      await key('h')
      await here(gate)
      await shot('finish', 2710)
      console.log('PASS real port-to-gate flight and observer coordinates')
    }
    if (dir) await record(p, resolve(dir), tour)
    else await tour(() => {})
  },
  { states: [{ Sector: sector, Orbit: port }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'moonlight.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/moonlight.mp4', '星潮 · 月影之下')
}
