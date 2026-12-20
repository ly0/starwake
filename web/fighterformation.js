// A single target and collision sphere for each squadron. The number of
// hulls comes from the same damage accounting as the server flight bay.
// All coordinates below are fractions of the squadron's 82 m envelope.
import * as T from 'three'
import { distantFrame } from './fieldrange.js'

export function squadronCount(actor, type) {
  const member = Math.max(1, (type.stats.hp || 0) + (type.stats.armor || 0))
  const capacity = type.stats.count
  if (!Number.isFinite(actor.maxHp)) return 1
  // Partial damage never destroys an extra fighter. A casualty changes
  // the maximum as well as the current strength in the simulation.
  return T.MathUtils.clamp(Math.round(actor.maxHp / member), 0, capacity)
}

export function squadronStations(count, capacity) {
  const spacing = capacity <= 3 ? 0.68 : capacity <= 6 ? 0.485 : capacity <= 9 ? 0.407 : 0.36
  const radius = spacing * 0.434
  const ranks = []
  for (const length of [1, 2, 3, 4, 2]) {
    if (count === 0) break
    const n = Math.min(count, length)
    ranks.push(n)
    count -= n
  }
  const members = []
  for (const [row, width] of ranks.entries()) {
    const x = ((ranks.length - 1) * 0.5 - row) * spacing
    for (let i = 0; i < width; i++) {
      const y = (i - (width - 1) * 0.5) * spacing
      const z = 0.079 * x + 0.03 * (row % 2) + Math.abs(y) * 0.059
      members.push({ x, y, z, radius })
    }
  }
  return members
}

// The market keeps the assemblies selectable. On the flight line they
// never articulate relative to each other. Join the original indexed
// streams once per cached casting, without welding normals across seams.
function flightMesh(casting) {
  if (casting.flightMesh) return casting.flightMesh
  const { geometries, center, radius } = casting
  const n = geometries.reduce((sum, g) => sum + g.attributes.position.count, 0)
  const count = geometries.reduce((sum, g) => sum + g.index.count, 0)
  const hull = new T.BufferGeometry()
  for (const key of ['position', 'normal', 'paint', 'finish']) {
    const src = geometries[0].attributes[key]
    const array = new src.array.constructor(n * src.itemSize)
    let at = 0
    for (const g of geometries) {
      const attr = g.attributes[key]
      array.set(attr.array, at)
      at += attr.array.length
    }
    hull.setAttribute(key, new T.BufferAttribute(array, src.itemSize, src.normalized))
  }
  const triangles = n > 65535 ? new Uint32Array(count) : new Uint16Array(count)
  let i = 0,
    base = 0
  for (const g of geometries) {
    for (const f of g.index.array) triangles[i++] = base + f
    base += g.attributes.position.count
  }
  hull.setIndex(new T.BufferAttribute(triangles, 1))
  hull.computeBoundingBox()
  hull.computeBoundingSphere()
  const vertices = hull.attributes.position.array
  const parts = [
    {
      position: vertices,
      paint: hull.attributes.paint.array,
      metal: hull.attributes.finish.array,
      faces: triangles,
      vertices: n,
    },
  ]
  const reduced = distantFrame({ parts, center, radius }, false, { density: 7, local: true })
  const shape = silhouette(vertices, center, radius)
  return (casting.flightMesh = {
    hull,
    reduced,
    shape,
    dispose() {
      hull.dispose()
      reduced.dispose()
      shape.dispose()
    },
  })
}

// At the horizon each aircraft can be subpixel. Preserve the measured
// wingspan, fuselage length and sweep with a twelve-triangle proxy.
function silhouette(vertices, center, radius) {
  const geometry = new T.BufferGeometry()
  let front = -1,
    tail = 1,
    beam = 0,
    tip = 0,
    high = 0,
    low = 0
  for (let i = 0; i < vertices.length; i += 3) {
    const x = (vertices[i] - center.x) / radius,
      y = Math.abs(vertices[i + 1] - center.y) / radius,
      z = (vertices[i + 2] - center.z) / radius
    front = Math.max(front, x)
    tail = Math.min(tail, x)
    if (y > beam) {
      beam = y
      tip = x
    }
    high = Math.max(high, z)
    low = Math.min(low, z)
  }
  const span = beam
  const chord = beam * 0.192
  const corners = [
    [front, 0, 0],
    [tail * 0.96, chord, 0],
    [tail * 0.96, -chord, 0],
    [0, 0, high],
    [0, 0, low],
    [tip, span, 0],
    [tip, -span, 0],
    [tip - 0.103, beam * 0.87, 0.04],
    [tip - 0.103, -beam * 0.87, 0.04],
  ]
  const faces = [
    0, 3, 1, 0, 2, 3, 3, 2, 1, 0, 1, 4, 0, 4, 2, 4, 1, 2, 0, 5, 3, 3, 5, 7, 3, 7, 1, 0, 3, 6, 3, 8, 6, 3,
    2, 8,
  ]
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      faces.flatMap((i) => new T.Vector3(...corners[i]).clampLength(0, 1).toArray()),
      3,
    ),
  )
  geometry.computeVertexNormals()
  return geometry
}
const inFormation = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.53,
  metalness: 0.28,
  side: T.DoubleSide,
  emissive: 0x07121b,
})
const highContrast = new T.MeshStandardMaterial({
  color: 0x8698a7,
  metalness: 0.47,
  roughness: 0.62,
  emissive: 0x0d212a,
  side: T.DoubleSide,
})

