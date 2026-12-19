// Offline audit of every packet, item sheet, skill requirement and quote.
// Discard shared rig castings only when the two item references agree.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { unpackCasting, linkage, positionParts, template } from '../web/partsweep.js'
import { cast } from '../web/fitmedia.js'
import { starter, pack, unpack, free } from '../web/fitdata.js'
import { missing } from '../web/fitphysics.js'
import { catalogRows, warehouse, relation, quote, training, trial } from '../web/partsdata.js'
import { render } from '../web/partsmarket.js'
import { herePort } from '../web/galaxy.js'
const read = (k) => readFileSync(new URL('../web/' + k, import.meta.url))
const fingerprint = (b) => createHash('sha256').update(b).digest('hex')
const models = new Map(),
  photos = new Set(),
  packets = new Set(),
  grades = [0, 0, 0, 0, 0, 0]
let triangles = 0,
  layers = 0,
  poses = 0,
  fac = 0,
  components = 0,
  sheets = 0
const hist = new Map()
const zero = () => catalog.hardware.map(() => 0)
const ranks = catalog.skills.map(() => 0)
const equipment = {
  ships: [pack(starter({ catalog }))],
  order: 1,
  loyalty: catalog.workshops.map(() => 9999),
}
const s = {
  catalog,
  id: 'model',
  features: { equipment: true, skillbooks: true, equipmentMarket: true },
  scene: { sector: { id: 0, orbit: 0 } },
  self: { cargo: 0, docked: true, credits: 1000000, capacity: 120, level: 1 },
  brief: { parts: zero(), career: { equipment, ranks } },
}
s.parts = { sector: herePort(s), order: 1, item: 77, stock: zero() }
s.brief.partsPort = herePort(s) + 1
// Every new variant must have a sensible starting slot on each civilian hull.
// Preview the explicit empty slot separately, including the invalid cases.
const pilots = catalog.hulls.map((_, h) => pack(starter(s, h)))
let valid = 0,
  swaps = 0
