// Construction drawings shared with the server-side collision exporter.
// Deck coordinates are Z up. All distances are fractions of the survey
// radius. One opaque draw for the static skin and one for any moving rotor.
import { coldStore } from './coldstore.js'
import { phaseArray } from './phasearray.js'
import { Color, Vector3, Matrix4, Quaternion, Euler } from 'three'

const tau = 2*Math.PI
const C = Math.cos, S = Math.sin
const xy = (r,a,z=0) => [C(a)*r,S(a)*r,z]
const origin = [0,0,0]
const dark=0, iron=1, zinc=2, bone=3, brass=4, enamel=5, glass=6, cell=7, ice=8, ember=9, neon=10, voidPlate=11, warning=12
const oct = [[1,-.64],[1,.64],[.67,1],[-.67,1],[-1,.64],[-1,-.64],[-.67,-1],[.67,-1]]
const camber = [[1,-.62],[1,.34],[.69,.91],[.02,1],[-.72,.9],[-1,.27],[-1,-.41],[-.86,-.94],[.10,-1],[.78,-.87]]
const panel = [[1,-1],[1,1],[-1,1],[-1,-1]]
const palettes=[
  [0xb97532,0x8bdbff], [0x226278,0x73cfee], [0x97462f,0xff9d43], [0x675477,0xa3b4ff],
  [0x395865,0x7af4d8], [0xb04c25,0xff7753], [0xad7626,0x86e2fe], [0x405b71,0xd6f9ff],
  [0x335984,0x61d5ff], [0x715a66,0xeb9747], [0x597b8d,0x96e5fe], [0x9f4c36,0x88dfee],
  [0x826449,0xffb15b], [0x365988,0x70eeff], [0x9a4d2b,0xffa05d], [0x437582,0x93cfff],
  [0x655064,0x89fbda], [0x7f3454,0xff7258], [0x5f293e,0xef6f48], [0x7e3d37,0xff9260],
  [0x6a3642,0xff6839], [0x9a4430,0xff885f], [0x356577,0x47efd8],
  [0x856242,0xffcf72], [0x5c4184,0xac98ff], [0x327967,0x69f3cd]
]
function pigment(id) {
  const [p,l]=palettes[id-1]||palettes[0]
  return [0x27333f,0x586371,0x94a2ae,0xd0d5d4,0xb98351,p,0x102535,0x304f69,0x99deff,0xffa653,l,0x101825,0xf14328]
    .map((t,i)=>({
      rgb:new Color(t).toArray(),
      finish: (i>=8&&i<=10 || i===12) ? [.14,.32,i===12?2.4:i===10?3.2:2.2,1]:
        [i===3?.31:i===6?.42:.63,i===6?.19:i===2?.29:.39,0,i===6?.70:i===11?.43:.96]
    }))
}
function stock(metal) {
  const coords=[], colors=[], coats=[]
  let matrix=new Matrix4()
  // Bake each fixed attachment once. Contact triangles share these exact coordinates.
  function point(a) {return new Vector3(...a).applyMatrix4(matrix)}
  function tri(m,a,b,c) {
    const ink=metal[m]
    coords.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
    colors.push(...ink.rgb,...ink.rgb,...ink.rgb)
    coats.push(...ink.finish,...ink.finish,...ink.finish)
  }
  function quad(m,a,b,c,d) {
    tri(m,a,b,c);tri(m,a,c,d)
  }
  function cap(m,v,flip) {
    for (let i=1;i+1<v.length;i++) {
      if(flip)tri(m,v[0],v[i+1],v[i])
      else tri(m,v[0],v[i],v[i+1])
    }
  }
  function stitch(m,a,b) {
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length
      quad(Array.isArray(m)?m[j%m.length]:m,a[j],a[k],b[k],b[j])
    }
  }
  function at(center,rotation,fn,scale=1) {
    const old=matrix
    const q=rotation instanceof Quaternion?rotation:new Quaternion().setFromEuler(new Euler(...rotation))
    matrix=old.clone().multiply(new Matrix4().compose(new Vector3(...center),q,new Vector3(scale,scale,scale)))
    fn()
    matrix=old
  }
  // A sequence of non-circular sections permits taper, rake and deck steps.
  function keel(m,seq,profile=oct) {
    let prev
    const end=Array.isArray(m)?m[0]:m
    for(const [z,r,h=r,x=0,y=0] of seq){
      const next=profile.map(([a,b])=>point([a*r+x,b*h+y,z]))
      if(prev)stitch(m,prev,next)
      else cap(end,next,true)
      prev=next
    }
    cap(end,prev,false)
  }
  function spar(m,a,b,r,s=r,k=6) {
    const vec=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const l=vec.length()
    const rot=new Quaternion().setFromUnitVectors(new Vector3(0,0,1),vec.normalize())
    at(a,rot,()=>keel(m,[[0,r],[l,s]],circle(k)))
  }
  function drum(m,r,s,z,h,n=16) {
    keel(m,[[z,r],[z+h,s]],circle(n))
  }
  function girder(m,x,y,z,w,d,h,sections=oct) {
    const path=sections.map(([u,v])=>point([x+u*w*.5,y+v*d*.5,z-h*.5]))
    const end=sections.map(([u,v])=>point([x+u*w*.5,y+v*d*.5,z+h*.5]))
    stitch(m,path,end)
    cap(m,path,true)
    cap(m,end,false)
  }
  // A swept cross-section with a chamfer and cut ends. Radius is on the centreline.
  function arc(m,r,z,width,height,start=0,span=tau,steps=Math.ceil(span*8),profile=oct) {
    let prev
    const end=Array.isArray(m)?m[0]:m
    for(let i=0;i<=steps;i++){
      const a=start+span*i/steps
      const section=profile.map(([u,v])=>point(xy(r+width*u*.5,a,z-height*v*.5)))
      if(prev)stitch(m,prev,section)
      else if(span<tau-.00001)cap(end,section,true)
      prev=section
    }
    if(span<tau-.00001)cap(end,prev,false)
  }
  function wheel(n,fn,phase=0,span=tau) {
    for(let i=0;i<n;i++){
      const a=phase+i*span/n
      at(origin,[0,0,a],()=>fn(i,a))
    }
  }
  function data() {
    return {points:new Float32Array(coords),paint:new Float32Array(colors),finish:new Float32Array(coats)}
  }
  const sheet=(m,...v)=>quad(m,...v.map(point))
  return {at,keel,spar,drum,girder,arc,wheel,data,sheet}
}
const circles=new Map()
function circle(n) {
  if(!circles.has(n))circles.set(n,Array.from({length:n},(_,i)=>xy(1,i*tau/n)))
  return circles.get(n)
}

