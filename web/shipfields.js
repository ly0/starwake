import * as T from 'three'

// All distances use the exterior's kilometre scale. The local X axis
// follows the hull, including pitch and bank. Machinery has no hit box.
const face=new T.PlaneGeometry(2,2)
const shell=new T.CylinderGeometry(1,1,1,80,16,true)
const fore=new T.Vector3(),mouth=new T.Vector3(),up=new T.Vector3()
const palette={
  mandate:0x6de0cc,bridge:0x91aaff,industryBridge:0x81d5f4,leapDrive:0x89caff,leapField:0x82adff,
  core:0xf2b264,fortify:0xf19058,triage:0x69dace,cloneLine:0x8dedd8,shelter:0xb0f6fb,
}

const fragment=`
  varying vec2 v;
  uniform vec3 hue;
  uniform float intensity,time,stage,form;
  const float tau=6.2831853;
  float line(float d,float w){return 1.-smoothstep(w,w+max(.001,fwidth(d)),abs(d));}
  float beam(float d,float k){return exp(-d*d*k);}
  float pulse(float f,float w){return line(fract(f)-.5,w);}
  float bars(float f,float gap){return smoothstep(.12,.26,sin(tau*f)+gap);}
`
function aperture(make){
  return make(face,{form:{value:0}},`
    varying vec2 v;
    void main(){
      v=position.xy;
      vec3 p=vec3(0.,position.y,position.x);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  `,fragment+`
    void main(){
      float r=length(v);
      float angle=atan(v.y,v.x)/tau;
      float ring=beam(r-.734,1100.);
      float drift=angle-time*.049;
      float v0=.72+.2*sin(tau*(19.*drift+r*.8))+ .16*cos(tau*(6.*angle-time*.69-r*.87));
      float atlas=bars(4.*drift,.83)*line(r-.779,.0028)+.65*bars(12.*angle-time*.17,.3)*line(r-.85,.0016);
      float brace=pulse(8.*angle+.16*time,.018)*beam(r-.77,78.);
      float tick=pulse(angle*112.,.034)*line(r-.822,.011);
      float teeth=bars(angle*36.-.45*time,.48)*line(r-.68,.004);
      float vane=beam(sin(tau*(angle*2.+.068*time)),26.)*beam(r-.736,80.);
      float nebula=beam(r-.72,20.)*v0;
      float inside=(1.-smoothstep(.57,.762,r))*smoothstep(.07,.48,r);
      float ripple=.5+.5*sin(tau*(r*19.+.72*time+.83*sin(tau*(drift*3.-r))));
      float funnel=inside*ripple*ripple*mix(.09,.22,stage);
      float weight=.78*atlas+.95*brace+.52*tick+.73*teeth+ring*1.12*v0+vane*.7+nebula*.34+funnel;
      float crest=line(r-.732,.0021)+.68*line(r-.754,.0012);
      vec3 rgb=hue*(weight+crest)+vec3(.85,.92,.98)*(ring*.27+crest*.46);
      gl_FragColor=vec4(rgb,intensity*(1.-smoothstep(.90,1.,r)));
    }
  `,9)
}
function sleeve(make){
  return make(shell,{form:{value:0}},`
    varying vec2 v;
    uniform float form,stage;
    void main(){
      v=uv;
      float x=position.y;
      float profile=mix(.77+.12*cos(x*6.2831853),.74-.51*pow(1.-uv.y,.64),form);
      vec3 p=vec3(x,position.x*profile,position.z*profile);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  `,fragment+`
    void main(){
      float freq=mix(8.,14.,form);
      float motion=mix(time*.21,-time*.68,form);
      float blade=v.x*freq+v.y*mix(.34,1.26,form)+motion*.24;
      float lanes=pulse(blade,.005)*.80+pulse(blade+.051,.0025)*.46;
      float edge=bars(v.x*10.+motion*.7,.69)*pulse(3.*v.y,.009);
      float dust=pulse(v.x*49.+.72*v.y,.014)*pulse(3.*v.y+motion*1.17-v.x*7.,.16);
      float flow=pulse(v.y*3.+motion*1.86,.064)*beam(sin(tau*(blade*.5)),12.);
      float glow=beam(v.y-.55,5.);
      float margin=smoothstep(0.,.15,v.y)*(1.-smoothstep(.87,1.,v.y));
      float mask=margin*(.22*lanes+.73*edge*(1.-form)+dust*.61+.58*flow+.057*glow);
      vec3 rgb=hue*(.6+.5*stage)+vec3(.64,.87,1.)*.18*flow;
      gl_FragColor=vec4(rgb,intensity*mask);
    }
  `,8)
}

