import { execFileSync } from 'node:child_process'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
export async function chartworld(name = 'yard') {
  const dir = await mkdtemp(join(tmpdir(), 'starwake-playex-'))
  try {
    const file = join(dir, 'scene.json')
    // Long Chrome suites can share a single go test -c binary. It is still
    // launched from scratch with a private world and profile for each case.
    const binary=process.env.SW_TEST_PROJECTOR
    execFileSync(binary || 'go', binary ? ['-test.run=^TestChartWalkthrough$'] : ['test', '-run', '^TestChartWalkthrough$', './internal/sim', '-count=1'], {
      env: { ...process.env, SW_TEST_CHART: file, SW_TEST_STAGE: name },
      stdio: 'inherit',
    })
    return JSON.parse(await readFile(file, 'utf8'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
