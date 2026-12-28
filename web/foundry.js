// The large pieces are enveloped by the authoritative terminal plan.
// Every module has a local basis, so a span, a sloping shore and a fin
// can share the same stock of beams, pipes, plates and inspection lights.
import * as T from 'three'
import { pinSeat } from './pinseat.js'
import { pierServices } from './pierservice.js'
import { bridgeSeat, shipways } from './shipway.js'
import { collarSeats, workFloor } from './shiftwalk.js'
import { headworks } from './headworks.js'
import { crownFrame } from './plenum.js'
import { bayBatches } from './baybatches.js'

const navy = 0x354046,
  charcoal = 0x151d25,
  blue = 0x53616a,
  steel = 0x697479,
  pewter = 0x919e9d
const shell = 0xbabdb7,
  bone = 0xe3decb,
  red = 0x824831,
  clay = 0xa46742,
  gold = 0xb18c5c
const aqua = 0x96cbdc,
  amber = 0xffcb84,
  heat = 0xff6b20,
  white = 0xc8edff
const two = Math.PI * 2,
  half = Math.PI * 0.5,
  both = [-1, 1]

function casing() {
  const path = new T.Shape()
  for (const [i, [x, z]] of [
    [-0.36, -0.5],
    [0.36, -0.5],
    [0.5, -0.36],
    [0.5, 0.36],
    [0.36, 0.5],
    [-0.36, 0.5],
    [-0.5, 0.36],
    [-0.5, -0.36],
  ].entries())
    path[i ? 'lineTo' : 'moveTo'](x, z)
  path.closePath()
  return new T.ExtrudeGeometry(path, {
    depth: 0.944,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.018,
    bevelSegments: 1,
  })
    .translate(0, 0, -0.472)
    .rotateX(-half)
}
// Build the swaged ends as sleeves. The negative space continues
// through the caps as well as the barrel, allowing the cars to pass
// through every collar. Preserve the cylinder's UV seam, index order
// and outer silhouette for the coarse terrain shadow.
function thimble() {
  const g = new T.CylinderGeometry(0.5, 0.5, 1, 40, 7, true)
  const { position, normal } = g.attributes
  const section = [
    [0.5, 0.5, 1, 0],
    [0.5, -0.5, 1, 0],
    [0.5, -0.5, 0, -1],
    [0.411, -0.5, 0, -1],
    [0.411, -0.5, -1, 0],
    [0.411, 0.5, -1, 0],
    [0.411, 0.5, 0, 1],
    [0.5, 0.5, 0, 1],
  ]
  section.forEach(([r, h, u, v], j) => {
    for (let i = 0; i <= 40; i++) {
      const a = (two * i) / 40
      position.setXYZ(41 * j + i, r * Math.sin(a), h, r * Math.cos(a))
      normal.setXYZ(41 * j + i, u * Math.sin(a), v, u * Math.cos(a))
    }
  })
  return g
}

const parts = {
  thimble,
  steel: () => new T.BoxGeometry(1, 1, 1),
  armour: casing,
  duct: () => new T.CylinderGeometry(0.5, 0.5, 1, 10),
  drum: () => new T.CylinderGeometry(0.5, 0.5, 1, 40),
  funnel: () => new T.CylinderGeometry(0.5, 0.37, 1, 40),
  skirt: () => new T.CylinderGeometry(0.39, 0.5, 1, 40),
}

