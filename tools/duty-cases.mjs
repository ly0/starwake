// Rebuild the read-only demonstration from ordinary scene packets.
// The overlay lives in a temporary directory and is never linked to the server.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'

const dir = await mkdtemp(join(tmpdir(), 'starwake-cases-'))
try {
  const output = join(dir, 'source.json')
  const plan = join(dir, 'overlay.json')
  const extra = resolve('internal/sim/archived_cases_test.go')
  const source = resolve('tools/duty_cases.go.in')
  await writeFile(plan, JSON.stringify({ Replace: { [extra]: source } }))
  execFileSync(
    'go',
    ['test', '-overlay=' + plan, '-count=1', '-run', '^TestRecordDutyCases$', '-v', './internal/sim'],
    { stdio: 'inherit', env: { ...process.env, STARWAKE_CASE_FILE: output } },
  )
  const result = await readFile(output, 'utf8')
  const data = JSON.parse(result)
  assert.deepEqual(
    data.map((x) => x.key),
    ['patrol', 'crime', 'sentry', 'expire'],
  )
  const file = 'web/media/duty.json'
  if (process.argv.includes('--check'))
    assert.ok(result === (await readFile(file, 'utf8')), 'Rebuild the sample cases')
  else await writeFile(file, result, { mode: 0o644 })
  console.log(
    'Verified',
    data.length,
    'cases,',
    data.reduce((n, t) => n + t.frames.length, 0),
    'server frames',
  )
} finally {
  await rm(dir, { recursive: true, force: true })
}
