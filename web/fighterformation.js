// A single target and collision sphere for each squadron. The number of
// hulls comes from the same damage accounting as the server flight bay.
// All coordinates below are fractions of the squadron's 82 m envelope.
import * as T from 'three'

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

// At a few pixels across keep a swept wing, a nose and a raised spine.
// One draw call for the complete formation at this distance.
function silhouette() {
  const geometry = new T.BufferGeometry()
  const corners = [
    [0.83, 0, 0],
    [-0.68, 0.19, 0],
    [-0.68, -0.19, 0],
    [-0.12, 0, 0.2],
    [-0.17, 0, -0.21],
    [-0.38, 0.87, 0.03],
    [-0.38, -0.87, 0.03],
    [-0.54, 0.84, 0.04],
    [-0.54, -0.84, 0.04],
  ]
  const faces = [
    0, 3, 1, 0, 2, 3, 3, 2, 1, 0, 1, 4, 0, 4, 2, 4, 1, 2, 0, 5, 3, 3, 5, 7, 3, 7, 1, 0, 3, 6, 3, 8, 6, 3, 2, 8,
  ]
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      faces.flatMap((i) => corners[i]),
      3,
    ),
  )
  geometry.computeVertexNormals()
  return geometry
}
const distant = silhouette()
const highContrast = new T.MeshStandardMaterial({
  color: 0x8698a7,
  metalness: 0.47,
  roughness: 0.62,
  emissive: 0x0d212a,
  side: T.DoubleSide,
})

// Instanced twin plumes exit the actual nozzles on the original glider
// meshes. Throttle is derived from the actor's public velocity wake.
const jet = new T.CylinderGeometry(0.075, 0.015, 1, 8, 1, true).rotateZ(-Math.PI / 2).translate(-0.5, 0, 0)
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
  const { radius, center, geometries } = casting
  const max = type.stats.count
  const near = new T.Group(),
    far = new T.Group()
  const engines = plasma()
  function instances(parent, geometry, paint, copies = 1) {
    const mesh = new T.InstancedMesh(geometry, paint, max * copies)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1.12)
    parent.add(mesh)
    return mesh
  }
  near.rotation.x = far.rotation.x = -Math.PI / 2
  const hulls = geometries.map((g) => instances(near, g, material))
  const outline = instances(far, distant, highContrast)
  const lights = instances(near, jet, engines, 2)
  const place = new T.Matrix4()
  const at = new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z)
  const front = new T.Matrix4()
  let current = -1
  function read(e) {
    const n = squadronCount(e, type)
    if (n === current) return
    current = n
    const stations = squadronStations(n, max)
    for (const [i, station] of stations.entries()) {
      const { x, y, z, radius: r } = station
      place.makeScale(r, r, r).setPosition(x, y, z)
      outline.setMatrixAt(i, place)
      const unit = r / radius
      place.makeScale(unit, unit, unit).setPosition(x, y, z).multiply(at)
      for (const mesh of hulls) mesh.setMatrixAt(i, place)
      for (const side of [0, 1]) {
        front.makeTranslation(-1.353, side ? 0.179 : -0.179, 0).premultiply(place)
        lights.setMatrixAt(i * 2 + side, front)
      }
    }
    for (const mesh of [...hulls, lights, outline]) {
      mesh.count = mesh === lights ? n * 2 : n
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  return {
    near,
    far,
    read,
    size: () => current,
    thrust(power) {
      engines.uniforms.throttle.value = T.MathUtils.clamp(power || 0, 0, 1)
    },
    dispose() {
      // Geometry/skin belong to the shared casting cache.
      for (const mesh of [...hulls, lights, outline]) mesh.dispose()
      engines.dispose()
    },
  }
}
