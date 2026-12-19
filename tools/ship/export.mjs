// Start with the exact fallback hull and lights, then run Blender offline.
// At runtime only the delta mesh in keel.bin is downloaded.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { Color } from 'three'
import { createShip } from '../../web/ship.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const {
  values: { from, out },
} = parseArgs({ options: { from: { type: 'string' }, out: { type: 'string' } } })
const custom = from !== undefined || out !== undefined
if (custom && (!/\.blend$/i.test(from) || !/\.bin$/i.test(out))) {
  throw Error('Usage: node tools/ship/export.mjs [--from=edited.blend --out=custom.bin]')
}
if (custom && existsSync(out) && realpathSync(from) === realpathSync(out)) {
  throw Error('Choose an output file separate from the input scene.')
}
const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
const blender = process.env.BLENDER || (existsSync(mac) ? mac : 'blender')
const ship = createShip(),
  shade = new Color()
const sections = ship.children.slice(0, 2).map(({ geometry }) => {
  const p = geometry.attributes.position,
    c = geometry.attributes.color
  const data = Buffer.alloc(4 + p.count * 16)
  data.writeUInt32LE(p.count)
  for (let i = 0; i < p.count; i++) {
    const o = 4 + i * 16
    data.writeFloatLE(p.getX(i), o)
    data.writeFloatLE(p.getY(i), o + 4)
    data.writeFloatLE(p.getZ(i), o + 8)
    data.writeUInt32LE(shade.fromBufferAttribute(c, i).getHex(), o + 12)
  }
  return data
})
// Stage beside the destination for atomic replacement after a successful export.
const work = mkdtempSync(join(custom ? dirname(resolve(out)) : tmpdir(), 'starwake-blender-'))
try {
  writeFileSync(work + '/hull', Buffer.concat(sections))
  const run = spawnSync(
    blender,
    [
      '--background',
      '--factory-startup',
      '--disable-autoexec',
      '--python-exit-code',
      '1',
      '--python',
      'tools/ship/forge.py',
      '--',
      work + '/hull',
      ...(custom ? [resolve(from), work + '/export.bin'] : []),
    ],
    { cwd: root, stdio: 'inherit' },
  )
  if (run.error) throw run.error
  if (custom && run.status === 0) renameSync(work + '/export.bin', resolve(out))
  process.exitCode = run.status ?? 1
} finally {
  rmSync(work, { recursive: true })
}
