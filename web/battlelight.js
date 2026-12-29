import * as T from 'three'

// The lighting rig belongs to a scene. A material may also be used by an
// inventory turntable or a dock preview in the very same animation frame.
// Camera space keeps a glint stable when the eye or a struck hull turns.
const limit = 10
const fields = new WeakMap()
const dark = new Float32Array(4 * limit)
export function incidentLight(scene) {
  return fields.get(scene)?.exposure || 0
}
export function expandingFront(scene) {
  const front = fields.get(scene)?.front
  return front?.strength > 0 ? front : null
}
export function fireUniforms() {
  const count = { value: 0 },
    lamps = { value: dark },
    power = { value: dark }
  return {
    use(scene) {
      const field = fields.get(scene)
      count.value = field?.count || 0
      lamps.value = field?.lamps || dark
      power.value = field?.power || dark
    },
    wire(shader) {
      Object.assign(shader.uniforms, { flashCount: count, flashPos: lamps, flashColor: power })
      shader.fragmentShader =
        `uniform int flashCount;
         uniform vec4 flashPos[${limit}], flashColor[${limit}];
        ` + shader.fragmentShader
    },
  }
}

// The point is just above the actual contact on the exposed side of
// the plates. Range is finite. Grazing highlights depend on roughness
// and the normal map, rather than tinting the whole visible ship.
export const reflectedFire = `
  if (flashCount > 0) {
    vec3 metal = mix(vec3(.045),diffuseColor.rgb,metalnessFactor);
    float focus = mix(140.,9.,clamp(roughnessFactor,0.,1.));
    for (int i=0;i<${limit};++i) {
      if (i>=flashCount) break;
      vec3 d=flashPos[i].xyz+vViewPosition;
      float r2=dot(d,d);
      float dist=r2*flashPos[i].w;
      if(dist>=1.)continue;
      vec3 incoming=d*inversesqrt(max(.000000001,r2));
      float n=dot(normal,incoming);
      float light=clamp((n+.08)/1.08,0.,1.);
      vec3 b=incoming+look;
      float spec=pow(max(.00001,dot(normal,b)*inversesqrt(max(.0001,dot(b,b)))),focus);
      float attenuation=(1.-dist)*(1.-dist)/(1.+12.*dist);
      vec3 fresnel=mix(metal,vec3(1.),glancing*.73);
      vec3 response=diffuseColor.rgb*(1.4-.62*metalnessFactor)+fresnel*spec*(focus*.17+3.);
      outgoingLight+=flashColor[i].rgb*attenuation*response*light;
    }
  }
`

export function flashBank(scene) {
  const point = new T.Vector3(),
    color = new T.Color()
  const field = {
    count: 0,
    exposure: 0,
    front: { strength: 0, sphere: new T.Vector4() },
    lamps: new Float32Array(4 * limit),
    power: new Float32Array(4 * limit),
  }
  fields.set(scene, field)
  let camera,
    peak = 0,
    last = 0
  function start(cam) {
    camera = cam
    peak = field.count = field.front.strength = 0
  }
  function lamp(pos, axis, tint, radius, intensity) {
    if (!camera || intensity < 0.046 || radius <= 0) return
    point.copy(pos)
    if (axis) point.addScaledVector(axis, radius * 0.12)
    point.applyMatrix4(camera.matrixWorldInverse)
    const depth = -point.z
    if (depth <= -radius) return
    const m = camera.projectionMatrix.elements
    if (
      Math.abs(point.x * m[0] + point.z * m[8]) > depth + (m[0] + 1) * radius ||
      Math.abs(point.y * m[5] + point.z * m[9]) > depth + (m[5] + 1) * radius
    )
      return
    // Select by apparent incident energy. An arbitrarily large remote
    // fleet cannot add uniforms, lights, programs or shadow passes.
    const rank = (intensity * radius) / Math.max(radius * 0.9, depth)
    peak = Math.max(peak, rank)
    const { lamps, power } = field
    let slot = field.count
    if (slot >= limit) {
      slot = 0
      for (let i = 1; i < limit; i++) if (power[i * 4 + 3] < power[slot * 4 + 3]) slot = i
      if (rank <= power[slot * 4 + 3]) return
    } else field.count++
    const k = slot * 4
    point.toArray(lamps, k)
    lamps[k + 3] = 1 / (radius * radius)
    color.setHex(tint).multiplyScalar(intensity).toArray(power, k)
    power[k + 3] = rank
  }
  function front(pos, size, age) {
    if (!camera || size < 0.72 || age <= 0.016 || age > 0.434) return
    const phase = Math.min(1, (age - 0.016) * 2.4)
    const radius = size * 0.9 * (0.16 + 1.56 * (1 - (1 - phase) ** 1.43))
    point.copy(pos).applyMatrix4(camera.matrixWorldInverse)
    const depth = -point.z
    if (depth < radius * 1.12 || depth > camera.far) return
    const m = camera.projectionMatrix.elements
    if (
      Math.abs(point.x * m[0] + point.z * m[8]) > depth + (m[0] + 1) * radius ||
      Math.abs(point.y * m[5] + point.z * m[9]) > depth + (m[5] + 1) * radius
    )
      return
    const scale = (size * m[5]) / depth
    const strength = Math.min(0.018, 0.025 * scale) * T.MathUtils.smoothstep(phase, 0, 0.126) * (1 - phase)
    if (strength < 0.0012 || strength <= field.front.strength) return
    field.front.strength = strength
    field.front.sphere.set(point.x, point.y, point.z, radius)
  }
  function finish(t, activity) {
    // The envelope is slow. It must not pump exposure on every shot.
    const dt = Math.max(0, Math.min(0.2, t - last))
    last = t
    const target = Math.min(1, activity * 0.078 + peak * 0.23)
    const speed = target > field.exposure ? 3.6 : 1.4
    field.exposure =
      camera && dt < 0.2 ? T.MathUtils.damp(field.exposure, target, speed, dt) : camera ? target : 0
    if (field.exposure < 0.001) field.exposure = 0
  }
  return { start, lamp, front, finish }
}
