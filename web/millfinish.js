import * as T from 'three'
import { rolledParts } from './worksfinish.js'
import { beltLane } from './shiftline.js'

// Field equipment in the three 16 m modules of the west yard. The bearings,
// pipe collars and catwalks use the same local frame as the flight survey.
const iron=0x42505b, black=0x19232b, pale=0xd5d5bc, rim=0x96b0b4, tin=0x6f8187
const rust=0xb6562b, gold=0xf4af38, blue=0x28617a, chalk=0xe7f5f1
const half=Math.PI*.5, tau=Math.PI*2
const lamps=0xffd397

export function finishMill(root,levels,body,glow,fire) {
  const [drill,belt,kiln,power,warehouse]=levels
  const group=new T.Group()
  group.name='Plant walkways'
  root.add(group)
  const items=new Set(), batches=new Map(), atlas=[]
  const matrix=new T.Matrix4(), unit=new T.Vector3(0,1,0)
  const p=new T.Vector3(), dimensions=new T.Vector3(), rot=new T.Quaternion()
  const direction=new T.Vector3(), angle=new T.Euler()
  function row(name,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,axial=false){
    if (!axial) rot.setFromEuler(angle.set(rx,ry,rz))
    matrix.compose(p.set(x,y,z),rot,dimensions.set(w,h,d))
    if(!batches.has(name)) batches.set(name,[])
    batches.get(name).push([color,matrix.clone()])
  }
  const box=(...args)=>row('plates',...args)
  const lit=(...args)=>row('visor',...args)
  const drum=(color,x,y,z,r,h,rx=0,rz=0)=>row('tubes',color,x,y,z,r,h,r,rx,0,rz)
  function rod(color,r,x,y,z,a,b,c) {
    direction.set(a-x,b-y,c-z)
    const length=direction.length()
    if (length<.0001) return
    rot.setFromUnitVectors(unit,direction.normalize())
    row('tubes',color,(a+x)/2,(b+y)/2,(c+z)/2,r,length,r,0,0,0,true)
  }
  function conduit(color,r,points) {
    for(let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i]
      rod(color,r,...a,...b)
      const length=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
      for(let j=0;j<=Math.floor(length/3.6);j++){
        const t=(j+.42)/(Math.floor(length/3.6)+1)
        const start=a.map((v,k)=>v+(b[k]-v)*(t-r*.53/length))
        const end=a.map((v,k)=>v+(b[k]-v)*(t+r*.53/length))
        rod(tin,r*1.17,...start,...end)
      }
    }
    for (const a of points.slice(1,-1)) row('joints',color,...a,r*1.04,r*1.04,r*1.04)
  }
  function rail(x,y,z,w,d=0) {
    const count=Math.ceil(Math.hypot(w,d)/1.8)
    for(let i=0;i<=count;i++){
      const s=i/count, a=x+s*w,b=z+s*d
      box(iron,a,y+.49,b,.078,1.04,.078)
      box(gold,a,y+.15,b,.105,.18,.105)
    }
    for(const h of [.55,1.03]) rod(h===.55?tin:gold,.046,x,y+h,z,x+w,y+h,z+d)
  }
  function grille(x,y,z,w,h,n){
    box(black,x,y,z,w,h,.12)
    for (let i=0;i<n;i++) box(tin,x,y+h*((i+.5)/n-.5),z+.091,w*.95,h/n*.53,.13,.35)
    for (const s of [-1,1]) box(iron,x+s*w/2,y,z+.09,.08,h+.1,.12)
  }
  function sign(label,x,y,z,w,d,ink=false) {
    atlas.push({label,x,y,z,w,d,ink})
  }

  // Long, ribbed base with three independently serviced cable trays.
  for(const x of [-16,0,16]) {
    for(const s of [-1,1]) {
      for(let j=0;j<9;j++) {
        const a=x-7.04+j*1.76
        if(x===0 && Math.abs(a)<3 && s===1) continue
        box(black,a,.02,s*5.322,1.66,.54,.052)
        box(tin,a,.15,s*5.36,1.37,.12,.068)
        box(pale,a-.76,.12,s*5.38,.08,.32,.095)
        if(!(j%3)) lit(lamps,a,.19,s*5.412,.58,.066,.049)
      }
      for(let k=-7;k<=7;k+=2) box(tin,x+k,.52,s*3.36,.013,.01,3.28)
    }
    for(const z of [-4.7,4.7]) {
      for(let j=0;j<11;j++){
        const a=x-7.22+j*1.445
        if(x===0 && Math.abs(a)<2.8 && z>0) continue
        box(pale,a,.523,z,.65,.014,.109)
      }
    }
  }
  if(drill) {
    // Oil line from the hydraulic bank to the accessible service landing.
    for(const s of [-1,1]) {
      const x=-16+s*2.3
      conduit(s===1?gold:rust,.094,[[x,1.14,-2.16],[x,3.1,-2.16],[x,3.1,3.12],[x,9.69,3.12],[x,9.69,2.17]])
      drum(black,x,5.13,3.12,.14,1.52)
      for(const h of [4.4,5.94,7.82]) drum(rim,x,h,3.12,.16,.16)
    }
    box(iron,-16,6.36,3.34,5.49,.26,1.42)
    box(rim,-16,6.52,3.34,5.48,.1,1.42)
    rail(-18.6,6.56,3.95,4.24)
    rail(-18.6,6.56,3.95,0,-1.37)
    for(const x of [-14.95,-14.21]) box(gold,x,3.91,4.03,.064,6.7,.064)
    for(let j=0;j<17;j++)box(rim,-14.59,.93+j*.33,4.03,.79,.054,.065)
    for(const x of [-18,-14]) {
      rod(iron,.092,x,5.28,2.72,x,6.33,3.9)
      for(const z of [-1.9,2.75]) {
        box(black,x,9.69,z,1.04,.21,.9)
        box(pale,x,9.9,z,.75,.17,.68)
        for (const y of [1.36,2.83,3.4]) drum(tin,x,y,z,.61,.13)
      }
    }
    sign('D 01',-16,9.54,3.41,2.82,.93,true)
    // Twin linkages sit outside the stroke of the walking beam.
    for (const z of [-2.41,3.24]) {
      box(black,-16,10.11,z,5.581,.19,.23)
      for(const x of [-18.46,-17.27,-14.73,-13.54]){
        box(tin,x,10.28,z,.291,.68,.26)
        drum(iron,x,10.37,z,.091,.379,half)
      }
      for(const s of [-1,1]){
        const x=-16+2.51*s
        box(iron,x,8.588,z,.222,2.738,.196)
        rod(rim,.093,x,9.411,z,-16+1.68*s,10.171,z)
        rod(iron,.077,x,7.501,z,-16+1.51*s,8.192,z)
        rod(iron,.074,x,7.228,z,-16+2.51*s,10.27,z)
      }
    }
    for(const s of [-1,1]){
      box(black,-16+s*2.08,9.213,3.269,.86,.242,.382)
      lit(lamps,-16+s*2.08,9.081,3.288,.65,.055,.219)
    }
    grille(-16.41,2.26,3.09,2.45,1.26,6)
    for(let i=0;i<drill;i++){
      const z=i*1.5-1
      drum(black,-22,4.05,z,.42,.33)
      drum(rim,-22,4.29,z,.23,.19)
      conduit(rust,.14,[[-22,4.43,z],[-22,4.72,z],[-20.4,4.72,z],[-20.4,1.16,z],[-18,1.16,z]])
    }
  }
  if (power) for(let j=0;j<power;j++) {
    const x=-10.8+j*2.2
    drum(black,x,5.06,-2.94,.97,.08)
    for(let k=0;k<8;k++){
      const a=k*tau/8
      box(rim,x+1.02*Math.cos(a),2.56,-2.94+1.02*Math.sin(a),.06,3.99,.076)
    }
    conduit(j===1?rust:rim,.14,[[x,3.11,-1.97],[x,3.11,-1.22],[x,.95,-1.22],[x+1.51,.95,-1.22]])
    for (const h of [1.45,2.66]) drum(gold,x,h,-1.22,.19,.26)
    box(iron,x,.83,-.29,1.86,.55,1.12)
    grille(x,1.28,.13,1.51,.91,4)
  }
  if (belt) {
    for(let j=0;j<belt;j++){
      const z=beltLane(j)
      for(let i=0;i<26;i++) {
        const x=-10.862+i*.91
        drum(i%4?tin:gold,x,1.71,z,.206,.85,half)
      }
      for(let i=0;i<11;i++) {
        const x=-11.41+i*2.4
        box(black,x,.61,z,.66,.26,.68)
        for(const s of [-1,1]) box(tin,x+s*.33,1.22,z,.109,1.27,.42,0,0,-s*.54)
        box(gold,x,1.89,z+.401,.39,.16,.07)
      }
    }
    // The first and last crossbeams clear the raised return covers.
    for(const x of [-9.83,8.73,10.89]){
      box(iron,x,2.18,1.893,.17,3.37,.19)
      box(tin,x,3.9,3.226,.2,.19,2.85)
      lit(chalk,x,3.782,3.543,.18,.06,2.016)
      rod(iron,.06,x,3.05,1.9,x,3.86,2.63)
    }
    for(const x of [-11.5,12.5]){
      box(rust,x,3.074,4.837,1.608,.841,.086)
      sign(x<0?'IN':'OUT',x,3.074,4.892,1.51,.692)
    }
  }
  if(kiln) {
    for (let j=0;j<8;j++){
      const x=-3.23+j
      box(tin,x,2.56,2.244,.081,4.32,.16)
      box(iron,x,2.47,-2.98,.12,4.29,.14)
    }
    for(const x of [-3.81,4.35]) {
      for(const z of [-2.73,2]) box(rim,x,2.63,z,.25,4.23,.21)
      for(let k=0;k<6;k++) box(tin,x,3.3,-2.01+k*.65,.14,1.92,.083)
    }
    for(let i=0;i<3;i++){
      const x=-2.43+i*2.75
      grille(x,3.27,-3.12,2.12,1.49,7)
      if(i>=kiln) {
        grille(x,3.35,2.22,2,1.04,6)
        box(black,x,5.21,-.84,2.32,.09,2.52)
        for(let j=0;j<9;j++)box(tin,x,5.28,-1.94+j*.28,2.26,.091,.15)
        continue
      }
      box(black,x,3.93,2.37,2.25,.21,.48)
      box(rust,x,4.13,2.48,2.37,.2,.66)
      for(let k=-3;k<=3;k++)box(black,x+k*.281,4.13,2.824,.052,.211,.068)
      for(const s of [-1,1]) box(black,x+s*1.03,3.41,2.33,.13,1.07,.13)
      for (let j=0;j<6;j++) box(iron,x-.91+j*.36,3.4,2.36,.075,.62,.1)
      for(const h of [7.78,10.21])drum(pale,x,h,-.83,1.314,.071)
      for(const h of [5.56,11.89,13.52,14.68]) drum(black,x,h,-.83,h>13?.741:1.32,.078)
      // Service ring with radial guardrail and four grounded struts.
      drum(iron,x,7.01,-.83,1.49,.19)
      for(let k=0;k<12;k++) {
        const a=k*tau/12, b=(k+1)*tau/12
        const ax=x+1.44*Math.cos(a), az=-.83+1.44*Math.sin(a)
        const bx=x+1.44*Math.cos(b), bz=-.83+1.44*Math.sin(b)
        if(!(k%2)) rod(tin,.048,ax,7.03,az,ax,7.93,az)
        rod(gold,.042,ax,7.91,az,bx,7.91,bz)
      }
      conduit(rim,.116,[[x-1.28,5.19,.4],[x-1.28,10.74,.4],[x,10.74,.4],[x,10.74,.14]])
      conduit(rust,.196,[[x+1.1,5.01,-2.43],[x+1.1,6.43,-2.43],[x,6.43,-2.43],[x,6.43,-1.81]])
      box(rust,x,9.76,1.99,1.62,.72,.055)
      sign('F '+(i+1),x,9.76,2.022,1.61,.7,true)
    }
    box(iron,.27,5.57,1.7,8.12,.24,.85)
    rail(-3.76,5.69,2.08,6.56)
    box(tin,3.04,7.24,1.93,.1,5.72,.14)
    for (let i=0;i<6;i++){
      for(let j=0;j<6;j++){
        const a=j*Math.PI/6,b=(j+1)*Math.PI/6,y=5.98+i*.8
        rod(gold,.043,3.47+.5*Math.cos(a),y,1.92+.5*Math.sin(a),3.47+.5*Math.cos(b),y,1.92+.5*Math.sin(b))
      }
    }
    box(iron,.07,9.78,1.44,7.59,.16,1.04)
    rail(-3.65,9.88,1.91,6.41)
    for (const x of [-3.39,-1.04,1.47,3.52]) {
      box(iron,x,7.52,.92,.17,4.66,.16)
      box(gold,x,7.19,.92,.19,.29,.18)
      rod(tin,.075,x,8.52,.92,x,9.75,1.92)
    }
    rod(iron,.096,-1,5.58,.98,1.47,9.69,.98)
    rod(iron,.096,1.47,5.58,.98,3.52,9.69,.98)
    // Exhaust heat is visible only during an actual refining cycle.
    for(let j=0;j<kiln;j++) row('fire',0xff7132,-2.43+j*2.75,4.78,2.391,2.06,.079,.26)
    for(const v of [0,1]) {
      const y=1.64+v*.71
      conduit(v?gold:rim,.125,[[-6.8,1.12,-.88],[-5.4,1.12,-.88],[-5.4,y,-.88],[-4.1,y,-.88]])
    }
    drum(blue,-5.24,2.21,.37,.79,3.28)
    for (const h of [1.27,3.38,3.91])drum(tin,-5.24,h,.37,.85,.16)
    conduit(rust,.16,[[-5.24,4,.37],[-5.24,4.49,.37],[-3.7,4.49,.37]])
  }
  if(warehouse) {
    for(let i=0;i<12;i++) {
      const x=13.17+i*.696
      box(tin,x,3.34,3.34,.092,5.65,.119)
      box(rim,x,6.54,-.38,.072,.079,7.68)
    }
    for(let j=0;j<7;j++) {
      const z=-3.23+j*1.05
      for(const x of [12.85,21.15]) box(rim,x,3.39,z,.18,5.72,.088)
    }
    box(iron,17,4.61,3.64,8.08,.23,.7)
    box(gold,17,4.68,3.98,8.08,.09,.07)
    if(warehouse===1) sign('BAY 03',15.83,3.6,3.56,3.48,1.05)
    else {
      box(black,15.83,5.119,3.91,3.52,.784,.123)
      sign('BAY 03',15.83,5.119,3.999,3.423,.741)
    }
    grille(19.21,3.63,3.46,2.36,1.05,6)
    box(iron,19.74,1.81,3.63,1.43,2.47,.24)
    box(tin,19.74,1.86,3.79,1.08,2.12,.12)
    box(black,19.74,2.41,3.89,.91,.59,.09)
    lit(0x88e8f9,19.74,2.48,3.94,.79,.23,.09)
    box(rim,19.74,.734,4.1,1.55,.33,.96)
    for (const x of [14.32,17.12]){
      box(iron,x,6.89,-.81,2.35,.69,2.74)
      drum(black,x,7.23,-.81,1.03,.23)
      drum(rim,x,7.34,-.81,.806,.15)
      drum(black,x,7.4,-.81,.714,.13)
      for(let j=0;j<6;j++) box(tin,x,7.493,-1.31+j*.2,1.12,.044,.065)
      grille(x,6.85,.6,1.95,.52,4)
    }
    conduit(gold,.102,[[20,6.52,.42],[20,7.05,.42],[20,7.05,-2.9],[17.12,7.05,-2.9],[17.12,7.05,-2.1]])
    for(const z of [-2.6,.12]){
      for(const h of [1.14,3.89,4.82]) drum(iron,21.63,h,z,1.109,.12)
      drum(blue,21.63,5.97,z,.72,.43)
      conduit(rim,.167,[[21.64,6.14,z],[21.64,6.81,z],[20.49,6.81,z],[20.49,5.77,z]])
    }
  }
  for (const [name,rows] of batches) {
    const geometry=name==='tubes'?new T.CylinderGeometry(1,1,1,10):
      name==='joints'?new T.SphereGeometry(1,8,6):new T.BoxGeometry()
    const mat=name==='visor'?glow:name==='fire'?fire:body
    if(mat===body)rolledParts(geometry)
    const mesh=new T.InstancedMesh(geometry,mat,rows.length)
    mesh.name='Plant '+name
    mesh.castShadow=mesh.receiveShadow=mat===body
    const color=new T.Color()
    rows.forEach(([c,m],i)=>{
      mesh.setMatrixAt(i,m)
      mesh.setColorAt(i,color.setHex(c))
    })
    mesh.computeBoundingSphere()
    group.add(mesh)
    items.add(mesh)
    items.add(geometry)
  }
  if(atlas.length) labels(atlas,group,items)
  return {
    group,
    dispose() {
      root.remove(group)
      for(const o of items)o.dispose()
      items.clear()
    }
  }
}

