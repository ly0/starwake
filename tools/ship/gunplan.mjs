// Bake candidate gun positions from rigid plating, never from portraits.
// X/Z are stored in 1/400 hull lengths. At run time the actual LOD must
// still support the seat before its yaw axis or fairing can use it.
import * as T from 'three'
import { OBB } from 'three/addons/math/OBB.js'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createShip } from '../../web/ship.js'
import { decode } from '../../web/keel.js'
import { calibrate } from '../../web/keelscale.js'
import { shipModel } from '../../web/shipkeys.js'
import { stationary } from './fixed.mjs'
import catalog from '../../internal/sim/catalog.json' with { type: 'json' }
import { surfaceOf } from '../../web/hardpoints.js'
import { fieldPivot, parkRise, mountScale, turret } from '../../web/trunnion.js'
import { swivel } from '../../web/gunmount.js'
import { battery } from '../../web/gunstock.js'
import { unpackCasting } from '../../web/partsweep.js'
import products from '../../internal/sim/territory.json' with { type: 'json' }

const density = 400,
  half = 236,
  w = 2 * half + 1
const root = new URL('../../web/media/', import.meta.url)
const target = new URL('../../web/gunplan.js', import.meta.url)
const iron = new T.MeshStandardMaterial(),
  lamps = new T.MeshBasicMaterial()
function assembly(id) {
  const ship = id ? new T.Group() : createShip()
  const b = readFileSync(new URL(id ? 'hulls/' + id + '.bin' : 'keel.bin', root))
  const { layers } = decode(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    id ? null : ship.children[0].geometry.attributes.position.count,
  )
  stationary(layers, id)
  ship.add(new T.Mesh(layers[0], iron), new T.Mesh(layers[1], lamps))
  calibrate(ship)
  ship.updateMatrixWorld(true)
  return ship
}

function blank() {
  return {
    y: new Float32Array(w * w).fill(-Infinity),
    nx: new Float32Array(w * w),
    nz: new Float32Array(w * w),
  }
}
// Two height maps share the same raster samples. Omit moving doors,
// vanes, transparent windows and lighting layers from the survey.
function decks(ship) {
  const upper = blank(),
    lower = blank()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  const ab = new T.Vector3(),
    ac = new T.Vector3(),
    n = new T.Vector3()
  for (const part of ship.children) {
    if (!part.material?.isMeshStandardMaterial || part.material.transparent || part.userData?.moving) continue
    const g = part.geometry,
      pos = g.attributes.position,
      indices = g.index?.array
    const count = Math.min(indices?.length ?? pos.count, g.drawRange.start + g.drawRange.count)
    const get = (v, i) =>
      v
        .fromBufferAttribute(pos, indices ? indices[i] : i)
        .applyMatrix4(part.matrixWorld)
        .multiplyScalar(density / 10)
    for (let i = g.drawRange.start; i + 2 < count; i += 3) {
      get(a, i)
      get(b, i + 1)
      get(c, i + 2)
      n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a))
      const det = -n.y
      if (Math.abs(det) < 1e-8) continue
      const left = Math.max(-half, Math.ceil(Math.min(a.x, b.x, c.x)))
      const right = Math.min(half, Math.floor(Math.max(a.x, b.x, c.x)))
      const low = Math.max(-half, Math.ceil(Math.min(a.z, b.z, c.z)))
      const high = Math.min(half, Math.floor(Math.max(a.z, b.z, c.z)))
      for (let z = low; z <= high; z++)
        for (let x = left; x <= right; x++) {
          const dx = x - a.x,
            dz = z - a.z
          const u = (dx * ac.z - dz * ac.x) / det
          if (u < 0 || u > 1) continue
          const v = (ab.x * dz - ab.z * dx) / det
          if (v < 0 || v + u > 1) continue
          const h = a.y + ab.y * u + ac.y * v,
            j = (z + half) * w + x + half
          if (h > upper.y[j]) {
            upper.y[j] = h
            upper.nx[j] = n.x / n.y
            upper.nz[j] = n.z / n.y
          }
          if (-h > lower.y[j]) {
            lower.y[j] = -h
            lower.nx[j] = -n.x / n.y
            lower.nz[j] = -n.z / n.y
          }
        }
    }
  }
  return [upper, lower]
}

