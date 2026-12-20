import * as T from 'three'
import { emitterRoles, waveItem } from './waves.js'

// Four 3D filaments share a single draw call. The two loops expand through
// the actual space around the receiving hull. Width is evaluated in view
// space so that distant thin strands remain visible without covering a ship.
const vertexShader=`
uniform float clock, height;
attribute vec4 fromPulse, toPulse, recipe;
attribute vec3 ink;
varying vec4 lamp, arc;
const float tau=6.28318531;
void main(){
  float u=position.x;
  float strand=position.z;
  vec3 a=fromPulse.xyz;
  vec3 b=toPulse.xyz;
  vec3 delta=b-a;
  float span=max(.0001,length(delta));
  vec3 along=delta/span;
  vec3 side=normalize(cross(along,abs(along.y)>.91?vec3(1.,0.,0.):vec3(0.,1.,0.)));
  vec3 up=cross(side,along);
  float t=clock*recipe.y+recipe.w;
  float ring=step(2.5,strand);
  float outer=step(.5,strand);
  vec3 p,dir;
  float gain=1.;
  if(ring<.5){
    float a0=(t*.17-u*recipe.x+strand*.5)*tau;
    vec3 radial=side*cos(a0)+up*sin(a0);
    vec3 tangent=up*cos(a0)-side*sin(a0);
    float flex=sin(3.141593*u);
    float width=min(.056*span,recipe.z*(.9+.65*toPulse.w));
    float swell=(.22+.78*flex)*width*mix(.09,1.,outer);
    float rise=width*.78*3.141593*cos(3.141593*u)*mix(.09,1.,outer);
    p=mix(a,b,u)+radial*swell;
    dir=delta+radial*rise-tangent*(tau*recipe.x*swell);
    gain=mix(1.,.58,outer);
  }else{
    float age=fract(t*.61+(strand-3.)*.5);
    float radius=max(.036,toPulse.w)*(.43+.63*age);
    float angle=tau*(u+t*.06);
    vec3 radial=side*cos(angle)+up*sin(angle);
    float depth=radius*(1.25-age*1.62);
    p=b+radial*radius-along*depth;
    dir=up*cos(angle)-side*sin(angle);
    gain=sin(3.141593*age);
  }
  vec4 v=viewMatrix*vec4(p,1.);
  vec3 dv=mat3(viewMatrix)*dir;
  vec2 dv2=dv.xy*(-v.z)+v.xy*dv.z;
  vec2 normal=vec2(-dv2.y,dv2.x)/max(length(dv2),1.e-7);
  float px=max(0.,-v.z)*2./(height*projectionMatrix[1][1]);
  float size=mix(9.,4.8,outer)*mix(1.,1.16,ring);
  v.xy+=normal*position.y*min(px*size,.29);
  lamp=vec4(ink,gain*fromPulse.w);
  arc=vec4(u,position.y,strand,t);
  gl_Position=projectionMatrix*v;
}`
const fragmentShader=`
varying vec4 lamp,arc;
void main(){
  float u=arc.x, y=abs(arc.y), channel=arc.z, t=arc.w;
  float edge=step(2.5,channel);
  float highlight=exp(-pow(21.*abs(fract(u*3.-t)-.5),2.));
  float taper=1.-smoothstep(.70,1.,y);
  float flare=.17*exp(-y*2.9)+.55*exp(-y*10.);
  float core=exp(-y*19.);
  float envelope=mix(.49+.46*highlight,.82+.18*sin(u*37.6991),edge);
  vec3 colour=lamp.rgb*(.95+.35*highlight)+vec3(.24,.31,.35)*core;
  gl_FragColor=vec4(colour,lamp.a*envelope*(flare+core)*taper);
}`

const palette={
  focusPoint:[1.22,.88,.159],focusBrake:[2.58,1.24,.116],
  interdict:[.86,.85,.092], shackle:[1.6,1.13,.096], web:[2.54,.53,.181],
  illuminate:[.25,.76,.082], dampen:[.73,.55,.147], jammer:[3.6,1.21,.19],
  distort:[2.07,.78,.151],shear:[1.4,.92,.145],decoy:[2.6,.94,.119],
}
for (const [key,r] of Object.entries(palette)) {
  const colour=new T.Color(emitterRoles[key][1])
  r.push(colour)
}

