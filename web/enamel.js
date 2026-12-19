import * as T from 'three'

// One shared material per (mesh finish, palette). The uniform branch is
// coherent across a draw. Original vertex occlusion, scribed map and bump
// survive the repaint. Geometry, lamps and per-ship engine time never alias.
const finishes = new WeakMap(),
  originals = new WeakMap(),
  jets = new WeakMap()
let paints = []
export function registerPaints(catalog) {
  paints = catalog.paints || []
}
const pigment = `
varying vec3 swLocal;
uniform vec3 swPrimer,swBand,swTape;
uniform float swMotif;
float swEdge(float p,float w,float px){return 1.-smoothstep(w-px,w+px,abs(p));}
float swLine(float p,float h){
  float px=max(.002,fwidth(p)*.7);
  return swEdge(p,h,px)*smoothstep(0.,.6,h/px);
}
vec3 swPaint(vec3 original,vec3 local,vec3 baked){
  float x=local.x,y=local.y,z=abs(local.z);
  float w=max(max(baked.r,baked.g),baked.b);
  float body=smoothstep(.058,.31,w);
  float bands=0.,tape=0.;
  float chevron=x+z*.78-y*.29;
  if(swMotif<1.5) {
    float edge=z-.92+.06*x;
    float r=x-2.13+y*.64;
    bands=max(swLine(edge,.37),swLine(r,.46));
    tape=max(swLine(edge-.41,.052),swLine(r+.64,.102));
    tape=max(tape,swLine(r+.86,.037));
  }else if(swMotif<2.5){
    float wave=chevron-1.07;
    bands=max(swLine(wave,1.06),swLine(wave+3.83,.34));
    tape=max(swLine(wave-1.32,.101),swLine(wave+.85,.034));
    tape=max(tape,swLine(wave+3.26,.049));
  }else if(swMotif<3.5){
    float guide=z-.17*y;
    float hit=x+z*.28+.2*y;
    bands=max(swLine(guide,.61),swLine(hit+2.31,.72));
    float hash=hit*3.;
    float rows=(1.-smoothstep(.13,.46,abs(fract(hash)-.5)))*(1.-smoothstep(.46,1.,fwidth(hash)));
    tape=max(rows*swLine(hit+2.31,.66),swLine(guide-.71,.029));
    tape=max(tape,swLine(x-2.91,.075));
  }else if(swMotif<4.5){
    float fold=x-z*1.57;
    bands=max(smoothstep(.8,1.03,fold),swLine(fold+2.,.74));
    tape=max(swLine(fold-.42,.07),swLine(fold+3.06,.09));
    tape=max(tape,swLine(fold+3.36,.027));
  }else if(swMotif<5.5){
    float halo=length(vec2(x*.63,z-.32));
    bands=max(swLine(halo-1.29,.31),swLine(halo-2.65,.11));
    tape=max(swLine(halo-1.75,.043),swLine(halo-.8,.1));
    tape=max(tape,swLine(z-.11,.08));
   }else if(swMotif<6.5){
    float fold=x+z*1.3;
    float wake=fold+.4*sin(x*1.11+.4*y)-.3*cos(y*3.-z*1.2);
    bands=clamp(.2+.23*sin(wake*1.7)+.28*sin(wake*2.17+z)+swLine(fold+1.1,.29),0.,1.);
    float brim=abs(fold-2.23)-.28;
    tape=max(swLine(brim,.05),swLine(wake-1.0,.031));
    tape=max(tape,swLine(wake+3.7,.063));
    float fleck=pow(max(0.,sin(38.*x+47.*y)*cos(23.*z+53.*y)),23.);
    tape+=fleck*(1.-smoothstep(.011,.042,fwidth(x)));
  }
  else{
    vec2 uv=vec2(x,z+1.13*y)*2.42;
    vec2 scale=vec2(1.,1.732051);
    vec2 a=mod(uv,scale)-.5*scale,b=mod(uv+.5*scale,scale)-.5*scale;
    vec2 cell=dot(a,a)<dot(b,b)?a:b;
    vec2 halfCell=abs(cell);
    float rim=max(dot(halfCell,vec2(.5,.866025)),halfCell.x);
    float key=fract(dot(floor((uv-cell)*2.+.04),vec2(.331,.747)));
    float opacity=1.-smoothstep(.03,.31,fwidth(uv.x)+fwidth(uv.y));
    bands=mix(.21,(.1+smoothstep(.57,.88,key)*.9)*swEdge(rim,.45,.024),opacity);
    tape=swLine(rim-.39,.021)*opacity*step(.65,key);
    tape=max(tape,swLine(x+1.9,.05));
  }
  // Re-use the weathered stock albedo as a mask for scuffs and bevels.
  float value=max(max(original.r,original.g),original.b);
  vec3 lead=mix(swPrimer,swBand,bands);
  vec3 painted=mix(lead,swTape,clamp(tape,0.,1.))*min(1.37,.067+value*1.35);
  return mix(original,painted,body);
}`
function treatment(stock, coat, small) {
  if (!coat) return stock
  let map = finishes.get(stock)
  if (!map) {
    map = new Map()
    finishes.set(stock, map)
  }
  if (map.has(coat)) return map.get(coat)
  const m = stock.clone(),
    scale = new T.Vector3()
  m.metalness = coat.metal
  m.roughness = coat.rough
  if (m.bumpMap)
    m.onBeforeRender = (_r, _s, _c, _g, obj) => {
      m.bumpScale = 0.005 * scale.setFromMatrixScale(obj.matrixWorld).x
    }
  const uniform = (rgb) => ({ value: new T.Color(rgb) })
  m.customProgramCacheKey = () => 'wake-paint-' + (small ? 'small' : stock.customProgramCacheKey())
  m.onBeforeCompile = (shader, renderer) => {
    stock.onBeforeCompile(shader, renderer)
    Object.assign(shader.uniforms, {
      swMotif: { value: coat.pattern },
      swPrimer: uniform(coat.base),
      swBand: uniform(coat.band),
      swTape: uniform(coat.light),
    })
    shader.vertexShader =
      'varying vec3 swLocal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    swLocal=position*${small ? '10.' : '1.'};`,
      )
    shader.fragmentShader =
      pigment +
      '\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb=swPaint(diffuseColor.rgb,swLocal,vColor.rgb);`,
      )
    if (!small)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(swMotif>5.5&&swMotif<6.5){
        float swVelvet=1.-abs(dot(normalize(normal),normalize(vViewPosition)));
        outgoingLight+=mix(swBand,swTape,swVelvet)*(.12+.34*pow(swVelvet,3.))*max(vColor.r,vColor.g);
      }
      #include <opaque_fragment>`,
      )
  }
  originals.set(m, stock)
  map.set(coat, m)
  return m
}
function coatMeshes(root, id) {
  const coat = id ? paints[id] : null
  root.traverse((obj) => {
    if (!obj.isMesh) return
    const mat = obj.material
    if (mat.isMeshStandardMaterial) {
      obj.material = treatment(originals.get(mat) || mat, coat, !!obj.geometry.attributes.lamp)
    }
    if (mat.uniforms?.jetColor) {
      const jet = mat.uniforms.jetColor.value
      if (!jets.has(jet)) jets.set(jet, jet.clone())
      if (coat) jet.set(coat.jet)
      else jet.copy(jets.get(jet))
    }
  })
}
export function paintable(root) {
  const d = root.userData
  let current = 0,
    built = false
  const set = d.setFit
  d.setFit = (fit = 0, id = 0) => {
    if (!paints[id]) id = 0
    set(id ? 0 : fit)
    if (current === id) return
    current = id
    if (built) coatMeshes(root, id)
  }
  // The procedural courier receives Blender panels asynchronously: never
  // clone its stock material until the occlusion buffer has been attached.
  const ready = (value) => {
    built = true
    if (current) coatMeshes(root, current)
    return value
  }
  d.detail = d.detail.then(ready)
  // A returned surface can have an old palette, including after the
  // pilot removes a coat while a different scale of this hull was visible.
  if (d.inspect) d.refreshPaint = () => coatMeshes(root, current)
  return root
}
