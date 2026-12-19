// The annular collector on each working face draws a twisting filament
// toward its throat. Every vertex remains in the collector's 3D frame.
// All deployed emitters on one ship share a draw and one shader.
import * as T from 'three'
import { crucible } from './crucible.js'

const tau = 2 * Math.PI
function field() {
  const pos = [],
    flux = [],
    index = []
  function strip(size, count, fn) {
    for (let i = 0; i <= count; ++i) {
      for (let j = 0; j < size; ++j) {
        const [x, y, z, strength, core] = fn(i / count, j)
        if (i && j) {
          const k = pos.length / 3
          index.push(k - size - 1, k - size, k, k - size - 1, k, k - 1)
        }
        pos.push(x, y, z)
        flux.push(strength, core)
      }
    }
  }
  // Annular meniscus and a shallow volume just inside the raised rim.
  const cup = [
    [0.16, 0, 0.62, 0.46],
    [0.49, 0.34, 0.55, 0.45],
    [0.31, 0.67, 0.48, 0.16],
    [0.14, 0.93, 0.7, 0.25],
    [0.05, 1.34, 0.103, 0.065],
    [0.04, 2.1, 0, 0],
  ]
  strip(cup.length, 42, (u, j) => {
    const [x, r, a, b] = cup[j]
    return [x, r * Math.cos(tau * u), r * Math.sin(tau * u), a, b]
  })
  for (let j = 0; j < 5; j++) {
    const start = (tau * j) / 5
    strip(3, 37, (u, k) => {
      const a = start + tau * (0.82 * u + 0.093 * u * u),
        x = 0.25 + 4.38 * u
      const r = 0.88 + u * (1.08 + Math.sin(start + u * tau) * 0.29) + (k - 1) * (0.18 + 0.07 * u)
      return [x, Math.cos(a) * r, Math.sin(a) * r, k === 1 ? 0.52 * (1 - u * u) : 0, 0]
    })
  }
  // The centre line fades into independent nested helices.
  const cross = [
    [0, 0.16, 0.18],
    [0.16, 0.19, 0.25],
    [0.47, 0.064, 0.056],
    [1, 0, 0],
  ]
  strip(cross.length, 24, (u, j) => {
    const [v, r, e] = cross[j]
    return [0.18 + v * 3.9, Math.cos(tau * u) * r, Math.sin(tau * u) * r, e, e * 0.83]
  })
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  mesh.setAttribute('flux', new T.Float32BufferAttribute(flux, 2))
  mesh.setIndex(index)
  return mesh
}

let glass
export function kilnLight(parent, bearings) {
  const entries = bearings.flatMap((b, i) => (b.inlet ? [{ b, i }] : []))
  const color = new T.Color(entries[0].b.tint).convertLinearToSRGB()
  const uniforms = { phase: { value: 0 }, heat: { value: 0 }, color: { value: color } }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute vec2 flux;
      varying vec2 intensity;
      uniform float phase;
      void main() {
        vec3 p=position;
        float a=-phase*2.+float(gl_InstanceID)*1.57;
        mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
        p.yz=spin*p.yz;
        float pulse=sin(phase*6.+p.x*6.+float(gl_InstanceID)*2.9);
        intensity=flux*(.80+.19*pulse);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform float heat;
      uniform vec3 color;
      varying vec2 intensity;
      void main() {
        vec3 c=heat*(color*intensity.x+vec3(1.)*intensity.y);
        gl_FragColor=vec4(c, min(1.,max(c.r,max(c.g,c.b))));
      }`,
  })
  const batch = new T.InstancedMesh((glass ??= field()), material, entries.length)
  batch.userData.collectors = true
  batch.name = 'Induction filaments'
  batch.boundingSphere = new T.Sphere(new T.Vector3(), 6.9)
  batch.raycast = () => {}
  batch.renderOrder = 7
  batch.visible = false
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(batch)
  const furnace = crucible(
    parent,
    bearings.find((b) => b.reactor),
  )
  const forward = new T.Vector3(1, 0, 0)
  const point = new T.Vector3(),
    direction = new T.Vector3(),
    scale = new T.Vector3()
  const orientation = new T.Quaternion(),
    matrix = new T.Matrix4()
  let previous = -1
  return {
    display(t, joints, turn) {
      furnace?.set(t, turn)
      batch.visible = t > 0.66
      if (!batch.visible) return
      uniforms.phase.value = (turn * tau) / 8
      if (t === previous) return
      previous = t
      uniforms.heat.value = T.MathUtils.smoothstep(t, 0.66, 0.97)
      entries.forEach(({ b, i }, k) => {
        const rotation = joints[i].quaternion
        point.copy(b.inlet).sub(b.pivot).applyQuaternion(rotation).add(b.pivot)
        direction.set(0, -b.pivot.y, -b.pivot.z).normalize().applyQuaternion(rotation)
        orientation.setFromUnitVectors(forward, direction)
        scale.setScalar(b.radius)
        batch.setMatrixAt(k, matrix.compose(point, orientation, scale))
      })
      batch.instanceMatrix.needsUpdate = true
    },
    dispose() {
      furnace?.dispose()
      batch.dispose()
      material.dispose()
    },
  }
}