// Finned service trunk with staged expansion joints, hangar windows,
// aerials and counterweights. Reused at the heart of the installations.
function engine(g,grade=0){
  const {keel,drum,wheel,girder,arc}=g
  keel(iron,[[-.49,.045],[-.46,.089],[-.3,.1],[-.255,.18],[-.16,.185],[-.095,.132],[.08,.121],[.155,.19],[.23,.18],[.27,.12],[.41,.086],[.52,.04]],circle(16))
  for(const z of [-.32,-.25,-.19,-.085,.04,.14,.225,.31]){
    const r=Math.abs(z)>.29?.119:Math.abs(z)<.1?.142:.195
    drum(z===.225||z===-.25?brass:z>0?zinc:dark,r,r*.99,z,.018)
    arc(z===-.25||z===.14?neon:glass,r+.003,z+.021,.006,.009,0,tau,21,panel)
  }
  wheel(8,i=>{
    girder(i%2?dark:enamel,.109,0,.008,.074,.052,.28)
    girder(neon,.148,0,-.012,.004,.011,.121,panel)
    girder(i%2?iron:bone,.095,0,.316,.055,.049,.118)
    girder(brass,.068,0,-.416,.046,.032,.132)
  })
  drum(iron,.033,.003,.5,.16+grade*.038,9)
  drum(warning,.008,.008,.656+grade*.038,.013,8)
}
function lattice(g,length,height,segments=6) {
  const {spar}=g
  for (const z of [-height,height]) spar(iron,origin.map((_,i)=>i===2?z:0),[length,0,z],.005,.004)
  for (let i=0;i<segments;i++) {
    const z=i%2?height:-height
    spar(i%3?zinc:brass,[i*length/segments,0,z],[(i+1)*length/segments,0,-z],.0038)
  }
}
function refinery(g,id){
  const {at,wheel,arc,girder,drum,keel}=g
  const foundry=[3,6,10,11,21].includes(id)
  const n=foundry?12:id===1?8:10
  const broken=id===1||id===8||id===18
  const angle=tau/n
  engine(g,id%3)
  const span=broken?tau-angle*2.1:tau
  arc(dark,.615,.016,.124,.068,.54,span)
  arc(zinc,.663,-.03,.027,.052,.54,span)
  arc(brass,.54,.013,.012,.061,.54,span,53,panel)
  arc(neon,.677,-.02,.004,.009,.54,span,65,panel)
  arc(iron,.454,.061,.014,.012,.54,span,42,panel)
  wheel(n,i=>{
    if(broken&&i>=n-2)return
    const spur=i%2===0
    if (spur || foundry) {
      at([.108,0,0],origin,()=>lattice(g,.496,.047))
      girder(iron,.375,0,.012,.53,.047,.039)
      girder(spur?brass:dark,.352,.016,.04,.352,.017,.023,panel)
    }
    const tint=(i+id)%3===0?enamel:i%2?iron:zinc
    arc([tint,iron,glass,zinc,dark,iron,tint,tint],.619,.065,.136,.07,-angle*.434,angle*.863,7)
    arc(ice,.686,.057,.008,.006,-angle*.31,angle*.52,6,panel)
    arc(iron,.574,-.089,.07,.057,-angle*.39,angle*.776,5)
    for(let j=0;j<6;j++) arc(j===0?ember:ice,.576,-.117,.009,.009,-angle*.364+angle*.121*j,.019,1,panel)
    girder(tint,.62,0,.123,.112,.091,.043)
    girder(enamel,.651,0,.149,.042,.063,.012)
    if(!spur) {
      at([.622,0,.143],origin,()=>{
        drum(iron,.034,.024,0,.056,8)
        drum(warning,.006,.006,.054,.01,6)
      })
    } else at([.7,0,.027],[0,Math.PI/2,0],()=>{
      const h=foundry?.26:.118
      keel([iron,dark,zinc,dark,enamel,iron,zinc,iron],[[0,.066,.081],[.055,.076,.063],[h,.021,.051],[h+.03,.008,.021]],camber)
      girder(brass,.04,.006,.068,.026,.024,.13)
      girder(neon,0,0,h+.03,.014,.036,.007)
      if(foundry)for(const k of [-1,1])girder(dark,.062,k*.022,.124,.008,.013,.267)
    })
  },.54+angle/2)
  if(foundry){
    arc([dark,zinc,iron,zinc],.326,-.203,.062,.051)
    arc(neon,.351,-.23,.012,.009,0,tau,44,panel)
    wheel(6,i=>{
      girder(iron,.224,0,-.206,.24,.029,.044)
      girder(i%2?zinc:brass,.32,0,-.293,.07,.064,.143)
    })
  }
}

