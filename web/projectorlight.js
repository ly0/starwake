// A surgical head has a real opening. The dish, its converging rays
// and the focal rings all use the same bearing and lens coordinates
// as its steel. No part of this optic tracks the viewer.
import * as T from 'three'

// A surface of revolution around the local +X beam. All emitters on
// one ship share an instance buffer and one additive draw.
function optics() {
  const pos = [],
    ink = [],
    index = []
  const n = 48
  function turn(profile) {
    const start = pos.length / 3
    for (const [i, [x, r, core, haze]] of profile.entries()) {
      for (let j = 0; j < n; j++) {
        const a = (Math.PI * 2 * j) / n
        pos.push(x, r * Math.cos(a), r * Math.sin(a))
        ink.push(core, haze)
        if (!i) continue
        const p = start + i * n + j,
          q = start + i * n + ((j + 1) % n)
        index.push(p - n, q - n, p, q - n, q, p)
      }
    }
  }
  // Lens plane and recessed inner ring
  turn([
    [0.095, 0, 0.01, 0.05],
    [0.095, 0.32, 0.1, 0.27],
    [0.095, 0.45, 0.79, 0.48],
    [0.095, 0.52, 0.15, 0.31],
    [0.095, 0.77, 0.018, 0.28],
    [0.095, 0.951, 0.26, 0.6],
    [0.095, 1, 1, 0.89],
    [0.095, 1.063, 0.074, 0.47],
    [0.095, 1.34, 0, 0.23],
    [0.095, 2.13, 0, 0],
  ])
  // Two translucent bundles meet in the air in front of the aperture.
  for (const [r, strength] of [
    [1, 1],
    [0.48, 0.55],
  ]) {
    turn([
      [0.02, r, 0.076, 0.17 * strength],
      [0.51, r * 0.72, 0.032, 0.075 * strength],
      [1.42, r * 0.205, 0.047, 0.086 * strength],
      [1.79, 0.027, 0.34, 0.27 * strength],
      [1.89, 0.031, 0.13, 0.22 * strength],
      [2.96, r * 0.085, 0, 0],
    ])
  }
  for (const [x, radius] of [
    [1.18, 0.39],
    [1.78, 0.15],
  ]) {
    turn([
      [x, 0, 0.11, 0.19],
      [x, radius * 0.77, 0.14, 0.24],
      [x, radius, 0.58, 0.4],
      [x, radius * 1.12, 0.026, 0.21],
      [x, radius * 2.5, 0, 0],
    ])
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('ink', new T.Float32BufferAttribute(ink, 2))
  geo.setIndex(index)
  return geo
}
const glass = optics()

export function projectorLight(parent, bearings) {
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { exposure: { value: 0 } },
    vertexShader: `
      attribute vec2 ink;
      varying vec2 colour;
      void main() {
        colour=ink;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 colour;
      uniform float exposure;
      void main() {
        vec3 ray=exposure*(vec3(.72,1.,.993)*colour.x+vec3(.037,.65,1.)*colour.y);
        gl_FragColor=vec4(ray,min(ray.b,1.));
      }`,
  })
  const batch = new T.InstancedMesh(glass, material, bearings.length)
  batch.name = 'Triage focal rings'
  batch.userData.projectors = true
  batch.raycast = () => {}
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.boundingSphere = new T.Sphere(new T.Vector3(), 6.8)
  batch.visible = false
  batch.renderOrder = 7
  parent.add(batch)
  const centers = bearings.map((b) => b.lens.clone().sub(b.pivot))
  const sources = bearings.map(() => ({
    point: new T.Vector3(),
    aim: new T.Vector3(),
    radial: new T.Vector3(),
  }))
  const scale = new T.Vector3(),
    head = new T.Vector3()
  const matrix = new T.Matrix4(),
    direction = new T.Quaternion()
  return {
    sources,
    display(t, joints) {
      // Don't illuminate an inward pointing dish or light through the hull.
      batch.visible = t > 0.63
      if (!batch.visible) return
      material.uniforms.exposure.value = T.MathUtils.smoothstep(t, 0.63, 0.98)
      for (let i = 0; i < joints.length; i++) {
        const { pivot, axis, sweep, radius } = bearings[i]
        const q = joints[i].quaternion
        head.copy(centers[i]).applyQuaternion(q).add(pivot)
        direction.setFromAxisAngle(axis, -sweep).premultiply(q)
        const progress = Math.abs(direction.w)
        scale.setScalar(radius * T.MathUtils.smoothstep(progress, 0.965, 0.999))
        batch.setMatrixAt(i, matrix.compose(head, direction, scale))
        // In the same calibrated frame as the rigid muzzle sockets.
        const out = sources[i]
        out.aim.set(1, 0, 0).applyQuaternion(direction)
        out.point
          .copy(head)
          .addScaledVector(out.aim, radius * 1.79)
          .multiplyScalar(parent.scale.x / 10)
        out.radial.set(0, head.y, head.z).normalize()
      }
      batch.instanceMatrix.needsUpdate = true
    },
    dispose() {
      batch.dispose()
      material.dispose()
    },
  }
}
