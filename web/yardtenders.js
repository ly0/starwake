// Visual traffic at the terminal. A shared clock gives flight crews the
// same formation when they approach from opposite sides of the harbour.
// No targeting, inventory or service state depends on these survey boats.
import * as T from 'three'
import { offsetPoint } from './geodesy.js'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { surveyPaint } from './surveypaint.js'
const two = Math.PI * 2
const mod = (x) => x - Math.floor(x)

// Sample initially at equal metres. Evaluating a new Catmull-Rom arc
// length and Frenet frame for each point of each wake wastes a render.
function track(nodes, speed, squadrons, count) {
  const spline = new T.CatmullRomCurve3(
    nodes.map((p) => new T.Vector3(...p)),
    true,
  )
  spline.arcLengthDivisions = 1536
  const span = spline.getLength()
  const n = Math.ceil(span / 9)
  const knots = spline.getSpacedPoints(n)
  // Uniform cubic B-spline, with a continuous second derivative at
  // every knot and across the loop seam. At 76 m/s, straight chords
  // would kick the lens eight times a second in the narrow turns.
  const path = (out, x) => {
    const a = mod(x / span) * n,
      i = Math.min(n - 1, Math.floor(a))
    const t = a - i, u = 1 - t
    return out.copy(knots[(i + n - 1) % n]).multiplyScalar(u * u * u / 6)
      .addScaledVector(knots[i], (4 - 6 * t * t + 3 * t * t * t) / 6)
      .addScaledVector(knots[i + 1], (4 - 6 * u * u + 3 * u * u * u) / 6)
      .addScaledVector(knots[(i + 2) % n], t * t * t / 6)
  }
  return { knots, path, span, speed, squadrons, count }
}
export function tenderWays() {
  const lower = track(
    [
      [-206, 206, -332],
      [-225, 192, -1123],
      [-243, 179, -1491],
      [-251, 220, -1986],
      [-239, 249, -2556],
      [-255, 293, -3244],
      [-230, 286, -4067],
      [-224, 231, -5030],
      [-198, 238, -5440],
      [-80, 250, -5640],
      [109, 267, -5615],
      [233, 293, -5433],
      [252, 312, -4877],
      [289, 376, -4050],
      [294, 402, -3400],
      [253, 361, -2920],
      [248, 264, -2060],
      [258, 203, -1460],
      [249, 210, -1128],
      [237, 242, -412],
      [210, 283, 42],
      [140, 299, 267],
      [-13, 294, 332],
      [-162, 276, 215],
      [-209, 248, 43],
    ],
    76,
    5,
    2,
  )
  const upper = track(
    Array.from({ length: 18 }, (_, i) => {
      const a = (two * i) / 18
      const r = 2270 + Math.sin(3 * a) * 540
      return [r * Math.sin(a), 2220 + Math.sin(2 * a + 0.5) * 252, -3260 + r * Math.cos(a)]
    }),
    166,
    4,
    3,
  )
  lower.first = 0
  upper.first = lower.squadrons * lower.count
  return [lower, upper]
}
function feasible(c, route) {
  const m = c.chart.terminal,
    b = m.bearing
  const u = Math.cos(b),
    v = Math.sin(b)
  const home = c.chart.sites[0].at
  for (let j = 0; j < route.knots.length; j += 6) {
    const { x, y, z } = route.knots[j]
    const p = offsetPoint(home, x * u - z * v, -x * v - z * u, c.R)
    if (c.level(p) + 115 > y + m.datum) return false
  }
  return true
}

