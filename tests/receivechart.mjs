import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay, stars, gateDest } from '../web/galaxy.js'
import { fieldAt, angle } from '../web/parallax.js'
import { primary } from '../web/neighbours.js'
import { remoteField } from '../web/remotelens.js'
const flat = !!process.env.SW_FLAT
const states = [
  [0, 16],
  [0, 1],
  [16, 0],
  [3661, 3693],
  [389, 421],
].map(([Sector, id]) => ({ Sector, Orbit: gateWay(Sector, id), X: -3.12, Y: 4.16 }))
states.push({ Sector: 0, Orbit: 0 })
await game(
  async (pilot) => {
    for (const [i, { Sector: id, Orbit: way }] of states.entries()) {
      const { p, wait, snapshot, click } = await pilot(1744, 1012, i)
      const scope = p.locator('#observatory')
      p.on('pageerror', (e) => console.log(e.stack))
      const key = (k) => p.keyboard.press(k)
      const remote = i === 5 ? 16 : gateDest(stars[id], way),
        field = fieldAt(id, way)
      const c = remoteField(field, primary(field, remote))
      const image = async (name, w, h) => {
        if (w) await p.setViewportSize({ width: w, height: h })
        await p.mouse.move(1, 3)
        await p.waitForTimeout(420)
        const data = await p.evaluate(() => {
          const test = document.querySelector('#observatory')
          const nodes = test.querySelectorAll(
            '.ob-far-tools,.ob-far-row,.ob-far-select,.ob-far-harbours,.ob-head,.ob-tools,.ob-far-actions',
          )
          const clip = [...nodes]
            .filter((n) => n.scrollWidth > n.clientWidth + 2 && n.clientWidth)
            .map((n) => [n.className, n.scrollWidth, n.clientWidth])
          return {
            clip,
            id: messages.scene.sector.id,
            way: messages.scene.sector.orbit ?? 0,
            action: messages.self.action,
            gap: test.querySelector('[data-far-read=gap]')?.textContent,
          }
        })
        console.log(i, name, data)
        await snapshot('receiver-chart-' + (flat ? 'plain-' : '') + i + '-' + name)
        assert.deepEqual(data.clip, [])
        assert.deepEqual([data.id, data.way, data.action], [id, way, 'idle'])
        return data
      }
      const ready = (mode) =>
        wait((m) => document.querySelector('#observatory[open]')?.dataset.farView === m, mode)
      const select = async (mode) => {
        await click('[data-far-mode="' + mode + '"]')
        await ready(mode)
      }
      const companions = (n) =>
        wait((n) => document.querySelector('.ob-hud').dataset.companions === String(n), n)
      const section = async (covered) => {
        const s = p.locator('.ob-section')
        assert.equal(await s.getAttribute('data-far-occlusion'), String(covered))
        const read = async (r) =>
          Number.parseFloat(
            (await s.locator('[data-far-read=' + r + ']').innerText()).replaceAll(',', ''),
          )
        assert((await read('miss')) < (await read('host-radius')))
        assert(!(await s.innerHTML()).includes('NaN'))
      }
      if (i === 5) {
        if (flat) {
          await key('/')
          await click('.ob-index [data-family=gate]')
          await click('.ob-specimens [data-object=w34]')
          await click('.ob-to-far')
          await ready('pair')
          await key('g')
          await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'w34')
          await click('.ob-link button')
        } else {
          await key(',')
          await click('.finder-group [data-star="16"]')
          await click('[data-find=glass]')
        }
        await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'r16')
        assert.equal(await p.locator('[data-solar=door]').innerText(), '11.55 AU')
        await key('g')
      } else {
        await key('Alt+g')
        await wait(() => document.querySelector('[data-gw-look]')?.clientWidth > 0)
        await p.waitForTimeout(250)
        await snapshot('receiver-watch-' + (flat ? 'plain-' : '') + i)
        await click('[data-gw-look]')
      }
      await ready('pair')
      assert.equal(await scope.getAttribute('data-object'), 'r' + remote)
      const init = await image('pair')
      assert.equal(init.gap, angle(c.gate.gap))
      if (i === 0) {
        await companions(2)
        await key('h')
        await companions(0)
        await key('h')
        await companions(2)
      }
      if (i === 5) {
        assert.equal(await scope.getAttribute('data-way'), '0')
        assert.equal(
          await p.locator('[data-far-read=distance]').innerText(),
          c.ly.toFixed(6) + ' ly',
        )
        await p.selectOption('.ob-origin select', '34')
        await ready('pair')
        assert.equal(await p.locator('[data-far-read=distance]').innerText(), '0.894041 ly')
        await p.selectOption('.ob-origin select', '0')
        await ready('pair')
        assert.equal(
          await p.locator('[data-far-read=distance]').innerText(),
          c.ly.toFixed(6) + ' ly',
        )
      }
      if (i === 4) {
        await select('host')
        await image('covered')
        await section(true)
        assert.notEqual(c.gate.parent, c.gate.shadow.disc.key)
        assert.equal(c.gate.shadow.disc.type, 'moon')
        assert((await p.locator('.ob-section').innerText()).includes('卫星背面'))
        assert((await p.locator('.ob-far-id').innerText()).includes('遮挡'))
      }
      await select('region')
      await image('region')
      await select('local')
      await image('local')
      assert.equal(await scope.getAttribute('data-far-target'), c.ports[0].key)
      if (i === 0) {
        await key('p')
        await image('pilot')
        assert.equal(await scope.getAttribute('data-observer'), 'ship')
        await key('p')
        await select('pair')
        await select('host')
        await image('host')
        await section(false)
        await select('disc')
        await image('disc')
        await key('g')
        await wait(() => !document.querySelector('#observatory').dataset.farView)
        await image('return')
        await click('.ob-to-far')
        await ready('pair')
        for (const [w, h] of [
          [1280, 720],
          [980, 655],
          [390, 844],
          [320, 568],
          [844, 390],
        ]) {
          await image('w' + w, w, h)
        }
        await p.setViewportSize({ width: 1540, height: 988 })
        await click('[data-far-pick="w0"]')
        await ready('local')
        await image('centre')
      }
      await click('[data-opt="receive"]')
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('AU'))
      await image('map')
      const target = i === 0 ? 0 : c.ports[0].way
      const length = c.ports.find((q) => q.way === target).fromGate / 149597870.7
      assert((await p.locator('.orbit-ruler').innerText()).includes(length.toFixed(2) + ' AU'))
      await p.close()
    }
    console.log(
      'PASS receiving-side ephemeris, switch to ship, desktop and mobile direct gate-to-station navigation',
      flat,
    )
  },
  { states, gpu: !flat },
)
