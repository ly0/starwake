// Rebuild the read-only surface stream for each rigid yard. No cockpit
// connection, active .blend, external textures or server data are needed.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { createStation, createGate } from '../../web/architecture.js'
import { objectScale } from '../../web/proportions.js'
import { stationDesignCount } from '../../web/harbours.js'
import { readStamp, checksum, layoutCode } from '../../web/castings.js'
import { edges } from './edges.mjs'

const folder = fileURLToPath(new URL('../../web/media/yards/', import.meta.url))
const work = mkdtempSync(join(tmpdir(), 'starwake-cast-'))
const check = process.argv.includes('--check')
const digest = (p) => createHash('sha256').update(p).digest('hex')
const manifest = join(folder, 'index.json')
function job(index) {
  const gate = index >= stationDesignCount
  const kind = gate ? 'gate' : 'station'
  const id = gate ? index - stationDesignCount : index
  const name = (gate ? 'gate' : 'port') + id
  const root = gate ? createGate(id) : createStation(id)
  const steel = []
  root.traverse((o) => {
    if (o.material?.isMeshStandardMaterial) steel.push(o)
  })
  assert.equal(steel.length, 1)
  const { position, normal } = steel[0].geometry.attributes
  assert(position.count % 4 === 0)
  const geometry = Buffer.from(position.array.buffer)
  if (!check) writeFileSync(join(work, name + '.f32'), geometry)
  return {
    kind,
    name,
    id,
    index,
    vertices: position.count,
    scale: objectScale({ kind }, id),
    geometry: digest(geometry),
    position: position.array,
    normal: normal.array,
  }
}
function trace(all) {
  const defaultPath = '/Applications/Blender.app/Contents/MacOS/Blender'
  const program = process.env.BLENDER || (existsSync(defaultPath) ? defaultPath : 'blender')
  writeFileSync(
    join(work, 'jobs.json'),
    JSON.stringify(all.map(({ name, vertices, scale }) => ({ name, vertices, scale }))),
  )
  const script = fileURLToPath(new URL('./shade.py', import.meta.url))
  const task = spawnSync(
    program,
    [
      '--background',
      '--factory-startup',
      '--disable-autoexec',
      '--python-exit-code',
      '1',
      '-t',
      '6',
      '--python',
      script,
      '--',
      work,
    ],
    { stdio: 'inherit' },
  )
  if (task.error) throw task.error
  assert.equal(task.status, 0, 'Blender bake')
}
function put(out, job) {
  const { vertices, index, position, normal, name, scale } = job
  const sky = readFileSync(join(work, name + '.rays'))
  assert.equal(sky.length, 2 * vertices)
  const raw = Buffer.alloc(20 + (11 * vertices) / 4)
  raw.write('SWM2')
  raw.writeUInt32LE(layoutCode(position), 16)
  raw.writeUInt32LE(index, 4)
  raw.writeUInt32LE(vertices, 8)
  const bevel = edges(position, normal)
  const length = (a, b) =>
    Math.hypot(
      position[b] - position[a],
      position[b + 1] - position[a + 1],
      position[b + 2] - position[a + 2],
    )
  const pack = (n) =>
    Math.min(255, Math.max(0, Math.round(16 * (Math.log2(Math.max(0.0625, n * scale)) + 4))))
  for (let j = 0, p = 20; j < vertices; j += 4, p += 11) {
    const a = 3 * j,
      b = a + 3,
      c = a + 6,
      d = a + 9
    sky.copy(raw, p, j * 2, j * 2 + 8)
    raw[p + 8] = bevel[j / 4]
    raw[p + 9] = pack((length(a, b) + length(c, d)) / 2)
    raw[p + 10] = pack((length(a, d) + length(b, c)) / 2)
  }
  raw.writeUInt32LE(checksum(raw.subarray(20)), 12)
  writeFileSync(out, raw)
}
function audit(item) {
  const file = join(folder, item.name + '.bin')
  if (!check) put(file, item)
  const binary = readFileSync(file)
  const layout = layoutCode(item.position)
  const data = readStamp(binary, item.vertices, item.index, layout)
  let inside = 0,
    open = 0,
    cuts = 0,
    short = 0,
    wide = 0
  for (let i = 0; i < data.length; i += 3) {
    const high = data[i] >> 8,
      low = data[i] & 255
    assert(high >= low)
    short += high
    wide += low
    if (low < 26) inside++
    if (high > 225) open++
    if (data[i + 1] >> 8 !== 0) cuts++
  }
  assert(inside > 0 && open > 0 && cuts > 0)
  assert(short > wide && wide > 0)
  const row = {
    name: item.name,
    layout,
    vertices: item.vertices,
    scale: item.scale,
    geometry: item.geometry,
    asset: digest(binary),
    bytes: binary.length,
  }
  console.log(item.name, item.vertices, inside, open, cuts)
  return row
}
try {
  const all = Array.from({ length: stationDesignCount + 3 }, (_, i) => job(i))
  if (!check) {
    mkdirSync(folder, { recursive: true })
    trace(all)
  }
  const results = all.map(audit)
  if (check) assert.deepEqual(results, JSON.parse(readFileSync(manifest)))
  else writeFileSync(manifest, JSON.stringify(results, null, 2) + '\n')
  console.log(
    'PASS',
    results.length,
    'rigid models,',
    results.reduce((s, r) => s + r.vertices, 0),
    'corners,',
    results.reduce((s, r) => s + r.bytes, 0),
    'bytes',
  )
} finally {
  rmSync(work, { recursive: true, force: true })
}
