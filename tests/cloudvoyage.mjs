// Check the same cloud in continuous flight. The pilot only uses ordinary
// controls and stops on each side; the sky comparison never navigates.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateKey, stars } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { transit } from '../web/cloudpass.js'
import { angle } from '../web/parallax.js'
const folder = process.env.SW_CLOUD_FILM
const outbound = transit(0, 0, undefined, 16, 0)
const bridge = transit(16, outbound.back, undefined, 1421, 15)
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, label) => {
      await p.mouse.move(4, 6)
      await p.waitForTimeout(folder ? ms : Math.min(380, ms))
      if (!folder && label) await snapshot('drift-' + label)
    }
    const confirm = async (id, way) => {
      await wait(
        ([id, way]) =>
          messages.scene.sector.id === id &&
          (messages.scene.sector.orbit || 0) === way &&
          messages.self.action === 'idle' &&
          !document.getElementById('world').dataset.flyby,
        [id, way],
        36500,
      )
      const local = await p.evaluate(() => {
        const e = messages.scene.entities
        return [
          e.filter((q) => q.kind === 'gate').length,
          e.filter((q) => q.kind === 'station').length,
        ]
      })
      console.log('stop', id, way, local)
      assert.equal(local[0], way === 0 ? 0 : 1)
      if (way !== 0) assert.equal(local[1], 0)
    }
    async function finder(passage, step, mark) {
      const { id, target, here, near, far, index } = passage
      const aim = step === 'far' ? id : target
      const observed = step === 'near' ? near : step === 'far' ? far : here
      await key(',')
      await click('.finder-group [data-star="' + aim + '"]')
      await click('[data-find=clouds]')
      if (index !== stars[observed.field.id].region)
        await click('.finder-group [data-cloud="' + index + '"]')
      await wait((i) => document.querySelector('#finder')?.dataset.cloud === String(i), index)
      const label = await p.locator('[data-find-range]').innerText()
      const expected = observed.q.distance.toFixed(6) + ' ly'
      console.log('measured', step, label, expected, observed.q.source.name)
      assert.equal(label, expected)
      mark(observed.q.source.name + '　·　' + stars[observed.field.id].name + '观测　' + label)
      await rest(3370, id + '-' + step + '-fix')
    }
    async function crossGate(path, mark) {
      const { id, way, at, target, back, span } = path
      const route = leg(id, way, at)
      mark(stars[id].name + '　·　到本地门　' + route.au.toFixed(2) + ' AU')
      const hop = '#rows [data-hop="' + gateKey(id, target) + '"]'
      await click(hop)
      assert((await p.locator(hop).innerText()).includes(route.au.toFixed(2)))
      await rest(1500, id + '-leg')
      await click('#commands [data-flyto=warp]')
      await wait(() => messages.self.action === 'spool')
      await wait(() => messages.self.action === 'cross')
      await key('h')
      await wait(() => messages.self.phase > 0.26)
      await rest(110, id + '-dive')
      await confirm(id, at)
      await rest(1980, id + '-door')
      await key('h')
      await finder(path, 'near', mark)
      if (id === 16) {
        await click('[data-find=proof]')
        await wait(() => document.querySelector('#cloudCompare')?.dataset.side === 'far')
        assert.equal(await p.locator('[data-cf-gap]').innerText(), angle(span.gap))
        mark('黑曜柱　·　跨星域视差 ' + angle(span.gap))
        await rest(4350, 'bridge')
        await key('Escape')
      }
      await click('[data-find=close]')
      await rest(1130)
      await click('#rows [data-select="' + gateKey(id, target) + '"]')
      if (id === 0) {
        await key('Alt+g')
        await rest(1550, 'relay')
        await click('[data-gw-look]')
        await wait(() => document.querySelector('#observatory')?.dataset.farView === 'pair')
        mark('接收门　·　信风 IX 高轨')
        await rest(2430, 'far')
        await click('[data-far-mode=host]')
        await rest(2090, 'ice')
        await click('[data-far-mode=local]')
        await rest(2160, 'harbour')
        await key('Escape')
        if (await p.locator('[data-gw-look]').isVisible()) await key('Alt+g')
        await click('#rows [data-select="' + gateKey(id, target) + '"]')
      }
      mark('穿越星门　·　' + span.ly.toFixed(6) + ' 光年')
      await key('d')
      await wait(() => messages.self.action === 'jump')
      await confirm(target, back)
      await rest(2180, id + '-arrival')
      await finder(path, 'far', mark)
      await click('[data-find=close]')
      await rest(1460)
    }
    const trip = async (mark) => {
      mark('曙光 III　·　岚港')
      await confirm(0, 0)
      await rest(1610, 'port')
      await finder(outbound, 'here', mark)
      await click('[data-find=proof]')
      await wait(() => document.querySelector('#cloudCompare[open]')?.dataset.painted)
      assert.equal(await p.locator('[data-cf-gap]').innerText(), '1.29″')
      await rest(3230, 'inside')
      mark('燧海　·　两端相差 3.20°')
      await click('[data-cf=far]')
      assert.equal(await p.locator('[data-cf-gap]').innerText(), '3.20°')
      await rest(3180, 'outside')
      await key('Escape')
      await click('[data-find=close]')
      await rest(870)
      await crossGate(outbound, mark)
      await crossGate(bridge, mark)
      await key('h')
      await rest(1610, 'end')
      assert.deepEqual(errors, [])
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(1600)
    if (folder) await record(p, resolve(folder), trip)
    else await trip(() => {})
    console.log(
      'PASS station without gate, two actual transfers, four gate grids, confirmed both tracers against all five bearings',
    )
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const temp = resolve(folder, 'wide.mp4')
  encode(folder, temp, true)
  chapters(folder, temp, 'docs/intertide.mp4', '星潮 · 从燧海到黑曜柱')
}
