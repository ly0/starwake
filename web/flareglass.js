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
        return clamp(c,0.,5.2)*smoothstep(.16,.86,energy);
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
  uniform highp sampler3D shellGrain;
  uniform mat3 shellAxes;
  uniform float shellSeed;
  float sceneRange(vec2 uv) {
    float z = textureLod(surfaceZ,uv,0.).r;
    if(limits.z<.5) z=1.-z;
    return limits.x*limits.y / mix(limits.x,limits.y,z);
  }
  vec3 plasmaVeil(vec3 edge,float r,float width){
    // Sample the projected tangent in hull coordinates. The metal-rich
    // leading skin runs ahead of the more diffuse, cooling rear stream.
    vec3 n=shellAxes*edge;
    vec3 q=n*.23+shellSeed;
    float a=texture(shellGrain,q).r-.5;
    float b=texture(shellGrain,q*3.41+a*.046).r-.5;
    float d=texture(shellGrain,q*9.47+b*.023).r-.5;
    float band=smoothstep(.14,.96,1.-abs(n.x+.29*n.z));
    float brightness=band*smoothstep(-.18,.39,a+b*.48+d*.21);
    float delta=r-.906+.061*a+.019*b+.006*d;
    float shell=exp2(-abs(delta)/(.004+width))*.009/(.009+width);
    float wake=exp2(-abs(delta+.047+.023*b)/(.009+width));
    float envelope=exp2(-abs(delta+.056)*16.)*(.61+.7*b+.53*d);
    vec3 hot=vec3(.81,.58,.33)*shell+vec3(.37,.103,.023)*(wake+envelope);
    vec3 fringe=vec3(.17,.31,.58)*exp2(-abs(delta-.019)*82.);
    return brightness*(hot+fringe)*(1.-smoothstep(.94,1.,r));
  }
  vec2 transmit(vec2 uv,out vec3 ejecta) {
    ejecta=vec3(0.);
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
    if(shellSeed>0.){
      float pixel=2.*unit.y*t/(lens.y*sphere.w);
      ejecta=plasmaVeil(edge/sphere.w,r,pixel)*through*strength*53.;
    }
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
    return local*.047+body*.048+far*.058;
  }
  // Develop scene radiance once, after optical scatter. Keep the shoulder
  // long enough to distinguish a hot wall from a white discharge. Cool
  // reflected light stays visible on the unilluminated side of the hull.
  vec3 develop(vec3 c,vec2 uv) {
    vec2 p=uv-.5;
    float level=dot(c,vec3(.247,.673,.08));
    float edge=smoothstep(.04,.52,dot(p,p));
    vec3 steel=vec3(.71,.986,1.21);
    vec3 sun=vec3(1.105,1.035,.946);
    c*=mix(steel,sun,smoothstep(.012,.182,level));
    c*=1.27-.42*edge;
    // A little cross-talk at the top end avoids solid primary colours.
    float peak=max(c.r,max(c.g,c.b));
    c=mix(c,vec3(dot(c,vec3(.24,.67,.09))),.038+.13*smoothstep(1.2,6.,peak));
    c=max(vec3(0.),c-.00068);
    vec3 film=(c*(1.29*c+.086))/(c*(1.30*c+.561)+.125);
    return max(vec3(.007,.012,.018),sqrt(film));
  }
`