export function fieldRays(scene,canvas){
  const cap=12, count=64, step=count+1
  let obj,geometry,material,prev=-1
  const seen=new Set()
  const start=new T.Vector3()
  const build=()=>{
    geometry=new T.InstancedBufferGeometry()
    const v=[],ix=[]
    for(let j=0;j<5;j++)for(let i=0;i<=count;i++){
      const n=(step*j+i)*2
      v.push(i/count,-1,j,i/count,1,j)
      if(i<count)ix.push(n,n+1,n+2,n+2,n+1,n+3)
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(v,3))
    geometry.setIndex(ix)
    for(const key of ['fromPulse','toPulse','recipe','ink']){
      const stride=key==='ink'?3:4
      geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(cap*stride),stride).setUsage(T.DynamicDrawUsage))
    }
    material=new T.ShaderMaterial({
      vertexShader,fragmentShader,transparent:true,depthTest:true,depthWrite:false,
      blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
      uniforms:{clock:{value:0},height:{value:1}},
    })
    obj=new T.Mesh(geometry,material)
    obj.renderOrder=6
    obj.frustumCulled=false
    scene.add(obj)
  }
  function show(n){
    if(n===prev)return
    prev=n
    if(n)canvas.dataset.projections=String(n)
    else delete canvas.dataset.projections
    if(obj){obj.visible=!!n;geometry.instanceCount=n}
  }
  const clear=()=>show(0)
  function draw(s,actors,ship,t,h,still){
    const w=s.self?.waves||{}
    const links=s.scene?.fields
    if(!ship.visible&&!s.self?.defenseDeck?.session||!w.in&&!w.out&&!links?.length)return clear()
    let n=0
    seen.clear()
    function beam(peer,role,inward=false,source=null){
      const recipe=palette[role]
      if(!recipe||!peer||n>=cap)return
      const other=actors.get(peer)?.obj
      if(!other?.visible)return
      const key=peer+role+inward+(source||"")
      if(seen.has(key))return
      seen.add(key)
      const a=source?actors.get(source)?.obj:inward?other:ship,b=inward?ship:other
      if(!a?.visible)return
      const span=a.position.distanceTo(b.position)
      if(!(span>.008 && span<(source||inward?1200:200)))return
      if(!obj)build()
      const {ink,fromPulse,toPulse,recipe:field}=geometry.attributes
      const [twists,rate,width,color]=recipe
      // Emission port sits just outside a dorsal bank. Ship roots are
      // normalized to ten units in model space. Actors hold the world scale.
      const sign=n%2?1:-1
      const len=Math.min(10*a.scale.x,span*.63)
      start.set(.14*len,.065*len,.075*sign*len).applyQuaternion(a.quaternion).add(a.position)
      fromPulse.setXYZW(n,start.x,start.y,start.z,Math.min(1.05,1.18/Math.sqrt(1+.48*n)))
      const radius=Math.min(span*.35,Math.max(.055,5.8*b.scale.x))
      toPulse.setXYZW(n,b.position.x,b.position.y,b.position.z,radius)
      field.setXYZW(n,twists,rate,width,(n*.31831+.09)%1)
      ink.setXYZ(n,color.r,color.g,color.b)
      n++
    }
    if(w.in)for(const x of w.in)beam(x.id,x.effect,true)
    if(links)for(const f of links){
      if(!Object.hasOwn(palette,f.kind))continue
      if(f.ship===s.id)beam(f.target,f.kind)
      else if(f.target===s.id)beam(f.ship,f.kind,true)
      else beam(f.target,f.kind,false,f.ship)
    }
    if(w.out)for(const x of w.out)if(x.state==='active'&&x.target)beam(x.target,waveItem(s,x.item)?.role)
    show(n)
    if(!n)return
    material.uniforms.clock.value=still?0:t
    material.uniforms.height.value=Math.max(h,1)
    for(const key of ['fromPulse','toPulse','recipe','ink'])geometry.attributes[key].needsUpdate=true
  }
  return {draw,clear}
}
