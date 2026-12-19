import { gateKey, gateWay } from '../web/galaxy.js'
import { leg, separation } from '../web/astrometry.js'
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const remote = process.argv.includes('--remote')
const name = remote ? 'remote' : small ? 'phone' : flat ? 'flat' : 'trip'
const end = process.argv.includes('--long') ? 35 : 34
await game(
  async (pilot, errors) => {
    const { p, click, snapshot, wait, close } = await pilot(
      small ? 390 : 1760,
      small ? 844 : 990,
      0,
    )
    const key = (k) => p.keyboard.press(k)
    const still = async (q) => {
      await p.mouse.move(20, 560)
      await p.waitForTimeout(470)
      await snapshot('deep-' + name + '-' + q)
    }
    const checks = async (q) => {
      const r = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
        messages.brief.career.markers?.length,
        document.querySelector('#banner').innerText.slice(0, 68),
      ])
      console.log(q, r, errors[0]?.slice(0, 310) || '')
      if (errors.length) throw new Error(errors[0])
    }
    const arrive = (way) =>
      wait((i) => messages.self.action === 'idle' && messages.scene.sector.orbit === i, way, 30000)
    const open = async () => {
      await key('Shift+b')
      await wait(() => document.querySelector('.pin-lens canvas[data-renderer]'))
      await p.waitForTimeout(330)
    }
    const expand = async () => {
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    }
    const marks = () => p.evaluate(() => messages.brief.career.markers || [])
    try {
      await expand()
      await click('#tabs [data-filter=system]')
      await click('[data-directory="0"]')
      await click('#rows [data-address="' + (end === 34 ? 16 : 224) + '"]')
      await click('#commands [data-flyto=warp]')
      await wait(() => messages.self.action === 'spool')
      await click('#tabs [data-filter=all]')
      await wait(() => messages.self.action === 'cross')
      await wait(() => messages.self.phase >= 0.375)
      if (small) await key('Shift+b')
      else await click('#passage [data-act=recordPass]:enabled')
      await wait(() => messages.brief.career.markers?.length === 1, null, 4000)
      const [mark] = await marks()
      console.log('mark', mark)
      assert.equal(mark.id, 0)
      assert.ok(mark.orbit >= 2 ** 39 && Number.isSafeInteger(mark.orbit * 4096 + mark.id))
      await still('saved')
      await arrive(end)
      await checks('turn')
      if (remote) {
        await click('#rows [data-select="' + gateKey(0, 16) + '"]')
        await key('d')
        await wait(() => messages.self.action === 'jump', null, 32000)
        await wait(
          () => messages.scene.sector.id === 16 && messages.scene.reception?.[messages.self.id] > 0,
        )
        assert.equal(await p.evaluate(() => messages.scene.sector.orbit), gateWay(16, 0))
        await checks('receiver')
      }
      await open()
      await still('pin')
      await checks('logbook')
      const image = p.locator('.pin-lens canvas')
      assert.equal(await image.getAttribute('data-renderer'), 'chord')
      await click('[data-pin-mode=section]')
      await wait(() => document.querySelector('.pin-lens canvas')?.dataset.mode === 'section')
      await still('slice')
      await click('[data-pin-mode=leg]')
      await wait(() => document.querySelector('.pin-lens canvas')?.dataset.mode === 'leg')
      assert.match(await p.locator('.pin-detail').innerText(), /深空/)
      await click('[data-do=moveMark]')
      if (remote) {
        await wait(
          () => document.querySelector('.landing-select select')?.value === 'p0',
          null,
          4200,
        )
        assert.equal(await p.locator('.route-hop').count(), 1)
        assert.equal(await p.locator('.route-summary .btn').innerText(), '导航至航标')
        const landing = await p.locator('.terminal-leg').innerText()
        console.log('deep arrival', landing)
        assert.ok(landing.includes(separation(leg(0, 34, mark.orbit).au)))
        await still('plan')
        await click('.route-summary .btn')
        await wait(() => messages.self.action === 'jump', null, 33000)
        await wait(() => messages.scene.sector.id === 0, null, 16500)
        await checks('jump')
      }
      await wait(() => messages.self.action === 'cross')
      await wait(() => messages.self.phase >= 0.23)
      await still('back')
      await checks('back')
      await arrive(mark.orbit)
      await wait(() => messages.self.action === 'idle' && !messages.self.speed && !document.querySelector('#banner')?.innerText.includes('距航标'),null,18000)
      await checks('inside')
      assert.equal(await p.locator('#locals').innerText(), '1')
      await still('inside')
      if (!small && !remote) {
        await key('Alt+j')
        await wait(() => document.querySelector('dialog.courser')?.dataset.sky, null, 4800)
        await click('.courser [data-ahead=end]')
        await click('.courser [data-ahead=closeby]')
        await still('replay')
        await checks('replay')
        await click('.courser [data-ahead=close]')
      }
      const rows = await p.evaluate(() =>
        messages.scene.entities.map((e) => [e.kind, e.x, e.y, e.z || 0]),
      )
      console.log(rows)
      assert.equal(rows.length, 1)
      for (const [idx, axis] of ['x', 'y', 'z'].entries())
        assert.ok(Math.abs(rows[0][idx + 1] - (mark[axis] || 0)) < 0.0051)
      await open()
      await still('match')
      assert.match(await p.locator('.pin-detail').innerText(), /已在航标处/)
      await close()
      await p.reload()
      await wait((w) => messages.scene?.sector?.orbit === w && messages.brief, mark.orbit)
      await checks('restore')
      if (!small) {
        await key('Alt+m')
        await wait(() => document.querySelector('.tl-focus[data-mode=flown] .tl-plate canvas'))
        await still('log')
        const readout = await p.locator('.tl-focus').innerText()
        assert.match(readout, /深空/)
        await click('[data-do=tInspect]')
        await wait(() => document.querySelector('.orbit-target .measured'))
        await p.waitForTimeout(650)
        await still('scale')
        await checks('measure')
        await close()
      }
      assert.deepEqual(await marks(), [mark])
      await expand()
      await key('5')
      await wait(() => messages.self.action === 'cross')
      const bookedTicks = await p.evaluate(() => messages.self.inbound.ticks)
      await wait(
        () =>
          messages.self.docked && messages.scene.sector.id === 0 && !messages.scene.sector.orbit,
        null,
        bookedTicks*200 + 25000,
      )
      await checks('port')
      console.log('PASS record in flight, return to empty space, reconnect and return to port')
    } catch (e) {
      console.log(errors.slice(0, 3).map((x) => x.slice(0, 490)))
      await checks('fail').catch(() => {})
      await snapshot('deep-' + name + '-fail')
      throw e
    }
  },
  { states: [{ Sector: 0 }], gpu: !flat },
)
