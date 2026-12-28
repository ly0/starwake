// Rooms inside the replaceable covers of the orbital winch. The inner
// chord, not a guessed cylinder, fixes the top surface at each corner.
// The flight grid keeps its sealed, continuous collision and fallback
// mesh. The passage, open parts of the locks and two tracks stay clear.
import * as T from 'three'
import { unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { roomFinish } from './roomfinish.js'
import { readFittings } from './lightwell.js'
import { liftRadius, fairway } from './skyliftframe.js'
import { trainHeads } from './skytrams.js'

// Negative slot IDs are surface finishes for the special-purpose
// optical housings. Nonnegative ones address a stencil for the sector.
const slots = { plain: -1, pale: -2, amber: -3, platform: -4, depart: -5, arrive: -6 }
const inserts = {
  shield: 'rack',
  gallery: 'platform',
  bellows: 'pumps',
  brake: 'switches',
  deflector: 'yoke',
  beacon: 'shutters',
  carriage: 'balcony',
  bookend: 'workshop',
}
const widths = {
  shield: 400,
  gallery: 400,
  bellows: 400,
  brake: 158,
  socket: 158,
  deflector: 400,
  beacon: 179,
  bookend: 132.5,
  carriage: 592,
}
for (const [part, detail] of Object.entries(inserts)) widths[detail] = widths[part]
const fine = new Set(Object.values(inserts))

// The maximum projection of a light is different at each step of
// its socket. The projecting lenses are much smaller than the base.
function inSocket(key, x, y, z) {
  if (x > widths[key] * 0.5 + 0.01) return false
  if (key === 'carriage' || key === 'balcony') return y <= 200 && z <= 18 && z >= -260
  if (key === 'bookend' || key === 'workshop') return y <= 44 && z <= 0 && z >= -312 && x <= 66.25
  if (key !== 'beacon' && key !== 'shutters') return y <= 120.01 && z <= 0.01 && z >= -40.01
  if (z > 13) return x <= 50.5 && y <= 26 && z <= 21
  if (z > 0) return y <= 43
  return y <= 44 && z >= -312
}
const receivers = ['bookend', 'workshop']

function checkSocket(key, pos) {
  for (let i = 0; i < pos.length; i += 3) {
    if (!inSocket(key, Math.abs(pos[i]), Math.abs(pos[i + 1]), pos[i + 2]))
      throw Error('Panel outside its socket: ' + key)
  }
}

export function readDockGear(bytes, revision) {
  const part = readFittings(bytes, revision, 'dockgear')
  checkSocket('workshop', part.pos)
  return part
}

let kit
function orderGear(revision) {
  kit ??= modelRequest(new URL('./media/dockgear.bin', import.meta.url), async (r) =>
    readDockGear(await r.arrayBuffer(), revision),
  ).catch((err) => {
    kit = undefined
    throw err
  })
  return kit
}

export function readLining(bytes) {
  const stock = unpackCastings(bytes, widths, receivers)
  for (const [key, { pos }] of stock) checkSocket(key, pos)
  return stock
}
let request
function order() {
  request ??= modelRequest(new URL('./media/linings.bin', import.meta.url), async (r) =>
    readLining(await r.arrayBuffer()),
  ).catch((err) => {
    request = undefined
    throw err
  })
  return request
}

export function roomPlan(panels) {
  const layout = Object.fromEntries(Object.keys(widths).map((k) => [k, []]))
  const u = new T.Vector3(),
    v = new T.Vector3(),
    n = new T.Vector3()
  const scale = 1 / liftRadius
  let seed = 63
  const pick = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  let sector = 0
  for (const p of panels) {
    const i = sector
    const arm = p.lining === 'carriage'
    const light = p.lining === 'lantern' || arm
    const s = Math.sin(p.angle),
      c = Math.cos(p.angle)
    // U follows X, V runs around the drum, normal toward the fairway.
    const put = (key, x, length, turn = 1, signal = slots.plain) => {
      const seat = new T.Matrix4().makeBasis(
        u.set(turn, 0, 0).multiplyScalar((length * scale) / widths[key]),
        v.set(0, -s * turn, c * turn).multiplyScalar(light ? scale : (p.width * scale) / 240),
        n.set(0, -c, -s).multiplyScalar(scale),
      )
      seat.setPosition(x * scale, (fairway + c * p.radius) * scale, s * p.radius * scale)
      const centre = new T.Vector3(0, 0, light ? -146 : -19).applyMatrix4(seat)
      const socket = new T.Sphere(centre, Math.hypot(length * 0.5, p.width * 0.5, light ? 168 : 22) * scale)
      const field = (p.angle / (2 * Math.PI) + 1.03125) % 1
      const mark = key === 'shield' && (i + Math.round(x / 198)) % 3 === 0 ? Math.floor(field * 16) : signal
      const record = { seat, socket, serial: pick(), tint: pick(), mark }
      layout[key].push(record)
      const near = inserts[key]
      if (near) layout[near].push(record)
    }
    if (arm) {
      put('carriage', p.x, p.length, p.turn, p.x * p.turn > 0 ? slots.depart : slots.arrive)
      continue
    }
    if (light) {
      // Five projecting lenses on a 179 m pitch. Keep the amber
      // sequence of the sealed lamps when their visors retract.
      for (let k = 0; k < 5; k++) put('beacon', p.x + (k - 2) * 179, 179, 1, k % 3 ? slots.pale : slots.amber)
      for (const side of [-1, 1]) put('bookend', p.x + side * 513.75, 132.5, side, slots.platform)
      continue
    }
    sector++
    if (p.lining === 'brake') put(i % 5 === 0 ? 'socket' : 'brake', p.x, p.length, i % 3 ? -1 : 1)
    else if (p.lining === 'drum') {
      // The glazed races occupy +/-527. The flanking brake channels
      // have their own wall, in front of this ring at +/-901.
      for (const side of [-1, 1]) {
        const station = Math.abs((i % 16) - 7)
        const key =
          station <= 1
            ? 'gallery'
            : station === 2 || i % 7 === 1
              ? 'bellows'
              : (i * side + 4) % 5 === 0
                ? 'deflector'
                : 'shield'
        put(key, side * 212, 424, side)
        put((i + side) % 4 === 0 ? 'brake' : 'socket', side * 717, 210, -side)
        put((i - side) % 3 === 0 ? 'socket' : 'brake', side * 1072, 184, side)
      }
    } else {
      const span = p.length / 4
      for (let j = 0; j < 4; j++) {
        const key =
          j === 0 || j === 3
            ? i % 5 === 0
              ? 'bellows'
              : 'shield'
            : (i + j * 3) % 9 === 0
              ? 'gallery'
              : (i + j) % 4
                ? 'shield'
                : 'bellows'
        const lining = key === 'shield' && (i * 11 + j * 5) % 17 < 6 ? 'deflector' : key
        put(lining, p.x + (j - 1.5) * span, span, (i + j) % 3 === 0 ? -1 : 1)
      }
    }
  }
  return layout
}

// One upload when fitting is complete. Changing the colour pass alone
// keeps the baked crease mask and the star's depth image valid even
// when the model finishes loading while the camera is stationary.
function retract(panels, finish) {
  let cursor = 0
  for (const { first, count = 6 } of panels) {
    if (first < cursor || first + count > finish.count || first % 3 || count % 3)
      throw Error('Invalid inspection cover')
    cursor = first + count
  }
  for (const { first, count = 6 } of panels) {
    for (let i = first; i < first + count; i++) finish.setX(i, -1 - finish.getX(i))
  }
  finish.needsUpdate = true
}

function rooms(stock, panels, shell) {
  const { geometry: g, material: skin } = shell
  const layout = roomPlan(panels)
  const heads = new T.Vector2()
  const paint = roomFinish(skin, heads)
  const branch = new T.LOD()
  branch.name = 'Tidal lift / Service rooms'
  branch.raycast = () => {}
  let closed = false
  function batch(key, rows, { pos, nrm, index, col, code, light }) {
    const part = new T.BufferGeometry()
    part.setAttribute('position', new T.BufferAttribute(pos, 3))
    part.setAttribute('normal', new T.BufferAttribute(nrm, 3, true))
    part.setAttribute('color', new T.BufferAttribute(col, 3, true))
    part.setAttribute('code', new T.BufferAttribute(code, 2))
    part.setIndex(new T.BufferAttribute(index, 1))
    if (light) part.setAttribute('lightUV', new T.BufferAttribute(light, 4, true))
    const tag = new T.InstancedBufferAttribute(new Float32Array(rows.length * 3), 3)
    tag.setUsage(T.DynamicDrawUsage)
    part.setAttribute('cassette', tag)
    const mesh = new T.InstancedMesh(part, paint, rows.length)
    mesh.name = 'Socket / ' + key
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.raycast = () => {}
    mesh.count = 0
    branch.add(mesh)
    return { key, rows, mesh, tag, detail: fine.has(key), last: new Int32Array(rows.length).fill(-1) }
  }
  const draws = Object.entries(layout).map(([key, rows]) => batch(key, rows, stock.get(key)))
  // Both bays share the supporting panel's seat. Resolve its two sets
  // of UVs in bake order, including if the vessel has since turned away.
  function fit() {
    const targets = receivers.map((name) => draws.find(({ key }) => key === name).mesh.geometry)
    const revision = stock.get('bookend').revision
    paint.userData.lights = paint.userData.illuminate(targets, revision)
    paint.userData.outfit = orderGear(revision)
      .then((part) => {
        if (closed) return false
        draws.push(batch('dockgear', layout.workshop, part))
        return true
      })
      .catch(() => false)
  }
  const frustum = new T.Frustum()
  const projection = new T.Matrix4(),
    eye = new T.Vector3()
  branch.update = (cam) => {
    projection.copy(branch.matrixWorld).invert()
    eye.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(projection)
    projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(branch.matrixWorld)
    frustum.setFromProjectionMatrix(projection)
    // Beyond the port use the sealed, low-detail shell (including
    // the same approach lights). A small dead band avoids flashing
    // a whole wall on every other frame when hovering at the cut.
    const pixelScale = Math.abs(cam.projectionMatrix.elements[5]) / liftRadius
    const open = skin.userData.openCovers
    const horizon = 1 + (open.value ? 30300 : 27600) * pixelScale
    const remote = cam.isPerspectiveCamera && eye.lengthSq() > horizon * horizon
    open.value = remote ? 0 : 1
    const reach = 3940 * pixelScale
    // A very small bolt can use a shorter visibility range than its
    // parent. Never distance-cull a closed pressure panel.
    for (const { key, mesh, rows, detail, last, tag } of draws) {
      if (remote) {
        mesh.visible = false
        mesh.count = 0
        continue
      }
      let count = 0,
        dirty = false
      for (let j = 0; j < rows.length; j++) {
        const { seat, socket, serial, tint, mark } = rows[j]
        const distance = detail || key === 'dockgear' ? socket.center.distanceToSquared(eye) : 0
        if (detail && distance > reach * reach) continue
        if (key === 'dockgear' && distance > (308 * pixelScale) ** 2) continue
        if (!frustum.intersectsSphere(socket)) continue
        if (key === 'workshop' && !paint.userData.outfit && distance < (628 * pixelScale) ** 2) fit()
        if (last[count] !== j) {
          mesh.setMatrixAt(count, seat)
          tag.setXYZ(count, serial, tint, detail && mark >= 0 ? slots.plain : mark)
          last[count] = j
          dirty = true
        }
        count++
      }
      mesh.count = count
      mesh.visible = count > 0
      if (dirty) {
        mesh.instanceMatrix.needsUpdate = true
        tag.needsUpdate = true
      }
    }
  }
  // Do not open a socket until every part of the new model is ready.
  retract(panels, g.getAttribute('passivation'))
  return {
    branch,
    move: (t) => trainHeads(t, heads),
    release() {
      closed = true
      skin.userData.openCovers.value = 0
      branch.removeFromParent()
      for (const { mesh } of draws) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      paint.dispose()
    },
  }
}

export function lineBore(shell, panels, live) {
  return order().then((stock) => (live() ? rooms(stock, panels, shell) : null))
}
