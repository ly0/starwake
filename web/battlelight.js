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

// A bridge looks out through more than the part of the window currently
// in frame. Gather in the ship's axes before clipping the exterior lights.
// Blend neighbouring directions so a shot crossing the bow doesn't pop
// from one window to the next. The three lobes share one material pass.
export function bridgeFire() {
  const count = { value: 0 }
  const angles = new Float32Array(9),
    power = new Float32Array(9)
  const rotation = new T.Quaternion()
  const eye = new T.Vector3(),
    ray = new T.Vector3(),
    tint = new T.Color()
  const lobes = Array.from({ length: 3 }, () => ({
    axis: new T.Vector3(),
    sum: new T.Vector3(),
    energy: new T.Color(0),
    after: new T.Color(0),
  }))
  let last = -Infinity
  function collect(scene, camera, head) {
    const field = fields.get(scene)
    if (!field) {
      count.value = 0
      last = -Infinity
      return
    }
    field.windows = windows
    rotation.copy(camera.quaternion).invert().premultiply(head)
    eye.copy(camera.position)
    for (const l of lobes) {
      l.sum.setScalar(0)
      l.energy.setRGB(0, 0, 0)
    }
  }
  function add(l, gain) {
    l.sum.addScaledVector(ray, gain)
    l.energy.r += tint.r * gain
    l.energy.g += tint.g * gain
    l.energy.b += tint.b * gain
  }
  function sample(pos, hue, radius, intensity) {
    ray.subVectors(pos, eye)
    const d2 = ray.lengthSq()
    const flux = intensity / (1 + (4 * d2) / (radius * radius))
    if (d2 < 1e-10 || flux < 0.002) return
    ray.multiplyScalar(1 / Math.sqrt(d2)).applyQuaternion(rotation)
    // No line of sight through the aft bulkhead or the deck.
    const gain =
      flux * (1 - T.MathUtils.smoothstep(ray.z, 0.06, 0.46)) * T.MathUtils.smoothstep(ray.y, -0.64, -0.21)
    if (!gain) return
    const side = T.MathUtils.smoothstep(Math.abs(ray.x), 0.06, 0.61)
    tint.setHex(hue)
    if (side < 1) add(lobes[0], (1 - side) * gain)
    if (side > 0) add(lobes[ray.x < 0 ? 1 : 2], side * gain)
  }
  function finish(t, enabled) {
    const dt = t - last
    last = enabled ? t : -Infinity
    count.value = 0
    for (const l of lobes) {
      const { energy, sum, after, axis } = l
      const level = Math.max(energy.r, energy.g, energy.b)
      // Scale channels together to preserve the hue and cap energy even
      // when an entire battery discharges in the same simulation step.
      energy.multiplyScalar(6.4 / (0.89 + level))
      const reset = !enabled || dt < 0 || dt > 0.25
      if (reset) after.setRGB(0, 0, 0)
      const rising = energy.r + energy.g + energy.b > after.r + after.g + after.b
      const k = reset ? 1 : 1 - Math.exp(-dt * (rising ? 23 : 8))
      if (level > 0 && sum.lengthSq() > 1e-12) {
        sum.normalize()
        if (!after.r && !after.g && !after.b) axis.copy(sum)
        else axis.lerp(sum, k).normalize()
      }
      if (!enabled) continue
      after.lerp(energy, k)
      if (Math.max(after.r, after.g, after.b) < 0.006) {
        after.setRGB(0, 0, 0)
        continue
      }
      const index = count.value++ * 3
      axis.toArray(angles, index)
      after.toArray(power, index)
    }
  }
  const windows = { sample, finish }
  return {
    collect,
    uniforms: { portCount: count, portAxis: { value: angles }, portPower: { value: power } },
  }
}

