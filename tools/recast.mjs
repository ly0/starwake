// Offline bridge. Blender receives indexed surfaces and linear buffers,
// not a scene, network address or script from the source collection.
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const python = fileURLToPath(new URL('./ship/skerries.py', import.meta.url))
const raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
export async function recast(position, normal, uv, index, shells, blocks, x, y, w) {
  const work = await mkdtemp(join(tmpdir(), 'skerries-'))
  try {
    const header = new Uint32Array([
      position.length / 3,
      index.length,
      ...shells.map((a) => a.length),
      x,
      y,
      w,
    ])
    const offset = (j) => 6 * ((y + j) * 2 * w + x)
    const rows = Array.from({ length: w }, (_, j) => blocks.subarray(offset(j), offset(j) + 6 * w))
    await writeFile(
      join(work, 'source'),
      Buffer.concat([header, position, normal, uv, Uint32Array.from(index), ...shells, ...rows].map(raw)),
    )
    execFileSync(
      process.env.BLENDER || 'blender',
      [
        '--factory-startup',
        '--background',
        '-t',
        '1',
        '--python-exit-code',
        '1',
        '--python',
        python,
        '--',
        work,
      ],
      { stdio: 'inherit' },
    )
    const image = await readFile(join(work, 'plate'))
    assert.equal(image.length, 6 * w * w)
    for (let j = 0; j < w; j++) blocks.set(image.subarray(6 * j * w, 6 * (j + 1) * w), offset(j))
    return await Promise.all(shells.map((_, i) => readFile(join(work, String(i)))))
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
