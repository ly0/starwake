import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { castoffTicks } from '../web/castoff.js'

const dir = mkdtempSync(join(tmpdir(), 'starwake-cast-time-'))
try {
  const file = join(dir, 'flights.json')
  execFileSync('go', ['test', '-count=1', '-run', '^TestDepartureDrive$', './internal/sim'], {
    env: { ...process.env, STARWAKE_CASTOFF_TIMES: file },
    stdio: 'inherit',
  })
  const data = JSON.parse(readFileSync(file))
  assert.equal(data.length, 80)
  for (const { Drive, Frames, Hull, Setup, Rank } of data) {
    assert.equal(castoffTicks(Drive), Frames, JSON.stringify({ Hull, Setup, Rank }))
  }
  assert.equal(castoffTicks(undefined), null)
  console.log(
    'PASS 8 hulls, 5 equipment sets, 2 skill profiles, every pier estimate agrees with server tick',
  )
} finally {
  rmSync(dir, { force: true, recursive: true })
}