// Sweep a world-space ribbon through the actual previous positions of
// the two jets. A puff at the bend of a flight path stays in that bend.
// Resolve the narrow throat before widening into the condensation trail.
const ages = Array.from({ length: 16 }, (_, i) => (i / 15) ** 2)
const steps = ages.length
function wakes(count) {
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * steps * 4 * 3), 3)
  pos.setUsage(T.DynamicDrawUsage)
  const uv = [],
    ix = []
  for (let i = 0; i < 2 * count; i++)
    for (let j = 0; j < steps; j++) {
      const k = (i * steps + j) * 2
      uv.push(-1, ages[j], 1, ages[j])
      if (j > 0) ix.push(k - 2, k, k - 1, k - 1, k, k + 1)
    }
  geo.setIndex(ix)
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 slip;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        slip=vec3(uv,1.-smoothstep(2100.,6180.,length(eye.xyz)));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 slip;
      void main(){
        #include <logdepthbuf_fragment>
        float u=slip.x,life=slip.y;
        float beam=exp(-33.*life);
        float plume=exp(-4.6*u*u)*pow(max(0.,1.-life),1.67);
        float jet=(.73+.27*cos(430.*life))*beam;
        gl_FragColor=vec4(mix(vec3(.71,.8,.867),vec3(.326,.67,1.),beam),
          slip.z*(jet*.66+.105)*plume*smoothstep(0.,.004,life));
      }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.name = 'K-8 / inspection wakes'
  return {
    mesh,
    pos,
    dispose() {
      mat.dispose()
      geo.dispose()
    },
  }
}

const up = new T.Vector3(0, 1, 0)
const right = new T.Vector3()
const front = new T.Vector3(),
  aft = new T.Vector3(),
  bearing = new T.Vector3()
const m = new T.Matrix4(),
  bank = new T.Matrix4()

// The two ranks are placed along arc length, with a lateral echelon
// around each lead vessel. Nose is -Z in the source mesh.
export function surveyBoat(route, index, range, out) {
  const shift = index === 0 ? 0 : index === 1 ? 32 : -44
  route.path(out, range)
  route.path(front, range + 23)
  route.path(aft, range - 23)
  bearing.subVectors(front, aft).normalize()
  right.crossVectors(bearing, up).normalize()
  const h = front.x - out.x,
    j = front.z - out.z
  const turn = ((out.z - aft.z) * h - (out.x - aft.x) * j) / 529
  m.lookAt(out, front, up).multiply(bank.makeRotationZ(T.MathUtils.clamp(3.82 * turn, -0.618, 0.618)))
  out.addScaledVector(right, shift)
  out.y -= index * 12
  m.setPosition(out)
  return m
}

const spacing = 89
export function surveyRange(route, group, wing, clock) {
  return clock * route.speed + (group / route.squadrons + 0.169) * route.span - wing * spacing
}

