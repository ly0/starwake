import * as T from 'three'
import { item } from './chartkit.js'
import { ring,pulseColour,waves } from './projectors.js'
import { machinery,visibleFields } from './shipfields.js'
import { zoneList, telegraph, tone, shotZone } from './shotzones.js'

const flat=new T.PlaneGeometry(1,1)
const sweepSurface=new T.PlaneGeometry(1,1,72,1)
const sphere=new T.SphereGeometry(1,56,36)
const conduit=new T.CylinderGeometry(1,1,1,56,1,true)
const basis={
  transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
  blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
}
const space=(out,pos)=>out.set(pos[0],pos[2],-pos[1])
const Y=new T.Vector3(0,1,0),origin=new T.Vector3(),end=new T.Vector3()
const axis=new T.Vector3(),bend=new T.Vector3(),hot=new T.Vector3()
const meshFor=(geo,more,vertexShader,fragmentShader,layer=10)=>{
  const material=new T.ShaderMaterial({...basis,uniforms:{
    hue:{value:new T.Color()},time:{value:0},intensity:{value:1},stage:{value:0},...more
  },vertexShader,fragmentShader})
  const m=new T.Mesh(geo,material)
  m.frustumCulled=false
  m.renderOrder=layer
  return m
}
const bodyVertex=`
  uniform float cone;
  varying vec2 v;
  varying vec3 normalWS,view;
  void main(){
    v=uv;
    vec3 q=position;
    q.xz*=mix(1.,uv.y,cone);
    vec4 world=modelMatrix*vec4(q,1.);
    view=cameraPosition-world.xyz;
    normalWS=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*viewMatrix*world;
  }
`
const radiant=`
  uniform float time,stage,intensity;
  uniform vec3 hue;
  varying vec2 v;
  float stripes(float q,float w){
    float f=abs(fract(q)-.5);
    return 1.-smoothstep(w,w+max(.001,fwidth(q)),f);
  }
  float spark(float d,float k){return exp(-d*d*k);}
`
// A wavefront centred on the paid discharge. Its travelled distance is a
// display envelope. Damage and interceptions have already been resolved.
function front(){
 return meshFor(sphere,{cone:{value:0}, mixBand:{value:0},fireSeed:{value:0}},bodyVertex,radiant+`
  uniform float mixBand,fireSeed;
  varying vec3 normalWS,view;
  float fog(vec3 p) {
   return dot(sin(p),cos(p.yzx))*.333333;
  }
  void main(){
   vec3 n=normalize(normalWS);
   float graze=abs(dot(n,normalize(view)));
   float edge=pow(1.-graze,3.);
   float spin=stage*2.5+fireSeed;
   vec3 p=n*5.3+vec3(spin,-spin,.27*spin);
   float fall=fog(p);
   float shear=fall+.42*fog(p*2.1-fall*3.)+.19*fog(p.zxy*4.2+fall*4.);
   float flow=fog(n.zxy*4.7+shear*2.-spin);
   float halo=spark(graze-.11,220.)+.35*spark(graze-.23,120.);
   float veins=spark(shear+.15*flow,510.)+.26*spark(shear-.23,970.);
   float lanes=spark(n.y+.18*shear+.12*n.x-.29*stage,1700.);
   vec3 spectrum=.67+.32*cos(vec3(0.,2.1,4.2)+vec3(3.*flow+stage*4.+n.y*2.));
   vec3 wind=mix(hue,spectrum,mixBand*.76);
   vec3 c=mix(wind,vec3(1.,.98,.92),.38*halo+.19*veins);
   float strength=.016+edge*.67+halo*.45+edge*flow*.42;
   strength+=veins*(.048+edge*.64)+lanes*(.14+.8*edge);
   gl_FragColor=vec4(c,intensity*max(.0,strength));
  }
 `,9)
}
function field(){
  return meshFor(conduit,{cone:{value:0},size:{value:0},hot:{value:0}},bodyVertex,radiant+`
    uniform float size,hot;
    varying vec3 normalWS,view;
    void main(){
      float edge=pow(max(0.,1.-abs(dot(normalize(normalWS),normalize(view)))),3.);
      float metres=v.y*size;
      float lanes=stripes(v.x*12.,.007);
      float crosshair=stripes(metres*.2+.5,.003);
      float tread=stripes(v.x*48.-time*.26,.154);
      float ring=crosshair*(.3+.7*tread);
      float wind=fract(metres*.114-time*1.7);
      float charge=spark(wind-.42,115.);
      float peel=sin(metres*2.7-time*5.+sin(6.28318*v.x*9.))*.5+.5;
      float rays=stripes(v.x*17.+metres*.18-time*1.5,.022);
      float strength=mix(.065+edge*.43+lanes*.7+ring*.8+charge*.22,
                         .16+edge*.94+peel*charge*.4+rays*.62+ring*.13,hot);
      float tip=1.-smoothstep(.956,1.,v.y);
      vec3 col=mix(hue,vec3(.99,.96,.86),hot*.18);
      gl_FragColor=vec4(col,intensity*tip*strength*(.55+.45*stage));
    }
  `,8)
}
function veil(){
  return meshFor(sphere,{cone:{value:0},front:{value:0}},bodyVertex,radiant+`
    varying vec3 normalWS,view;
    uniform float front;
    void main(){
      float limb=1.-abs(dot(normalize(normalWS),normalize(view)));
      float contour=pow(max(0.,limb),6.);
      float ridge=stripes(8.*v.y+.5,.012)*stripes(32.*v.x,.26);
      float arc=spark(v.y-.5+.28*sin(v.x*6.28318+time*.32),34000.);
      float line=stripes(v.x*16.,.006);
      float gem=contour*.89+limb*limb*.1+.04;
      float pulse=sin(47.*v.y+sin(18.8496*v.x)*2.-time*4.)*.5+.5;
      float lp=spark(v.y-.5,4200.);
      vec3 color=hue+vec3(.27,.22,.18)*(contour*.47+lp*.66)*front;
      float a=mix(gem+line*.53+ridge*.74+arc*.4,gem*(1.2+pulse)+lp*.71+arc*.78,front);
      gl_FragColor=vec4(color,intensity*a*(.6+.4*stage));
    }
  `,8)
}
function sweepArc(){
  return meshFor(sweepSurface,{a:{value:new T.Vector3()},u:{value:new T.Vector3()},b:{value:new T.Vector3()},turn:{value:0},reach:{value:0}},`
    uniform vec3 a,u,b;
    uniform float turn,reach;
    varying vec2 v;
    void main(){
      v=uv;
      float r=v.x*turn;
      vec3 p=a+reach*(u*cos(r)+b*sin(r))*v.y;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,radiant+`
    void main(){
      float rings=stripes(12.*v.y+.5,.004)*stripes(v.x*30.,.33);
      float end=spark(1.-v.x,24000.);
      float flow=spark(fract(v.x-time*.4)-.5,166.);
      float alpha=.065+rings*.53+end+.11*flow;
      gl_FragColor=vec4(hue,alpha*intensity*smoothstep(0.,.15,v.y));
    }
  `,8)
}
// The outer tube is the actual hit volume. This central filament is
// kept sub-pixel stable even with the camera far from the firing hull.
function filament(){
  return meshFor(flat,{a:{value:new T.Vector3()},b:{value:new T.Vector3()},width:{value:0},hot:{value:0},extent:{value:0}},`
    uniform vec3 a,b;
    uniform float width;
    varying vec2 v;
    void main(){
      v=uv;
      vec3 aa=(viewMatrix*vec4(a,1.)).xyz;
      vec3 ab=(viewMatrix*vec4(b,1.)).xyz;
      vec3 side=normalize(cross(aa-ab,aa)+vec3(.00001));
      vec3 p=mix(aa,ab,v.x);
      p+=side*(v.y*2.-1.)*max(.0028*-p.z,width);
      gl_Position=projectionMatrix*vec4(p,1.);
    }
  `,radiant+`
    uniform float hot,extent;
    void main(){
      float d=2.*v.y-1.,m=v.x*extent;
      float crest=sin(m*1.65-12.*time);
      float ripple=sin(3.5*m-time*21.+.6*crest);
      float noise=sin(.71*m+4.*time-ripple*.35);
      float rail=spark(d+.52*sin(m*1.18-5.*time),470.);
      float rail2=spark(d-.43*sin(m*.93-time*7.),610.);
      float pulse=spark(fract(m*.18-time*.85)-.65,210.);
      float core=spark(d,135.);
      float glow=exp(-abs(d)*4.2);
      float orb=spark(d,11.+4.*noise);
      vec3 cloud=hue*(.77*orb+.31*glow)*(1.+ripple*.14)+vec3(1.,.97,.93)*core*1.8;
      vec3 inner=mix(hue,vec3(1.),.33)*(.8*core+.35*orb)*(.42+stage*.84+pulse);
      vec3 film=cloud+hue*(.6*rail+.4*rail2+.62*glow*pulse);
      gl_FragColor=vec4(mix(inner,film,hot),intensity*(1.-smoothstep(.95,1.,v.x))*(1.-smoothstep(.75,1.,abs(d))));
    }
  `,10)
}
function sourceStar(){
  return meshFor(flat,{size:{value:0}},`
    uniform float size;
    varying vec2 v;
    void main(){
      v=uv;
      vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
      p.xy+=position.xy*max(size,.038*-p.z);
      gl_Position=projectionMatrix*p;
    }
  `,radiant+`
    void main(){
      vec2 p=v*2.-1.;
      float d=length(p),ang=atan(p.y,p.x);
      float blade=spark(p.y,3600.)*exp(-abs(p.x)*2.6);
      float tip=pow(max(0.,cos(ang*12.+time*.9)),6.);
      float inner=exp(-d*10.),light=exp(-d*4.);
      float rim=spark(d-.38-.028*sin(ang*6.+time*2.),2000.);
      float spike=tip*exp(-d*4.9);
      vec3 col=hue*(1.74*inner+.61*light+blade*.96+spike*.62+rim*.18)+vec3(1.,.96,.88)*spark(d,272.)*2.91;
      gl_FragColor=vec4(col,intensity*(1.-smoothstep(.67,1.,d)));
    }
  `,12)
}


export function shotField(scene,canvas,notice){
  // Per-view pools are bounded even when an entire formation fires at once.
  const group=new T.Group()
  group.name='舰队武器与引导信号'
  scene.add(group)
  const pool=new Map()
  let prior=null,zones=[],fields=[],now=0,soft=false
  function clear(){
    if(group.visible)group.visible=false
    if(canvas.dataset.salvo)delete canvas.dataset.salvo
    if(canvas.dataset.zones)delete canvas.dataset.zones
    if(canvas.dataset.fields)delete canvas.dataset.fields
    notice([])
    prior=null
  }
  function take(create,colour,power,fraction=1){
    let list=pool.get(create)
    if(!list){
      list={next:0,items:[]}
      pool.set(create,list)
    }
    const slot=list.next++
    if(list.items.length<=slot){
      const m=create()
      group.add(m)
      list.items.push(m)
    }
    const m=list.items[slot]
    m.visible=true
    const u=m.material.uniforms
    u.hue.value.setHex(colour)
    u.intensity.value=power*(soft?.57:1)
    u.time.value=soft?0:now%320
    u.stage.value=fraction
    return m
  }
  function light(pos,colour,width,strength){
    const m=take(sourceStar,colour,strength)
    m.position.copy(pos)
    m.material.uniforms.size.value=width
  }
  function globe(pos,r,colour,strength,spread=0,charge=1){
    if(!(r>0))return
    const m=take(veil,colour,strength,charge)
    m.position.copy(pos)
    m.scale.setScalar(r)
    m.material.uniforms.front.value=spread
  }
  function bolt(from,to,colour,power,r,lit,charge){
    const m=take(filament,colour,power,charge)
    const u=m.material.uniforms
    u.a.value.copy(from)
    u.b.value.copy(to)
    u.width.value=r
    u.hot.value=lit
    u.extent.value=from.distanceTo(to)
  }
  function drawZone(z,tracer=0){
    const x=z.source
    const col=tone(x),armed=!x.delay
    const charge=telegraph(x,now-timeRead)
    const pulse=x.shape==='pulse',beam=x.shape==='daystar'
    // Use the optical mounts for loaded Titans and the line overlay
    // only on the tactical chart or an unresolved remote shooter.
    if (beam && (x.mark?.startsWith('yard-') || (!current.tactical && (x.sender === current.id ||
        neighbors.get(x.sender)?.obj?.userData.solid?.userData.modelState === 'ready')))) return
    space(origin,z.a)
    space(end,z.b)
    space(axis,z.unit)
    const width=z.radius||Math.min(.46,z.length*.047)
    if(tracer){
      if(beam){
        const power=(1-tracer)**1.45
        bolt(origin,end,col,1.67*power,.96+.32*power,1,1)
        globe(end,Math.min(z.length*.27,5)*Math.sqrt(tracer),col,.64*power,1)
        light(end,col,Math.min(z.length,16),2*power)
      }else if(pulse){
        globe(end,z.radius*Math.pow(tracer,.52),col,.98*(1-tracer),1)
        light(end,col,z.radius*2,1.74*(1-tracer))
      }
      if(z.burn)globe(origin,z.burn*Math.pow(tracer,.5),0xf5b561,.72*(1-tracer),1)
      return
    }
    if(!armed&&z.burn)globe(origin,z.burn,0xf5b561,.18,0,charge)
    if(pulse){
      globe(end,width,col,.58,0,charge)
      globe(end,width*(.1+.9*charge),col,.35,1)
      light(end,col,width,.68*charge)
    }else if(!beam){
      const tube=take(field,col,armed?.43:.38,charge)
      tube.position.lerpVectors(origin,end,.5)
      tube.quaternion.setFromUnitVectors(Y,axis)
      const edge=z.slope?z.slope*z.length:z.radius
      tube.scale.set(edge,z.length,edge)
      const u=tube.material.uniforms
      u.hot.value=+armed
      u.size.value=z.length
      u.cone.value=+!!z.slope
      if(z.bend){
        const fan=take(sweepArc,col,.51)
        const g=fan.material.uniforms
        g.a.value.copy(origin)
        g.u.value.copy(axis)
        g.b.value.copy(space(bend,z.bend))
        g.turn.value=z.turn
        g.reach.value=z.length
      }
    }else globe(end,.42+1.5*(1-charge),col,.52,0,charge)
    const plume=canopy(x.sender)
    const dist=Math.min(plume*.45,z.length*.48)
    hot.copy(origin).addScaledVector(axis,dist)
    const sparkSize=Math.max(width*.77,plume*.73)
    light(hot,col,sparkSize*(armed?1.65:.34+.74*charge),armed?1.4:.48+.85*charge)
    if(!armed&&charge>.3)globe(hot,sparkSize*(1-charge)*.4,col,.52,1,charge)
    bolt(origin,end,col,armed?1:.69,armed?Math.max(width*.78,.41):Math.min(.3,width*(.027+.042*charge)),+armed,charge)
  }
  let timeRead=0,current=null,own=null,neighbors=null
  const body=id=>id===current.id?own:neighbors.get(id)?.obj
  const canopy=id=>Math.max(.15,id===current.id?own.scale.x*10:neighbors.get(id)?.obj?.scale.x||1)
  const equipment=machinery(meshFor,take,body,canopy,globe,light,bolt)
  function release(x,age){
    const a=item(current,x.weapon)
    if(!ring(a)||!Number.isSafeInteger(x.radius)||x.radius<=0||x.radius>100000||!Array.isArray(x.from)||x.from.length!==3||!x.from.every(Number.isSafeInteger))return false
    const radius=x.radius*.001
    space(origin,x.from).multiplyScalar(.000001)
    const hue=pulseColour(a)
    const crest=soft?1:1-Math.pow(1-Math.min(1,age/.78),2.2)
    const reach=radius*(.074+.926*crest)
    const power=(1-age*age)*(.92-.24*age)
    const shell=take(front,hue,power,soft?1:age)
    shell.position.copy(origin)
    shell.scale.setScalar(reach)
    shell.material.uniforms.mixBand.value=waves(a).filter(v=>v>0).length>1?1:0
    shell.material.uniforms.fireSeed.value=(x.key%37)*.7
    if(!soft){
      light(origin,hue,Math.max(.5,radius*.62),1.25*(1-age)**3)
      if(age<.63)globe(origin,reach*(.69+.24*age),hue,.24*(1-age/.63),1)
    }
    return true
  }
  function echo(e,t){
    const age=t-e.start
    if(age<0||age>=1)return false
    if(e.burst?.shape==='ringPulse')return release(e.burst,age)
    if(e.burst){
      const z=shotZone(e.burst)
      if(!z)return false
      drawZone(z,Math.max(age,.0001))
      return true
    }
    if(!['leap','portal','clone','command','siphon','tow','jam'].includes(e.effect))return false
    const host=body(e.source)
    const reach=canopy(e.source)
    end.set(e.x,e.z||0,-e.y)
    const decay=1-age
    if(e.effect==='leap'){
      if(host){
        bolt(end,host.position,0x84ddff,decay*.97,Math.max(.19,reach*.28),1,1)
        globe(host.position,reach*(.44+age),0x84ddff,decay*.59,1)
      }
      light(end,0x8be3ff,reach*1.65,decay)
    }else if(e.effect==='clone'){
      globe(end,reach*(.5+.5*age),0x7ef4da,.34*decay,1)
    }else if(e.effect==='command'||e.effect==='portal'){
      const bridge=e.effect==='portal'
      const tint=bridge?0xc39bff:0x75efdf
      const radius=bridge?reach*1.25:Math.max(1,e.amount*.001)
      globe(end,radius*Math.pow(age,.91),tint,.67*decay,1)
      globe(end,radius*.51*age,tint,.43*decay,1)
      if(bridge)light(end,tint,reach*2.8,decay)
    }else if(e.effect==='jam'){
      globe(end,canopy(e.victim)*(.45+.54*age),0xcc98ff,.7*decay,1)
    }else if(host){
      const tow=e.effect==='tow',colour=tow?0x69dced:0xf8be66
      const port=body(e.victim)?.position||end
      bolt(port,host.position,colour,.62*decay,.075,tow?0:1,1)
      light(port,colour,Math.max(.5,canopy(e.victim)*1.5),decay*.55)
    }
    return true
  }
  function draw(s,actors,ship,t,quiet){
    current=s
    own=ship
    neighbors=actors
    now=t
    timeRead=s.received
    soft=quiet
    if(prior!==s.scene){
      prior=s.scene
      fields=visibleFields(s)
      zones=zoneList(s)
      notice(zones,s)
    }
    if(!fields.length&&!zones.length&&!s.impacts?.length){
      if(canvas.dataset.fields)delete canvas.dataset.fields
      group.visible=false
      if(canvas.dataset.salvo)delete canvas.dataset.salvo
      if(canvas.dataset.zones)delete canvas.dataset.zones
      return
    }
    for(const list of pool.values())list.next=0
    let shown=0
    for(const f of fields){
      if(equipment(f,quiet))shown++
      if(shown>=(quiet?5:12))break
    }
    if(shown){
      if(canvas.dataset.fields!==String(shown))canvas.dataset.fields=String(shown)
    }else if(canvas.dataset.fields)delete canvas.dataset.fields
    const count=Math.min(zones.length,quiet?5:12)
    for(let i=0;i<count;i++)drawZone(zones[i])
    let flashes=0
    for(let j=(s.impacts?.length||0)-1;j>=0&&flashes<(quiet?5:14);j--){
      if(echo(s.impacts[j],t))flashes++
    }
    for(const list of pool.values())for(let i=list.next;i<list.items.length;i++)list.items[i].visible=false
    group.visible=!!(count||flashes||shown)
    const phase=count?zones[0].source.delay?'warning':'active':flashes?'release':''
    if(phase){
      if(canvas.dataset.salvo!==phase)canvas.dataset.salvo=phase
      if(canvas.dataset.zones!==String(count))canvas.dataset.zones=String(count)
    }else if(canvas.dataset.salvo){delete canvas.dataset.salvo;delete canvas.dataset.zones}
  }
  return {clear,draw}
}

