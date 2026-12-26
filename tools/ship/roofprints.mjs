// Rebuild after exporting a landing port, shelter or hall in Blender.
// Regenerate when the branch meshes in evergreen.js change, too.
// Run node tools/ship/roofprints.mjs --write from the project root.
import { readFileSync, writeFileSync } from 'node:fs'
import { outcrop } from '../../web/outcrop.js'
import { readThicket } from '../../web/thicket.js'
import { conifer } from '../../web/evergreen.js'
import { decode } from '../../web/keel.js'
import { readHall, halls } from '../../web/atrium.js'
import { readShelter, waitsAt } from '../../web/wayside.js'
import { waysides } from '../../web/yardroads.js'

const density = 2,
  size = 224 * density
const { max, min, floor, ceil, round, abs } = Math
function data(file) {
  const b = readFileSync('web/media/descent/' + file + '.bin')
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}

// Map east and south in the apron basis. Retain the highest roof surface
// at each sample, independent of winding, draw order or illumination.
function surface(size, density) {
  const height = new Float32Array(size * size)
  const glass = new Uint8Array(height.length)
  function add(geometry, lit = false) {
    const p = geometry.getAttribute('position'),
      indices = geometry.index?.array || Uint32Array.from({ length: p.count }, (_, i) => i)
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2]
      const ax = size / 2 + p.getX(a) * density - 0.5,
        az = size / 2 + p.getZ(a) * density - 0.5
      const bx = size / 2 + p.getX(b) * density - 0.5,
        bz = size / 2 + p.getZ(b) * density - 0.5
      const cx = size / 2 + p.getX(c) * density - 0.5,
        cz = size / 2 + p.getZ(c) * density - 0.5
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
      if (abs(det) < 1e-9) continue
      const x0 = ceil(min(ax, bx, cx)),
        x1 = floor(max(ax, bx, cx))
      const y0 = ceil(min(az, bz, cz)),
        y1 = floor(max(az, bz, cz))
      if (x0 < 0 || x1 >= size || y0 < 0 || y1 >= size) throw Error('Apron extent')
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = ((bz - cz) * (x - cx) + (cx - bx) * (y - cz)) / det
          const v = ((cz - az) * (x - cx) + (ax - cx) * (y - cz)) / det
          if (u < -1e-7 || v < -1e-7 || u + v > 1.0000001) continue
          const h = u * p.getY(a) + v * p.getY(b) + (1 - u - v) * p.getY(c)
          const k = y * size + x
          if (h > height[k]) {
            height[k] = h
            glass[k] = Number(lit)
          }
        }
    }
  }
  function encode() {
    // Runs carry a variable length gap, length minus one and half
    // metres of height. The high bit identifies a skylight or beacon.
    const values = height.map((h, k) => (h < 0.18 ? 0 : min(127, max(1, round(2 * h))) + 128 * glass[k]))
    const out = []
    let last = 0
    for (let i = 0; i < values.length;) {
      const val = values[i]
      if (!val) {
        i++
        continue
      }
      let n = 1
      while (n < 256 && values[i + n] === val) n++
      let gap = i - last
      while (gap >= 128) {
        out.push(128 + (gap & 127))
        gap >>= 7
      }
      out.push(gap, n - 1, val)
      i += n
      last = i
    }
    return Buffer.from(out).toString('base64')
  }
  return { add, encode, height }
}
const shared = surface(size, density)
const { scale } = JSON.parse(readFileSync('web/media/descent/rangeport.json'))
const { layers } = decode(data('rangeport'), null)
for (const [i, g] of layers.entries()) {
  shared.add(g.scale(scale, scale, scale), !!i)
  g.dispose()
}
for (const part of readShelter(data('wayside'))) {
  for (const stop of waysides) {
    const mesh = part.geometry.clone().applyMatrix4(waitsAt(stop))
    shared.add(mesh, part.glass || part.light)
    mesh.dispose()
  }
  part.geometry.dispose()
}
const result = { apron: shared.encode() }
for (const [kind, name] of Object.entries(halls)) {
  const scene = surface(size, density)
  for (const part of readHall(data(name), +kind)) {
    scene.add(part.geometry, part.light || part.name === 'curtain')
    part.geometry.dispose()
  }
  result[kind] = scene.encode()
}
// The near map needs the planform, without a graphics context or a
// dependency on the model library at tile-render time. Supersample the
// folded branches. A nibble each stores coverage and the top surface.
const crownSide = 40
const samples = 4
const crowns = []
for (const terrain of [7, 0]) {
  for (let v = 0; v < 10; v++) {
    const mesh = conifer({ terrain }, 0, v)
    const n = crownSide * samples
    const scene = surface(n, n / 2)
    scene.add(mesh)
    mesh.dispose()
    const plate = Buffer.alloc(crownSide * crownSide)
    for (let y = 0; y < crownSide; y++)
      for (let x = 0; x < crownSide; x++) {
        let cover = 0,
          h = 0
        for (let j = 0; j < samples; j++)
          for (let i = 0; i < samples; i++) {
            const p = scene.height[(y * samples + j) * n + x * samples + i]
            if (p > 0.045) {
              cover++
              h += p
            }
          }
        if (cover)
          plate[y * crownSide + x] =
            (round((cover * 15) / (samples * samples)) << 4) | min(15, round((15 * h) / cover))
      }
    crowns.push(plate.toString('base64'))
  }
}
// Use the dry rock, submerged channel blocks and overhanging ledges
// from the same scan sets as the low-altitude renderer. Store a height
// surface so each placement can be clipped against its local waterline.
const rockSide = 36
const stones = []
const woods = readThicket(data('thicket')).models
const lunar = readThicket(data('rubble'), true).models
const coast = readThicket(data('skerries'), 'shore').models
for (const [terrain, kind, count] of [
  [7, 0, 10],
  [0, 0, 4],
  [4, 0, 4],
  [3, 2, 4],
  [2, 3, 4],
  [5, 3, 4],
]) {
  for (let v = 0; v < count; v++) {
    const mesh = outcrop(
      { terrain, seed: 0 },
      kind,
      0,
      v,
      terrain === 4 ? lunar : terrain === 7 ? woods : null,
      terrain === 0 ? coast : null,
    )
    const n = rockSide * 2
    const scene = surface(n, n * 0.5)
    scene.add(mesh)
    mesh.dispose()
    const rock = Buffer.alloc(rockSide * rockSide)
    for (let j = 0; j < rockSide; j++)
      for (let i = 0; i < rockSide; i++) {
        const k = j * n * 2 + i * 2,
          h = scene.height
        const height = 0.25 * (h[k] + h[k + 1] + h[k + n] + h[k + n + 1])
        rock[j * rockSide + i] = round(255 * min(height, 1))
      }
    stones.push(rock.toString('base64'))
  }
}
function array(stream) {
  return stream
    .match(/.{1,94}/g)
    .map((v) => "    '" + v + "'")
    .join(' +\n')
}
const js =
  '// Generated by tools/ship/roofprints.mjs\nexport const density = ' +
  density +
  '\nexport const roofSide = ' +
  size +
  '\nexport const roofs = {\n' +
  Object.entries(result)
    .map(([key, stream]) => '  ' + key + ':\n' + array(stream) + ',\n')
    .join('') +
  '}\nexport const crownSide = ' +
  crownSide +
  '\nexport const crownPrints = [\n' +
  crowns.map((stream) => array(stream) + ',\n').join('') +
  ']\nexport const rockSide = ' +
  rockSide +
  '\nexport const rockPrints = [\n' +
  stones.map((stream) => array(stream) + ',\n').join('') +
  ']\n'
const file = 'web/roofprints.js'
if (process.argv.includes('--write')) writeFileSync(file, js)
else if (readFileSync(file, 'utf8') !== js) throw Error('Update ' + file + ' with --write')
console.log(
  'Port surveys',
  size,
  Object.entries(result).map(([k, v]) => [k, v.length]),
  js.length,
)
