import * as T from 'three'

// A strip of light follows each hot return pipe. Project the pipe into
// camera space before broadening it, so an end-on pipe becomes a point
// and bright edges cannot slip off the rotating plate at oblique angles.
const sheet = new T.PlaneGeometry(2, 2)

export function lightPipes(parent, bearings) {
  const material = new T.ShaderMaterial({
    transparent: true,
    // Flight draws over an opaque sky. The gallery is a transparent
    // WebGL canvas over a CSS sky. Accumulate opacity only where the
    // source emits light, or the unlit part of the sprite covers stars.
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { exposure: { value: 0 } },
    vertexShader: `
      varying vec2 v;
      varying float extent;
      void main(){
        mat4 pipe=modelViewMatrix*instanceMatrix;
        vec3 center=pipe[3].xyz;
        vec3 axis=pipe[0].xyz;
        float width=length(pipe[1].xyz);
        float front=length(axis.xy);
        vec2 along=front>0.00001?axis.xy/front:vec2(1.,0.);
        vec2 crosswise=vec2(-along.y,along.x);
        extent=front/max(0.000001,width);
        v=position.xy*vec2(extent+1.,1.);
        vec3 p=center;
        p.xy+=width*(v.x*along+v.y*crosswise);
        p.z+=axis.z*position.x+width*.052;
        gl_Position=projectionMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying vec2 v;
      varying float extent;
      uniform float exposure;
      void main(){
        vec2 q=vec2(max(0.,abs(v.x)-extent),v.y);
        float d=dot(q,q);
        float shoulder=1.-smoothstep(.45,1.,d);
        float rail=exp(-d*57.);
        float glow=exp(-d*5.4);
        float peak=exp(-d*470.);
        vec3 radiance=vec3(1.,.26,.048)*glow*.28+
          vec3(1.,.42,.106)*rail*.47+vec3(1.,.84,.49)*peak*.58;
        vec3 emission=radiance*exposure*shoulder;
        gl_FragColor=vec4(emission,min(1.,emission.r));
      }
    `,
  })
  const batch = new T.InstancedMesh(sheet, material, bearings.length)
  batch.name = 'Return pipe radiance'
  batch.userData.thermal = true
  batch.raycast = () => {}
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.boundingSphere = new T.Sphere(new T.Vector3(), 6)
  batch.visible = false
  batch.renderOrder = 7
  parent.add(batch)
  const local = bearings.map((b) => {
    const mid = b.pipe.getCenter(new T.Vector3()).sub(b.pivot)
    const extent = b.pipe.max.x - b.pipe.min.x
    // The cooling channels occupy the inner face, opposite X × journal.
    mid.y -= b.axis.z * 0.112
    mid.z += b.axis.y * 0.112
    return { mid, size: new T.Vector3(extent * 0.36, Math.min(0.52, extent * 0.53), 1) }
  })
  const center = new T.Vector3()
  const matrix = new T.Matrix4()
  return {
    display(t, joints) {
      batch.visible = t > 0.035
      if (!batch.visible) return
      material.uniforms.exposure.value = t * t * 0.87
      for (let i = 0; i < joints.length; i++) {
        const b = local[i],
          q = joints[i].quaternion
        center.copy(b.mid).applyQuaternion(q).add(bearings[i].pivot)
        batch.setMatrixAt(i, matrix.compose(center, q, b.size))
      }
      batch.instanceMatrix.needsUpdate = true
    },
    dispose() {
      batch.dispose()
      material.dispose()
    },
  }
}
