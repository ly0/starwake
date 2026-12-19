// Hovers on two pilots with actual launchers, two ammunition types,
// a neutral contact and a remote link. Never replace the weapons solver.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

for (const stage of ['battery', 'fish', 'security', 'relay', 'spectrum', 'optic', 'tide']) {
  const seed = await chartworld(stage === 'spectrum' ? stage : 'ship-system/' + stage)
  await game(
    async (pilot, errors, companion) => {
      const peer = await companion(1)
      const { p, wait, snapshot, click } = await pilot(1640, 942, 0)
      const meter = p.locator('#rack-meter')
      const hover = async (slot) => {
        await p.locator('#modules .fc-cell[data-flight="' + slot + '"]').hover({ timeout: 4500 })
        await wait(
          ([slot, id]) => {
            const card = document.querySelector('#rack-meter:not([hidden])')
            return (
              card?.dataset.slot === String(slot) &&
              card.querySelector('[data-subject]')?.dataset.subject === id &&
              messages.fireBands?.target === id &&
              messages.fireBands?.bands.some((b) => b.slot === slot) &&
              card.querySelector('.rm-note')
            )
          },
          [slot, peer.self.id],
          7000,
        )
        await p.waitForTimeout(230)
        const b = await p.evaluate((slot) => messages.fireBands.bands.find((b) => b.slot === slot), slot)
        console.log(stage, slot, b.kind, b.optimal, (await meter.innerText()).replaceAll('\n', ' / '))
        const label = await meter.innerText()
        const fmt = (x) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(x)
        assert.equal(await meter.locator('dl div').count(), 3)
        assert.equal(await meter.locator('.rm-cycle dd').innerText(), fmt(b.cycle / 5) + ' s')
        assert.equal(await meter.locator('.rm-draw dd').innerText(), fmt(b.cost || 0) + ' GJ')
        assert(b.cycle > 0)
        if (b.charge) {
          assert(label.includes(b.load))
          if (stage === 'optic') assert(label.includes('晶体磨损') && !label.includes('可发射'))
          else assert(label.includes(b.units + ' / ' + b.magazine))
          if (b.reloadTime) assert(label.includes('装填 ' + fmt(b.reloadTime / 5) + ' s'))
        }
        if (b.cell) {
          assert.equal(await meter.locator('.rm-cap dd').innerText(), fmt(b.cell) + ' GJ')
          assert(b.cell > 100)
        }
        if (stage === 'spectrum') assert(b.kind === 'wave' && label.includes('效果') && b.cost > 0)
        if (stage === 'battery') assert.match(await meter.innerText(), /预计命中/)
        if (stage === 'fish') assert.match(await meter.innerText(), /预计追及/)
        if (stage === 'security') assert.match(await meter.innerText(), /嫌疑/)
        await snapshot('rack-' + stage + '-' + slot)
        return b
      }
      try {
        await click('#rows [data-select="' + peer.self.id + '"]')
        await p.evaluate(() => {
          window.wire = []
          const send = WebSocket.prototype.send
          WebSocket.prototype.send = function (data) {
            const { op } = JSON.parse(data)
            if (!['ping', 'brief', 'operations'].includes(op)) wire.push(op)
            return send.call(this, data)
          }
        })
        const a = await hover(stage === 'spectrum' ? 8 : 0)
        if (stage === 'battery') {
          const b = await hover(1)
          assert.notEqual(a.charge, b.charge)
          assert.notEqual(a.optimal, b.optimal)
        }
        assert.equal(peer.fireBands, undefined)
        await p.mouse.move(15, 95)
        await meter.waitFor({ state: 'hidden', timeout: 1900 })
        const sent = await p.evaluate(() => wire)
        assert(sent.length > 0 && sent.every((op) => op === 'fireBands'), sent)
        await p.waitForTimeout(770)
        assert.deepEqual(await p.evaluate(() => wire), sent)
        assert(
          await p.evaluate(
            () =>
              !messages.self.speed &&
              !messages.self.sensors?.tracks?.length &&
              !messages.self.systems?.runs?.length,
          ),
        )
        assert.deepEqual(errors, [])
      } catch (e) {
        await snapshot('error-' + stage)
        console.log(
          await p.locator('#rack-meter').textContent(),
          await p.locator('#modules').innerText(),
        )
        throw e
      } finally {
        peer.close()
      }
    },
    { ...seed, pilotNames: ['北梭', '远礁'], gpu: true, serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
