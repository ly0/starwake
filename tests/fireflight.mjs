// Play the instrument through real flight controls and the production socket.
// Report only public readings and command names, never session credentials.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const desk = '#range-console',
  frame = desk + ' [data-fire-frame]',
  mode = desk + ' select'
const stages = process.argv.slice(2)
for (const stage of stages.length ? stages : ['battery', 'fish', 'security', 'relay']) {
  const seed = await chartworld('ship-system/' + stage)
  const id = seed.pilotIds[1]
  const sent = []
  async function prepare(p) {
    p.on('websocket', (socket) =>
      socket.on('framesent', ({ payload }) => {
        if (typeof payload === 'string') sent.push(JSON.parse(payload).op)
      }),
    )
    await p.addInitScript(() => {
      window.plotLog = []
    })
    await p.route('**/orbit.js', async (r) => {
      const response = await r.fetch()
      const code = await response.text()
      const tag = '    const nose = place({}, ship.localToWorld'
      assert(code.includes(tag))
      const probe = `
      if (dial?.ease === 1 && dial.sample.fire) {
        const {fire:f, contact, sensor} = dial.sample
        const edge = projectLocal({x:rendered.x+f.radius,y:rendered.y,z:rendered.z || 0})
        window.plotLog.push({gap:contact?.range, center:contact?.centerRange,
          rim:contact?.rim, slot:f.b.slot, shot:f.b.shot, name:f.b.name, kind:f.b.kind,
          target:contact?.target.id, sensor, note:f.note, status:f.state, risk:f.risk,
          charge:f.b.charge, ring:f.radius, outer:f.outer, dial:dial.radius, pitch:dial.pitch,
          view:[edge.x/edge.depth,edge.y/edge.depth]})
      }
      `
      await r.fulfill({ response, body: code.replace(tag, probe + tag) })
    })
  }
  await game(
    async (pilot, errors, companion) => {
      const peer = await companion(1)
      const { p, click, wait, snapshot } = await pilot(1620, 1000, 0)
      p.setDefaultTimeout(8000)
      p.on('console', (entry) => {
        if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(entry.text()))
          errors.push(entry.text())
      })
      const key = (code) => p.keyboard.press(code)
      const read = () => p.evaluate(() => plotLog.at(-1))
      const note = (n) => snapshot(stage + '-' + n)
      const pick = '#rows [data-select="' + id + '"]'
      const idle = async () => {
        const { action, speed, sensors, systems } = await p.evaluate(() => messages.self)
        assert.equal(action, 'idle')
        assert.equal(speed, 0)
        assert(!(sensors?.tracks || []).length && !(systems?.runs || []).length)
        assert.equal(peer.fireBands, undefined, 'a second pilot received private readings')
      }
      const close = async () => {
        await key('Control+d')
        await wait(() => document.querySelector('#range-console').hidden)
        const n = sent.filter((x) => x === 'fireBands').length
        await p.waitForTimeout(720)
        assert.equal(sent.filter((x) => x === 'fireBands').length, n)
      }
      try {
        await click(pick)
        assert(!sent.includes('fireBands'))
        await key('Control+d')
        await wait((id) => plotLog.at(-1)?.target === id && messages.fireBands?.target === id, id)
        await p.waitForTimeout(350)
        const data = await p.evaluate(() => messages.fireBands)
        const first = await read()
        console.log(
          stage,
          first,
          data.bands.map((b) => [b.slot, b.name, b.charge, b.optimal, b.falloff]),
        )
        const one = data.bands.find((b) => b.slot === first.slot)
        assert.ok(Math.abs(first.gap - data.gap / 1000) < 0.002)
        assert.ok(Math.abs(first.center - first.rim - first.gap) < 0.002)
        assert.ok(Math.abs(first.sensor - first.rim - data.sensor / 1000) < 0.0001)
        assert.ok(Math.abs(first.ring - first.rim - one.optimal / 1000) < 0.0001)
        if (one.falloff) assert(Math.abs(first.outer - first.ring - one.falloff / 1000) < 0.0001)
        assert.equal(first.status, '未锁定')
        if (stage === 'security') assert.equal(first.risk, '嫌疑')
        if (stage === 'fish') assert.match(first.note, /预计追及/)
        await idle()
        await note('target')
        await click(frame)
        await wait(() => {
          const f = plotLog.at(-1)
          return f.dial > (f.outer || f.ring)
        })
        await p.waitForTimeout(820)
        await note('range')
        await idle()
        if (stage === 'battery') {
          assert.equal(first.charge, 7876)
          assert.match(first.note, /命中/)
          await p.locator('#modules [data-flight="1"]').hover()
          await wait(() => plotLog.at(-1)?.charge === 7881)
          const other = await read()
          assert.notEqual(other.ring, first.ring)
          await p.waitForTimeout(270)
          await note('other')
          await p.mouse.move(603, 482)
          await wait(() => plotLog.at(-1)?.charge === 7876)
          await p.selectOption(mode, '1')
          await wait(() => plotLog.at(-1)?.charge === 7881)
          await click(frame)
          await p.waitForTimeout(790)
          await note('pinned')
          await p.locator('#modules [data-flight="0"]').hover()
          await wait(() => plotLog.at(-1)?.charge === 7876)
          await p.mouse.move(586, 522)
          await wait(() => plotLog.at(-1)?.charge === 7881)
          await p.selectOption(mode, 'off')
          await wait(() => document.querySelector('#range-console').dataset.fire === 'off')
          await p.selectOption(mode, 'auto')
          await wait(() => plotLog.at(-1)?.charge === 7876)
          await click(frame)
          await p.waitForTimeout(770)
          await p.mouse.move(580, 480)
          await p.mouse.down()
          await p.mouse.move(510, 174, { steps: 16 })
          await p.mouse.up()
          await wait(() => plotLog.at(-1)?.pitch < -0.62)
          await note('below')
          await idle()
          for (const op of [
            'fire',
            'module',
            'attack',
            'move',
            'lock',
            'approach',
            'trigger',
            'activate',
            'primeGun',
            'shipSystem',
          ])
            assert(!sent.includes(op), op)
          await key('l')
          await wait(() => plotLog.at(-1)?.status === '锁定中')
          await wait(() => plotLog.at(-1)?.status === '已锁定', null, 45000)
          assert.equal(peer.fireBands, undefined)
          await note('locked')
        }
        await close()
        assert(sent.includes('fireBands'))
        assert.deepEqual(errors, [])
        console.log('PASS', stage, new Set(sent))
      } finally {
        peer.close()
      }
    },
    { ...seed, prepare, serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