// Segmented paraboloid. The back stays open between the ribs so a ship
// can pass the feed without hitting an invisible cylinder.
function mirror(g,petals,radio) {
  const {at,wheel,girder,spar,arc,drum}=g
  const pitch=tau/petals
  const h=r=>r*r*.46
  wheel(petals,(j,a)=>{
    if(!radio&&(j===1||j===2||j===9))return
    for(let k=0;k<6;k++){
      const r=.137+k*.121
      arc(k===5&&j%3===0?enamel:(j+k)%5===0?zinc:cell,r+.06,h(r+.06),.121,.021,-pitch*.481,pitch*.963,3,panel)
      if(k<5)arc(dark,r+.117,h(r+.117),.016,.062,-pitch*.486,pitch*.972,3,panel)
    }
    at(origin,[0,0,pitch*.49],()=>{
      spar(iron,[.094,0,-.091],[.524,0,.051],.03,.018)
      spar(zinc,[.524,0,.051],[.86,0,.34],.021,.012)
      girder(j%3===1?neon:ice,.861,0,.343,.025,.016,.017)
      if((j+1)%4===0)spar(brass,[.82,0,.29],[.044,0,.7],.011,.007)
    })
  })
  drum(iron,.143,.134,-.07,.136)
  drum(enamel,.096,.119,.045,.035)
  drum(neon,.096,.07,.078,.028)
  drum(brass,.056,.036,.102,.563,12)
  drum(iron,.064,.049,.638,.074)
  drum(neon,.054,.058,.69,.009)
  drum(zinc,.029,.003,.692,.22,9)
  drum(ember,.009,.006,.898,.011,7)
}
function observatory(g,id){
  const {at,drum,arc,wheel,girder}=g
  const lost=id===17||id===7
  at([0,0,.03],[-.39,.18,0],()=>mirror(g,16,!lost))
  at([0,0,-.324],origin,()=>engine(g,0),.72)
  wheel(4,i=>{
    at([.076,0,-.317],origin,()=>lattice(g,.538,.047))
    drum(iron,.136,.139,-.343,.07,8)
    at([.609,0,-.334],[.1,i*.135,0],()=>{
      drum(dark,.064,.056,-.18,.35,12)
      girder(brass,.011,0,.025,.121,.054,.194)
      for(const z of [-.168,.127])arc(neon,.063,z,.01,.02,0,tau,12,panel)
      if(!lost||i!==1)at([0,0,.091],[0,.24,0],()=>mirror(g,8,false),.228)
    })
  },.277)
}
function spines(g,id){
  const {at,keel,wheel,girder,spar,arc}=g
  const ward=id===12||id===8
  const army=id===19||id===20
  const n=ward?3:army?6:4
  at(origin,origin,()=>engine(g,2),.86)
  wheel(n,(i,a)=>{
    at([.122,0,0],origin,()=>lattice(g,.423,.055,5))
    at([.52,0,0],[0,i%2?.155:-.087,0],()=>{
      const h=i%2?.75:.548
      keel([dark,iron,enamel,brass,zinc,iron,iron,brass,iron,dark],[[-.58,.052,.042],[-.51,.11,.064],[-.29,.127,.109],[-.106,.145,.112],[.19,.129,.104],[h*.78,.103,.066],[h,.034,.027]],camber)
      for(const d of [-1,1]){
        girder(d<0?zinc:bone,.014,.098*d,.02,.154,.024,.27)
        girder(neon,.024,.118*d,.08,.08,.011,.016,panel)
        girder(brass,.118,.069*d,.136,.043,.052,.438)
        girder(d===1?neon:ice,.142,.071*d,.166,.006,.019,.266,panel)
      }
      for(let k=0;k<5;k++)girder(k===2?neon:dark,.115,0,-.346+k*.038,.062,.13,.016,panel)
      for (const z of [-.445,-.164,.18,.339]) arc(z<0?brass:iron,z===-.445?.101:.135,z,.04,.044,0,tau,12)
      spar(iron,[0,0,h],[0,0,h+.143],.014,.006)
      girder(warning,0,0,h+.144,.013,.013,.009)
      if(ward){
        girder(ice,.022,-.117,0,.15,.016,.037,panel)
        girder(ice,.022,-.117,0,.037,.017,.157,panel)
      }
    })
    if(army||i%2) {
      for(const z of [-.146,.148]){
        spar(iron,[.51,.023,z],[.172,0,z*.37],.015,.013)
        girder(dark,.464,0,z+.04,.216,.046,.024)
      }
    }
  },id*.114)
  if(army || ward){
    arc(zinc,.413,-.021,.032,.055)
    arc(neon,.411,-.049,.011,.007,0,tau,46,panel)
  }
}
function heliostat(g,id){
  const {at,wheel,girder,keel,spar}=g
  const iceMine=id===16
  at(origin,[0,.31,0],()=>engine(g,1),.976)
  const n=iceMine?5:id===4?3:4
  wheel(n,i=>{
    const length=i===1&&id===2?.397:.718
    const cells=length<.5?3:6
    at([.07,0,0],origin,()=>lattice(g,length+.079,.039,8))
    at([.165,0,0],[.37*(1-i),0,0],()=>{
      for(const d of [-1,1]){
        girder(zinc,length/2,.283*d,.017,length,.011,.024,panel)
        for(let j=0;j<cells;j++){
          const w=length/cells
          const x=(j+.5)*w
          girder((j+i)%7===0?enamel:cell,x,.161*d,0,w-.006,.234,.012,panel)
          for(let k=0;k<4;k++)girder((j+i+k)%5?dark:iron,x,(.057+k*.061)*d,.007,w-.005,.004,.002,panel)
          girder(brass,x+w*.5,.154*d,0,.005,.267,.025,panel)
        }
      }
      girder(ice,length,0,.012,.018,.036,.032)
      if(iceMine){
        for(const a of [-1,1]){
          spar(iron,[0,.016*a,0],[.32,.021*a,.29],.012)
          at([.33,.022*a,.288],[-.46*a,.08,.53],()=>{
            keel([iron,brass,dark,zinc,iron,glass],[[0,.054],[.082,.09],[.18,.079],[.276,.014,.011,.02]],circle(6))
          })
        }
      }
    })
  },.12)
}
function reactor(g,id){
  const {wheel,arc,at,girder,spar,drum}=g
  const mobile=id===22
  const coils=mobile?5:3
  at(origin,[0,.92,0],()=>engine(g,2),.76)
  for(let j=0;j<coils;j++){
    const r=.39+.134*j
    at(origin,[j*.477,.2+.266*j,j*.76],()=>{
      const a=.45+j*.4
      const span=tau-(j===1&&id===5?1.725:.206)
      arc([zinc,iron,glass,brass,iron,zinc,dark,enamel],r,0,.074,.094,a,span,56)
      arc(neon,r+.041,0,.008,.014,a,span,68,panel)
      arc(iron,r-.053,.04,.023,.03,a,span)
      wheel(13,k=>{
        girder(k%4?dark:brass,r,0,0,.116,.05,.124)
        girder(ember,r-.034,0,.064,.041,.024,.01)
        if(k%3===0){
          spar(iron,[r-.054,0,0],[.13,0,0],.014,.025)
          girder(enamel,r-.11,0,0,.064,.079,.205)
          drum(iron,.11,.12,-.065,.125,12)
        }
      },a,span)
    })
  }
}
function parcel(g,id) {
  const {wheel,at,girder,keel,drum}=g
  at(origin,[.27,1.293,-.41],()=>{
    keel([iron,brass,zinc,iron,zinc,brass,iron,dark],[[-.845,.28,.264],[-.752,.397,.383],[.76,.397,.383],[.84,.302,.274]])
    for(const z of [-.74,-.44,.44,.74]) {
      drum(z<-.6?enamel:dark,.5,.5,z,.062,8)
      drum(z<0?neon:ember,.501,.501,z+.018,.011,8)
    }
    wheel(4,i=>{
      girder(iron,.423,0,0,.058,.42,1.32)
      girder(enamel,.455,0,0,.026,.36,.678)
      girder(neon,.472,0,0,.007,.199,.048,panel)
      girder(neon,.473,0,0,.008,.053,.258,panel)
      for(let j=0;j<6;j++)girder(zinc,.461,.112,(-2.5+j)*.091,.024,.046,.038,panel)
    })
  })
}
function relay(g,code,plan){
  const {at,wheel,girder,arc,drum,spar}=g
  const emitter=code<3||code===9||code===70
  const n=emitter?5:3
  at(origin,origin,()=>engine(g,2),emitter?.926:.734)
  wheel(n,i=>{
    at([.134,0,0],origin,()=>lattice(g,.356,.034))
    at([.5,0,0],[0,emitter?.294:-.21,0],()=>{
      drum(iron,.057,.09,-.43,.34,8)
      drum(zinc,.094,.068,-.096,.231,8)
      drum(brass,.066,.036,.143,.139,8)
      girder(i%2?enamel:dark,.041,0,.221,.069,.118,.299)
      spar(iron,[.041,0,.313],[.054,0,.537],.017,.007)
      drum(neon,.075,.075,.028,.046,8)
      girder(neon,.054,0,.54,.02,.02,.019)
      if(emitter){
        for(const d of [-1,1]){
          girder(cell,0,.141*d,0,.042,.172,.241,panel)
          girder(brass,0,.214*d,0,.053,.01,.26,panel)
        }
      }
    })
  },.22+plan*.257)
  if(emitter){
    arc(brass,.372,.04,.036,.092)
    arc(neon,.373,.093,.016,.017)
  }
}
function armature(g,id,n){
  const {arc,wheel,girder}=g
  const r=n===70?.834:n===9?.77:.326
  arc(zinc,r,0,.034,.024,0,tau,54)
  arc(ice,r+.014,0,.012,.009,0,tau,54,panel)
  wheel(6,i=>{
    arc(i===3?bone:enamel,r,.021,.118,.054,0,.41,8)
    girder(neon,r,0,.063,.058,.028,.046)
  })
}
export function sortieDesign(variant) {
  const code=variant-9100
  const yard=code>40&&code<67
  const freight=code>=3&&code<=5
  const plan=yard?code-40:code>10&&code<37?code-10:code===2?3:code===1?9:code>=6&&code<=8?25:code===70?21:code===9?23:12
  const paint=pigment(code===80?2:plan)
  if(code===80) for (const glass of [0x406176,0x5a8598,0x8fb1bb]) {
    paint.push({rgb:new Color(glass).toArray(),finish:[.89,.21,0,1]})
  }
  const g=stock(paint)
  if(code===81)coldStore(g)
  else if(code===80)phaseArray(g)
  else if(yard) {
    const brown=[1,3,6,8,10,11,18,21].includes(plan)
    const pose=brown?[.75+plan%3*.164,.184*Math.sin(plan*1.7),plan*.197]:
      [.171*Math.cos(plan*1.73),.355*Math.sin(plan*1.65),.26*plan]
    g.at(origin,pose,()=>{
      if(brown)refinery(g,plan)
      else if([2,4,15,16,26].includes(plan))heliostat(g,plan)
      else if([7,9,14,17,20].includes(plan))observatory(g,plan)
      else if([5,22,23,25].includes(plan))reactor(g,plan)
      else spines(g,plan)
    })
  } else if(freight)parcel(g,plan)
  else relay(g,code,plan)
  const skin=g.data()
  let bound=0
  for(let i=0;i<skin.points.length;i+=3)bound=Math.max(bound,Math.hypot(skin.points[i],skin.points[i+1],skin.points[i+2]))
  if(!(bound>.1 && bound<3))throw Error('invalid action geometry '+variant)
  const rotor=code!==81&&code!==80&&!yard&&!freight?stock(paint):null
  if(rotor)armature(rotor,plan,code)
  const blades=rotor?.data()
  if(blades)for(let i=0;i<blades.points.length;i+=3)
    bound=Math.max(bound,Math.hypot(...blades.points.subarray(i,i+3)))
  for(const part of [skin,blades])if(part)for(let i=0;i<part.points.length;i++)part.points[i]/=bound
  return {skin,blades,plan,yard,freight}
}

