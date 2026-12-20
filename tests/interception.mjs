import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { gateKey, gateWay, stars } from '../web/galaxy.js'
import { diverted } from '../web/interdiction.js'

const from = 1090,
  to = stars[from].links[0],
  way = gateWay(from, to)
const readout = '#field-contact'
const show = '[data-act=fieldSource]'
const leave = '[data-act=leaveField]'
assert.equal(diverted({ shift: 45100 }), '越点牵引 45.10 km')
assert.equal(diverted({ shift: -45100 }), '提前截停 45.10 km')
assert.equal(diverted({ shift: 0 }), '场界与落点重合')
await game(
  async (pilot, errors) => {
    let page
    async function start(i, w = 1600, h = 1000) {
      const c = await charter(pilot, i, w, h)
      page = c
      c.p.on('console', (ev) => {
        if (ev.type() === 'error' && /shader|WebGL|THREE/i.test(ev.text()))
          errors.push(ev.text().slice(-480))
      })
      await c.wait(() => messages.scene && messages.self && !messages.self.docked)
      return c
    }
    async function check(c, mode) {
      await c.wait((m) => {
        const n = document.querySelector('#field-contact')
        return (
          !n.hidden && n.dataset.mode === m && messages.self.interdiction.source === n.dataset.source
        )
      }, mode)
      assert(await c.p.locator(readout).isVisible())
      assert.equal(await c.p.locator(leave).isVisible(), mode === 'held')
      const r = await c.read(() => {
        const n = document.querySelector('#field-contact')
        const f = messages.scene.fields.find((v) => v.kind === 'interdiction')
        return {
          v: messages.self.interdiction,
          f,
          text: n.innerText,
          wide: n.scrollWidth - n.clientWidth,
        }
      })
      console.log('Field', mode, r)
      assert.equal(r.f.radius, 7500)
      assert.equal(r.v.source, r.f.ship)
      assert(r.wide < 2)
    }
    async function frame(c, name, ms = 900) {
      await c.p.mouse.move(1, 10)
      await c.p.waitForTimeout(ms)
      await c.snapshot(name)
    }
    try {
      const a = await start(0)
      await check(a, 'near')
      await a.click(show)
      await a.wait(
        () =>
          document.querySelector('#field-contact [aria-pressed=true]') &&
          document.querySelector('#subject').innerText.includes('寒潮'),
      )
      await a.click('#sight-follow')
      await frame(a, 'sentinel', 2320)
      await a.shortcut('stead', 'o')
      await a.hit('postTab', '部署')
      await a.input('baseFind', '5049')
      await a.pick('base:select', 5049)
      await a.wait(() => document.querySelector('#content').innerText.includes('同时影响友舰和敌舰'))
      assert.match(await a.p.locator('#content').innerText(), /牵滞场半径\s*7.5 km/)
      await frame(a, 'permit', 450)
      await a.close()
      const c = await start(2, 1280, 800)
      await check(c, 'immune')
      await c.click(show)
      await c.click('#sight-follow')
      await frame(c, 'shuttle', 1680)
      const b = await start(1)
      await b.click('#rows [data-hop="' + gateKey(from, to) + '"]')
      await b.click('#commands [data-flyto=depart]')
      await b.wait(() => messages.self.action === 'cross', null, 47000)
      const contact = await b.read(() => messages.self.inbound?.intercept)
      console.log('Intercept', contact)
      assert(contact && contact.shift < -82000 && contact.shift > -89000)
      assert.equal(contact.item, 5049)
      assert.equal(contact.radius, 7500)
      assert.equal(await b.p.locator('[data-act=queueGate]').count(), 0)
      assert.equal(await b.p.locator('.net-warning').count(), 1)
      await frame(b, 'flight', 3075)
      await b.wait(
        (way) => messages.scene.sector.orbit === way && messages.self.action === 'idle',
        way,
        110000,
      )
      await check(b, 'held')
      assert.equal(await b.read(() => messages.scene.sector.id), from)
      assert(!(await b.read(() => messages.self.gateMode)))
      await b.click(show)
      await b.click('#sight-follow')
      await frame(b, 'edge', 1630)
      await b.click(leave)
      await b.wait(() => messages.self.action === 'move')
      await frame(b, 'clearing', 560)
      await b.wait(
        () => messages.self.action === 'idle' && !messages.self.interdiction.depth,
        null,
        65000,
      )
      await check(b, 'near')
      const margin = await b.read(() => messages.self.interdiction.margin)
      assert(Math.abs(margin - 250) < 10)
      await frame(b, 'clear')
      assert.deepEqual(errors, [])
      console.log('PASS Three pilots. No gate handoff. Exit margin', margin)
    } catch (e) {
      await page?.snapshot('fail')
      console.log(
        await page?.read(() => ({
          v: messages.self.interdiction,
          notice: messages.notice,
          action: messages.self.action,
          orbit: messages.scene.sector.orbit,
          f: messages.scene.fields,
          selection: document.querySelector('.selection')?.innerText,
          body: document.querySelector('#banner')?.innerText,
        })),
        errors,
      )
      throw e
    }
  },
  await chartworld('interception'),
)