// The escort camera flies the same arc as the formation. A straight
// offset behind the tail would cut across the inside of a tight turn.
export function surveyCamera() {
  const direction = new T.Vector3(), ahead = new T.Vector3(), behind = new T.Vector3()
  let at = 0, group = 0, offset = 0, release = 0, duration = 1, paused = false, previousReverse
  return function follow({ route, clock, reverse }, frame, port, eye, aim, held, entry, shadowFocus) {
    const { speed, span, count, squadrons } = route
    const upper = route.first !== 0
    const wing = count - 1
    const pitch = span / squadrons
    const first = surveyRange(route, 0, wing, clock)
    if (entry) {
      // Select a section about to pass the bridge or the western stays.
      const gate = upper ? 9250 : 1850
      group = Math.floor((gate - first) / pitch)
      // When the approach is over open water, use the section
      // passing the opposite set of piers instead.
      const approach = first + group * pitch
      if (upper && approach < 7200) group--
      if (!upper && approach < 540) group += 3
      at = first + group * pitch
      paused = false
      offset = 0
    } else if (previousReverse !== reverse) {
      // A deliberate cut can reframe immediately, even in the middle
      // of the catch-up after a long look at the machinery.
      group = Math.round((at - first) / pitch)
      at = first + group * pitch
      offset = 0
    } else if (paused && !held) {
      // Let the traffic run while held. Match the closest section on
      // release, easing only along the path, including across the seam.
      group = Math.round((at - first) / pitch)
      offset = at - (first + group * pitch)
      release = clock
      duration = 1.5 + 1.9 * Math.abs(offset) / speed
    }
    if (!held) {
      const t = T.MathUtils.clamp(1 - (clock - release) / duration, 0, 1)
      at = first + group * pitch + offset * t * t * (3 - 2 * t)
    }
    previousReverse = reverse
    paused = held
    // Keep the horizon level. The aircraft roll, but the lens follows
    // the local vertical and can safely stop above the stream of jets.
    // Ease back to reveal the scale of the furnace and cable stays.
    // Drive the move from distance, so it holds still on pause too.
    const d = mod(at / span) * span
    const from = upper ? Math.min(Math.abs(d - 2800), Math.abs(d - 8950))
      : Math.min(Math.abs(d - 2440), Math.abs(d - 7470))
    const wide = .5 + .5 * Math.cos(Math.PI * Math.min(1, from / (upper ? 1570 : 1190)))
    const wave = Math.cos(two * 3 * d / span)
    // Cut to the nose of the leader without picking another section.
    const boat = reverse ? 0 : wing
    const centre = reverse ? at + spacing * wing : at
    const trail = reverse ? centre + 42 + 7 * wave
      : centre - (upper ? 65 + 9 * wave : 72 + 15 * wave) - 113 * wide
    surveyBoat(route, boat, trail, eye)
    surveyBoat(route, boat, centre, aim)
    direction.subVectors(route.path(ahead, trail + 28), route.path(behind, trail - 28))
    direction.cross(up).normalize()
    eye.addScaledVector(direction, reverse ? 15 + 5 * wave : upper ? -10 : 11)
    eye.y += (reverse ? 10 : 12) + wave * 2
    frame.copy(port)
    shadowFocus?.copy(aim).applyMatrix4(port)
    if (reverse) {
      aim.addScaledVector(direction, 2)
      aim.y += 4
      return 50
    }
    aim.addScaledVector(direction, upper ? 5 : -5)
    aim.y += upper ? 10 + 21 * wide : 12 + 29 * wide
    return upper ? 49 : 52
  }
}

const surveyParts = { inspection: 1, patrol: 1 }
export const readSurveyCraft = (bytes) => unpackCastings(bytes, surveyParts)
let stock
function foundry() {
  stock ??= modelRequest(new URL('./media/surveycraft.bin', import.meta.url), async (r) =>
    readSurveyCraft(await r.arrayBuffer()),
  ).catch((err) => {
    stock = undefined
    throw err
  })
  return stock
}

// The port always has the small silhouette bundled with the bearings.
// A missing high-detail kit leaves all craft and their wakes in service.
function inspectionFleet(root, capacity, shared) {
  const batches = []
  const detail = new Uint8Array(capacity)
  let finish, closed = false
  const ready = foundry().then((parts) => {
    if (closed) return false
    finish = surveyPaint(shared)
    for (const [key, part] of parts) {
      const geo = castingGeometry(part)
      if (key === 'inspection') {
        // Separate the pressure canopy from the opaque airframe, so
        // the pilots can be seen in profile. Do not reorder the cache.
        const index = new Uint16Array(part.index.length)
        let front = 0, back = index.length
        for (let i = 0; i < index.length; i += 3) {
          const j = part.index[i]
          const pane = part.code[2 * j] === 1 && Math.abs(part.pos[3 * j]) < 2 && part.pos[3 * j + 1] > .5
          const at = pane ? (back -= 3) : front
          if (!pane) front += 3
          index.set(part.index.subarray(i, i + 3), at)
        }
        geo.setIndex(new T.BufferAttribute(index, 1))
        geo.addGroup(0, front, 0)
        geo.addGroup(back, index.length - back, 1)
      }
      const numbers = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
      geo.setAttribute('flightNumber', numbers.setUsage(T.DynamicDrawUsage))
      const mesh = new T.InstancedMesh(geo, key === 'inspection' ? finish : finish[0], capacity)
      mesh.name = 'K-8 / ' + key
      mesh.castShadow = mesh.receiveShadow = true
      mesh.visible = mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.count = 0
      batches[key === 'inspection' ? 1 : 0] = mesh
      root.add(mesh)
    }
    return true
  }).catch(() => false)
  return {
    ready,
    begin() {
      for (const batch of batches) batch.count = 0
    },
    place(i, matrix, range) {
      if (!finish) return false
      const old = detail[i]
      const high = old === 2 ? 248 : 206
      const mid = old ? 876 : 751
      const level = range < high * high ? 2 : range < mid * mid ? 1 : 0
      detail[i] = level
      if (!level) return false
      const batch = batches[level - 1]
      batch.geometry.attributes.flightNumber.setX(batch.count, i)
      batch.setMatrixAt(batch.count++, matrix)
      return true
    },
    end() {
      for (const batch of batches) {
        batch.visible = batch.count > 0
        if (!batch.visible) continue
        batch.instanceMatrix.needsUpdate = true
        batch.geometry.attributes.flightNumber.needsUpdate = true
      }
    },
    dispose() {
      closed = true
      for (const batch of batches) {
        root.remove(batch)
        batch.geometry.dispose()
        batch.dispose()
      }
      if (finish) for (const m of finish) m.dispose()
    },
  }
}

