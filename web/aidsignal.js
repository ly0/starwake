// One instanced draw for remote repairs and capacitor pulses. Events
// only arrive after settlement. Aiming, locking and even a live end-cycle
// module are insufficient to generate a beam.
import * as T from 'three'

const limit = 48
const palette = {
  shield: 0x69e7ff,
  armor: 0x87ffc5,
  hull: 0xffcd95,
  power: 0xffde68,
}
const channel = (fx) =>
  fx.effect === 'supply' ? 'power' : fx.parts?.[2] ? 'hull' : fx.parts?.[1] ? 'armor' : 'shield'

function optics(scene) {
  const geometry = new T.InstancedBufferGeometry()
  const surface = new T.PlaneGeometry(1, 1, 48, 1)
  geometry.setIndex(surface.index)
  geometry.setAttribute('position', surface.attributes.position)
  geometry.setAttribute('uv', surface.attributes.uv)
  const arrays = ['startPoint', 'handle1', 'handle2', 'finishPoint', 'spectrum', 'timing'].map((name) => {
    const data = new T.InstancedBufferAttribute(new Float32Array(limit * 3), 3)
    data.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name, data)
    return data
  })
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
      attribute vec3 startPoint,handle1,handle2,finishPoint,spectrum,timing;
      varying vec2 v;
      varying vec3 params,hue;
      void main() {
        float t=uv.x;
        vec3 a=mix(startPoint,handle1,t);
        vec3 b=mix(handle1,handle2,t);
        vec3 c=mix(handle2,finishPoint,t);
        vec3 nearArc=mix(a,b,t),farArc=mix(b,c,t);
        vec3 center=(viewMatrix*vec4(mix(nearArc,farArc,t),1.)).xyz;
        vec3 slope=mat3(viewMatrix)*(farArc-nearArc);
        vec3 flank=normalize(cross(center,slope)+vec3(1.e-8));
        v=vec2(t,uv.y*2.-1.);
        params=timing;
        hue=spectrum;
        float radius=clamp(-center.z*.007,.008,.234);
        gl_Position=projectionMatrix*vec4(center+flank*(v.y*radius),1.);
      }`,
      fragmentShader: `
      varying vec2 v;
      varying vec3 params,hue;
      void main() {
        float age=params.x, offset=params.y, calm=params.z;
        float t=v.x;
        // Two fine filaments entwine around a slowly fading core.
        float phase=24.*t+offset-age*16.*(1.-calm);
        float w=.235*sin(3.14159265*t);
        float cross1=v.y-w*sin(phase),cross2=v.y+w*sin(phase);
        float corona=exp(-5.21*v.y*v.y);
        float filament=exp(-215.*cross1*cross1)+exp(-157.*cross2*cross2);
        float stream=t-age*2.69+offset*.024;
        float trail=exp(-41.*stream*stream)+exp(-62.*(stream+.51)*(stream+.51))*.53;
        float pulse=mix(trail,.19,calm);
        float level=(.26+.66*pulse)*corona+(.26+.42*pulse)*filament;
        float fade=(1.-smoothstep(.46,.895,age))*smoothstep(0.,.043,age);
        vec3 col=mix(hue,vec3(.9,1.,1.),min(.79,.32*filament+.25*pulse));
        gl_FragColor=vec4(col,fade*level*(1.-smoothstep(.72,1.,abs(v.y)))*(1.-.59*calm));
      }`,
    }),
  )
  mesh.name = 'Remote service pulses'
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  mesh.raycast = () => {}
  mesh.visible = false
  scene.add(mesh)
  return { mesh, arrays }
}

const start = new T.Vector3(),
  one = new T.Vector3(),
  two = new T.Vector3()
const local = new T.Vector3(),
  axis = new T.Vector3(),
  outward = new T.Vector3()
const colour = new T.Color(),
  q = new T.Quaternion()

export function aidSignals(scene, canvas) {
  let batch,
    count = 0,
    active = ''
  function emit(origin, normal, radial, end, size, age, seed, calm) {
    if (count >= limit) return
    const distance = origin.distanceTo(end)
    if (distance < 0.005) return
    const step = Math.min(distance * 0.12, size * 0.29)
    one
      .copy(origin)
      .addScaledVector(normal, step * 0.81)
      .addScaledVector(radial, step * 0.24)
    two.lerpVectors(origin, end, 0.61).addScaledVector(radial, Math.min(size * 0.45, distance * 0.156))
    batch ??= optics(scene)
    const [a, b, c, d, tint, timing] = batch.arrays
    a.setXYZ(count, origin.x, origin.y, origin.z)
    b.setXYZ(count, one.x, one.y, one.z)
    c.setXYZ(count, two.x, two.y, two.z)
    d.setXYZ(count, end.x, end.y, end.z)
    tint.setXYZ(count, colour.r, colour.g, colour.b)
    timing.setXYZ(count, age, seed, Number(calm))
    count++
  }
  return {
    start() {
      count = 0
      active = ''
      if (batch) batch.mesh.visible = false
    },
    // Projected sources are expressed in ship lengths and rotated in
    // the same local frame on the pilot and all observing clients.
    show(fx, src, art, size, origin, normal, end, age, calm) {
      const lenses = art?.userData.apertures?.()
      const kind = channel(fx)
      colour.setHex(palette[kind])
      const previous = count
      if (lenses?.length) {
        local.subVectors(end, src.position).normalize().applyQuaternion(q.copy(src.quaternion).invert())
        let first = -1,
          second = -1,
          best = -Infinity,
          next = -Infinity
        for (let i = 0; i < lenses.length; i++) {
          const score = lenses[i].radial.dot(local)
          if (score > best) {
            second = first
            next = best
            first = i
            best = score
          } else if (score > next) {
            second = i
            next = score
          }
        }
        // Use only the exposed side. Sending from a far-side head would
        // drive the stream straight through the pressure hull.
        for (const index of [first, second]) {
          if (index < 0 || (index === second && (calm || next < -0.016))) continue
          const aperture = lenses[index]
          start.copy(aperture.point).multiplyScalar(size).applyQuaternion(src.quaternion).add(src.position)
          axis.copy(aperture.aim).applyQuaternion(src.quaternion)
          outward.copy(aperture.radial).applyQuaternion(src.quaternion)
          emit(start, axis, outward, end, size, age, index * 0.87, calm)
        }
      } else emit(origin, normal, normal, end, size, age, fx.seq % 5, calm)
      if (count > previous) active = kind + (lenses?.length ? '/optics' : '/surface')
    },
    finish() {
      if (count) {
        batch.mesh.visible = true
        batch.mesh.geometry.instanceCount = count
        for (const data of batch.arrays) data.needsUpdate = true
      }
      if (!canvas) return
      if (active) {
        if (canvas.dataset.service !== active) canvas.dataset.service = active
      } else if (canvas.dataset.service) delete canvas.dataset.service
    },
  }
}