let compatible=0, blocked=0, limited=0
for (const [h, frame] of catalog.frames.entries()) {
  const c = {
    ...s,
    self: { ...s.self, class: h },
    brief: {
      ...s.brief,
      career: { active: h, ranks: catalog.skills.map(() => 5), equipment: { ships: pilots } },
    },
  }
  for (let id = 77; id < catalog.hardware.length; id++) {
    const item = catalog.hardware[id]
    const sample = trial(c, id)
    const title=catalog.hulls[h].name + ' / ' + item.name
    if((item.size && frame.size!==item.size)||!frame.slots[item.position]){
      assert.ok(sample.reason&&!sample.plan,title)
      blocked++
      continue
    }
    compatible++
    const fit=sample.after
    if(h<8)assert.deepEqual(fit.issues,[],title)
    else {
      const mounts=sample.plan.slots.map(x=>catalog.hardware[x&127]?.mount)
      const scarce = mounts.filter(x=>x==='turret').length>frame.turrets||mounts.filter(x=>x==='launcher').length>frame.launchers||
        fit.usedCPU>fit.cpu||fit.usedPG>fit.pg||fit.calibration>frame.calibration
      assert.equal(fit.issues.length>0,scarce,title+' '+JSON.stringify(fit.issues))
      if(scarce)limited++
    }
    assert.equal(sample.plan.slots[sample.idx], id)
    assert.deepEqual(unpack(c, sample.code), sample.plan)
    if (h<8 && item.active === 'mine') {
      const full = frame.turrets === 2
      assert.equal(sample.idx, full ? 1 : 2)
      assert.equal(sample.previous, full ? 27 : 0)
      const explicit = trial(c, id, 2)
      assert.equal(explicit.idx, 2)
      assert.equal(
        explicit.after.issues.some((x) => x.text === '炮台挂点不足'),
        full,
      )
      if (full) swaps++
    }
    if(h<8)valid++
  }
  assert.equal(pilots[h], pack(starter(s, h)))
}
assert.equal(swaps, 24)
assert.equal(valid, 384)
assert.equal(compatible+blocked,51*catalog.hulls.length)
assert.ok(compatible>9000 && blocked>0 && limited>0)
console.log('All shipyard trials',{compatible,blocked,limited})
const parked = starter(s)
parked.slots[1] = 27 + 128
const reserved = { ...s, brief: { ...s.brief, career: { ranks, equipment: { ships: [pack(parked)] } } } }
assert.equal(trial(reserved, 101).idx, 1)
assert.equal(trial(reserved, 101, 2).idx, 2)
assert.equal(trial(reserved, 22).idx, 0)
assert.equal(trial(reserved, 23).idx, 2)
console.log('PASS 384 starting previews, 24 hardpoint substitutions, offline mounts, deliberate overrides')
const base = {
  serial: 0,
  customer: s.id,
  page: 'market',
  tab: 'parts',
  term: '',
  quantity: '1',
  rack: -1,
  filter: 'all',
  mobile: 'details',
  corp: 1,
}
const bin = warehouse(s, base)
assert.equal(catalog.hardware.length, 128)
assert.equal(catalogRows(s, base, bin).length, 127)
assert.equal(catalogRows(s, { ...base, filter: 'fleet' }, bin).length, 16)
assert.equal(catalogRows(s, { ...base, filter: 'two' }, bin).length, 8)
for (const [id, g] of catalog.hardware.entries()) {
  if (!id) continue
  const ctx = `${id} ${g.name}`,
    v = { ...base, item: id, corp: g.corp || 1 }
  assert(Number.isInteger(g.volume) && g.volume > 0, ctx)
  const model = cast(id)
  if (models.has(model.model)) assert.deepEqual(models.get(model.model), model)
  else {
    models.set(model.model, model)
    for (const path of [model.whole, model.open]) {
      const b = read(path)
      assert.equal(b.toString('ascii', 8, 16), 'WEBPVP8X')
      assert.equal(b.readUInt32LE(4) + 8, b.length)
      assert(b[20] & 16, ctx)
      assert(b.readUIntLE(24, 3) + 1 >= 416 && b.readUIntLE(27, 3) + 1 >= 416, ctx)
      if (id >= 77) assert.deepEqual([b.readUIntLE(24, 3), b.readUIntLE(27, 3)], [447, 447], ctx)
      photos.add(fingerprint(b))
    }
    const bytes = read(model.whole.replace(/(-whole)?\.webp$/, '.bin'))
    packets.add(fingerprint(bytes))
    const buffer = Uint8Array.from(bytes).buffer
    const m = unpackCasting(buffer, model.model)
    const links = linkage(m.parts)
    assert(m.parts.length >= 3, ctx)
    for (const k of m.parts) {
      const mesh = template(k)
      assert(mesh.boundingSphere.radius > 0 && Number.isFinite(mesh.boundingSphere.radius), ctx)
      const vertices = mesh.getAttribute('position').count
      assert(
        k.faces.every((i) => i < vertices),
        ctx,
      )
      assert(k.metal.every(Number.isFinite) && k.paint.every(Number.isFinite), ctx)
      mesh.dispose()
      layers++
      triangles += k.indices / 3
    }
    for (let i = 0; i <= 24; i++) {
      positionParts(links, i * 0.23, 1 - Math.abs(i - 12) / 12)
      for (const { q, offset } of links.values()) {
        assert(Math.abs(1 - q.length()) < 1e-9 && Number.isFinite(offset.length()), ctx)
        poses++
      }
    }
    new Uint8Array(buffer)[buffer.byteLength - 1] ^= 1
    assert.throws(() => unpackCasting(buffer, model.model))
  }
  const [skill, grade] = g.requires || [-1, 0]
  grades[grade]++
  if (g.requires) {
    assert(Number.isInteger(grade) && grade >= 1 && grade <= 5 && catalog.skills[skill], ctx)
    for (let l = 0; l <= 5; l++) {
      const r = ranks.slice()
      r[skill] = l
      assert.equal(missing(s, g, r), l < grade ? training(s, g) : '', ctx)
    }
  }
  assert(catalogRows(s, { ...v, term: g.name }, bin).includes(id), ctx)
  const paid = quote(s, v, bin, 'buy'),
    loyal = quote(s, v, bin, 'redeem')
  if (g.corp) {
    fac++
    assert(catalog.workshops[g.corp - 1] && g.lp > 0, ctx)
    assert(paid.reason, ctx)
    assert.equal(loyal.packet?.slot, g.lp, ctx)
    assert.equal(loyal.packet.price, g.cost, ctx)
  } else {
    assert(loyal.reason, ctx)
    if (!g.cost || free(id)) assert(paid.reason, ctx)
    else assert.equal(paid.packet.price, g.cost, ctx)
  }
  if (g.series) {
    components++
    const rel = relation(s, id)
    assert.equal(rel.length, 7, ctx)
    assert.equal(rel.filter((i) => catalog.hardware[i].corp).length, 2, ctx)
    assert(g.requires, ctx)
    hist.set(g.series, (hist.get(g.series) || 0) + 1)
  }
  s.parts.item = id
  const simulation = trial(s, id)
  if (!simulation.reason) assert.deepEqual(unpack(s, simulation.code), simulation.plan, ctx)
  for (const section of ['data', 'trial', 'assets', 'compare', 'history', ...(g.corp ? ['lp'] : [])]) {
    const html = render(s, { ...v, section })
    assert(
      !/(NaN|undefined|Infinity|\[object Object\])/.test(html),
      ctx +
        ' ' +
        section +
        ': ' +
        html.match(/.{0,32}(NaN|undefined|Infinity|\[object Object\]).{0,40}/)?.[0],
    )
    assert(html.includes(g.name), ctx)
    sheets++
  }
}
assert.equal(fac, 16)
assert.equal(hist.size, 8)
assert.equal(components, 48)
assert.equal(models.size, 104)
assert.equal(packets.size, 104)
assert.equal(photos.size, 208)
assert(grades.every((n) => n > 0))
console.log('PASS complete equipment catalogue', {
  models: models.size,
  photos: photos.size,
  triangles,
  layers,
  poses,
  grades,
  fac,
  components,
  sheets,
})