// One atlas and one draw for the equipment plates, even on a full line.
function labels(rows,group,items){
  const page=document.createElement('canvas')
  page.width=256
  page.height=96*rows.length
  const g=page.getContext('2d')
  const position=[],uv=[],tri=[]
  for(let i=0;i<rows.length;i++){
    const {x,y,z,w,d,ink,label}=rows[i]
    g.fillStyle=ink?'#913c20':'#17364b'
    g.fillRect(0,0,256,96)
    g.strokeStyle=ink?'#f1b481':'#a1c0c9'
    g.lineWidth=3
    g.strokeRect(4,4,248,88)
    g.fillStyle='#f2f2e2'
    g.textAlign='center'
    g.font='bold 65px monospace'
    g.fillText(label,128,71,205)
    for (const a of [13,243])for(const b of [14,82])g.fillRect(a-2,b-2,5,5)
    g.translate(0,96)
    const t=1-(i+.01)/rows.length,v=1-(i+.99)/rows.length
    position.push(x-w/2,y-d/2,z,x+w/2,y-d/2,z,x+w/2,y+d/2,z,x-w/2,y+d/2,z)
    uv.push(0,v,1,v,1,t,0,t)
    const j=4*i
    tri.push(j,j+1,j+2,j,j+2,j+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  const texture=new T.CanvasTexture(page)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const mat=new T.MeshStandardMaterial({map:texture,roughness:.84,metalness:.18})
  const mesh=new T.Mesh(geo,mat)
  mesh.name='Plant signs'
  mesh.receiveShadow=true
  group.add(mesh)
  for(const resource of [geo,mat,texture])items.add(resource)
}
// All active kilns share a draw. Billboards grow from the stack outlets,
// drift with the lander's east/north wind, and disperse after shutdown.
export function stackVapour(parent,kilns,azimuth) {
  const lifetime=3.35
  const geom=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(1,1)
  geom.index=quad.index
  geom.setAttribute('position',quad.attributes.position)
  const stacks=[]
  for(let i=0;i<kilns;i++)for(let j=0;j<22;j++)
    stacks.push(-2.43+i*2.75,(j+i*.237)/22,Math.cos((j+2*i)*5.3),Math.sin((j*7+i)*.83))
  geom.setAttribute('outlet',new T.InstancedBufferAttribute(new Float32Array(stacks),4))
  geom.instanceCount=stacks.length/4
  const u={
    time:{value:0}, windowAge:{value:new T.Vector2()}, daylight:{value:1}, wind:{value:new T.Vector2()},
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:u,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform vec2 wind, windowAge;
      uniform float time;
      attribute vec4 outlet;
      varying vec2 radial;
      varying float haze;
      void main(){
        float age=fract(time+outlet.y);
        float spread=.94+4.8*age;
        radial=position.xy*2.;
        vec2 drift=wind*age*age+outlet.zw*(age*1.14+.21);
        vec3 origin=vec3(outlet.x+drift.x,15.99+age*(8.52+outlet.z),-.83+drift.y);
        vec4 centre=modelViewMatrix*vec4(origin,1.);
        centre.xy+=position.xy*spread;
        gl_Position=projectionMatrix*centre;
        haze=(.27+.055*outlet.w)*(1.-smoothstep(.03,1.,age));
        haze*=smoothstep(windowAge.x-.06,windowAge.x+.014,age)*(1.-smoothstep(windowAge.y-.027,windowAge.y+.042,age));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec2 radial;
      varying float haze;
      uniform float daylight;
      void main(){
        float q=max(0.,1.-dot(radial,radial));
        if(q*haze<.001)discard;
        #include <logdepthbuf_fragment>
        vec3 light=mix(vec3(.064,.094,.119),vec3(.67,.713,.724),daylight);
        gl_FragColor=vec4(light,haze*q*q);
        #include <colorspace_fragment>
      }`,
  })
  const mesh=new T.Mesh(geom,material)
  mesh.name='Refinery vapour'
  mesh.visible=false
  mesh.frustumCulled=false
  parent.add(mesh)
  let first, last
  const cs=Math.cos(azimuth),sn=Math.sin(azimuth)
  return {
    update(time,active,air,wind,sky,range) {
      if (active && air>0) {
        if (last==null || time<last || time-last>lifetime) first=time
        last=time
      }
      mesh.visible=air>0 && range<580 && last!=null && time>=last && time-last<lifetime
      if(!mesh.visible) return
      const [east,north]=wind||[0,0]
      u.time.value=(time/lifetime)%64
      u.windowAge.value.set((time-last)/lifetime,Math.min(1.1,(time-first)/lifetime+.02))
      u.daylight.value=Math.max(.02,Math.min(1,sky))
      u.wind.value.set(cs*east+sn*north,sn*east-cs*north).multiplyScalar(1.27)
    },
    dispose(){parent.remove(mesh);geom.dispose();material.dispose()}
  }
}
