// Compare two navigation policies over the entire reachable chart. No
// server connection. This counts routes, not concurrent ships or players.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { resolveDrive } from '../web/propulsion.js'
import { compareFlights } from '../web/fastest.js'
import { stars, high } from '../web/galaxy.js'
const id = Number(process.argv[2] ?? 0)
if (!Number.isInteger(id) || !stars[id]) throw Error('起点应当是 0 到 4095 的整数编号')
// Use a starting pilot's unmodified hull, including acceleration at
// gates and the controlled deceleration all the way to a berth.
const catalogue = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url), 'utf8'))
const ship = catalogue.hulls[0]
const drive = resolveDrive(ship.drive, ship.speed, [], catalogue.modules, [])
assert.ok(drive?.cruise > 0 && drive.mass > 0 && drive.inertia > 0)
const result = []
for (const safe of [false, true]) {
  let reachable = 0,
    quicker = 0,
    extra = 0,
    additionalRisk = 0,
    lessRisk = 0
  let best = null
  for (const d of stars) {
    if (d.id === id) continue
    const plans = compareFlights(id, 0, [d.id], { arrival: 0, safe, drive, speed: drive.cruise })
    if (!plans) {
      assert(safe && (!high(id) || !high(d.id)))
      continue
    }
    const { short: a, quick: b } = plans
    assert(b.time.seconds <= a.time.seconds)
    assert(a.path.length <= b.path.length)
    assert.equal(b.path.at(-1), d.id)
    if (safe) assert(!b.risk && !a.risk)
    reachable++
    if (a.time.seconds > b.time.seconds) {
      quicker++
      if (a.path.length < b.path.length) extra++
      if (a.risk < b.risk) additionalRisk++
      if (a.risk > b.risk) lessRisk++
      const ticks = Math.round(5 * (a.time.seconds - b.time.seconds))
      if (!best || ticks > best.ticks) {
        best = {
          ticks,
          name: d.name,
          id: d.id,
          seconds: ticks / 5,
          short: a.path.length,
          quick: b.path.length,
        }
      }
    }
  }
  result.push({
    from: id,
    highOnly: safe,
    reachable,
    quicker,
    extra,
    additionalRisk,
    lessRisk,
    best,
  })
}
console.log(JSON.stringify(result, null, 2))
