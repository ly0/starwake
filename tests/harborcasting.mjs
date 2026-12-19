import { readFile } from 'node:fs/promises'
import { unpackCasting, template, linkage, positionParts } from '../web/partsweep.js'
import { statNames, statValue } from '../web/batchcard.js'
import assert from 'node:assert/strict'
const entries = JSON.parse(await readFile(new URL('../internal/sim/territory.json', import.meta.url))).articles
const catalog = JSON.parse(await readFile(new URL('../internal/sim/catalog.json', import.meta.url)))
const plans = entries.filter(a => a.role === 'keel')
assert.equal(plans.length, 59)
for (const a of plans) {
  const n = a.stats.body
  const ship = catalog.hulls[n]
  assert.equal(statValue({catalog}, a, 'body', n), ship.code + ' · ' + ship.name)
  assert.equal(statValue({}, a, 'body', n), ship.name)
}
const seen = new Set()
const quays = entries.filter((a) => ['haven','works','foundry'].includes(a.branch) && a.role === a.branch)
assert.equal(quays.length, 14)
assert(quays.every((a) => a.id === a.art))
const systems=entries.filter(a=>a.group==='capital')
assert.equal(systems.length,367)
assert.equal(statValue({},entries[7638-5000],'rack',3),'低槽')
const devices=new Set()
const crowns = new Set()
let faces = 0,
  bytes = 0
for (const a of entries) {
  for (const k of Object.keys(a.stats || {})) assert(k === 'aux' || statNames[k], k)
  if (seen.has(a.art)) continue
  assert.equal(a.art, a.id)
  seen.add(a.art)
  const fetchFile = (ext) => readFile(new URL('../web/art/mill/' + a.art + '.' + ext, import.meta.url))
  const doc = await fetchFile('bin'),
    img = await fetchFile('webp')
  assert.equal(img.toString('ascii', 8, 12), 'WEBP')
  const { parts, crc } = unpackCasting(
    doc.buffer.slice(doc.byteOffset, doc.byteOffset + doc.length),
    10000 + a.art,
  )
  assert.ok(parts.length >= 3)
  if (a.group==='capital') {
    assert.equal(a.id,a.art)
    assert.ok(parts.reduce((n,p)=>n+p.indices/3,0)>10000)
    assert(!devices.has(crc))
    devices.add(crc)
  }
  if (quays.includes(a)) {
    const { ports, emitters } = parts[0]
    assert.equal(emitters.length, ports.length)
    for (const [i, p] of emitters.entries()) {
      assert.equal(p.length, 3)
      assert(p.every(Number.isFinite))
      const delta = Math.hypot(...p.map((x, j) => x - ports[i][j]))
      assert(delta > 0.08 && delta < 0.25)
    }
    assert.equal(ports.length, [3, 4, 6, 4, 3, 5, 4, 4, 8, 4, 5, 6, 3, 5][a.id - 5332])
    assert.equal(new Set(ports.map((port) => port.join(','))).size, ports.length)
    for (const mouth of ports) {
      assert.equal(mouth.length, 5)
      assert(mouth.every(Number.isFinite))
      assert(mouth[4] > 0 && Math.hypot(...mouth.slice(0, 3)) < (a.role === 'works' ? 3.8 : 3))
    }
    assert(parts.some((p) => !!p.spin))
    const total = parts.reduce((n, p) => n + p.indices / 3, 0)
    assert(total >= 45000 && total <= 200000)
    assert(doc.length < 5 * 1024 * 1024)
    crowns.add(crc)
  }
  const hinges = linkage(parts)
  positionParts(hinges, 55, 1)
  for (const p of parts) {
    const obj = template(p)
    const b = obj.boundingSphere
    assert.ok(b.radius > 0 && b.radius < 6 && Number.isFinite(hinges.get(p.role).offset.length()))
    faces += p.indices / 3
    obj.dispose()
  }
  bytes += img.length + doc.length
}
assert.equal(devices.size,367)
assert.equal(crowns.size, 14)
const field = entries.filter(a=>a.branch==='mobile')
assert.equal(field.length,63)
assert.equal(new Set(field.map(a=>a.role)).size,19)
assert(field.every(a=>a.art===a.id))
const towers = entries.filter(a=>a.role==='tower')
assert.equal(towers.length,42)
assert(towers.every(a=>a.art===a.id))
assert.equal(seen.size,1018)
assert.equal(entries.filter(a=>a.branch==='drillGlass').length,48)
console.log('PASS linked geometry / article cover', seen.size, entries.length, faces, bytes)

let siteFaces = 0,
  distantFaces = 0
const fine = new Map()
for (let key = 7600; key <= 7630; key++) {
  const doc = await readFile(new URL('../web/art/soundings/' + key + '.bin', import.meta.url))
  const { parts } = unpackCasting(doc.buffer.slice(doc.byteOffset, doc.byteOffset + doc.length), 10000 + key)
  assert.equal(parts.length, new Set(parts.map((p) => p.role)).size)
  const link = linkage(parts)
  positionParts(link, 41, 0)
  for (const part of parts) {
    const g = template(part)
    assert(g.boundingSphere.radius > 0 && g.boundingSphere.radius < 6)
    assert(Number.isFinite(link.get(part.role).q.length()))
    if (key <= 7622) siteFaces += part.indices / 3
    else distantFaces += part.indices / 3
    g.dispose()
  }
  if (key >= 7604 && key <= 7605) assert(parts.some((p) => p.spin && p.spin !== 0))
  const faces = parts.reduce((sum, p) => sum + p.indices / 3, 0)
  if (key > 7622) {
    assert(faces > 4600 && faces < fine.get(key - 8) * 0.27)
    continue
  }
  fine.set(key, faces)
  if (key > 7605) {
    const image = await readFile(new URL('../web/art/soundings/' + key + '.webp', import.meta.url))
    assert.equal(image.toString('ascii', 8, 12), 'WEBP')
    assert(image.length > 11000)
    assert(parts.length >= 3)
    assert(parts.reduce((sum, p) => sum + p.indices / 3, 0) >= 18500)
  }
}
console.log(
  'PASS six orbital structures, nine ruins, four guardians and four wrecks',
  siteFaces,
  'and eight distant assemblies',
  distantFaces,
)