export function visibleFields(s){
  const fields=s.scene?.fields
  if(!fields?.length||!s.me)return []
  const state=s.me
  const rank=new Map()
  for(const e of s.entities){
    if(e.kind!=='player'||e.docked)continue
    rank.set(e.id,Math.hypot(e.x-state.x,e.y-state.y,(e.z||0)-(state.z||0)))
  }
  rank.set(s.id,-2)
  if(rank.has(s.selected)&&s.selected!==s.id)rank.set(s.selected,-1)
  return fields.filter(f=>f&&Object.hasOwn(palette,f.kind)&&rank.has(f.ship))
    .sort((x,y)=>rank.get(x.ship)-rank.get(y.ship))
}
export function machinery(make,take,body,canopy,globe,light,bolt){
  const corona=()=>aperture(make),wind=()=>sleeve(make)
  function place(m,obj,width,offset,span=width){
    m.position.copy(obj.position).addScaledVector(fore,offset)
    m.quaternion.copy(obj.quaternion)
    m.scale.set(span,width,width)
    return m
  }
  return (f,quiet)=>{
    const obj=body(f.ship)
    if(!obj||!obj.visible)return false
    const d=canopy(f.ship),col=palette[f.kind],kind=f.kind
    fore.set(1,0,0).applyQuaternion(obj.quaternion)
    // Keep the channel for the activation report. Ships with an articulated
    // bank carry their own emitters on the moving mesh.
    if(kind==='mandate'){
      const station=body(f.target)
      if(!station||!station.visible)return false
      const color=f.tuned?col:0xf1be78,charging=(f.charge||0)*.01
      const reach=Math.min(2.4,Math.max(.18,d*.32))
      mouth.copy(obj.position).addScaledVector(fore,.24*d)
      const target=station.position
      const signal=place(take(corona,color,.62,charging),obj,reach,.24*d)
      up.subVectors(target,mouth).normalize()
      signal.quaternion.setFromUnitVectors(fore.set(1,0,0),up)
      bolt(mouth,target,color,f.tuned?.8:.46,f.tuned?.064:.037,+!!f.tuned,charging)
      if(!quiet)light(mouth,color,reach*.93,.45)
      return true
    }
    if(kind==='fortify')return true
    if(kind==='core'&&(obj.userData.solid?.userData.industrial||obj.children.some(c=>c.userData.industrial)))return true
    if(kind==='triage'&&(obj.userData.solid?.userData.medical||obj.children.some(c=>c.userData.medical)))return true
    if(kind==='bridge'||kind==='industryBridge'){
      const w=d*.74
      place(take(corona,col,.88),obj,w,.69*d)
      place(take(wind,col,.78),obj,w,.43*d,.52*d).material.uniforms.form.value=1
      if(!quiet)light(mouth.copy(obj.position).addScaledVector(fore,d*.7),col,.82*d,.28)
    }else if(kind==='leapDrive'||kind==='leapField'){
      const u=Math.max(0,Math.min(1,(f.charge||0)*.01))
      place(take(corona,col,.28+.53*u,u),obj,(.43+.14*u)*d,d*(-.44+u*.91))
      place(take(wind,col,.44+.55*u,u),obj,d*.43,0,1.19*d).material.uniforms.form.value=1
      if(f.radius>0)globe(obj.position,f.radius*.001,col,.32,0,u)
    }else if(kind==='shelter'||kind==='cloneLine'){
      const data=kind==='cloneLine'
      const ring=place(take(corona,col,data?.5:.34),obj,d*(data?.43:.80),0)
      ring.rotateZ(Math.PI*.5)
      if(data){
        up.set(0,1,0).applyQuaternion(obj.quaternion)
        ring.position.addScaledVector(up,.24*d)
        if(!quiet){
          const second=place(take(corona,col,.46),obj,d*.27,0)
          second.rotateZ(Math.PI*.5)
          second.position.addScaledVector(up,.36*d)
          const shaft=place(take(wind,col,.85),obj,d*.19,0,d*.32)
          shaft.material.uniforms.form.value=1
          shaft.rotateZ(Math.PI*.5)
          shaft.position.addScaledVector(up,.21*d)
          light(second.position,col,d*.54,.46)
        }
      }
      if(!data)globe(obj.position,.61*d,col,.42)
    }else{
      place(take(wind,col,.57),obj,d*.32,0,d*.81).material.uniforms.form.value=0
      place(take(corona,col,.50),obj,d*.32,-.18*d)
      if(!quiet)place(take(corona,col,.55),obj,d*.31,.18*d)
    }
    return true
  }
}
