import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const sent = []
const prepare = async (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      try {
        const { op, origin, item, value } = JSON.parse(payload)
        if (
          ['jump', 'dock', 'undock', 'transferOrbit', 'arrivalOrbit', 'move', 'bookmark'].includes(
            op,
          )
        )
          sent.push([op, origin, item, value])
      } catch {}
    }),
  )
const legacy = process.argv.includes('--legacy')
await game(
  async (pilot) => {
    const { p, wait, click, open, tab, snapshot, close } = await pilot(1680, 980, 0)
    const arrive = async (gate) =>
      wait(
        (t) =>
          messages.self.action === 'idle' &&
          messages.scene.sector.id === 0 &&
          (messages.scene.sector.orbit || 0) === t,
        gate,
        32000,
      )
    const shot = async (label) => {
      await p.mouse.move(6, 5)
      await p.waitForTimeout(300)
      await snapshot('pg-' + label)
    }
    const board = async () => {
      await open('map')
      await tab('orbits')
      await click('.pg-open')
      await wait(() => document.querySelector('.pg-ops'))
    }
    const cell = (port, gate) => click(`[data-pair="${port}-${gate}"]`)
    const active = () => p.locator('[data-pair][aria-pressed=true]').getAttribute('data-pair')
    const text = (q) => p.locator(q).innerText()
    await board()
    assert.equal(await active(), '0-34')
    assert.match(await text('.pg-info'), /1,727,292,779 km/)
    assert.match(await text('.pg-info'), /0\.894 ly/)
    assert.match(await text('.pg-info'), /电容 28/)
    assert.equal(await p.locator('.pg-actions [data-do=setOrbit]').getAttribute('data-way'), '34')
    await shot('departure')
    await cell(12, 34)
    assert.equal(await p.locator('.pg-actions [data-do=setOrbit]').count(), 0)
    assert.match(await text('.pg-info'), legacy ? /电容 28/ : /电容 54/)
    await click('.pg-chart')
    await wait(() => document.querySelector('.orbit-ruler')?.textContent.includes('39.06 AU'))
    await shot('orbit')
    await click('.pg-open')
    assert.equal(await active(), '12-34')
    await click('.pg-here')
    assert.equal(await active(), '0-34')
    assert.deepEqual(sent, [])
    await click('.pg-actions [data-do=setOrbit]')
    await wait(() => messages.self.action === 'cross')
    await shot('departed')
    await arrive(34)
    await wait(() => document.querySelector('#rows [data-hop=port]'))
    await shot('at-gate')
    console.log('at gate', sent)
    assert.deepEqual(sent, [['transferOrbit', 1, 0, 34]])
    await board()
    assert.equal(await active(), '20-34')
    assert.match(await text('.pg-direction.active'), /进港/)
    await cell(0, 34)
    assert.match(await text('.pg-info'), /免耗电容/)
    await shot('homeward')
    await click('.pg-actions [data-do=mooring]')
    await wait(() => messages.self.action === 'cross')
    await wait(
      () => messages.self.docked && messages.scene.sector.id === 0 && !messages.scene.sector.orbit,
      null,
      45000,
    )
    assert.deepEqual(sent, [
      ['transferOrbit', 1, 0, 34],
      ['dock', 1, 34, 0],
    ])
    console.log('docked', sent)
    await shot('docked')
    await board()
    await cell(0, 35)
    await click('.pg-actions [data-do=setOrbit]')
    await wait(() => !messages.self.docked && messages.self.action === 'cross')
    await arrive(35)
    assert.equal(sent[2][0], 'undock')
    assert.deepEqual(sent[3], ['transferOrbit', 1, 0, 35])
    assert.equal(sent.length, 4)
    await shot('dark-gate')
    console.log('PASS approach only, automatic docking, launch from berth and new gate', sent)
  },
  { states: [{}], prepare, serverBinary: legacy ? process.argv.at(-1) : undefined },
)
