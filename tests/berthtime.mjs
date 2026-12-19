import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dockingTicks } from '../web/berthtime.js'
import { flightCost, arrivalCost } from '../web/fastest.js'
import { serverBounds } from '../web/flightbounds.js'

const scratch = mkdtempSync(join(tmpdir(), 'starwake-berthtime-'))
try {
  const file = join(scratch, 'arrival.json')
  execFileSync('go', ['test', '-count=1', '-run', '^TestBerthCatalogue$', './internal/sim'], {
    env: { ...process.env, STARWAKE_DOCK_TIMES: file },
    stdio: 'inherit',
  })
  const { configs, km } = JSON.parse(readFileSync(file))
  const port = { legs: [], delay: 0, warps: 0, landing: { id: 0, way: 0, time: 0 } }
  const gate = { legs: [{ time: 0 }], delay: 0, warps: 0 }
  assert.equal(configs.length, 80)
  assert.equal(km.length, 44)
  let flights = 0,
    delayed = 0
  for (const { hull, setup, trained, drive, ticks } of configs) {
    const { cruise } = drive
    for (const [i, d] of km.entries()) {
      const where = JSON.stringify({ hull, setup, trained, d })
      const expected = ticks[i]
      serverBounds({ berthing: true })
      const quote = flightCost(port, cruise, 0, d, drive)
      const jump = flightCost(gate, cruise, d, 0, drive)
      assert.equal(dockingTicks(drive, d * 1000), expected, where)
      assert.equal(quote.docking, expected / 5, where)
      assert.equal(quote.seconds, expected / 5, where)
      serverBounds({})
      assert.deepEqual(flightCost(gate, cruise, d, 0, drive), jump, where)
      const legacy = flightCost(port, cruise, 0, d, drive)
      assert.equal(legacy.docking, arrivalCost(cruise, d, 1, drive) / 5, where)
      if (quote.seconds > legacy.seconds) delayed++
      flights++
    }
  }
  assert.equal(delayed, flights - configs.length * 2)
  console.log('PASS berth ETAs matched every server tick', { flights, delayed })
} finally {
  serverBounds({ berthing: true, outerRange: true, solidApproach: true })
  rmSync(scratch, { recursive: true, force: true })
}
