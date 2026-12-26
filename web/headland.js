// The local map is a companion to the mesh, never an input to contacts.
// A timeout or denied worker keeps the normal coast material. Switching
// districts must not project a valley from the last island on this one.
import * as T from 'three'
import { coastSize, coastSteps } from './palisade.js'

export function capeMaps(c) {
  const channels = { value: null },
    amount = { value: 0 }
  let job,
    selected = -1,
    closed = false,
    began
  function select(site) {
    if (closed || site === selected) return job?.ready
    job?.finish()
    channels.value?.dispose()
    channels.value = null
    amount.value = 0
    selected = site
    began = undefined
    if (site < 0 || typeof Worker === 'undefined') return
    let worker, resolve, timer
    const ready = new Promise((done) => {
      resolve = done
    })
    const pending = { ready, finish }
    job = pending
    function finish(data) {
      if (job !== pending) return
      job = undefined
      clearTimeout(timer)
      worker?.terminate()
      if (data instanceof Uint8Array && data.length === coastSize * coastSize * coastSteps.length * 4) {
        const map = new T.DataArrayTexture(data, coastSize, coastSize, coastSteps.length)
        map.name = 'Headland drainage'
        map.generateMipmaps = true
        map.minFilter = T.LinearMipmapLinearFilter
        map.magFilter = T.LinearFilter
        map.needsUpdate = true
        channels.value = map
      }
      resolve()
    }
    try {
      worker = new Worker(new URL('./capeworker.js', import.meta.url), { type: 'module' })
      timer = setTimeout(finish, 6500)
      worker.onmessage = (event) => finish(event.data)
      worker.onmessageerror = () => finish()
      worker.onerror = (e) => {
        e.preventDefault()
        finish()
      }
      worker.postMessage({ chart: c.chart, site })
    } catch {
      finish()
    }
    return ready
  }
  return {
    uniforms: { capeMap: channels, capeStrength: amount },
    select,
    async prepared() {
      const site = selected
      if (job) await job.ready
      if (!closed && site === selected && channels.value) amount.value = 1
    },
    update(t) {
      if (!channels.value || amount.value >= 1) return
      began ??= t
      const blend = Math.min(1, Math.max(0, (t - began) * 0.72))
      amount.value = blend * blend * (3 - 2 * blend)
    },
    dispose() {
      closed = true
      job?.finish()
      channels.value?.dispose()
      channels.value = null
      amount.value = 0
    },
  }
}

