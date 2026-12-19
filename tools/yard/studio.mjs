// Export independent metre-scale Blender scenes at real catalogue sites.
// The navigation origin of every scene is a port beacon or a gate centre.
// No two distant facilities are ever staged side by side.
import * as T from 'three'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir, homedir } from 'node:os'
import * as zlib from 'node:zlib'
import assert from 'node:assert/strict'
import { createStation, createGate } from '../../web/architecture.js'
import { structure, structureType } from '../../web/dimensions.js'
import { mountGate } from '../../web/gateaxis.js'
import { objectScale, modelOffset } from '../../web/proportions.js'
import { portList, stars } from '../../web/galaxy.js'
import { wallCoordinates } from '../../web/rolledplate.js'
import { readStamp, layoutCode } from '../../web/castings.js'
import { fieldFrame, cameraFrame } from '../../web/vistalens.js'
import { sightline } from '../../web/altitudeindex.js'
import { acquire, measureDeck } from '../../web/macroview.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const folder = join(root, 'web/media/yards')
// Blender keeps the original path of each packed image in addition to
// its relative link, and remembers a file browser directory. Only touch
// known null-terminated names. Fixed record sizes and offsets must survive.
function portableStudio(file, out) {
  const encoded = readFileSync(file)
  const zstd = (bytes, flag) => {
    const r = spawnSync('zstd', ['-q', '-c', flag], { input: bytes, maxBuffer: 512 * 1024 * 1024 })
    if (r.error) throw r.error
    assert.equal(r.status, 0)
    return r.stdout
  }
  const decode = (bytes) => zlib.zstdDecompressSync?.(bytes) ?? zstd(bytes, '-d')
  const data = decode(encoded)
  assert.equal(data.toString('ascii', 0, 7), 'BLENDER')
  const swap = (original, relative) => {
    const source = Buffer.from(original + '\0')
    const name = Buffer.from(relative)
    for (let pos = data.indexOf(source); pos >= 0; pos = data.indexOf(source, pos + source.length)) {
      assert(name.length < source.length)
      data.fill(0, pos, pos + source.length)
      name.copy(data, pos)
    }
  }
  for (const image of ['basalt.png', 'service.png', 'windows.png', 'precincts.png']) {
    swap(join(folder, image), '//../../web/media/yards/' + image)
  }
  const home = homedir()
  if (home.length > 1) swap(home, '//')
  for (const prefix of [root, work, home]) {
    if (prefix.length > 3) assert(!data.includes(prefix), 'Absolute path in studio metadata')
  }
  const bytes =
    zlib.zstdCompressSync?.(data, { params: { [zlib.constants.ZSTD_c_compressionLevel]: 6 } }) ??
    zstd(data, '-6')
  assert(decode(bytes).equals(data))
  writeFileSync(out, bytes)
}
const catalog = JSON.parse(readFileSync(join(root, 'internal/sim/catalog.json')))
const templates = JSON.parse(readFileSync(join(folder, 'index.json')))
const work = mkdtempSync(join(tmpdir(), 'starwake-metres-'))
const plan = new Map()
for (const id of [0, 2996, ...stars.map((s) => s.id)]) {
  for (const i of id === 0
    ? [0, 34, ...portList(id), ...stars[id].gates]
    : id === 2996
      ? [13]
      : [...portList(id), ...stars[id].gates]) {
    const { key } = structureType(id, i, catalog)
    if (!plan.has(key)) plan.set(key, structure(id, i, catalog))
  }
  if (plan.size === templates.length) break
}
const zUp = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2)
const metres = (p) => [p.x * 1000, -p.z * 1000, p.y * 1000]
const asPose = (cam) => {
  const { w, x, y, z } = zUp.clone().multiply(cam.quaternion)
  return { eye: metres(cam.position), q: [w, x, y, z], angle: cam.fov }
}
function sample({ name, scale }, index) {
  const site = plan.get(name)
  assert.equal(scale, objectScale(site.e, site.style))
  const group = new T.Group()
  group.add(site.gate ? createGate(site.style) : createStation(site.style))
  group.position.fromArray(modelOffset(site.e))
  group.scale.setScalar(scale)
  if (site.axis) mountGate(group, site.axis)
  else group.rotation.set(0, site.yaw, 0)
  const cam = new T.PerspectiveCamera(51, 16 / 9, 0.003, 420)
  const state = { site, dolly: 1, pitch: 0, yaw: 0 }
  const frame = fieldFrame(state, 1920, 1080)
  cameraFrame(cam, frame, state)
  const wide = asPose(cam)
  state.inspect = acquire(cam, group, { auto: true })
  assert.ok(state.inspect)
  cameraFrame(cam, frame, state)
  const detail = asPose(cam)
  const { point, range, beacon } = measureDeck(cam, group, 1080)
  const all = {}
  group.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return
    const metal = o.material.isMeshStandardMaterial
    const key = metal ? 'structure' : 'lamps'
    const geo = o.geometry
    const { position, color, uv, normal, swCoat } = geo.attributes
    const n = position.count
    const channels = metal ? 13 : 6
    const normalMatrix = new T.Matrix3().getNormalMatrix(o.matrixWorld)
    const f = new Float32Array(n * channels)
    let press
    if (metal) {
      press = readStamp(readFileSync(join(folder, name + '.bin')), n, index, layoutCode(position.array))
      wallCoordinates(geo, scale)
    }
    const p = new T.Vector3()
    for (let i = 0, j = 0; i < n; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)
      f[j++] = 1000 * p.x
      f[j++] = -1000 * p.z
      f[j++] = 1000 * p.y
      f[j++] = color.getX(i)
      f[j++] = color.getY(i)
      f[j++] = color.getZ(i)
      if (!metal) continue
      f[j++] = uv.getX(i)
      f[j++] = uv.getY(i)
      f[j++] = (press[i * 3] >>> 8) / 255
      f[j++] = (press[i * 3] & 255) / 255
      // Blender treats zero as the automatic split normal. Preserve
      // independent flat faces on beams, excavated rock and recesses.
      const coat = swCoat?.getX(i)
      if (coat === 1 || coat === 2 || coat === 3 || coat === 6) {
        p.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix)
        f[j] = p.x
        f[j + 1] = -p.z
        f[j + 2] = p.y
      }
      j += 3
    }
    assert(n > 0 && n % 4 === 0 && !all[key])
    writeFileSync(join(work, name + '-' + key + '.f32'), Buffer.from(f.buffer))
    all[key] = n
  })
  const sun = new T.Vector3(...frame.base.light.n).applyMatrix3(frame.local).applyQuaternion(zUp)
  const line = sightline(site.id, site.way)
  const peer = line.other[0]
  return {
    name,
    id: site.id,
    way: site.way,
    label: site.design,
    place: site.title,
    host: site.host,
    sun: sun.toArray(),
    gate: site.gate,
    span: 1000 * site.span,
    other: peer.way,
    km: peer.km,
    au: peer.au,
    wide,
    detail,
    point: metres(point),
    range: range * 1000,
    beacon: beacon * 1000,
    ...all,
  }
}
try {
  const jobs = templates.map(sample)
  assert.equal(plan.size, jobs.length)
  console.log(jobs.map((s) => s.name + ' ' + s.id + '/' + s.way + ' ' + s.label).join(', '))
  const out = resolve(process.env.YARD_FILE || join(root, 'tools/yard/Anchorage.blend'))
  const previews = process.env.YARD_PROOFS ? resolve(process.env.YARD_PROOFS) : ''
  const draft = join(work, 'Anchorage.blend')
  writeFileSync(join(work, 'drawings.json'), JSON.stringify({ jobs, folder, out: draft, previews }))
  const app = '/Applications/Blender.app/Contents/MacOS/Blender'
  const exec = process.env.BLENDER || (existsSync(app) ? app : 'blender')
  const program = join(root, 'tools/yard/studio.py')
  const args = [
    '--background',
    '--factory-startup',
    '--disable-autoexec',
    '--python-exit-code',
    '1',
    '-t',
    '6',
  ]
  if (!process.argv.includes('--check')) {
    const build = spawnSync(exec, [...args, '--python', program, '--', work, 'export'], {
      stdio: 'inherit',
    })
    if (build.error) throw build.error
    assert.equal(build.status, 0, 'Export')
    portableStudio(draft, out)
  }
  const read = spawnSync(exec, [...args, out, '--python', program, '--', work, 'inspect'], {
    stdio: 'inherit',
  })
  if (read.error) throw read.error
  assert.equal(read.status, 0, 'Verify saved scenes')
} finally {
  rmSync(work, { recursive: true, force: true })
}
