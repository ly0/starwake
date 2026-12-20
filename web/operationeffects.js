import * as T from 'three'

// Kilometres, in the same interpolated world frame as the visible hull.
// No new actors or extrapolated damage events. Both ends of a power feed
// must still exist, be visible and be named by the current objective.
const options = {
  blending:T.AdditiveBlending, transparent:true, depthWrite:false,
  depthTest:true, forceSinglePass:true, toneMapped:false
}
const feedTint = 0xff8146, decodeTint = 0xec77ff, storedTint=0xc690ff
const scanTint=0x66ffd5, contactTint=0x63d4ff

function conduit(geometry) {
  const material=new T.ShaderMaterial({
    ...options, side:T.DoubleSide,
    uniforms:{
      a:{value:new T.Vector3()}, b:{value:new T.Vector3()},
      tick:{value:0}, tone:{value:new T.Color()}, power:{value:1}, density:{value:1}
    },
    vertexShader:`
      uniform vec3 a,b;
      uniform float tick,density;
      varying vec2 edge;
      varying float strength;
      void main(){
        vec3 first=(viewMatrix*vec4(a,1.)).xyz;
        vec3 last=(viewMatrix*vec4(b,1.)).xyz;
        // Truncate at the viewer. Projecting an endpoint behind the eye
        // makes a one-frame white ribbon when the camera passes a relay.
        float ca=0.,cb=1.;
        if(first.z>-.012) ca=clamp((first.z+.012)/max(.00001,first.z-last.z),0.,1.);
        if(last.z>-.012) cb=1.-clamp((last.z+.012)/max(.00001,last.z-first.z),0.,1.);
        float x=mix(ca,cb,uv.x);
        vec3 p=mix(first,last,x);
        vec3 crossRay=cross(last-first,p);
        vec3 right=crossRay*inversesqrt(max(.00000001,dot(crossRay,crossRay)));
        float wave=(sin(x*14.-tick*2.)+.42*cos(x*22.+tick*1.5))*sin(3.14159265*x);
        float width=clamp(-p.z*density,.006,.19);
        p+=right*(wave*min(width*.55,.016)+(uv.y*2.-1.)*width);
        edge=vec2(x,uv.y*2.-1.);
        strength=smoothstep(.035,.32,-p.z);
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec3 tone;
      uniform float tick,power;
      varying vec2 edge;
      varying float strength;
      void main(){
        float x=edge.x;
        float y=abs(edge.y);
        float flow=pow(.5+.5*cos(x*31.416-tick*6.5),8.);
        float ripple=sin(x*39.-tick*3.8)*.19;
        float strands=exp(-42.*abs(y-.26-ripple))*flow;
        float blur=.16*exp(-3.4*y)+.24*exp(-9.*y);
        float line=1.-smoothstep(.0,.14,y);
        float intensity=(blur+.28*line+.32*strands+flow*(.11+.23*line))*(1.-smoothstep(.47,1.,y));
        vec3 color=tone+vec3(.21,.25,.31)*line;
        gl_FragColor=vec4(color,intensity*power*strength);
      }`
  })
  const item=new T.Mesh(geometry,material)
  item.frustumCulled=false
  item.renderOrder=5
  return item
}
function membrane(geometry) {
  const material=new T.ShaderMaterial({
    ...options, side:T.FrontSide,
    uniforms:{tone:{value:new T.Color()}, tick:{value:0}, sweep:{value:-1}, power:{value:1}},
    vertexShader:`
      varying vec3 loc;
      varying float edge;
      void main(){
        vec4 pos=modelViewMatrix*vec4(position,1.);
        loc=normal;
        vec3 n=normalize(normalMatrix*normal);
        edge=1.-abs(dot(n,normalize(-pos.xyz)));
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`
      uniform float tick,sweep,power;
      uniform vec3 tone;
      varying vec3 loc;
      varying float edge;
      float band(float v){
        float d=abs(fract(v-.5)-.5);
        float feather=max(.009,fwidth(v));
        return (1.-smoothstep(.0,feather*1.5,d))*(1.-smoothstep(.12,.7,feather));
      }
      void main(){
        vec3 n=normalize(loc);
        float a=atan(n.z,n.x)*.15915494;
        float rim=pow(clamp(edge,0.,1.),3.5);
        float line=sin(n.y*17.+tick*1.3)*.027;
        float lattice=band(a*21.+n.y*6.)+band(a*21.-n.y*6.)+.48*band(n.y*12.);
        lattice*=1.-smoothstep(.81,.99,abs(n.y));
        float ring=exp(-47.*abs(n.y-.52*sin(tick*.58)+line));
        float glow=.013+.43*rim+.064*ring+.032*lattice*(.16+edge+ring);
        if(sweep>=0.){
          float d=abs(n.x-1.+sweep*2.);
          glow=.085*rim+.72*exp(-80.*d)+.17*exp(-9.*d)+.033*lattice;
        }
        gl_FragColor=vec4(tone,glow*power);
      }`
  })
  const item=new T.Mesh(geometry,material)
  item.renderOrder=6
  return item
}
export function operationEffects(scene,canvas) {
  const group=new T.Group()
  group.name='Operation signals'
  group.visible=false
  const feeds=[], shells=[]
  let strip,globe,last='',used=0,veils=0
  function finish() {
    for(let i=used;i<feeds.length;i++) feeds[i].visible=false
    for(let i=veils;i<shells.length;i++) shells[i].visible=false
    group.visible=!!(used||veils)
    if(!group.parent&&group.visible) scene.add(group)
    const sample=group.visible?used+'/'+veils:''
    if(sample!==last){
      if(sample) canvas.dataset.operationSignals=sample
      else delete canvas.dataset.operationSignals
      last=sample
    }
  }
  function clear() {
    if(!group.visible)return
    used=veils=0
    finish()
  }
  function draw(s,actors,t,h,still,ship) {
    const q=s.scene?.rift?.objective
    const flow=s.entities.find(e=>e.silo?.beam)
    if (!flow&&(!q?.marks || q.outcome)) return clear()
    const tick=still?0:t
    const object=id=>actors.get(id)?.obj
    const find=role=>q.marks.find(m=>m.role===role)
    const center=()=>object(s.entities.find(e=>e.kind==='beacon'&&e.variant===9110+q.plan)?.id)
    used=veils=0
    function feed(source,target,x,tint){
      if(!source?.visible||!target?.visible||x<=0||used>=6)return
      if(!feeds[used]){
        strip??=new T.PlaneGeometry(1,1,48,1)
        group.add(feeds[used]=conduit(strip))
      }
      const item=feeds[used++], u=item.material.uniforms
      u.a.value.copy(source.position)
      u.b.value.copy(target.position)
      u.tone.value.set(tint)
      u.tick.value=tick+used*1.62
      u.density.value=Math.max(.0035,5.8/Math.max(h,360))
      u.power.value=x
      item.visible=true
    }
    function field(id,tint,x,sweep=-1){
      const actor=actors.get(id), anchor=actor?.obj
      if(!anchor?.visible||veils>=4)return
      if(!shells[veils]){
        globe??=new T.SphereGeometry(1,56,34)
        group.add(shells[veils]=membrane(globe))
      }
      const item=shells[veils++],u=item.material.uniforms
      const r=Math.max((actor.prior?.rimM||0)*.001,anchor.scale.x*.54,.03)
      item.position.copy(anchor.position)
      item.quaternion.copy(anchor.quaternion)
      item.scale.set(r*1.09,r*.82,r*.86)
      u.tone.value.set(tint)
      u.tick.value=tick
      u.power.value=x
      u.sweep.value=sweep
      item.visible=true
    }
    if (flow) {
      // Both ends must still be present. Switching grids or losing the
      // authoritative link clears the conduit on the same frame.
      const beam=flow.silo.beam
      feed(object(flow.id),beam.pilot===s.id?ship:object(beam.pilot),.51,beam.friendly?scanTint:feedTint)
      return finish()
    }
    const core=find('core')
    if(core&&!core.act){
      const hull=object(core.id)
      const tint=q.rule==='hack'?decodeTint:feedTint
      for(const m of q.marks){
        if(m.role==='node'||m.role==='relay'&&m.act==='decode')feed(object(m.id),hull,1,tint)
      }
      if(used)field(core.id,tint,1)
    }else if(q.rule==='balance'){
      const foundation=center()
      for(const m of q.marks) if(m.role==='bank'&&m.step>=20){
        feed(object(m.id),foundation,.42+.58*m.step/100,storedTint)
      }
    }else if(q.rule==='inspect'){
      for(const m of q.marks) if(m.role==='cargo'&&m.step>0)field(m.id,scanTint,1,1-m.step/20)
    }else if(q.rule==='research'&&q.keyed){
      const beacon=find('ally')
      if(beacon){
        field(beacon.id,contactTint,.75)
        if(q.total===240)feed(object(beacon.id),center(),.72,contactTint)
      }
    }
    finish()
  }
  // Bounded pool per renderer. Never retains an actor or its geometry.
  return {clear,draw}
}

