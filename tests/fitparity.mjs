// Invoked by TestSlotPreviewParity with synthetic independent server readings.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { unpack, pack, readList, writeList } from '../web/fitdata.js'
import { workshopStats } from '../web/fitphysics.js'
import { budget, powerTimeline } from '../web/drivepower.js'
const catalog = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const rows = readFileSync(0, 'utf8').trim().split('\n')
const gear = new Set()
let checks = 0,
  valid = 0
for (const line of rows) {
  const x = JSON.parse(line),
    { level, ranks, stats, code } = x
  const s = {
    catalog,
    self: { level, energy: Math.floor(x.initial), cellFraction: x.initial % 1 },
    brief: { career: { ranks }, stats },
  }
  const v = unpack(s, code)
  assert.ok(v, code)
  assert.equal(pack(v), code)
  const exported = writeList(s, v, '构型 · ' + x.level)
  const again = readList(s, exported)
  assert.ok(again.plan, exported + ' ' + again.error)
  assert.equal(pack(again.plan), code, exported)
  for (const n of v.slots) if (n) gear.add(n & 127)
  const a = workshopStats(s, v)
  assert.equal(!a.issues.length, x.ok, code + ' ' + JSON.stringify(a.issues))
  if (x.ok) valid++
  const check = (prefix, keys, front, back) => {
    for (const key of keys.split(' ')) {
      const u = front[key],
        d = back[key] ?? 0
      assert.ok(Math.abs(u - d) < 1e-7, code + ' ' + prefix + '.' + key + ' ' + u + ' != ' + d)
      checks++
    }
  }
  check('ship', 'shield hull armor frame hold range', a, x)
  check('stats', 'damage mine repair energy scan link abilities', a, stats)
  check(
    'equipment',
    'cpu usedCPU pg usedPG calibration turrets launchers shieldResistance hullResistance frameResistance miners salvage',
    a,
    stats.equipment,
  )
  check('receiver', 'range signature resolution', a.receiver, stats.receiver)
  check('drive', 'cruise mass hotMass peak inertia thrust bonus cost', a.drive, stats.drive)
  const b = budget(s, 0, x.cost)
  const m = powerTimeline(b, (x.frames + 13) / 5)
  check('cell', 'ready landed after wait', { ...m, wait: m.hold, after: m.remaining }, x)
}
assert.equal(gear.size, catalog.hardware.length - 1)
assert.ok(valid > 500 && valid < rows.length - 500)
console.log('PASS shared preview vs simulator', { ships: rows.length, valid, checks, gear: gear.size })
