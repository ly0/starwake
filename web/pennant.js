import * as T from 'three'
import { specimenModel, detailSwitch, articulate } from './naturalist.js'
import { iridescence } from './iridescence.js'

export const pennantMesh = specimenModel('pennant', new URL('./media/descent/pennant.bin', import.meta.url))

// Each flank has its own lateral line. The scales and the ocelli in the
// sail stay on the bind surface while the ribs furl in a sprint.
const pigment = `
vec3 shellColor=pow(shell,vec3(2.2));
float ax=abs(bindSite.x);
float binding=finish.w;
float face=camber.y;
vec2 uv=bindSite.zy+bindSite.x*vec2(.129,.231);
vec2 at=uv+vec2(.451,.91)*life.z;
vec3 stain=texture2D(pores,at*.249).rgb;
vec3 poresAt=texture2D(pores,at*1.7).rgb;
float grain=texture2D(pores,at*3.561).g;
float tintBias=(stain.x-.5)*.62;
float mantleZone=1.-smoothstep(.029,.042,abs(camber.x-.08));
float fin=step(.26,camber.x)*(1.-step(.63,camber.x));
float aft=step(.66,camber.x);
float back=mantleZone*smoothstep(.39,.68,face);
float run=bindSite.z;
float fall=face-.577+.095*sin(run+.21);
vec2 row=vec2(run*6.8+fall*1.88,fall*12.4);
vec2 plate=vec2(9.6,14.8)*uv;
plate.x+=.52*mod(floor(plate.y),2.);
float fine=1.-smoothstep(.25,1.16,max(fwidth(plate.x),fwidth(plate.y)));
vec2 tile=fract(plate)-.5;
float scales=1.-smoothstep(.32,.54,length(tile*vec2(.88,1.21)+vec2(-.09,.0)));
float flash=.58+.38*cos(6.73*fall+1.67*run+life.z+.34*sin(life.x));
float pearling=flecks(row,.31);
float brocade=.39+.61*cos(8.99*run+2.96*fall+1.41*sin(fall*17.1));
float sidePanel=mantleZone*(1.-smoothstep(.172,.477,abs(fall)))*smoothstep(-3.37,-1.461,run);
float keel=1.-smoothstep(.006,.026,abs(fall+.022*(grain-.5)));
float rail=sidePanel*keel;
float vein=cos(6.2831853*(camber.x-.314)/.276*17.);
vec2 scallop=vec2((camber.x-.314)/.276*8.5,face*4.2-.153*sin(47.*camber.x));
float ocellus=length(fract(scallop)-.5);
float lobe=fin*smoothstep(.697,.789,face)*(1.-smoothstep(.92,1.,face));
float pupil=1.-smoothstep(.166,.244,ocellus);
float rim=smoothstep(.171,.246,ocellus)*(1.-smoothstep(.25,.337,ocellus));
float pin=flecks(scallop*vec2(2.,1.31),.27)*fin;
float coral=fin*(.086*vein+.211*pow(max(0.,vein),5.)+.074*grain);
float shimmer=mix(1.,.738+.416*flash,sidePanel);
float cell=(scales-.5)*fine*mantleZone;
vec3 tone=shellColor*(1.+tintBias*binding+.128*(grain-.5)+coral+.23*cell)*shimmer;
tone=mix(tone,vec3(.034,.134,.201),sidePanel*max(0.,brocade)*.608);
tone+=vec3(.069,.526,.482)*pearling*sidePanel+.094*rail;
tone=mix(tone,vec3(.019,.083,.086),pupil*lobe);
tone=mix(tone,vec3(.97,.776,.264),lobe*rim);
tone+=pin*vec3(.497,.312,.105);
tone+=vec3(.143,.106,.066)*smoothstep(.754,.99,face)*aft;
tone*=mix(vec3(1.),vec3(.914,1.16,1.28),.61*life.w);
diffuseColor.rgb=max(vec3(.0005),tone);
float signal=finish.y+.091*rail+.061*lobe*rim+.121*pin+.056*fin*life.y;
float bump=binding*((poresAt.x-.5)*.473+1.49*cell+.25*fin*vein+.11*(grain-.5));
`
const { sin, cos, min, max } = Math
const clamp = (x) => min(1, max(0, x))
export function pennant(model, sky, small) {
  const life = new T.Vector4()
  const animal = articulate(model, iridescence('pennant', pigment, life, sky), small)
  animal.rig.name = 'Copper pennant'
  const { bones } = animal
  const spine = Array.from({ length: 16 }, (_, i) => bones['spine.' + (i + 1)])
  const ribs = Array.from({ length: 18 }, (_, i) => bones['rib.' + i])
  const paired = [-1, 1].map((s) => ({
    s,
    arm: bones['blade' + s],
    tip: bones['finger' + s],
    lid: bones['gill' + s],
    lobe: bones['tip' + s],
  }))
  function pose(time, state) {
    const id = state.id || 0,
      drive = clamp(((state.speed || 0) - 6.15) / 6.45)
    const t = time + id * 0.638
    const phase = state.stroke ?? t * (small ? 5.72 : 4.331) + 0.234 * sin(2.91 * t)
    // Keep the unwrapped clock for slow gestures. All harmonics of the
    // server's modulo stroke must be periodic at the same boundary.
    const sweep = phase - 0.157 * sin(phase)
    const arch = 0.137 * sin(phase + 0.56) + 0.19 * sin(0.879 * t)
    const curl = state.curl || 0
    bones.heart.rotation.set(
      0.023 * cos(phase) + 0.031 * sin(0.7 * t),
      0.059 * sin(phase + 0.95),
      0.039 * cos(phase) + 0.057 * cos(1.923 * t),
    )
    bones.heart.position.y = 0.04 * sin(phase - 0.42)
    bones.jaw.rotation.x = -0.069 - 0.052 * sin(1.882 * t + 0.325 * sin(phase))
    life.set(phase, drive, ((id * 37) % 43) * 0.231, small ? 1 : 0)
    let previous = 0
    for (let k = 0; k < spine.length; k++) {
      const u = (k + 1) / spine.length
      const heading = (0.08 * u + u * u * (0.367 + 0.147 * drive)) * sin(phase - 4.661 * u) + 0.414 * curl * u
      spine[k].rotation.y = heading - previous
      spine[k].rotation.x = 0.003 * cos(sweep - 3.244 * u)
      previous = heading
    }
    for (let k = 0; k < ribs.length; k++) {
      const u = k / 17
      ribs[k].rotation.set(
        0.043 + 0.102 * (1 + sin(0.833 * t - u)) + 0.549 * drive,
        0,
        0.107 * sin(sweep - 3.91 * u) + 0.041 * arch + 0.053 * curl,
      )
    }
    bones.fork.rotation.y = (0.41 + 0.189 * drive) * sin(phase - 5.46)
    for (const { s, arm, tip, lid, lobe } of paired) {
      lobe.rotation.x = s * (0.214 * drive + 0.039 * sin(phase - 5.923))
      lid.rotation.y = 0.017 * s * (1 + sin(2.56 * t + 0.61))
      arm.rotation.set(
        0.053 * cos(phase - 0.69),
        -0.256 * drive * s,
        0.163 * s * sin(sweep + 1.227) + 0.24 * curl,
      )
      tip.rotation.set(0.102 * cos(phase - 0.92), -0.06 * drive * s, 0.263 * s * sin(sweep + 0.562))
    }
  }
  const detail = detailSwitch(animal, model, small, 85, 107, 277, 349)
  return { ...animal, pose, detail }
}