// Instanced twin plumes exit the actual nozzles on the original glider
// meshes. Throttle is derived from the actor's public velocity wake.
const jet = new T.CylinderGeometry(0.075, 0.015, 1, 8, 1, true)
  .rotateZ(-Math.PI / 2)
  .translate(-0.5, 0, 0)
function plasma() {
  return new T.ShaderMaterial({
    uniforms: { throttle: { value: 0 } },
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: `
      uniform float throttle;
      varying float age;
      void main(){
        age=clamp(-position.x,0.,1.);
        vec3 p=position;
        p.x *= .13+throttle*.52;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      uniform float throttle;
      varying float age;
      void main(){
        vec3 hue=mix(vec3(.94,1.65,2.5),vec3(.08,.51,1.7),smoothstep(.0,.5,age));
        gl_FragColor=vec4(hue,(.44+.55*throttle)*pow(1.-age,1.35));
      }
    `,
  })
}

export function squadronVisual(casting, material, type) {
  const { radius, center } = casting
  const { hull, reduced, shape } = flightMesh(casting)
  const max = type.stats.count
  const near = new T.Group(),
    middle = new T.Group(),
    far = new T.Group()
  const engines = plasma()
  function instances(parent, geometry, paint, copies = 1) {
    const mesh = new T.InstancedMesh(geometry, paint, max * copies)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1.12)
    parent.add(mesh)
    return mesh
  }
  near.rotation.x = middle.rotation.x = far.rotation.x = -Math.PI / 2
  const full = instances(near, hull, material)
  const flight = instances(middle, reduced, inFormation)
  const outline = instances(far, shape, highContrast)
  const lights = instances(near, jet, engines, 2)
  const place = new T.Matrix4()
  const at = new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z)
  const front = new T.Matrix4()
  const roll = new T.Euler(0, 0, 0, 'ZYX')
  const scale = new T.Vector3()
  const all = [full, flight, lights, outline]
  let current = -1,
    stations = [],
    time,
    heading = 0,
    pitch = 0,
    drive = 0,
    previous = 0,
    turn = 0,
    heave = 0
  function read(e) {
    setCount(squadronCount(e, type))
  }
  function setCount(n) {
    n = T.MathUtils.clamp(Math.trunc(n), 0, max)
    if (n === current) return
    current = n
    stations = squadronStations(n, max)
    for (const mesh of all) mesh.count = mesh === lights ? n * 2 : n
    assemble()
  }
  function assemble() {
    for (let i = 0; i < current; i++) {
      const { x, y, z, radius: r } = stations[i]
      // A turn reaches the outer stations later. Even a simultaneous full
      // roll, climb and throttle change displaces a centre by < .018 units,
      // less than half the narrowest static clearance (0.04752).
      const rear = 0.6 - 0.59 * x,
        side = 1 - 0.15 * Math.abs(y)
      const dx = -0.008 * drive * rear - 0.005 * turn * y,
        dy = -0.009 * turn * rear,
        dz = 0.008 * (heave * rear - turn * y)
      roll.set(-turn * (0.594 + 0.17 * x) * side, heave * (0.069 + 0.056 * x), -turn * 0.086 * rear)
      place.makeRotationFromEuler(roll).setPosition(x + dx, y + dy, z + dz)
      place.scale(scale.setScalar(r))
      outline.setMatrixAt(i, place)
      flight.setMatrixAt(i, place)
      place.scale(scale.setScalar(1 / radius)).multiply(at)
      full.setMatrixAt(i, place)
      for (let j = 0; j < 2; j++) {
        front.makeTranslation(-1.353, j ? 0.179 : -0.179, 0).premultiply(place)
        lights.setMatrixAt(i * 2 + j, front)
      }
    }
    for (const mesh of all) mesh.instanceMatrix.needsUpdate = true
  }
  function thrust(power, t, yaw = 0, tilt = 0, still = false) {
    const throttle = T.MathUtils.clamp(power || 0, 0, 1)
    engines.uniforms.throttle.value = throttle
    const dt = t - time
    if (!still && dt > 0 && dt < 0.38) {
      const clamp = (x) => T.MathUtils.clamp(x, -1, 1)
      const omega = clamp((Math.sin(yaw - heading) * Math.cos(tilt) * 0.64) / dt)
      const climb = clamp(((tilt - pitch) * 1.34) / dt)
      const burn = clamp(((throttle - previous) * 0.66) / dt)
      const lag = (v, goal) => {
        const val = T.MathUtils.damp(v, goal, 5.5, dt)
        return Math.abs(val) < 0.0001 ? 0 : val
      }
      const a = lag(turn, omega),
        b = lag(heave, climb),
        c = lag(drive, burn)
      if (turn !== a || heave !== b || drive !== c) {
        turn = a
        heave = b
        drive = c
        assemble()
      }
    } else if (turn || heave || drive) {
      turn = heave = drive = 0
      assemble()
    }
    time = t
    heading = yaw
    pitch = tilt
    previous = throttle
  }
  return {
    near,
    middle,
    far,
    aircraft: full,
    read,
    setCount,
    size: () => current,
    thrust,
    dispose() {
      // Geometry/skin belong to the shared casting cache.
      for (const mesh of all) mesh.dispose()
      engines.dispose()
    },
  }
}
