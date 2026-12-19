import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import { range3 } from '../web/spatial.js'
const touch = process.argv.includes('--touch')
const scan = process.argv.includes('--sizes')
const prefix = touch ? 'single-small-' : 'single-pilot-'
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(...(touch ? [390, 844] : [1920, 1080]), 0)
    const tap = (q) => p.locator(q).first()[touch ? 'tap' : 'click']()
    const op = (k) => tap('#sky-menu [data-sky-op=' + k + ']')
    const key = (k) => p.keyboard.press(k)
    async function log(name, hold = 700) {
      if (!touch) await p.mouse.move(12, 8)
      await p.waitForTimeout(hold)
      assert.deepEqual(errors, [])
      await snapshot(prefix + name)
      const { sector, entities, reception } = await p.evaluate(() => messages.scene)
      const id = await p.evaluate(() => messages.self.id)
      const self = entities.find((e) => e.id === id)
      const near = entities.filter((e) => ['gate', 'station'].includes(e.kind))
      assert.equal(near.length, 1)
      const dist = range3(near[0], self)
      console.log(name, sector.id, sector.orbit || 0, near[0].kind, dist, reception?.[id])
      return { self, hub: near[0], dist, protected: reception?.[id] }
    }
    async function menu(way) {
      await tap('#sky-index')
      await tap('#sky-menu [data-sk-tab=gates]')
      await tap('#sky-menu [data-sk-row="' + way + '"]')
    }
    assert.equal((await log('port')).hub.kind, 'station')
    if (touch) {
      await menu(34)
      assert.match(await p.innerText('#sky-menu [data-sk-row="34"]'), /11\.55 AU/)
      await snapshot(prefix + 'route')
      await op('warp')
    } else {
      await key('Shift+h')
      await wait(() => document.querySelector('#flightStrip [data-strip=next]'))
      assert.equal(await p.innerText('#flightStrip [data-label=main]'), '11.55 AU')
      await tap('#flightStrip [data-strip=next]')
    }
    await wait(
      () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
      null,
      27000,
    )
    if (!touch) await key('h')
    const out = await log('gate', 1540)
    assert.equal(out.hub.id, gateKey(0, 16))
    if (touch) {
      await menu(34)
      await snapshot(prefix + 'door')
      await op('depart')
    } else {
      await tap('#rows [data-select="' + out.hub.id + '"]')
      await key('d')
    }
    await wait(
      () => messages.scene.sector.id === 16 && messages.self.action === 'idle',
      null,
      17000,
    )
    const entry = await log('receiver', 1570)
    assert.equal(entry.hub.id, gateKey(16, 0))
    assert.ok(Math.abs(entry.dist - 12) < 0.015)
    if (touch) {
      await menu(gateWay(16, 0))
      await snapshot(prefix + 'watch')
      await op('watch')
    } else await key('Alt+g')
    await tap('[data-gw-angle=berths]')
    await wait(() => document.querySelector('#gateWatch .gb-picked'))
    assert.equal(await p.getAttribute('.gb-picked', 'data-gw-pick'), entry.self.id)
    await tap('[data-gw-ruler]')
    const profile = await log('measure', 2040)
    assert.equal(profile.dist, entry.dist)
    assert.equal(
      await p.innerText('[data-gb=info]').then((t) => Number(t.split('距门 ')[1].split(' ')[0])),
      +entry.dist.toFixed(2),
    )
    const protection = async () => {
      const result = await p.evaluate(() => {
        const hold = document.querySelector('#gateWatch .gw-grace')
        const banner = document.querySelector('#banner')
        const b = hold.getBoundingClientRect()
        if (innerWidth > 1120) {
          const r = banner.getBoundingClientRect()
          const text = document.createRange()
          text.selectNodeContents(banner)
          const words = text.getBoundingClientRect()
          const visible = [0.04, 0.5, 0.96].every((frac) => {
            const node = document.elementFromPoint(
              words.x + words.width * frac,
              words.y + words.height * 0.5,
            )
            return node && banner.contains(node)
          })
          return {
            wide: true,
            heading: banner.innerText,
            visible,
            wall: b.width,
            overflow: r.left < 0 || r.right > innerWidth + 1,
            position: [r.x, r.y, r.width, r.height],
          }
        }
        return {
          heading: hold.textContent,
          wall: banner.offsetWidth,
          visible:
            b.width > 0 &&
            document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5) === hold,
          overflow:
            b.right > innerWidth ||
            hold.parentElement.scrollWidth > hold.parentElement.clientWidth + 1,
        }
      })
      assert.ok(result.visible && !result.wall && !result.overflow, JSON.stringify(result))
      assert.match(result.heading, result.wide ? /离门保护 \d+ 秒/ : /保护 \d+ s/)
    }
    if (touch) await protection()
    await tap('[data-gw-lens]')
    await log('hull', 1980)
    await tap('[data-gw-fit]')
    const fleet = await log('fleet', 1700)
    assert.ok(fleet.protected > 0 && fleet.protected < entry.protected)
    if (touch) await protection()
    if (scan)
      for (const [width, height] of [
        [320, 460],
        [360, 640],
        [390, 844],
        [660, 818],
        [844, 390],
        [1024, 768],
        [1100, 840],
        [1120, 820],
        [1121, 675],
        [1152, 625],
        [1280, 720],
        [1380, 768],
        [1536, 864],
        [1920, 1080],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(250)
        console.log(width, height)
        await protection()
      }
    await tap('#gateWatch [data-act=gateWatch]')
    await p.locator('#banner').waitFor({ state: 'visible' })
    assert.match(await p.innerText('#banner'), /离门保护/)
    console.log(
      'PASS station to isolated gate to own arrival sphere with no other pilots',
      touch ? 'touch' : 'keyboard',
    )
  },
  { states: [{}], touch },
)