export function tenders(c, mesh, root, shared) {
  const patrols = tenderWays().map((route) => feasible(c, route) ? route : null)
  const routes = patrols.filter(Boolean)
  const traces = wakes(mesh.instanceMatrix.count)
  const fleet = routes.length ? inspectionFleet(root, mesh.instanceMatrix.count, shared) : null
  root.add(traces.mesh)
  const p = new T.Vector3(),
    sample = new T.Vector3(),
    offset = new T.Vector3()
  const basis = new T.Vector3(),
    dir = new T.Vector3()
  function update(time, eye, zoom) {
    let i = 0, distant = 0
    const focus = T.MathUtils.clamp(zoom, 1, 3)
    fleet?.begin()
    for (const route of routes) {
      const { squadrons, speed, count } = route
      for (let g = 0; g < squadrons; g++)
        for (let j = 0; j < count; j++) {
          const along = surveyRange(route, g, j, time)
          const matrix = surveyBoat(route, j, along, p)
          const range = p.distanceToSquared(eye)
          if (range > 1.25e8) continue
          const id = route.first + count * g + j
          if (!fleet.place(id, matrix, range / (focus * focus)))
            mesh.setMatrixAt(distant++, matrix)
          if (c.chart.air > 0.04) {
            for (const s of [-1, 1]) {
              const row = 2 * i + (s > 0 ? 1 : 0)
              for (let q = 0; q < steps; q++) {
                const life = ages[q]
                const pose = surveyBoat(route, j, along - speed * life * 2.12, sample)
                offset.set(s * 7.7, 0, 11).applyMatrix4(pose)
                dir.setFromMatrixColumn(pose, 2)
                basis
                  .subVectors(eye, offset)
                  .cross(dir)
                  .normalize()
                  .multiplyScalar(1.04 + 1.72 * Math.min(1, 29 * life) + 10.94 * life)
                const k = 2 * (steps * row + q)
                traces.pos.setXYZ(k, offset.x + basis.x, offset.y + basis.y, offset.z + basis.z)
                traces.pos.setXYZ(k + 1, offset.x - basis.x, offset.y - basis.y, offset.z - basis.z)
              }
            }
          }
          i++
        }
    }
    traces.mesh.visible = i > 0 && c.chart.air > 0.04
    traces.mesh.geometry.setDrawRange(0, 12 * i * (steps - 1))
    if (traces.mesh.visible) traces.pos.needsUpdate = true
    fleet?.end()
    mesh.count = distant
    mesh.visible = distant > 0
    if (distant) mesh.instanceMatrix.needsUpdate = true
  }
  return {
    update,
    patrols,
    ready: fleet?.ready ?? true,
    dispose() {
      fleet?.dispose()
      root.remove(traces.mesh)
      traces.dispose()
      root.remove(mesh)
      mesh.geometry.dispose()
      mesh.dispose()
    },
  }
}
