import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { holdKey, identityPattern } from '../web/watchplan.js'

const pilotIds = [70, 71, 72, 73].map((n) => 'u' + n.toString(16).padStart(16, '0'))
const plan = {
  ...identityPattern,
  name: '出入港',
  types: ['player'],
  fields: ['speed', 'model', 'length'],
  sort: 'distance',
  ascending: true,
}
await game(
  async (pilot, errors, companion) => {
    const { p, wait } = await pilot(1440, 901, 0)
    const first = await companion(1)
    const middle = await companion(2)
    const last = await companion(3)
    const order = (ids) =>
      wait(
        (ids) => {
          const seen = [...document.querySelectorAll('#rows [data-select]')].map((n) => n.dataset.select)
          return ids.length === seen.length && ids.every((id, i) => id === seen[i])
        },
        ids,
        24000,
      )
    await order(pilotIds.slice(1))
    await p.evaluate(([second, third]) => {
      const rows = document.querySelector('#rows')
      const row = (id) => rows.querySelector('[data-select="' + id + '"]')
      const moving = row(second)
      const target = row(third)
      target.focus({ preventScroll: true })
      const gone = []
      const changes = new MutationObserver((events) => {
        for (const { removedNodes } of events) for (const node of removedNodes) gone.push(node.dataset.select)
      })
      changes.observe(rows, { childList: true })
      const speed = moving.querySelector('[data-reading=speed]').firstChild
      const range = moving.querySelector('.range').firstChild
      window.sampleRows = { moving, target, changes, gone, range, speed, before: range.data }
    }, pilotIds.slice(2))
    first.close()
    await order(pilotIds.slice(2))
    const held = await p.evaluate(() => {
      const { target, gone, changes } = sampleRows
      changes.disconnect()
      return [document.activeElement === target, gone]
    })
    assert.deepEqual(held, [true, [pilotIds[1]]])
    middle.send('move', { x: 18, y: 0 })
    await wait(
      () => sampleRows.before !== sampleRows.range.data && Number.parseFloat(sampleRows.speed.data) > 0,
    )
    await order([pilotIds[3], pilotIds[2]])
    const sorted = await p.evaluate(() => {
      const { target, moving, range, speed } = sampleRows
      return [
        document.activeElement === target,
        target.isConnected && moving.isConnected,
        moving.querySelector('.range').firstChild === range,
        moving.querySelector('[data-reading=speed]').firstChild === speed,
      ]
    })
    assert.deepEqual(sorted, [true, true, true, true])
    last.close()
    await order([pilotIds[2]])
    assert.equal(await p.evaluate(() => sampleRows.target.isConnected), false)
    middle.close()
    assert.deepEqual(errors, [])
    console.log(
      'PASS four pilots, departure removes only the lost row, live speed and distance, keyboard focus follows the reordered ship',
    )
  },
  {
    states: [{}, { X: 1, Y: 0 }, { X: 4, Y: 0 }, { X: 6, Y: 0 }],
    pilotIds,
    async prepare(p) {
      await p.addInitScript(
        ([key, plan]) => localStorage.setItem(key, JSON.stringify({ plans: [plan], active: 0 })),
        [holdKey, plan],
      )
    },
  },
)