export const cliffFaces = `
#ifdef CAPES
uniform highp sampler2DArray capeMap;
uniform float capeStrength;
uniform mat3 stationAxes;
const float slopeWidth=${coastSize}.0;
const vec4 stepsOfCoast=vec4(${coastSteps.map((d) => d + '.0').join(',')});

vec4 coastBand(int band,vec2 p,vec2 dx,vec2 dz){
  float inv=1./(stepsOfCoast[band]*slopeWidth);
  return textureGrad(capeMap,vec3(p*inv+(.5+.5/slopeWidth),float(band)),dx*inv,dz*inv);
}

void islandFaces(inout vec3 pigment,inout vec3 tilt,inout float rough,
                 vec3 n,mat3 axes,float h,float observer,float line,
                 float joint,float veins,float surface,float longWave){
  vec2 p=pathXZ*(worldR/(worldR+h));
  vec2 dx=dFdx(p),dz=dFdy(p);
  float dist=max(abs(p.x),abs(p.y));
  float elevation=h+dot(p,vec2(.027,-.013))+1.35*bed.y+3.71*bed.z;
  vec2 dh=vec2(dFdx(elevation),dFdy(elevation));
  float influence=capeStrength*smoothstep(153.,237.,dist)
        *(1.-smoothstep(8460.,10400.,dist))*smoothstep(6.,67.,h)
        *(1.-smoothstep(10800.,19200.,observer));
  if(influence<.0001)return;
  int k=dist<664.?0:(dist<1660.?1:(dist<3984.?2:3));
  vec4 slope=coastBand(k,p,dx,dz);
  if(k<3){
    float d=dist/stepsOfCoast[k];
    if(d>117.)slope=mix(slope,coastBand(k+1,p,dx,dz),smoothstep(117.,166.,d));
  }
  vec2 projected=(slope.xy*255.-128.)/127.;
  vec3 field=vec3(projected.x,sqrt(max(.014,1.-dot(projected,projected))),projected.y);
  vec3 surveyed=axes*(transpose(stationAxes)*field);
  float curvature=(slope.z*255.-128.)/115.;
  float channel=smoothstep(.207,.748,slope.a+.293*curvature);
  float valley=clamp(curvature+.28*channel,-.88,.94);
  float lip=smoothstep(.17,.5,-curvature+.31*(veins-.5));
  float relief=1.-mix(n.y,surveyed.y,.69);
  // Use two projections for steep walls. Follow the lee of the
  // buttresses and switch axes at the corner without a texture seam.
  vec3 group=textureGrad(grain,p*.0000244,dx*.0000244,dz*.0000244).rgb-.5;
  vec3 planes=vec3(p.x,elevation,p.y);
  vec3 wallDx=vec3(dx.x,dh.x,dx.y),wallDz=vec3(dz.x,dh.y,dz.y);
  vec3 jointScale=vec3(.000213,.000027,.000213);
  vec3 roll=planes*jointScale+vec3(19.65,64.91,25.21)/256.;
  roll.xz+=vec2(.37*bed.y+.5*group.x,.41*bed.z+.66*group.y)/256.;
  vec3 xCut=textureGrad(grain,roll.zy,wallDx.zy*jointScale.zy,wallDz.zy*jointScale.zy).rgb-.5;
  vec3 zCut=textureGrad(grain,roll.xy,wallDx.xy*jointScale.xy,wallDz.xy*jointScale.xy).rgb-.5;
  float join=smoothstep(-.41,.41,abs(field.z)-abs(field.x));
  vec3 vertical=mix(xCut,zCut,join);
  float rill=1.-smoothstep(.016,.157,abs(vertical.r+.44*vertical.g+.26*(joint-.51)));
  // Both projections follow the same bed. Break the horizontal
  // regularity at the lip, then let gullies interrupt the exposure.
  float chip=0.;
  vec3 breaks=vec3(0.);
  #ifdef BEDROCK
   vec3 filing=vec3(.00217,.00129,.00217);
   vec3 outcrop=planes*filing+
           vec3(.033*group.y,.041*group.z+.061*bed.w,.026*group.x);
   vec4 cut=stoneTile(outcrop,wallDx*filing,wallDz*filing,
                   vec3(1.-join,0.,join),0.,breaks);
   chip=dot(cut.rgb,vec3(.74,1.68,.79))-1.;
  #else
   vec3 outcrop=vec3(.00183,.000618,.00183);
   vec3 run=planes*outcrop+vec3(.041*group.y,.055*vertical.r,.071*group.x);
   vec3 rockX=textureGrad(rockMap,run.zy,wallDx.zy*outcrop.zy,wallDz.zy*outcrop.zy).rgb-.5;
   vec3 rockZ=textureGrad(rockMap,run.xy,wallDx.xy*outcrop.xy,wallDz.xy*outcrop.xy).rgb-.5;
   chip=dot(mix(rockX,rockZ,join),vec3(.92,.31,.26));
  #endif
  // Deposits are interrupted by deep channels, soil and changes of dip.
  vec2 beds=vec2(dot(p,vec2(.017,-.023)),elevation*.26+bed.w*2.6+group.r*3.1+.45*vertical.b)/256.;
  vec2 sdx=vec2(dot(dx,vec2(.017,-.023)),dh.x*.26)/256.;
  vec2 sdz=vec2(dot(dz,vec2(.017,-.023)),dh.y*.26)/256.;
  vec3 chips=textureGrad(grain,beds,sdx,sdz).rgb-.5;
  float courses=.74*chips.r+.46*chips.b;
  float belt=(.083+.26*smoothstep(-.27,.24,group.z+.3*vertical.z))*courses;
  float scars=.87*chip+.136*vertical.x;
  float rift=rill*smoothstep(-.09,.27,group.y+.31*vertical.b);
  float exposed=relief+.241*(joint-.55)+.28*(veins-.53)+.44*vertical.b
                -.21*group.r+.046*lip-.13*valley-.115*channel+.36*scars;
  float stone=smoothstep(.118,.282,exposed);
  float stain=smoothstep(-.207,.26,.24*(longWave-.54)+.45*(veins-.5)+.29*bed.w+
                      .33*(joint-.51)-.21*valley+.65*group.y+.62*vertical.x);
  vec3 fern=mix(vec3(.096,.176,.083),vec3(.45,.517,.206),
                clamp(.6+.44*line+.56*(veins-.54)-.38*valley+.48*group.x+.54*vertical.b+.37*scars,0.,1.));
  vec3 blocks=mix(vec3(.291,.25,.259),vec3(.684,.319,.159),stain);
  blocks*=clamp(.986+belt+.46*line+.34*(surface-.56)+.31*(veins-.46)+scars*1.17,.37,1.63);
  blocks=mix(blocks,blocks*vec3(.64,.74,.78),channel);
  vec3 cover=mix(fern,blocks,stone);
  cover*=clamp(1.03-.54*valley+.133*lip-.49*rift+.35*vertical.x,.38,1.32);
  float face=influence*(.707+.22*stone);
  pigment=mix(pigment,cover,face);
  vec3 fluting=vec3(.7*join*zCut.g,0.,.7*(1.-join)*xCut.g);
  tilt+=face*(.3+.7*stone)*(axes*(transpose(stationAxes)*(fluting-2.21*breaks)));
  // Only add the part of the finer normal not already present in
  // the live mesh. Use less of it while flying right over the rock.
  tilt+=(n-surveyed)*face*mix(.24,1.69,smoothstep(94.,1080.,observer));
  rough=mix(rough,.936-.17*channel+.043*courses,face);
}
#endif
`
