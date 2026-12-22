// At several kilometres a whole buttress can land between two terrain
// posts. Preserve detail from the same 3DEP tile that cuts the cirques.
// All four channels derived from heights wrap across the survey seam.
import * as T from 'three'
import { reliefField } from './cirques.js'

import { edge, mountainDetail } from './catchment.js'

let survey
async function compute() {
  let worker, deadline
  try {
    worker = new Worker(new URL('./peakworker.js', import.meta.url), { type: 'module' })
    // Never transfer the shared ground/collision survey. This copy is
    // short-lived, and needs no extra fetch or decoder on the worker.
    const input = reliefField.slice()
    const pixels = await new Promise((resolve, reject) => {
      deadline = setTimeout(reject, 4500)
      worker.onmessage = ({ data }) => resolve(data)
      worker.onmessageerror = reject
      worker.onerror = (e) => {
        e.preventDefault()
        reject()
      }
      worker.postMessage(input, [input.buffer])
    })
    if (pixels instanceof Uint8Array && pixels.length === 4 * edge * edge) return pixels
  } catch {
    // A deployment can lose a worker while an old tab is still open.
  } finally {
    clearTimeout(deadline)
    worker?.terminate()
  }
  return mountainDetail(reliefField)
}
export function mountainSurvey() {
  return (survey ??= compute())
}

export function mountainMap(pixels) {
  const map = new T.DataTexture(pixels, edge, edge, T.RGBAFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export const alpineDrainage = `
#ifdef ARETES
uniform sampler2D scarpMap;
uniform mat3 stationAxes;
uniform vec2 ridgeOffset;

vec4 cutMap(vec2 q,vec2 dx,vec2 dy){
  return textureGrad(scarpMap,(q+.5)*(1./768.),dx*(1./768.),dy*(1./768.))-vec4(vec3(128./255.),.234);
}

void snowChutes(inout vec3 pigment,inout vec3 tilt,inout float rough,
                vec3 n,mat3 axes,float h,float observer,float stratum,float veins,
                float joint,float lee,float talus,float hold,float rime){
  // Remove height from the station tangent first. The same finite tangent
  // positions, seed offsets, rotations and pitches are used in Crust.faults.
  vec2 xy=pathXZ*(worldR/(worldR+h));
  vec2 coord=xy+ridgeOffset;
  vec2 dx=dFdx(coord),dy=dFdy(coord);
  float detail=smoothstep(139.,533.,h)*(1.-smoothstep(10800.,20800.,observer));
  detail*=1.-smoothstep(10110.,11434.,length(xy));
  if(detail<=.0001)return;
  vec4 comb=cutMap(coord.yx*.223,dx.yx*.223,dy.yx*.223);
  vec2 flip=vec2(.937,-.937);
  vec4 chips=cutMap(coord*flip,dx*flip,dy*flip);
  // A thinner set of transverse faults breaks the banks into spurs.
  mat2 rockTurn=mat2(.104,-.231,.735,.161);
  vec4 spur=cutMap(rockTurn*coord,rockTurn*dx,rockTurn*dy);
  vec2 across=comb.yx*1.24+chips.xy*vec2(.87,-.87)+(spur.xy*rockTurn)*1.43;
  vec3 pitch=axes*(transpose(stationAxes)*vec3(across.x,0.,across.y));
  float basin=clamp(.83*comb.z+.65*chips.z+.6*spur.z,-.7,.7);
  float channel=.582*comb.w+.36*chips.w+.368*spur.w;
  float spurLine=1.-smoothstep(.008,.083,abs(.37*comb.y+.37*spur.y+.524*chips.x-.063));
  float fall=smoothstep(.134,.613,channel+.315*basin);
  float shelf=smoothstep(.04,.61,.23-.41*joint+.33*basin+.48*spur.w-.12*stratum);
  vec3 local=normalize(n-pitch*1.32);
  float face=1.-clamp(local.y,0.,1.);
  float recess=clamp(basin+.326*channel,-.71,.72);
  float wall=smoothstep(.067,.356,face+.109*(veins-.51)-.073*recess);
  float grey=dot(pigment,vec3(.262,.63,.108));
  float dry=.325+.09*talus+.171*(veins-.48)+.061*stratum;
  dry*=clamp(.926-.251*joint-.418*recess-.27*fall+.271*comb.x-.12*spurLine+.174*chips.x,.388,1.34);
  vec3 bare=mix(vec3(.792,.916,1.064),vec3(1.144,1.048,.937),smoothstep(.038,.671,talus+.53*stratum-.278*comb.y+.33*spur.x));
  bare*=dry*clamp(.613+.991*grey,.604,1.31);
  float high=smoothstep(362.,702.,h);
  vec3 exposed=mix(pigment,bare,.21+.65*max(high,wall));
  // Snow survives in concave runs. A wind-scoured, discontinuous edge
  // leaves isolated gullies all the way down to the fans below the wall.
  float cap=h+88.*bed.y+179.*bed.z+46.*lee+91.*(rime-.52);
  float lift=clamp(.152*recess+.097*fall+.044*hold+.061*(veins-.52)+.047*shelf,-.129,.173);
  float bond=1.-smoothstep(.133,.222,face-lift+.047*lee+.071*(joint-.25));
  float winter=smoothstep(712.,821.,cap+157.*recess+141.*fall+95.*bond);
  float remnant=smoothstep(536.,684.,cap)*smoothstep(.62,1.13,.67*fall+bond*.54+.47*recess+.251*channel);
  float pack=clamp(max(bond*winter,remnant*min(1.,bond+.26)),0.,1.);
  vec3 fresh=mix(vec3(.406,.594,.702),vec3(.801,.871,.904),smoothstep(.044,.795,.42*winter+.411*rime+.317*bond-.22*channel-.51*recess));
  fresh*=clamp(.94+.079*rime-.148*joint-.207*recess+.122*comb.x-.064*spurLine,.636,1.08);
  float scour=.68+.32*smoothstep(315.,916.,h);
  pigment=mix(pigment,mix(exposed,fresh,pack),detail*scour);
  rough=mix(rough,mix(.844,.639+.124*rime,pack),detail);
  tilt+=pitch*detail*(.55+.43*smoothstep(312.,2350.,observer))*(1.-.62*pack);
}
#endif
`