export function assembleTerminal(plan, material) {
  const batches = new Map(),
    marks = [],
    fixtures = [],
    carriers = []
  const root = new T.Group(),
    objects = []
  const bays = bayBatches()
  const ovens = [],
    ceiling = [],
    platforms = [],
    fins = []
  let tier = 0,
    bay = 0,
    dynamoBay
  const cell = new T.Object3D(),
    element = new T.Object3D()
  const yAxis = new T.Vector3(0, 1, 0)
  const put = (shape, c, x, y, z, w, h, d, style = 0, turn = 0, lean = 0, pitch = 0, q = null) => {
    const id = tier + '-' + shape
    if (!batches.has(id)) batches.set(id, { shape, tier, rows: [] })
    element.position.set(x, y, z)
    element.scale.set(w, h, d)
    if (q) element.quaternion.copy(q)
    else element.rotation.set(pitch, turn, lean, 'YZX')
    element.updateMatrix()
    const matrix = new T.Matrix4().multiplyMatrices(cell.matrix, element.matrix)
    // A service band needs at least one full, level storey. Inclined
    // racks, shallow caps and cable covers take the opaque finish.
    if (style === 1 && (matrix.elements[5] < h * 0.99 || h < 7.5 || Math.min(w, d) < 6)) style = 0
    if ((style === 2 || style === 8) && tier !== 2 && Math.max(w, h, d) > 8) fixtures.push({ matrix, c: style === 8 ? amber : c })
    batches
      .get(id)
      .rows.push({ bay, matrix, c, code: style + (shape === 'armour' || shape === 'steel' ? 0 : 10) })
  }
  const box = (...row) => put('steel', ...row)
  const pod = (...row) => put('armour', ...row)
  const pipe = (c, x, y, z, r, h, style = 0, turn = 0, lean = 0, pitch = 0) =>
    put('duct', c, x, y, z, r, h, r, style, turn, lean, pitch)
  function bar(c, a, b, w, d = w, shape = 'steel', style = 0) {
    const v = new T.Vector3().fromArray(a),
      u = new T.Vector3().fromArray(b).sub(v)
    const len = u.length()
    v.addScaledVector(u, 0.5)
    put(
      shape,
      c,
      v.x,
      v.y,
      v.z,
      w,
      len,
      d,
      style,
      0,
      0,
      0,
      new T.Quaternion().setFromUnitVectors(yAxis, u.normalize()),
    )
  }
  function flare(x, y, z, c, size = 58, warning = false) {
    marks.push({ at: new T.Vector3(x, y, z).applyMatrix4(cell.matrix), color: new T.Color(c), size, warning })
  }
  function ring(c, r, y, h, kind = 'drum', style = 0) {
    put(kind, c, 0, y, 0, r * 2, h, r * 2, style)
  }
  function radial(c, r, y, w, h, d, n, style = 0, offset = 0) {
    for (let j = 0; j < n; j++) {
      const a = (two * (j + offset)) / n
      box(c, r * Math.sin(a), y, r * Math.cos(a), w, h, d, style, a)
    }
  }
  const services = pierServices({ box, pipe, bar, ring, radial })
  function dispatch(w, h, d, kind) {
    const cap = h * 0.5
    if (kind === 'quay') {
      const edge = d * 0.5
      pod(navy, 0, 0, 0, w * 0.99, h, d * 0.97)
      pod(steel, 0, cap - 69, 0, w, 94, d)
      pod(pewter, 0, cap - 43, 0, w, 19, d * 0.991)
      pod(blue, 0, cap - 22, 0, w * 0.98, 22, d * 0.954)
      pod(steel, 0, cap - 11, 0, w * 0.97, 8, d * 0.945)
      for (const side of both) {
        for (let i = -6; i <= 6; i++) {
          const x = i * 58
          box(charcoal, x, cap - 94, side * d * 0.481, 25, 166, 22)
          box(gold, x, cap - 38, side * d * 0.484, 24, 19, 22)
          box(amber, x, cap - 24, side * d * 0.495, 12, 3, 5, 2)
          tier = 1
          for (let j = 0; j < 5; j++) {
            const shade = [red, pewter, gold, blue, navy][(i + 6 + j) % 5]
            box(shade, x, cap - 4, side * (edge - 32 - 10 * j), 51, 7, 8)
          }
          tier = 0
        }
        for (let i = -2; i <= 2; i++) {
          const z = i * 102
          box(charcoal, side * w * 0.455, cap - 57, z, 46, 71, 81, 1)
          box(shell, side * w * 0.465, cap - 58, z, 41, 5, 84)
        }
      }
    } else if (kind === 'mast') {
      pod(navy, 0, -98, 0, w, 71, d)
      pod(shell, 0, -49, 0, w * 0.89, 36, d * 0.92)
      pod(charcoal, 0, -24, 0, w * 0.81, 33, d * 0.87, 1)
      pod(pewter, 0, -7, 0, w * 0.86, 7, d * 0.92)
      for (const hand of both) {
        bar(clay, [hand * 60, -16, 0], [hand * 24, 113, 0], 23, 76)
        box(steel, 0, 52, hand * 51, 13, 139, 9)
        box(gold, 0, -13, hand * 90, 86, 6, 4)
        pipe(steel, hand * 53, -6, -77, 6, 161)
        pipe(white, hand * 53, 73, -77, 8, 6, 2)
      }
      box(navy, 0, 109, 0, 92, 29, 88)
      box(pewter, 0, 120, 0, 86, 17, 104)
      box(heat, 0, 131, 0, 42, 6, 39, 2)
      flare(0, 136, 0, heat, 69)
    } else if (kind === 'hawser') {
      for (const side of both) {
        pipe(navy, 0, 0, side * 32, 6, w, 0, 0, half)
        pipe(steel, 0, 0, side * 21, 5, w, 0, 0, half)
      }
    } else {
      for (const side of both) {
        box(red, 0, -22, side * 38, w, 14, 16)
        box(shell, 0, 22, side * 38, w, 11, 17)
        const step = w / 14
        for (let i = 0; i < 14; i++) {
          const x = (i - 7) * step
          bar(
            i % 2 ? clay : gold,
            [x, i % 2 ? 21 : -21, 38 * side],
            [x + step, i % 2 ? -21 : 21, 38 * side],
            8,
            9,
          )
          tier = 1
          box(navy, x + 6, 0, side * 38, 5, 45, 6)
          tier = 0
        }
      }
      box(steel, 0, -28, 0, w, 7, 87)
      const sign = Math.sign(cell.position.x)
      box(navy, sign * (w * 0.5 - 51), -24, 0, 91, 42, 100)
      box(gold, sign * (w * 0.5 - 33), -33, 0, 66, 33, 101)
      box(amber, sign * (w * 0.5 - 3), -22, 0, 6, 22, 101, 2)
      flare(sign * (w * 0.5 + 2), -23, 0, amber)
    }
  }
  function pier(w, h, d, kind) {
    // Build from the high water mark. Keep the far below-ground part
    // separate from the skirting so metres stay metres on high planets.
    const top = cell.position.y + h * 0.5,
      bottom = -h * 0.5
    pod(navy, 0, bottom + h * 0.5, 0, w * 0.87, h, d * 0.85)
    const cap = h * 0.5
    tier = 0
    const pin = pinSeat(kind, w, d)
    pod(steel, 0, cap - 99, 0, w * (kind === 'silo' ? 0.867 : 0.94), 151, d * 0.94)
    pod(charcoal, 0, cap - 47, 0, w, 46, d)
    pod(pewter, 0, cap - 17, 0, w * 0.94, 23, d * 0.965)
    pod(navy, 0, cap - 6, 0, w * 0.86, 12, d * 0.845)
    for (const hand of both)
      for (const face of both) {
        const x = hand * w * 0.36,
          z = face * d * 0.36
        const span = top + 380
        pod(steel, x, cap - span * 0.5 - 33, z, w * 0.205, span, d * 0.218)
        pod(shell, x, cap - top * 0.28 - 65, z, w * 0.23, Math.max(53, top * 0.52), d * 0.229)
        pod(kind === 'silo' ? navy : red, x, cap - 119, z, w * 0.24, 34, d * 0.235)
        tier = 1
        pipe(pewter, hand * w * 0.2, cap - span * 0.5 - 38, face * d * 0.45, 14, span)
        pipe(navy, hand * w * 0.25, cap - span * 0.5 - 38, face * d * 0.45, 10, span)
        for (let k = 0; k < 4; k++)
          box(pewter, hand * w * 0.375, cap - 178 - k * 96, face * d * 0.4, w * 0.24, 16, d * 0.199)
        box(amber, x, cap - 45, face * d * 0.489, 26, 3, 4, 2)
        flare(x, cap - 45, face * d * 0.501, amber)
        tier = 0
      }
    for (let j = 1; j * 145 < top + 220; j++) {
      const y = cap - 109 - j * 145
      const setback = kind === 'silo' && j === 1
      pod(charcoal, 0, y, 0, w * (setback ? 0.867 : 0.92), 24, d * 0.934, 1)
      pod(pewter, 0, y + 16, 0, w * (setback ? 0.867 : 0.935), 11, d * 0.945)
    }
    // Narrow catwalks and vertical conduit banks on the seawall.
    tier = 1
    for (const sign of both) {
      for (let j = 0; j < (kind === 'foot' ? 3 : 8); j++) {
        // The two middle walks now sit on the actual office floors.
        if (kind === 'silo' && (j === 2 || j === 3)) continue
        if (kind === 'mill' && (j === 1 || j === 2)) continue
        const y = cap - (kind === 'silo' && j === 1 ? 84 : 43 + j * 87)
        box(charcoal, 0, y, sign * d * 0.463, w * 0.595, 25, d * 0.051, 1)
        box(steel, 0, y - 14, sign * d * 0.461, w * 0.622, 6, d * 0.079)
        for (let k = 0; k < 3; k++) box(steel, 0, y - 4 + k * 6, sign * d * 0.491, w * 0.59, 2, 5)
      }
      // The seawater pipes enter the underside of the bearing seat.
      const stop = kind === 'silo' ? 264 : 0
      for (let j = -4; j <= 4; j++) {
        const z = 0.044 * d * j
        pipe(
          j === 2 ? clay : steel,
          sign * w * 0.47,
          cap - top * 0.5 - 38 - stop * 0.5,
          z,
          14,
          top + 55 - stop,
        )
        for (let k = stop ? 2 : 0; k < (kind === 'foot' ? 2 : 5); k++)
          pipe(navy, sign * w * 0.47, cap - 131 - k * 134, z, 21, 16)
      }
    }
    tier = 0
    if (kind === 'foot') return
    if (kind === 'silo') {
      tier = 1
      services.corners(w, d, cap, top)
      tier = 0
    }
    for (const sign of both) {
      if (kind === 'mill') {
        tier = 1
        for (let i = -2; i <= 2; i++) {
          const z = i * d * 0.16
          pipe(i % 2 ? pewter : steel, sign * w * 0.38, cap - 138, z, 92, 260)
          pipe(charcoal, sign * w * 0.38, cap - 10, z, 104, 17)
          pipe(red, sign * w * 0.38, cap - 52, z, 97, 31)
        }
        tier = 0
      } else {
        pod(blue, 0, cap - 198, sign * d * 0.4, w * 0.61, 312, d * 0.171)
        const { span, post, start, stride, glass } = workFloor(w, d)
        box(navy, 0, cap - 295, sign * (glass - 15), span, 104, 30, 9, sign < 0 ? Math.PI : 0)
        for (const y of [cap - 240.9, cap - 349.1])
          box(steel, 0, y, sign * (glass + 1.69), span + 3, 4.2, 4.9)
        // Recess the stencilled bay behind its inspection walk.
        box(shell, 0, cap - 153, sign * (d * 0.477 - 3.82), w * 0.56, 116, 19, 5, sign < 0 ? Math.PI : 0)
        const sill = d * 0.5
        box(charcoal, 0, cap - 223, sign * (sill - 4.42), 65, 4.19, 6.74)
        box(steel, 0, cap - 221, sign * (sill - 3.62), 66, 0.49, 6.41)
        tier = 1
        for (let k = -5; k <= 5; k++) {
          box(amber, k * 5.38, cap - 223.04, sign * (sill - 1.04), 4.81, 1.07, 0.58, 2)
          box(pewter, k * 5.38, cap - 223.88, sign * (sill - 1.03), 5.04, 0.24, 0.91)
        }
        for (let k = 0; k <= 6; k++) {
          const x = sign * (start + k * stride)
          box(steel, x, cap - 295, sign * (glass + 1.91), post, 104, 4.27)
        }
        tier = 0
      }
      const y = cap - pin.drop
      if (kind === 'mill') {
        const z = sign * (d * 0.5 - pin.recess)
        box(charcoal, 0, y, z - sign * 32, 179, 196, 66)
        box(pewter, 0, y - 95, z + sign * 6.5, 167, 13, 28)
        pipe(navy, 0, y, z - sign * 15, 109, 33, 0, 0, 0, Math.PI / 2)
      } else {
        const x = sign * (w * 0.5 - pin.recess)
        box(charcoal, x - sign * 23, y, 0, 48, 196, 179)
        box(pewter, x + sign * 6.5, y - 95, 0, 28, 13, 167)
        pipe(navy, x - sign * 15, y, 0, 109, 33, 0, 0, Math.PI / 2)
      }
    }
    tier = 0
  }
  function rackEnd(w,h,d) {
    // End the elevated service rack at the outside girder. Its original
    // centreline runs all the way into the cap of the bridge pier.
    const e=cell.matrix.elements
    if(Math.abs(e[2])<.5)return w
    for(const {kind,center:[x,y,z],size:[length,height,width],turn,lean} of plan.parts) {
      if(kind!=='span'||turn||lean)continue
      for(const side of both){
        const u=side*w/2
        const dx=e[12]+u*e[0]-x
        const dy=e[13]+u*e[1]-y
        const dz=e[14]+u*e[2]-z
        if(Math.abs(dx)>length/2||Math.abs(dy)>(height+h)/2||Math.abs(dz)>.36*width)continue
        const edge=Math.sign(e[14]-z)*.36*width
        const clip=(dz-edge)/(side*e[2])
        if(clip<=0||clip>=w)continue
        cell.translateX(-side*clip/2)
        cell.updateMatrix()
        return w-clip
      }
    }
    return w
  }
  function span(w, h, d) {
    const n = Math.ceil(w / 155),
      step = w / n
    // In the distance only the chords, load-bearing diagonals and ore
    // track remain. Do not fill in the truss with a wall in either LOD.
    for (const s of both) {
      const z = s * d * 0.365
      for (const y of [-0.208, 0.253]) {
        box(steel, 0, h * y, z, w, h * 0.056, d * 0.106)
        box(navy, 0, h * y - h * 0.038, z, w, h * 0.024, d * 0.111)
      }
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - n / 2) * step
        for (const q of both) {
          bar(steel, [x + step * 0.447 * q, -0.185 * h, z], [x, 0.262 * h, z], 0.047 * h, 0.056 * d)
        }
        box(navy, x, -0.38 * h, z * 0.42, 12, 6, d * 0.55)
        if (!((i + 1) % 3)) {
          box(white, x, -0.416 * h, z * 0.42, 4, 2, 14, 2)
          flare(x, -0.424 * h, z * 0.42, white, 26)
        }
      }
      for (const i of [0, 1, 2]) {
        pipe([steel, navy, clay][i], 0, -0.26 * h, s * d * (0.131 + i * 0.064), h * 0.052, w, 0, 0, half)
      }
      box(navy, 0, h * 0.222, s * d * 0.202, w, 0.053 * h, d * 0.216)
      // A narrow load path from the running surface to the lower
      // longitudinal box. It remains in place when the near bays unload.
      box(steel, 0, h * 0.255, s * d * 0.194, w, 0.023 * h, d * 0.041)
      box(pewter, 0, h * 0.283, s * d * 0.194, w, 0.04 * h, d * 0.066, 7)
    }
    for (let i = 0; i < n; i++) {
      box(navy, (i + 0.5 - n / 2) * step, h * 0.215, 0, 5.7, h * 0.057, d * 0.744)
    }
    tier = 1
    services.track(w, h, d, n)
    tier = 0
    carriers.push({ matrix: cell.matrix.clone(), w, h, d })
  }
  function shore(w, h, d, kind) {
    const long = kind === 'shore'
    // Only the broad face is demountable. Keep the clevis and the body
    // in the shadow map even while the lift and its stops are visible.
    const core = bay
    const guide = kind === 'fin' && w === 126 && h === 610 && d === 182 ? core + 1 : core
    if (guide !== core) fins.push({ frame: cell.matrix.clone(), bay: guide })
    const n = long ? 12 : kind === 'rail' ? 13 : 6
    const head = w * 0.213
    // A deep clevis on either end, a dark central shear wall and four
    // flanged box sections. The truss stands proud of the service riser.
    pod(charcoal, 0, 0, 0, w * 0.421, h * 0.964, d * 0.526)
    for (const s of both) {
      const x = s * w * 0.32,
        z = s * d * 0.31
      pod(steel, x, 0, 0, head, h, d * 0.65)
      box(navy, x, 0, 0, w * 0.225, h * 0.856, d * 0.71)
      box(blue, 0, 0, z * 0.905, w * 0.442, h * 0.83, 0.055 * d)
      for (const sign of both) {
        const z0 = sign * d * 0.36
        box(pewter, x, 0, z0, w * 0.185, h * 0.973, d * 0.086)
        box(navy, x + s * head * 0.38, 0, z0, w * 0.063, h * 0.957, d * 0.134)
        box(steel, x - s * head * 0.38, 0, z0, w * 0.037, h * 0.952, d * 0.103)
        bay = guide
        const outside = x + s * (long ? 0.101 : 0.123) * w
        pipe(s === sign ? clay : pewter, outside, 0, sign * 0.226 * d, w * 0.046, h * 0.956)
        pipe(steel, outside, 0, sign * 0.162 * d, w * 0.048, h * 0.955)
        bay = core
        tier = 1
        for (let i = 0; i < n; i++) {
          const y = ((i + 0.5) / n - 0.5) * h
          box(i % 4 === 2 ? red : navy, x, y, z0, w * 0.222, h * 0.021, 0.101 * d)
          bay = guide
          box(steel, s * w * (long ? 0.379 : 0.416), y, 0.216 * d * sign, w * 0.117, 8, d * 0.173)
          bay = core
          box(i % 3 ? steel : clay, x, y + 0.035 * h, z0 * 1.12, w * 0.128, h * (0.5 / n), 0.034 * d)
          if (!(i % 3)) {
            box(amber, x, y - 3, z0 * 1.174, 9, 1.55, 1.6, 2)
            flare(x, y - 3, z0 * 1.18, amber, 16)
          }
        }
        tier = 0
      }
      bay = guide
      for (let j = 0; j < n; j++) {
        const a = (j / n - 0.5) * h,
          b = a + h / n
        const z = (j % 2 ? -0.253 : 0.253) * d
        const first = x * (long ? 1.28 : 1.38)
        const second = x * (long ? 1.29 : 1.39)
        bar(j % 3 ? steel : pewter, [first, a, z], [first, b, -z], 0.05 * w, 0.07 * w)
        if (j % 3 === 2) bar(steel, [second, a, -z], [second, b, z], 0.039 * w, 0.048 * w)
      }
      bay = core
      for (let j = 0; j < 6; j++) {
        const a = (j / 6 - 0.5) * h,
          b = a + h / 6,
          z = s * d * 0.354
        bar(steel, [-w * 0.304, a, z], [w * 0.304, b, z], 0.055 * w, 0.04 * d)
        bar(navy, [w * 0.304, a, z], [-w * 0.304, b, z], 0.052 * w, 0.04 * d)
      }
      const { pitch, shift } = pinSeat(kind, w, d)
      const across = Math.sign(cell.position.x) * shift
      for (const t of pitch) {
        if (long && t > 0) {
          const p = s * (w / 2 - 44)
          box(steel, p, h * t, 0, 31, 177, 192)
          box(navy, p + s * 6, h * t, 0, 25, 128, 158)
          continue
        }
        box(steel, across, h * t, z * 1.22, w * 0.67, Math.min(h * 0.142, w * 0.547), d * 0.102)
        box(navy, across, h * t, z * 1.28, w * 0.614, Math.min(h * 0.142, w * 0.461), d * 0.031)
      }
    }
    for (const y of [-0.488, -0.187, 0.175, 0.481]) {
      const span = guide === core ? w : w * .848
      pod(navy, 0, y * h, 0, span * 0.95, h * 0.027, d * 0.847)
      pod(steel, 0, y * h + 7, 0, span * 0.987, h * 0.013, d * 0.858)
    }
    bay = guide
  }
  function collar(w, h, kind) {
    const r = w * 0.5
    const crown = kind === 'crown',
      bell = kind === 'bell',
      heavy = kind === 'drum',
      top = kind === 'head'
    const count = top ? 12 : 24
    ring(navy, r * 0.812, h * 0.033, h * 0.791, bell ? 'funnel' : 'drum')
    ring(charcoal, r * 0.88, h * 0.18, h * 0.372, 'drum', 1)
    ring(steel, r * 0.944, h * 0.31, h * 0.13)
    ring(heavy ? red : pewter, r * 0.9, h * 0.4, h * 0.095)
    ring(charcoal, r * 0.924, -h * 0.19, h * 0.173, 'drum', 1)
    ring(pewter, r * 0.974, -h * 0.125, h * 0.086)
    ring(navy, r * 0.91, -h * (crown ? 0.312 : 0.346), h * (crown ? 0.141 : 0.183), heavy ? 'skirt' : 'funnel')
    ring(red, r * 0.738, -h * (crown ? 0.372 : 0.424), h * 0.08)
    const step = (r * two) / count
    services.sills(r, h)
    tier = 1
    services.parapet(r, h, heavy, top)
    for (let j = 0; j < count; j++) {
      const a = (two * (j + 0.5)) / count,
        x = Math.sin(a),
        z = Math.cos(a)
      for (let k = -1; k <= 1; k++) {
        const r1 = r * (0.899 + 0.021 * k)
        box(k === 0 ? clay : pewter, x * r1, -h * 0.287, z * r1, 0.286 * step, 17, r * 0.017, 0, a)
      }
      const k = j % 3 === 1 ? gold : steel
      box(k, x * r * 0.989, h * 0.19, z * r * 0.989, step * 0.067, h * 0.221, r * 0.016, 0, a)
      for (const sign of both) {
        const b = a + (sign * 0.107 * two) / count
        bar(
          navy,
          [r * 0.881 * Math.sin(b), h * 0.282, r * 0.881 * Math.cos(b)],
          [r * 0.985 * x, -h * 0.216, r * 0.985 * z],
          13,
          16,
        )
      }
    }
    tier = 0
    radial(heavy ? steel : navy, 0.889 * r, 0, step * 0.69, h * 0.82, r * 0.177, count)
    radial(heavy ? blue : shell, 0.908 * r, -h * 0.018, step * 0.342, h * 0.616, r * 0.091, count)
    radial(top ? gold : clay, 0.929 * r, 0.142 * h, step * 0.352, h * 0.071, r * 0.061, count)
    radial(pewter, 0.905 * r, h * 0.291, step * 0.35, h * 0.379, r * 0.149, count, 0.0, 0.5)
    radial(steel, 0.811 * r, -0.316 * h, step * 0.592, h * 0.34, r * 0.219, count, 0, 0.5)
    const { width, rim, glass } = collarSeats(r, count)
    const panelHeight = h * 0.242 - 4.55
    radial(charcoal, glass - r * 0.055, -0.064 * h - 0.5 * panelHeight, width, panelHeight, r * 0.11, count, 9)
    radial(steel, rim - 2.13, -0.306 * h + 2.27, width + 1.52, 4.54, 4.26, count, 8)
    radial(aqua, 0.937 * r, 0.026 * h, step * 0.183, h * 0.008, r * 0.04, count, 2, 0.5)
    tier = 1
    radial(steel, 0.904 * r, h * 0.044, step * 0.044, h * 0.46, r * 0.157, count * 4)
    for (let j = 0; j < count; j++) {
      const a = (two * j) / count,
        x = Math.sin(a),
        z = Math.cos(a)
      if (j % 2 === 0) flare(x * 1.002 * r, -0.306 * h + 2.27, z * 1.002 * r, amber, 88)
      for (const hand of both) {
        const b = (two * (j + hand * 0.294)) / count
        pipe(pewter, Math.sin(b) * 0.937 * r, h * 0.035, Math.cos(b) * 0.937 * r, step * 0.062, h * 0.697)
      }
      if (crown) {
        // An open recess under the shoulder. Close it with load-bearing
        // steel at both resolutions before fitting any removable lights.
        box(blue, x * r * 0.608, -0.342 * h, z * r * 0.608, step * 0.28, 0.112 * h, 0.498 * r, 0, a)
        continue
      }
      box(blue, x * r * 0.608, -0.438 * h, z * r * 0.608, step * 0.28, 0.112 * h, 0.498 * r, 0, a)
      if (bell) {
        // The width of a service car, not a single 117 m luminous
        // tube. Mask the battens between the steel sides of each rack.
        const rack = (coat, shift, reach, up, width, height, depth, mode = 0) =>
          box(coat, x * reach + z * shift, up - h * 0.5, z * reach - x * shift, width, height, depth, mode, a)
        rack(charcoal, 0, 513, 2.16, 23.6, 2.13, 82.7)
        for (const side of both) {
          rack(steel, side * 10.9, 513, 1.01, 2.6, 1.87, 86)
          rack(clay, side * 8.1, 513, 0.85, 1.7, 1.21, 76.3)
        }
        rack(navy, 0, 513, 1.31, 10.7, 1.48, 75.6)
        for (let k = 0; k < 5; k++) {
          const r = 481 + 16 * k
          rack(blue, 0, r + 7.91, 1.12, 19.1, 2.17, 3.6)
          rack(j % 4 === 2 ? amber : white, 0, r, 0.442, 6.08, 0.472, k === 2 ? 9.42 : 7.92, 2)
        }
      } else box(white, x * r * 0.58, -0.497 * h, z * r * 0.58, step * 0.083, 0.005 * h, 0.14 * r, 2, a)
    }
    tier = 0
    if (!bell) return
    // Lower magnetic shoes and exposed heat exchanger. Never close
    // the void between the shores with a solid skirt.
    ring(charcoal, 474, -175, 21)
    ring(steel, 419, -187, 14)
    ring(red, 398, -193, 6)
    ring(heat, 354, -195, 5, 'drum', 4)
    ring(charcoal, 342, -196, 6)
    ring(heat, 301, -198, 4, 'drum', 4)
    ring(steel, 263, -199, 3)
    ring(charcoal, 248, -200, 2)
    ring(heat, 213, -201, 2, 'drum', 4)
    ring(navy, 183, -202, 1)
    ring(amber, 117, -202.6, 1, 'drum', 4)
    ring(charcoal, 99, -203, 1)
    ring(heat, 93, -203.2, 0.71, 'drum', 4)
    ring(steel, 64, -203.42, 0.51)
    radial(navy, 70, -203.78, 3.4, 0.42, 79, 72)
    radial(steel, 338, -200.8, 16, 5, 174, 52)
    radial(charcoal, 156, -203.2, 22, 1.6, 162, 24)
    radial(pewter, 459, -197, 56, 12, 113, 24)
    radial(charcoal, 442, -202.86, 41, 1.52, 55, 24)
    for (let i = 0; i < 7; i++) {
      radial(heat, 421 + 7 * i, -203.68, i % 2 ? 26 : 34, 0.44, 2.49, 24, 4)
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * two) / 24
      bar(
        blue,
        [Math.sin(a) * 592, -156, Math.cos(a) * 592],
        [Math.sin(a) * 491, -188, Math.cos(a) * 491],
        31,
        22,
      )
    }
  }
  function dynamo() {
    // Stator, cooling louvres and protected inner drum. The spinning
    // section lives entirely inside the cylindrical intake's clearance.
    radial(navy, 423, 0, 43, 96, 68, 24, 0, 0.5)
    radial(pewter, 420, -16, 51, 35, 74, 24, 0, 0.5)
    radial(amber, 420, -34, 35, 4, 65, 24, 2, 0.5)
    radial(red, 375, 20, 35, 51, 32, 16)
    radial(steel, 375, -3, 44, 12, 46, 16)
    for (let i = 0; i < 16; i++) {
      const a = (two * i) / 16
      bar(
        blue,
        [375 * Math.sin(a), -6, 375 * Math.cos(a)],
        [419 * Math.sin(a + 0.103), -39, 419 * Math.cos(a + 0.103)],
        12,
        14,
      )
    }
    tier = 2
    cell.position.set(0, 0, 0)
    cell.updateMatrix()
    for (let j = 0; j < 40; j++) {
      const a = (two * j) / 40
      const x = Math.sin(a),
        z = Math.cos(a)
      box(steel, 327 * x, -15, 327 * z, 53, 34, 44, 0, a)
      box(navy, 325 * x, -34, 325 * z, 49, 12, 61, 0, a)
      box(j % 5 === 0 ? amber : heat, 335 * x, -41, 335 * z, 32, 4, 5, 4, a)
      box(charcoal, 227 * x, 2, 227 * z, 23, 49, 121, 0, a + 0.178)
      box(pewter, 226 * x, -24, 226 * z, 12, 7, 137, 0, a + 0.178)
      box(steel, 147 * x, -1, 147 * z, 23.5, 42, 34, 0, a)
      box(heat, 145 * x, -22, 145 * z, 18, 4, 33, 4, a)
      services.blade(a)
    }
    for (let j = 0; j < 10; j++) {
      const a = (j * two) / 10,
        x = Math.sin(a),
        z = Math.cos(a)
      box(navy, 228 * x, -21, 228 * z, 24, 46, 172, 0, a)
      box(clay, 228 * x, -45, 228 * z, 15, 5, 115, 0, a)
      box(amber, 218 * x, -47.8, 218 * z, 5, 0.4, 72, 4, a)
    }
    tier = 0
  }
  function kiln(w, h) {
    const r = w * 0.5
    ring(charcoal, r * 0.72, 0, h * 0.974)
    ring(blue, r * 1.357, -h * 0.237, h * 0.461, 'skirt')
    ring(navy, r * 1.44, -h * 0.437, h * 0.105, 'skirt')
    ring(navy, r * 0.784, h * 0.35, h * 0.254, 'funnel')
    ring(red, r * 0.823, h * 0.424, 56)
    ring(pewter, r * 0.857, h * 0.479, 29)
    ring(charcoal, r * 0.769, h * 0.49, 12)
    ring(heat, r * 0.679, h * 0.499, 1.15, 'drum', 4)
    ring(charcoal, r * 0.621, h * 0.4997, 0.35)
    radial(steel, r * 0.66, h * 0.4997, 13, 0.48, r * 0.335, 36)
    for (let j = 0; j < 10; j++) {
      const a = (j * two) / 10
      const x = Math.sin(a) * r * 0.767,
        z = Math.cos(a) * r * 0.767
      pipe(j % 2 === 0 ? steel : pewter, x, -64, z, 53, h * 0.831)
      pipe(navy, x, h * 0.294, z, 62, 44)
      pipe(red, x, h * 0.126, z, 58, 72)
      if (j % 2 === 0) {
        pipe(amber, x, h * 0.354, z, 21, 9, 2)
        flare(x, h * 0.357, z, amber)
      }
    }
    for (const t of [-0.322, -0.123, 0.089, 0.286]) {
      ring(steel, r * 0.965, t * h, 28)
      ring(navy, r * 0.956, t * h + 23, 19, 'drum', 1)
      ring(clay, r * 0.975, t * h + 34, 5)
    }
  }
  function spindle(w, h, kind) {
    const r = w * 0.5
    if (kind === 'lift') {
      // Only the latest section of the tether is a traversable volume.
      // Segments above thin into the atmosphere on the way to the orbit.
      for (const side of both) {
        pipe(steel, side * 39, 0, 0, 24, h, 6)
        // Low-detail sill and rail heads remain even if the optional
        // near equipment cannot be downloaded.
        for (const guide of both) box(steel, side * 13.66, 0, guide * 28.95, 2.19, h, 6.39)
        for (const hand of both) pipe(steel, side * 22, 0, hand * 35, 13, h, 6)
      }
      for (let j = 0; j < 20; j++) {
        const y = h * (j / 20 - 0.485)
        ring(steel, r * 0.831, y, 53, 'thimble')
        ring(charcoal, r * 0.847, y + 21, 11, 'thimble')
        ring(amber, r * 0.858, y + 24, 1.86, 'thimble', 2)
      }
      return
    }
    ring(blue, r * 0.889, 0, h)
    const shaft = kind === 'shaft'
    radial(steel, r * 0.814, 0, r * 0.327, h * 0.96, r * (shaft ? 0.148 : 0.267), 12)
    radial(navy, r * 0.868, 0, r * 0.196, h * 0.827, r * 0.091, 12)
    radial(gold, r * (shaft ? 0.887 : 0.92), 0, r * 0.039, h * 0.697, r * 0.039, 12)
    for (let j = 0; j < 4; j++) {
      const y = h * (j - 1.5) * 0.246
      ring(shaft ? navy : pewter, r, y + h * 0.044, 0.018 * h)
      ring(shaft && j % 2 ? charcoal : red, r, y - h * 0.048, 0.022 * h)
      if (shaft) {
        const frame = cell.matrix.clone().multiply(new T.Matrix4().makeTranslation(0, y, 0))
        platforms.push({ frame, bay: ++bay })
        ring(charcoal, r * 0.992, y, h * 0.077, 'drum', 1)
        radial(steel, 0.991 * r, y, 1.6, h * 0.073, 2.53, 24, 0, 0.5)
        ring(navy, r * 0.997, y - 9.62, 1.6)
        bay++
      } else {
        ring(charcoal, r * 0.998, y, h * 0.077, 'drum', 1)
        radial(aqua, 0.989 * r, y, r * 0.095, 3, r * 0.022, 24, 3)
      }
    }
  }
  const kit = { box, pod, pipe, bar, flare, put }
  const dock = shipways(kit)
  const { plant, quay } = headworks(kit)
  for (const {
    kind,
    center,
    size: [w, h, d],
    turn = 0,
    lean = 0,
  } of plan.parts) {
    bay++
    cell.position.fromArray(center)
    cell.rotation.set(0, turn, lean, 'YZX')
    cell.updateMatrix()
    tier = 0
    switch (kind) {
      case 'dock':
        quay(w, h, d, cell.position, plan.datum)
        break
      case 'anchor':
      case 'gantry':
      case 'digestor':
        plant(w, h, d, kind, cell.position, plan.datum)
        break
      case 'abutment':
        dock.tower(w, h, d, cell.position.y, bridgeSeat(plan.parts, center, h))
        break
      case 'cablecar':
        carriers.push({ matrix: cell.matrix.clone(), w, h, d, rope: true })
        dock.run(w, h, d, kind)
        break
      case 'ribbon':
      case 'rimway':
      case 'stays':
      case 'trunk':
      case 'hanger':
        dock.run(w, h, d, kind)
        break
      case 'rack':
        dock.run(rackEnd(w, h, d), h, d, kind)
        break
      case 'quay':
      case 'mast':
      case 'hawser':
      case 'derrick':
        dispatch(w, h, d, kind)
        break
      case 'dynamo':
        dynamoBay = bay
        dynamo()
        break
      case 'span':
        span(w, h, d)
        break
      case 'shore':
      case 'fin':
      case 'rail':
        shore(w, h, d, kind)
        break
      case 'foot':
      case 'silo':
      case 'mill':
        pier(w, h, d, kind)
        break
      case 'collector':
        // Collision shoulders for the same casting.
        break
      case 'kiln':
        ovens.push({ bay, center })
        kiln(w, h)
        // The moulded shell replaces only its own hull, leaving the
        // access platforms on a separate bay at either level of detail.
        bay++
        tier = 1
        services.liner()
        tier = 0
        break
      case 'lift':
      case 'shaft':
      case 'spire':
        spindle(w, h, kind)
        break
      default:
        collar(w, h, kind)
        if (kind === 'crown') {
          tier = 1
          crownFrame(cell.matrix, h, kit, (matrix) => ceiling.push({ matrix, bay: ++bay }))
        }
    }
  }
  const near = [],
    cast = [],
    flywheel = new T.Group()
  root.add(flywheel)
  const color = new T.Color()
  for (const { shape, tier, rows } of batches.values()) {
    const geometry = parts[shape]()
    const mesh = new T.InstancedMesh(geometry, material, rows.length)
    const plate = new Float32Array(rows.length * 2)
    for (const [i, { matrix, c, code }] of rows.entries()) {
      const seed = (i * 0.61803398875) % 1
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.set(c).multiplyScalar(0.935 + 0.13 * seed))
      plate[i * 2] = code + (tier === 2 ? 20 : 0)
      plate[i * 2 + 1] = seed
    }
    geometry.setAttribute('plate', new T.InstancedBufferAttribute(plate, 2))
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Terminal ' + shape + ' ' + tier
    if (tier) near.push(mesh)
    else cast.push(mesh)
    if (tier !== 2) bays.pack(mesh, rows)
    if (tier === 2) flywheel.add(mesh)
    else root.add(mesh)
    objects.push(mesh)
  }
  const motor = plan.parts.find((p) => p.kind === 'dynamo')
  if (motor) flywheel.position.fromArray(motor.center)
  return {
    root,
    near,
    cast,
    marks,
    fixtures,
    bays,
    ovens,
    ceiling,
    platforms,
    fins,
    carriers,
    flywheel,
    dynamoBay,
    dispose() {
      for (const m of objects) {
        m.geometry.dispose()
        m.dispose()
      }
    },
  }
}