// Favour a broad, smooth bed and an open horizon. Keep the two banks
// paired even when opposite skins have very different superstructures.
const circle = Array.from({ length: 24 }, (_, i) => [
  Math.cos((Math.PI * i) / 12),
  Math.sin((Math.PI * i) / 12),
])
const path = circle.map(([x, z]) =>
  Array.from({ length: 88 }, (_, i) => {
    const r = i < 12 ? i + 3 : i < 40 ? 15 + (i - 12) * 2 : 71 + (i - 40) * 5
    return [Math.round(x * r), Math.round(z * r), r]
  }),
)
function candidates({ y, nx, nz }, gauge) {
  const slots = []
  for (let z = -150; z <= 150; z += 3)
    for (let x = -126; x <= 135; x += 3) {
      const j = (z + half) * w + x + half
      const h = y[j]
      if (!Number.isFinite(h) || h < -0.8) continue
      const u = nx[j],
        v = nz[j],
        flat = 1 / Math.sqrt(1 + u * u + v * v)
      if (flat < 0.68) continue
      let support = 0,
        seated = 0
      for (let i = 0; i < 24; i += 3) {
        for (const r of [0.69 * gauge, 1.13 * gauge, 1.54 * gauge]) {
          const dx = Math.round(r * circle[i][0]),
            dz = Math.round(r * circle[i][1])
          const err = Math.abs(y[j + dx + dz * w] - h + u * dx + v * dz) / gauge
          support += Math.max(0, 1 - err / 0.39)
          if (err < 0.33) seated++
        }
      }
      if (seated < 13) continue
      // A narrow mast can pass between samples around the outer rim.
      // Check the whole footprint up to the underside of the breech.
      const radius = Math.max(2, Math.ceil(gauge * 0.94))
      let blocked = false
      for (let dz = -radius; dz <= radius && !blocked; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dz * dz > radius * radius) continue
          if (y[j + dx + dz * w] - h + u * dx + v * dz > 0.426 * gauge) {
            blocked = true
            break
          }
        }
      }
      if (blocked) continue
      let mask = 0,
        arcs = 0
      for (let i = 0; i < 24; i++) {
        const [dx, dz] = circle[i]
        if ((u * dx + v * dz) * flat < -0.205) continue
        let open = true
        for (const [xx, zz, r] of path[i]) {
          if (Math.abs(x + xx) > half || Math.abs(z + zz) > half) break
          if (y[j + xx + zz * w] > h + gauge * 0.764 - r * 0.008) {
            open = false
            break
          }
        }
        if (open) {
          mask |= 1 << i
          arcs++
        }
      }
      const merit = support * 0.133 + arcs * 0.155 + flat * 3.2
      slots.push({ x, z, h, mask, merit })
    }
  return slots
}
function count(bits) {
  let n = 0
  for (; bits; bits &= bits - 1) n++
  return n
}
// Work in the bearing's deck frame, +Z along the bow tangent. Slice the
// moving assembly along that axis. A broad breech must clear nearby
// masts without reserving its full width all the way out to the muzzle.
// Extend every triangle into every slice it crosses, including long rails.
const slice = 0.4
function stowed(piece, pivot, rise) {
  const pose = new T.Matrix4().makeRotationX(-Math.atan(rise)).setPosition(0, pivot, 0)
  const pos = piece.attributes.position,
    index = piece.index
  const points = Array.from({ length: pos.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(pose),
  )
  const spans = new Map()
  const box = new T.Box3()
  for (let j = 0; j < (index?.count ?? pos.count); j += 3) {
    box.makeEmpty()
    for (let i = j; i < j + 3; i++) box.expandByPoint(points[index ? index.getX(i) : i])
    for (let k = Math.floor(box.min.z / slice); k <= Math.floor(box.max.z / slice); k++) {
      if (!spans.has(k)) spans.set(k, new T.Box3())
      spans.get(k).union(box)
    }
  }
  for (const [k, span] of spans) {
    span.min.z = Math.max(span.min.z, k * slice)
    span.max.z = Math.min(span.max.z, (k + 1) * slice)
  }
  return spans
}

const small = [1, 2, 3, 4].map((shape) => stowed(turret(shape, true), fieldPivot, parkRise))
// The bottom of the yaw ring beds into the hull. Reserve the yoke
// above its flange at the same height as the lowest part of the slide.
const yoke = stowed(turret(0, true), 0, 0)
for (const b of yoke.values()) b.min.y = Math.max(0.35, b.min.y)
small.push(yoke)
const heavy = products.articles.filter(battery).map((item) => {
  const bytes = readFileSync(new URL('../art/mill/' + item.id + '.bin', root))
  const packet = unpackCasting(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    10000 + item.id,
  )
  const { pieces, axis } = swivel(packet)
  const moving = stowed(pieces[2], axis, parkRise)
  const table = stowed(pieces[1], 0, 0)
  return { ships: item.flight.ships, moving, table }
})

function fitVolumes(hull) {
  const km = catalog.hulls[hull].length / 1000
  const boxes = []
  function add(parts, unit) {
    const spans = new Map()
    for (const part of parts)
      for (const [k, box] of part) {
        if (!spans.has(k)) spans.set(k, new T.Box3())
        spans.get(k).union(box)
      }
    for (const span of spans.values()) {
      span.expandByScalar(0.035)
      span.min.multiplyScalar(unit)
      span.max.multiplyScalar(unit)
      boxes.push(span)
    }
  }
  add(small, mountScale(false, km))
  add(
    heavy.filter((x) => x.ships.includes(hull)).flatMap((x) => [x.moving, x.table]),
    mountScale(true, km),
  )
  return boxes
}

// Test only the best seats against real plating. A projected depth sample
// can miss a thin aerial or a lintel several metres ahead of the base.
function reservations(ship, hull) {
  const taken = []
  const surface = surfaceOf(ship)
  const boxes = fitVolumes(hull)
  const radius = Math.max(
    ...boxes.map((b) => b.getBoundingSphere(new T.Sphere()).radius + b.getCenter(new T.Vector3()).length()),
  )
  const point = new T.Vector3(),
    up = new T.Vector3()
  const forward = new T.Vector3(),
    right = new T.Vector3(),
    local = new T.Matrix4()
  const triangle = new T.Triangle()
  const bounds = new T.Box3()
  return (p, side) => {
    point.set(p.x / density, 0, p.z / density)
    const pad = surface.bore(point, up.set(0, side, 0))
    if (!pad || pad.normal.y * side < 0.67) return false
    forward.set(1, 0, 0).projectOnPlane(pad.normal).normalize()
    right.crossVectors(pad.normal, forward)
    local.makeBasis(right, pad.normal, forward).setPosition(pad.point).invert()
    const near = surface.nearbyTriangles(pad.point, radius)
    for (let i = 0; i < near.length; i += 3) {
      triangle.set(near[i], near[i + 1], near[i + 2])
      triangle.a.applyMatrix4(local)
      triangle.b.applyMatrix4(local)
      triangle.c.applyMatrix4(local)
      bounds.set(triangle.a, triangle.a).expandByPoint(triangle.b).expandByPoint(triangle.c)
      for (const box of boxes) if (box.intersectsBox(bounds) && box.intersectsTriangle(triangle)) return false
    }
    // A free berth must also leave space for every other accepted
    // mount. Use the true local axes on both decks, including slopes.
    const frame = new T.Matrix3().setFromMatrix4(local).transpose()
    const solids = boxes.map(
      (box) =>
        new OBB(
          box.getCenter(new T.Vector3()).applyMatrix3(frame).add(pad.point),
          box.getSize(new T.Vector3()).multiplyScalar(0.5),
          frame,
        ),
    )
    for (const neighbour of taken) {
      if (neighbour.point.distanceToSquared(pad.point) > 4 * radius * radius) continue
      for (const x of neighbour.solids) for (const y of solids) if (x.intersectsOBB(y)) return false
    }
    taken.push({ point: pad.point, solids })
    return true
  }
}

function choose(bank, deck, slot, side, held = []) {
  const wing = slot % 2 === 0 ? 1 : -1
  const other = side === 1 ? null : bank.at(-1)
  const mate = wing < 0 ? bank[bank.length - 2] : null
  let best = -Infinity,
    selected = null
  const reserved = bank.concat(held)
  for (const p of deck) {
    if (p.denied) continue
    let gap = 39
    for (const seat of reserved)
      if (seat) {
        const dy = seat.side === side ? seat.h - p.h : seat.h + p.h
        gap = Math.min(gap, Math.hypot(p.x - seat.x, p.z - seat.z, dy))
      }
    if (gap < 19) continue
    const x = mate ? mate.x : 71 - 41 * (slot >> 1)
    const z = mate ? -mate.z : wing * 19
    const layout = 0.011 * Math.abs(p.x - x) + 0.012 * Math.abs(p.z - z)
    let score = p.merit - Math.max(0, 29 - gap) * 0.058 - layout * (mate ? 2.08 : 1)
    if (p.z * wing < 0) score -= 0.46
    if (other) {
      score += 0.18 * count(p.mask & ~other.mask)
      score -= 0.005 * (Math.abs(p.x - other.x) + Math.abs(p.z - other.z))
    }
    if (score > best) {
      best = score
      selected = p
    }
  }
  if (selected) selected.side = side
  return selected
}
function stations(hull) {
  const model = shipModel(hull),
    ship = assembly(model)
  const gauge = Math.min(0.014, 0.069 / (catalog.hulls[hull].length / 1000)) * density
  const [top, bottom] = decks(ship).map((d) => candidates(d, gauge))
  const bank = []
  for (let i = 0; i < 8; i++) {
    bank.push(choose(bank, top, i, 1))
    bank.push(choose(bank, bottom, i, -1))
  }
  assert(bank.every(Boolean), 'No supported bearing on model ' + model)
  // Keep every sound mounting fixed, including higher slots. Re-seat
  // only an obstructed bearing, respecting the other bank and its mate.
  const reserve = reservations(ship, hull)
  const sound = bank.map((p) => reserve(p, p.side))
  for (let k = 0; k < bank.length; k++) {
    if (sound[k]) continue
    const side = bank[k].side,
      deck = side > 0 ? top : bottom
    const held = bank.slice(k + 1).filter((p, i) => sound[k + 1 + i])
    const earlier = bank.slice(0, k)
    for (;;) {
      const candidate = choose(earlier, deck, k >> 1, side, held)
      assert(candidate, 'No clear stowage on model ' + model + ' bearing ' + k)
      if (reserve(candidate, side)) {
        bank[k] = candidate
        break
      }
      candidate.denied = true
    }
  }
  return bank.flatMap((p) => [p.x, p.z])
}
const rows = []
let attempts = 0
for (let id = 0; id < catalog.hulls.length; id++) {
  const code = stations(id)
  attempts += code.length / 2
  rows.push('  ' + shipModel(id) + ': [' + code.join(',') + '],')
}
const js =
  '// Generated with node tools/ship/gunplan.mjs. Dorsal and ventral X,Z pairs.\nexport const stations = {\n' +
  rows.join('\n') +
  '\n}\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), js)
else writeFileSync(target, js)
console.log('PASS gun plans', rows.length, 'hulls', attempts, 'surveyed seats')
