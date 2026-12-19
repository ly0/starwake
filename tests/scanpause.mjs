// Withhold a burst of genuine replies across completion. The original
// server continues running. All bytes are delivered in arrival order.
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { sceneDecoder } from '../web/stream.js'
import assert from 'node:assert/strict'
const field = await chartworld('operation-3')
const orders = [],
  buffer = []
let hold = false,
  armed = true,
  deliver,
  owner
const prepare = (page) =>
  page.routeWebSocket('**/ws', (client) => {
    const server = client.connectToServer()
    const decode = sceneDecoder()
    deliver = () => {
      hold = false
      for (const msg of buffer.splice(0)) client.send(msg)
    }
    server.onMessage((msg) => {
      const packet = decode(
        typeof msg === 'string'
          ? msg
          : msg.buffer.slice(msg.byteOffset, msg.byteOffset + msg.byteLength),
      )
      if (packet?.owner) owner = packet.owner
      else if (packet?.type === 'self') owner = packet
      if (hold) buffer.push(msg)
      else {
        client.send(msg)
        const ticks = owner?.sensors?.tracks?.[0]?.left
        if (armed && ticks > 0 && ticks <= 3) {
          armed = false
          hold = true
        }
      }
    })
    client.onMessage((msg) => {
      if (typeof msg === 'string') {
        const { op, target } = JSON.parse(msg)
        if (['attack', 'lock', 'cycle', 'cease', 'unlock'].includes(op)) orders.push([op, target])
      }
      server.send(msg)
    })
  })
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1560, 916, 0)
    await wait(() => document.querySelector('#incident .op-pins .is-active'))
    const [one, two] = await p.evaluate(() =>
      messages.scene.rift.objective.marks.filter((m) => m.role === 'node').map((m) => m.id),
    )
    const row = (id) => p.locator('#rows .row[data-select="' + id + '"]')
    const dial = (id) => p.locator('#locks [data-contact="' + id + '"]')
    const active = () => wait(() => document.querySelector('#locks [data-acquiring]'))
    const release = async (id) => {
      await row(id).click({ modifiers: ['Control', 'Shift'] })
      await dial(id).waitFor({ state: 'detached' })
    }
    const inspect = () =>
      p.evaluate(() => {
        const n = document.querySelector('#locks [data-contact]')
        const arc = n?.querySelector('.sight-scan')
        return {
          complete: !!n?.hasAttribute('data-locked'),
          caption: n?.querySelector('small')?.textContent,
          layers: n?.querySelectorAll('.sight-layer.available').length,
          value: 1 - parseFloat(getComputedStyle(arc).strokeDashoffset.replace('calc(', '')) / 100,
        }
      })
    await row(one).click()
    await row(one).click({ modifiers: ['Control'] })
    await active()
    await wait(() =>
      /0\.[246] s/.test(document.querySelector('#locks [data-acquiring] small')?.textContent),
    )
    assert(hold)
    await p.waitForTimeout(340)
    const frozen = await inspect()
    assert(frozen.caption.includes('锁定中') && frozen.value > 0 && frozen.value < 1)
    assert.equal(frozen.complete, false)
    assert.equal(frozen.layers, 0)
    await p.waitForTimeout(1000)
    assert.deepEqual(await inspect(), frozen)
    await snapshot('held')
    assert(buffer.length > 0)
    assert.equal(owner.sensors.tracks[0].id, one)
    assert(!owner.sensors.tracks[0].left && !owner.sensors.tracks[0].waiting)
    console.log('held', buffer.length, 'frames', frozen)
    deliver()
    await wait(() => document.querySelector('#locks [data-locked] .sight-layer.available'))
    assert.equal((await inspect()).complete, true)
    await release(one)
    await row(one).click({ modifiers: ['Control'] })
    await active()
    await wait(() => {
      const t = messages.self.sensors.tracks[0]
      return t.left < t.total / 2
    })
    const old = await inspect()
    await release(one)
    await row(two).click({ modifiers: ['Control'] })
    await active()
    const next = await inspect()
    assert(next.value < old.value)
    await release(two)
    await p.waitForTimeout(350)
    assert.equal(await p.locator('#locks [data-contact]').count(), 0)
    assert.equal(
      await p.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => a.effect?.getKeyframes?.().some((k) => '--scan-phase' in k)).length,
      ),
      0,
    )
    assert.deepEqual(orders, [
      ['lock', one],
      ['unlock', one],
      ['lock', one],
      ['unlock', one],
      ['lock', two],
      ['unlock', two],
    ])
    assert.deepEqual(errors, [])
    console.log(
      'PASS delayed acknowledgement, cancellation, reused channel starts empty and no combat commands',
    )
  },
  { ...field, gpu: true, prepare, serverBinary: process.env.SW_SYSTEM_SERVER },
)
