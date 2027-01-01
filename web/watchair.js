import * as T from 'three'

// Shoe contact follows the *resolved* ankle, not the officer's post.
// A broad low-frequency lobe under each console softens the transition
// into the static irradiance map. A lifted shoe loses contact and spreads.
export function deckContact(plan, people, poses) {
  const entries = []
  let row = 0
  for (const { kind, x, y, z, yaw } of plan.stations) {
    const desk = new T.Matrix4().makeRotationY(yaw).setPosition(x, y + 0.005, z)
    function patch(cx, cz, w, d, bone = 0) {
      entries.push({ desk, patch: [cx, cz, w, d], joint: [row, bone] })
    }
    if (kind === 'operator' || kind === 'officer') {
      if (people[row].near || kind === 'officer') {
        for (const s of [-1, 1]) {
          const bone = s < 0 ? 11 : 18
          if (kind === 'officer') patch(s * 0.157, s * 0.073 - 0.051, 0.211, 0.282, bone)
          else patch(s * 0.14, -0.511, 0.188, 0.269, bone)
        }
      }
      row++
    } else if (kind === 'console') patch(0, -0.813, 1.35, 0.71)
    else if (kind === 'seat') patch(0, 0, 0.596, 0.551)
    else patch(0, -0.128, 0.986, 0.642)
  }
  const geometry = new T.PlaneGeometry(2, 2)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { poses: { value: poses } },
    vertexShader: `
    attribute vec4 patchSize;
    attribute vec2 joint;
    uniform highp sampler2D poses;
    varying vec2 mark;
    varying float darkness;
    void main(){
      vec2 center=patchSize.xy;
      vec2 right=vec2(1.,0.);
      float lift=0.;
      if(joint.y>.5){
        vec3 offset=texelFetch(poses,ivec2(int(joint.y)*2+1,int(joint.x)),0).xyz;
        vec4 q=texelFetch(poses,ivec2(int(joint.y)*2,int(joint.x)),0);
        right=vec2(1.-2.*q.y*q.y,-2.*q.w*q.y);
        center=mat2(right,vec2(-right.y,right.x))*center+offset.xz;
        lift=clamp(offset.y*11.,0.,1.);
      }
      mark=position.xy;
      vec2 point=center+mat2(right,vec2(-right.y,right.x))*(vec2(mark.x,-mark.y)*patchSize.zw)*(1.+lift*.63);
      darkness=(1.-lift*.71)*.89;
      gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(point.x,0.,point.y,1.);
    }`,
    fragmentShader: `
    varying vec2 mark;
    varying float darkness;
    void main(){
      float d=dot(mark,mark);
      gl_FragColor=vec4(.005,.008,.012,darkness*(exp2(-4.6*d)*.67+.33*(1.-smoothstep(.11,.87,d))));
    }`,
  })
  const mesh = new T.InstancedMesh(geometry, material, entries.length)
  entries.forEach(({ desk }, i) => mesh.setMatrixAt(i, desk))
  geometry.setAttribute(
    'patchSize',
    new T.InstancedBufferAttribute(new Float32Array(entries.flatMap((e) => e.patch)), 4),
  )
  geometry.setAttribute(
    'joint',
    new T.InstancedBufferAttribute(new Float32Array(entries.flatMap((e) => e.joint)), 2),
  )
  mesh.name = 'Deck contact'
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  return mesh
}

// Scattering is confined to a truncated cone under each working lamp.
// Ray-march only the tiny projected volume. The depth test keeps nearby
// cabin structure opaque. There is no translucent fullscreen overlay.
export function watchBeams(plan, time, rough, casualty) {
  const material = new T.ShaderMaterial({
    uniforms: { time, rough: { value: rough }, casualty },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
    varying vec3 p,delta,energy,at;
    void main(){
      vec4 q=instanceMatrix*vec4(position,1.);
      vec3 scale=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
      p=position;
      at=q.xyz;
      delta=normalize(at)/scale;
      energy=instanceColor;
      gl_Position=projectionMatrix*viewMatrix*q;
    }`,
    fragmentShader: `
    uniform float time;
    uniform vec4 casualty;
    uniform highp sampler3D rough;
    varying vec3 p,delta,energy,at;
    void main(){
      vec3 ray=p;
      vec3 dir=normalize(delta);
      float beam=0.;
      for(int i=0;i<9;i++){
        float h=.5-ray.y;
        float radius=.059+h*.941;
        float ring=min(1.,length(ray.xz)/max(.002,radius));
        float edge=1.-smoothstep(.15,1.,ring);
        beam+=step(0.,h)*edge*(1.-smoothstep(.34,.99,h))*exp2(-4.1*h);
        ray+=dir*clamp(radius*.37,.018,.179);
      }
      float dust=texture(rough,at*.235+vec3(.021*time,.007*time,0.)).r;
      vec3 light=mix(energy,vec3(1.,.038,.004)*(.43+1.8*casualty.z),casualty.x);
      gl_FragColor=vec4(light,beam*(.012+.021*dust));
    }`,
  })
  const layer = new T.InstancedMesh(
    new T.CylinderGeometry(0.059, 1, 1, 20, 1, true),
    material,
    plan.wells.length,
  )
  const transform = new T.Matrix4(),
    color = new T.Color()
  plan.wells.forEach(({ x, y, z, radius, reach, tint }, i) => {
    layer.setMatrixAt(i, transform.makeScale(radius, reach, radius).setPosition(x, y - reach * 0.5, z))
    layer.setColorAt(i, color.setHex(tint))
  })
  layer.raycast = () => {}
  layer.name = 'Watch dust'
  return layer
}
