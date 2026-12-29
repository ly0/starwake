import * as T from 'three'

// Choose a renderable colour buffer, including at the requested MSAA
// sample count. Keep the compact target on very large drawing buffers.
export function radianceFormat(renderer) {
  if (!renderer.extensions?.has('EXT_color_buffer_float')) return () => false
  const gl = renderer.getContext()
  const levels = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  return (samples, w, h) => (!samples || levels?.includes(samples)) && w * h <= 9000000
}

// The light pyramid contains only luminous cores, never the interface.
// Downsample four footprints in linear colour. A soft toe retains an
// unresolved missile plume even when it occupies less than one pixel.
export function lightPyramid() {
  const screen = new T.Scene()
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { field: { value: null }, stepUV: { value: new T.Vector2() } },
    vertexShader: `
      varying vec2 tex;
      void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: `
      uniform sampler2D field;
      uniform vec2 stepUV;
      varying vec2 tex;
      vec3 high(vec2 offset) {
        vec3 c=textureLod(field,tex+offset,1.).rgb;
        if (any(isnan(c)) || any(isinf(c))) return vec3(0.);
        float energy=max(max(c.x,c.y),c.z);
        return clamp(c,0.,4.8)*smoothstep(.105,.54,energy);
      }
      void main() {
        vec2 u=stepUV;
        vec3 l=high(u)+high(-u)+high(vec2(u.x,-u.y))+high(vec2(-u.x,u.y));
        gl_FragColor=vec4(l*.25,1.);
      }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  screen.add(mesh)
  let image
  function clear() {
    image?.dispose()
    image = null
    material.uniforms.field.value = null
  }
  function render(renderer, camera, target) {
    const w = Math.ceil(target.width * 0.25),
      h = Math.ceil(target.height * 0.25)
    if (image && image.texture.type !== target.texture.type) clear()
    if (!image)
      image = new T.WebGLRenderTarget(w, h, {
        type: target.texture.type,
        depthBuffer: false,
        minFilter: T.LinearMipmapLinearFilter,
        generateMipmaps: true,
      })
    else image.setSize(w, h)
    material.uniforms.field.value = target.texture
    material.uniforms.stepUV.value.set(1 / target.width, 1 / target.height)
    renderer.setRenderTarget(image)
    renderer.render(screen, camera)
    return image.texture
  }
  return { render, clear }
}

// Refract one expanding ion front in view space. Both the incident and
// refracted sample must be behind the front. Never borrow a pixel from
// a hull between the camera and the blast. The HUD is drawn afterwards.
export const lensFront = `
  uniform sampler2D surfaceZ;
  uniform vec4 sphere, lens;
  uniform vec3 limits;
  uniform float strength;
  float sceneRange(vec2 uv) {
    float z = textureLod(surfaceZ,uv,0.).r;
    if(limits.z<.5) z=1.-z;
    return limits.x*limits.y / mix(limits.x,limits.y,z);
  }
  vec2 transmit(vec2 uv) {
    if(strength<=0.) return uv;
    vec3 ray=normalize(vec3((2.*uv-1.+lens.zw)/lens.xy,-1.));
    float t=dot(ray,sphere.xyz);
    if(t<=.0) return uv;
    vec3 edge=t*ray-sphere.xyz;
    float r=length(edge)/sphere.w;
    if(r<.62 || r>=1.) return uv;
    float z=-ray.z*(t-sphere.w*sqrt(max(0.,1.-r*r)));
    float soft=max(.00002,.085*sphere.w);
    float through=smoothstep(z,z+soft,sceneRange(uv));
    if(through<=0.)return uv;
    float crest=(r-.906)*14.6;
    float strain=crest*exp(-crest*crest);
    vec2 pull=strength*strain*(edge.xy/sphere.w)*vec2(lens.x/lens.y,1.);
    vec2 next=uv+pull*through;
    return mix(uv,next,smoothstep(z,z+soft,sceneRange(next)));
  }
`

export const fireGlass = `
  uniform sampler2D glare;
  uniform float action;
  vec3 passLight(vec2 uv, float level) {
    vec2 d=unit*exp2(level)*1.93;
    vec2 a=vec2(d.x,d.y*.35), b=vec2(d.x*-.35,d.y);
    return textureLod(glare,uv+a,level).rgb+textureLod(glare,uv-a,level).rgb+
           textureLod(glare,uv+b,level).rgb+textureLod(glare,uv-b,level).rgb;
  }
  vec3 diffuseLight(vec2 uv) {
    vec3 local=passLight(uv,.84);
    vec3 body=passLight(uv,2.74);
    vec3 far=passLight(uv,4.47);
    return local*.063+body*.081+far*.098;
  }
  vec3 develop(vec3 c,vec2 uv) {
    vec2 p=uv-.5;
    float level=dot(c,vec3(.247,.673,.08));
    float edge=smoothstep(.04,.52,dot(p,p));
    vec3 cold=vec3(.64,.885,1.17);
    vec3 warm=vec3(1.1,1.015,.97);
    c*=mix(cold,warm,smoothstep(.014,.19,level));
    c*=1.25-.44*edge;
    vec3 rgb=sqrt(max(vec3(0.),c));
    rgb=max(vec3(.007,.012,.020),rgb*1.145-.033);
    vec3 shoulder=max(vec3(0.),rgb-.65);
    return rgb-shoulder+shoulder/(1.+shoulder*2.57);
  }
`
