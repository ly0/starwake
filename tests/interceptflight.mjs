import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const seed = await chartworld('ship-system/plotTorpedo')
const id = seed.pilotIds[1],
  actor = seed.pilotIds[0]
const sent = []
async function prepare(p) {
  await p.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype,
      fill = proto.fillText
    window.missileLabels = []
    proto.fillText = function (text, ...args) {
      if (/^(来袭|在途) [0-9.]+ (km|m)$/.test(text)) window.missileLabels.push(text)
      return fill.call(this, text, ...args)
    }
  })
  p.on('websocket', (sock) =>
    sock.on('framesent', (e) => {
      if (typeof e.payload !== 'string') return
      const c = JSON.parse(e.payload)
      if (['lock', 'attack', 'systemCycle', 'approach'].includes(c.op)) sent.push(c)
    }),
  )
}
await game(
  async (pilot, errors) => {
    const peer = await pilot(1540, 880, 1)
    const { p, click, wait, snapshot } = await pilot(1600, 900, 0)
    const report = () =>
      p.evaluate(() => ({
        stat: document.querySelector('.rf-caption').innerText,
        ammo: document.querySelector('.rf-ammo').innerText,
        scope: messages.fireBands?.bands[0],
        locked: messages.fireBands?.locked,
        track: messages.self.sensors?.tracks?.[0],
        running: messages.self.systems?.runs?.[0],
        transit: messages.scene?.signals?.[0],
      }))
    try {
      await peer.click('#rows [data-select="' + actor + '"]')
      await peer.click('#flight-grid')
      await click('#rows [data-select="' + id + '"]')
      await click('#flight-grid')
      await wait(
        (id) => messages.fireBands?.target === id && messages.fireBands.bands?.[0]?.shot?.time > 0,
        id,
      )
      await click('#range-console [data-fire-frame]')
      await p.waitForTimeout(1200)
      const preview = await report()
      assert.equal(sent.length, 0)
      assert(!preview.locked)
      console.log('preview', preview.stat, preview.scope.shot.range, 'metres')
      await click('#commands [data-act=lock]')
      await wait((id) => messages.self.sensors?.tracks?.some((t) => t?.id === id && t.left > 0), id)
      await wait(() => document.querySelector('[data-rf=state]').innerText === '锁定中')
      await snapshot('acquiring')
      await wait(() => messages.fireBands?.locked, null, 45000)
      console.log('lock steps', (await report()).track.total)
      await p.keyboard.press('F1')
      await wait(
        (id) =>
          messages.scene.signals?.some(
            (q) =>
              q.mark === id &&
              q.unit === 7841 &&
              messages.self.systems?.runs?.some((r) => r.launch === q.seq),
          ),
        id,
        5500,
      )
      const launched = await report()
      console.log('launch', launched.transit.seq, launched.transit.start)
      await p.keyboard.press('F1')
      await wait(() => document.querySelector('[data-rf=note]').textContent.includes('在途'), null, 3000)
      await p.waitForTimeout(3160)
      await peer.snapshot('incoming')
      for (const [page, label] of [
        [peer.p, '来袭'],
        [p, '在途'],
      ]) {
        const tags = await page.evaluate(() => missileLabels)
        console.log(label, tags.length, tags[0], tags.at(-1))
        assert(
          tags.length > 2 &&
            tags[0].startsWith(label) &&
            parseFloat(tags.at(-1).slice(3)) < parseFloat(tags[0].slice(3)),
        )
      }
      await snapshot('transit')
      assert.match((await report()).stat, /在途/)
      await wait(() => messages.battle?.rows?.some((r) => r.fire?.unit === 7841), null, 14000)
      const hit = await p.evaluate(() => messages.battle.rows.find((r) => r.fire?.unit === 7841))
      console.log('result', hit)
      assert.equal(hit.peer, id)
      assert.equal(hit.fire.charge, 7892)
      assert.equal(hit.fire.delay, Math.round(preview.scope.shot.time * 1000))
      assert.equal(sent.filter((c) => c.op === 'lock').length, 1)
      assert.deepEqual(
        sent.filter((c) => c.op === 'systemCycle').map((c) => c.pulse),
        [2, 3],
      )
      await peer.wait((actor) => messages.battle?.rows?.some((r) => r.peer === actor && !r.fire), actor)
      await wait(() => !document.querySelector('[data-rf=note]').innerText.includes('在途'))
      assert.equal(hit.frame - launched.transit.start, 43)
      await snapshot('impact')
      assert.deepEqual(errors, [])
      console.log(
        'PASS intercept predicted',
        preview.scope.shot.time,
        's, measured',
        hit.fire.delay,
        'ms',
      )
    } catch (e) {
      console.log('error', await report(), sent, errors.slice(0, 2))
      throw e
    }
  },
  { ...seed, pilotNames: ['高桥', '百川'], prepare, serverBinary: process.env.SW_SYSTEM_SERVER },
)
