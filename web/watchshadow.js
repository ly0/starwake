import * as T from 'three'

// Both passes use the same palette. A sleeve must cast its shadow from
// the moving wrist, not from the shape the tailor exported.
export const poseGLSL = `
  attribute vec3 duty;
  uniform highp sampler2D poses;
  vec3 spin(vec4 q,vec3 p){
    return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
  }
  void pose(int bone,int row,inout vec3 p,inout vec3 n){
    if(row<0||bone==0)return;
    vec4 q=texelFetch(poses,ivec2(bone*2,row),0);
    p=spin(q,p)+texelFetch(poses,ivec2(bone*2+1,row),0).xyz;
    n=spin(q,n);
  }`

// Static room lighting already includes the surrounding architecture.
// Only project the near workstations, hands and crew through the angled
// overhead key. The little map is independent of the exterior depth
// convention and survives looking away and back from the pilot seat.
export function deskShadows(poses) {
  const key = new T.Vector3(-0.44, 0.914, -0.39).normalize()
  const centre = new T.Vector3(0, -1.27, -7.61)
  const light = new T.OrthographicCamera(-8, 8, 6, -6, 0.2, 36)
  light.position.copy(centre).addScaledVector(key, 18)
  light.lookAt(centre)
  light.updateMatrixWorld()
  const uniforms = {
    workView: { value: light.matrixWorldInverse },
    workKey: { value: key },
    workMap: { value: null },
    shadowsOn: { value: false },
  }
  const group = new T.Scene()
  group.name = 'Bridge shadow casters'
  const material = new T.ShaderMaterial({
    uniforms: { poses: { value: poses } },
    toneMapped: false,
    vertexShader: `
      attribute vec2 plate;
      ${poseGLSL}
      varying float depth;
      void main(){
        vec3 p=position;
        vec3 n=normal;
        pose(int(plate.y)&31,int(duty.x)-1,p,n);
        vec4 q=viewMatrix*instanceMatrix*vec4(p,1.);
        depth=-q.z/36.;
        gl_Position=projectionMatrix*q;
      }`,
    fragmentShader: `
      varying float depth;
      void main(){
        float fine=fract(depth*255.);
        gl_FragColor=vec4(depth-fine/255.,fine,0.,1.);
      }`,
  })
  const background = new T.Color()
  let buffer,
    last = -Infinity,
    frozen = false
  function install(models) {
    for (const m of models) {
      if (m.name.endsWith('Far')) continue
      const caster = new T.InstancedMesh(m.geometry, material, m.count)
      caster.instanceMatrix.array.set(m.instanceMatrix.array)
      caster.frustumCulled = false
      group.add(caster)
    }
  }
  function update(renderer, t, saver, quiet) {
    if (
      saver ||
      !group.children.length ||
      !renderer.getRenderTarget ||
      renderer.capabilities.maxTextureSize < 1536
    ) {
      uniforms.shadowsOn.value = false
      return
    }
    if (uniforms.shadowsOn.value && frozen === quiet && t >= last && (quiet || t - last < 1 / 30 - 0.001))
      return
    if (!buffer) {
      buffer = new T.WebGLRenderTarget(1536, 1152, {
        format: T.RGFormat,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: true,
      })
      buffer.texture.name = 'Watch station shadows'
    }
    const target = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      lod = renderer.getActiveMipmapLevel()
    const alpha = renderer.getClearAlpha(),
      clear = renderer.autoClear
    renderer.getClearColor(background)
    try {
      renderer.autoClear = false
      renderer.setRenderTarget(buffer)
      renderer.setClearColor(0xffffff, 1)
      renderer.clear()
      renderer.render(group, light)
      uniforms.workMap.value = buffer.texture
      uniforms.shadowsOn.value = true
      last = t
      frozen = quiet
    } finally {
      renderer.setRenderTarget(target, face, lod)
      renderer.setClearColor(background, alpha)
      renderer.autoClear = clear
    }
  }
  function dispose() {
    for (const caster of group.children) caster.dispose()
    group.clear()
    material.dispose()
    buffer?.dispose()
  }
  return { uniforms, install, update, dispose }
}

export const shadowGLSL = `
uniform mat4 workView;
uniform vec3 workKey;
uniform sampler2D workMap;
uniform bool shadowsOn;
float blockLight(vec2 p,float depth){
  vec2 z=texture(workMap,p).rg;
  return smoothstep(.001,.053,depth-36.*(z.x+z.y/255.));
}
float cover(vec3 p,vec3 n){
  if(!shadowsOn||p.y>3.||p.z< -16.)return 0.;
  vec3 q=(workView*vec4(p+n*.011,1.)).xyz;
  vec2 uv=q.xy/vec2(16.,12.)+.5;
  float edge=max(abs(uv.x-.5),abs(uv.y-.5));
  if(edge>.5)return 0.;
  // Rotated PCF footprint, with a softer transition for grazing light.
  vec2 pixel=vec2(1./1536.,1./1152.);
  vec2 a=pixel*vec2(.421,1.281);
  vec2 b=pixel*vec2(1.281,-.421);
  float z=-q.z-.006-.014*(1.-max(dot(n,workKey),0.));
  float shade=blockLight(uv,z)*2.;
  shade+=blockLight(uv+a,z)+blockLight(uv-a,z);
  shade+=blockLight(uv+b,z)+blockLight(uv-b,z);
  shade+=blockLight(uv+a+b,z)+blockLight(uv-a-b,z);
  shade+=blockLight(uv+a-b,z)+blockLight(uv-a+b,z);
  return shade*.1*(1.-smoothstep(.386,.499,edge));
}`
