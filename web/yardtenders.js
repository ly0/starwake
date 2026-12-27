// Visual traffic at the terminal. A shared clock gives flight crews the
// same formation when they approach from opposite sides of the harbour.
// No targeting, inventory or service state depends on these survey boats.
import * as T from 'three'
import { offsetPoint } from './geodesy.js'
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
  const path = (out, x) => {
    const a = mod(x / span) * n,
      i = Math.min(n - 1, Math.floor(a))
    return out.lerpVectors(knots[i], knots[i + 1], a - i)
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
const steps = 12
function wakes(count) {
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * steps * 4 * 3), 3)
  pos.setUsage(T.DynamicDrawUsage)
  const uv = [],
    ix = []
  for (let i = 0; i < 2 * count; i++)
    for (let j = 0; j < steps; j++) {
      const k = (i * steps + j) * 2
      uv.push(-1, j / (steps - 1), 1, j / (steps - 1))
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
        float beam=exp(-26.*life), plume=exp(-3.65*u*u)*pow(1.-life,1.67);
        gl_FragColor=vec4(mix(vec3(.71,.8,.867),vec3(.248,.629,1.),beam),
          slip.z*(beam*.78+.112)*plume);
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

export function tenders(c, mesh, root) {
  const routes = tenderWays().filter((route) => feasible(c, route))
  const traces = wakes(mesh.instanceMatrix.count)
  root.add(traces.mesh)
  const p = new T.Vector3(),
    sample = new T.Vector3(),
    offset = new T.Vector3()
  const basis = new T.Vector3(),
    dir = new T.Vector3()
  function update(time, eye) {
    let i = 0
    for (const route of routes) {
      const { squadrons, speed, count, span } = route
      for (let g = 0; g < squadrons; g++)
        for (let j = 0; j < count; j++) {
          const along = time * speed + (g / squadrons + 0.169) * span - j * 89
          const matrix = surveyBoat(route, j, along, p)
          if (p.distanceToSquared(eye) > 1.25e8) continue
          mesh.setMatrixAt(i, matrix)
          if (c.chart.air > 0.04) {
            for (const s of [-1, 1]) {
              const row = 2 * i + (s > 0 ? 1 : 0)
              for (let q = 0; q < steps; q++) {
                const life = q / (steps - 1)
                const pose = surveyBoat(route, j, along - speed * life * 2.12, sample)
                offset.set(s * 7.7, 0, 11).applyMatrix4(pose)
                dir.setFromMatrixColumn(pose, 2)
                basis
                  .subVectors(eye, offset)
                  .cross(dir)
                  .normalize()
                  .multiplyScalar(2.36 + 10.94 * life)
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
    mesh.count = i
    mesh.visible = i > 0
    if (i) mesh.instanceMatrix.needsUpdate = true
  }
  return {
    update,
    dispose() {
      root.remove(traces.mesh)
      traces.dispose()
      root.remove(mesh)
      mesh.geometry.dispose()
      mesh.dispose()
    },
  }
}