export function flashBank(scene) {
  const point = new T.Vector3(),
    color = new T.Color()
  const field = {
    count: 0,
    exposure: 0,
    windows: null,
    front: { strength: 0, sphere: new T.Vector4(), axes: new T.Matrix3(), seed: 0 },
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
    field.windows?.sample(pos, tint, radius, intensity)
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
  // Approximate the beam by its nearest illuminated point and the arc
  // it subtends at the eye. The head cannot light the deck ahead of its
  // real advance, and a short distant segment contributes very little.
  function beam(start, axis, reach, tint, radius, strength) {
    if (!camera || !field.windows || reach <= 0 || strength <= 0) return
    const k = T.MathUtils.clamp(point.copy(camera.position).sub(start).dot(axis), 0, reach)
    point.copy(start).addScaledVector(axis, k)
    const d = Math.max(0.001, point.distanceTo(camera.position))
    const arc = Math.atan2(k, d) + Math.atan2(reach - k, d)
    field.windows.sample(point, tint, radius, strength * arc)
  }
  const basis = new T.Matrix4()
  function front(pos, size, age, rotation, sequence) {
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
    // Keep the thin, broken pressure front in the frame of the hull.
    // A relay or an unlocated flash can still refract without this veil.
    field.front.seed = 0
    if (rotation && Number.isFinite(sequence)) {
      basis.makeRotationFromQuaternion(rotation).transpose().multiply(camera.matrixWorld)
      field.front.axes.setFromMatrix4(basis)
      field.front.seed = 0.1 + (sequence % 128) / 128
    }
  }
  function finish(t, activity) {
    // A bridge must opt in again on every frame. Exterior views and
    // docked previews never accumulate reflections for a hidden seat.
    if (field.windows) {
      field.windows.finish(t, !!camera)
      field.windows = null
    }
    // The envelope is slow. It must not pump exposure on every shot.
    const dt = Math.max(0, Math.min(0.2, t - last))
    last = t
    const target = Math.min(1, activity * 0.078 + peak * 0.23)
    const speed = target > field.exposure ? 3.6 : 1.4
    field.exposure =
      camera && dt < 0.2 ? T.MathUtils.damp(field.exposure, target, speed, dt) : camera ? target : 0
    if (field.exposure < 0.001) field.exposure = 0
  }
  return { start, lamp, beam, front, finish }
}

// The same material can be drawn again by the ship catalogue. Bind
// only the frame of the scene currently being drawn.
const daylight = new WeakMap()
export function illuminateHull(scene, field) {
  if (field) daylight.set(scene, field)
  else daylight.delete(scene)
}
export function hullLighting() {
  const u = {
    hasSun: { value: false },
    sunlightMap: { value: null },
    sunlightFrame: { value: new T.Matrix4() },
    stellarRay: { value: new T.Vector3() },
    planetRay: { value: new T.Vector3() },
    planetAngle: { value: 0 },
    admission: { value: 0 },
  }
  return {
    use(scene) {
      const field = daylight.get(scene)
      u.hasSun.value = !!field
      u.sunlightMap.value = field?.atlas || null
      if (field) {
        u.sunlightFrame.value = field.fromEye
        u.stellarRay.value = field.sun
        u.planetRay.value = field.body
        u.planetAngle.value = field.angle
        u.admission.value = field.strength
      }
    },
    wire(shader) {
      Object.assign(shader.uniforms, u)
      // Only darken the lights that actually arrive from the star.
      // Environment fill and local lamps can still reach an occluded hull.
      const lights = T.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight );
        if(hasSun && dot(directLight.direction,stellarRay)>.99999)
          directLight.color*=mix(.043,1.,solarTransmission);`,
      )
      shader.fragmentShader = sunShader + shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        'float solarTransmission=hasSun?unblocked(-vViewPosition,normal):1.;\n' + lights,
      )
    },
  }
}
const sunShader = `
uniform bool hasSun;
uniform mat4 sunlightFrame;
uniform sampler2D sunlightMap;
uniform vec3 stellarRay,planetRay;
uniform float planetAngle;
uniform float admission;
float unblocked(vec3 viewPoint,vec3 n){
  vec3 q=(sunlightFrame*vec4(viewPoint+n*.070,1.)).xyz;
  if(any(greaterThan(abs(q-.5),vec3(.49))))return 1.;
  vec2 resolution=vec2(textureSize(sunlightMap,0));
  vec2 p=q.xy*resolution-.5;
  ivec2 texel=ivec2(floor(p));
  vec2 st=fract(p);
  float transmission=0.;
  for(int i=0;i<2;i++){
    for(int j=0;j<2;j++){
      float z=texelFetch(sunlightMap,texel+ivec2(i,j),0).r;
      float weight=mix(1.-st.x,st.x,float(i))*mix(1.-st.y,st.y,float(j));
      transmission+=weight*smoothstep(-.00155,-.00045,z-q.z);
    }
  }
  return transmission;
}
`

// Only the stellar rays can be cut by a silhouette in the fleet map.
// Engines, emissive markings and the transient lamps remain independent.
export const orbitalReflection = `
    float visible=solarTransmission;
    vec3 mirror=reflect(-look,normal);
    float rim=smoothstep(-.12,.23,dot(normal,stellarRay));
    float planet=dot(mirror,planetRay);
    float horizon=cos(planetAngle);
    float limb=exp2(-abs(planet-horizon)*39.);
    float cloud=(.47*smoothstep(horizon-.024,horizon+.052,planet)+limb)*smoothstep(.002,.14,planetAngle);
    float lobe=pow(max(.0001,dot(mirror,stellarRay)),mix(86.,9.,roughnessFactor));
    vec3 cool=vec3(.14,.35,.64);
    vec3 sun=vec3(1.,.57,.22)*admission*visible;
    vec3 foil=mix(vec3(.032),diffuseColor.rgb,metalnessFactor);
    vec3 reflection=cool*(.034+.24*cloud)*glancing+sun*rim*glancing*.63;
    outgoingLight+=foil*(cloud*.73*cool+sun*lobe*2.65)*(1.18-roughnessFactor);
    outgoingLight+=reflection*(.42+.84*diffuseColor.rgb);
    outgoingLight+=diffuseColor.rgb*vec3(.012,.023,.048);
`
