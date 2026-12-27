// Golden kestrel. The vane field is measured along and across each
// feather in bind space. Filter the barbs when they become sub-pixel.
import * as T from 'three'
import { specimenModel, detailSwitch, articulate } from './naturalist.js'
import { iridescence } from './iridescence.js'

export const pinionMesh = specimenModel('pinion', new URL('./media/descent/pinion.bin', import.meta.url))

const pigment = `
vec3 featherColor=pow(max(shell,vec3(.002)),vec3(2.2));
vec2 track=vec2(abs(bindSite.x)+.334*bindSite.y, bindSite.z-.506*bindSite.y);
vec2 tex=track+vec2(life.z,-.792*life.z);
vec3 poresAt=texture2D(pores,tex*1.721).rgb;
float grain=texture2D(pores,tex*7.754).y;
float binding=finish.w;
float warmth=(poresAt.y-.5)*.44+(grain-.5)*.57;
float vane=step(.045,camber.x);
float t=(camber.x-.062)/.938;
// A broad crescent, the groups of barbs and the individual filaments
// each disappear at a different footprint. All three live on the vane.
// Use the signed width for coverage, even at the fold over the shaft.
// The fourth channel stores one constant per vane, including both
// end caps. On the other surfaces it still controls the skin pores.
float grainID=(finish.w-.5)*vane;
binding=mix(binding,1.,vane);
float sideQuill=camber.y*2.-1.;
float s=abs(sideQuill);
float acrossQuill=fwidth(sideQuill);
float alongQuill=fwidth(t);
float quillCover=1.-smoothstep(.095,.56,acrossQuill);
float skew=sin(.956*life.z+1.136*track.x-1.54*track.y);
float hand=sideQuill*(.6+.51*grainID);
float bend=.034*hand+.022*skew+.103*grainID;
float shape=t-s*(.263-.074*s-.066*t+bend)+.007*(poresAt.x-.5);
// Bound the phase footprint even on a tiny triangle where the
// sampled crest can fold across a single two-by-two fragment quad.
float pitchQuill=alongQuill+acrossQuill*(.23-.10*s);
float widthQuill=max(fwidth(shape),pitchQuill);
float medium=1.-smoothstep(.012,.041,widthQuill);
float nearQuill=1.-smoothstep(.0035,.011,widthQuill);
float arc=shape*(143.+27.*grainID)+3.86*grainID+.76*sin(shape*32.+skew);
float rib=.5*(sin(arc)+.51*cos(arc*1.74))*medium+.29*sin(408.*shape)*nearQuill;
float ridge=smoothstep(.414,1.,cos(arc+.54*grain));
float broken=ridge*medium*smoothstep(.576,1.,s);
// Keep the broad crescent when the fine barbs disappear.
float chevron=6.2831853*(t*(2.26+.041*skew+.107*grainID)-s*(.255-.084*s)+.043*hand+.132*skew+.37*grainID);
float barShape=cos(chevron);
float bands=quillCover*(1.-smoothstep(.035,.15,pitchQuill));
float ink=bands*smoothstep(.23,.87,barShape)*(.71+.29*s);
float cuff=bands*smoothstep(.58,.94,cos(chevron+1.33));
float tip=(1.-smoothstep(.007,.028+1.1*alongQuill,abs(t-.914-.028*s*s-.053*grainID)))*bands;
float line=mix(.050,.012,smoothstep(.11,.91,t));
float blur=max(.008,acrossQuill*.54);
float rachis=(1.-smoothstep(max(0.,line-blur),line+blur,s))*min(1.,line/blur);
float inner=1.-smoothstep(.645,1.03,s);
float edge=quillCover*(1.-inner);
float cloud=sin(track.y*4.463+.77*sin(track.x*2.86)+.483*poresAt.x);
vec3 vanes=featherColor*(.959+.046*skew+.119*grainID-.279*edge+.236*rib-.405*broken-.266*ink+.088*cuff);
vanes+=vec3(.32,.231,.109)*(.115*cuff+.277*tip)*smoothstep(.11,.53,t);
vanes+=mix(vec3(.39,.188,.067),vec3(.869,.683,.378),t)*rachis*.59;
vec3 feathered=mix(featherColor,vanes,vane);
float down=1.-vane;
float mottled=down*(.076*cloud+.157*warmth);
vec2 curve=track*vec2(17.3,10.2)+vec2(.3*grain,1.6*sin(7.61*track.x));
float spots=flecks(curve,.4)*down;
float gleam=smoothstep(.12,.59,featherColor.r)*(1.-smoothstep(.37,.77,featherColor.b));
vec3 sheen=vec3(1.,1.12,1.28)*(.021+.022*cloud)*(.67-.62*gleam);
diffuseColor.rgb=max(vec3(.0004),feathered*(1.+binding*(mottled+.456*warmth-.32*spots))+binding*sheen);
float ax=abs(bindSite.x);
float tintBias=warmth;
float face=mix(.314,1.,vane);
float back=1.-gleam;
float signal=finish.y+.038*gleam*vane;
float bump=binding*((.53+down)*warmth+vane*(.37*rachis-.21*broken+.16*rib-.24*edge+.021*tip));
`

const { cos, sin } = Math
export function pinion(model, sky, small) {
  const life = new T.Vector4()
  const animal = articulate(model, iridescence('pinion', pigment, life, sky), small)
  const { bones } = animal
  animal.rig.name = 'Golden kestrel'
  const sides = [-1, 1].map((s) => ({
    s,
    arm: Array.from({ length: 4 }, (_, i) => bones['arm' + s + '.' + i]),
    tips: Array.from({ length: 11 }, (_, i) => bones['quill' + s + '.' + i]),
  }))
  const tail = Array.from({ length: 13 }, (_, i) => bones['steer' + (i - 6)])
  function pose(t, { id = 0, stroke, power, pitch = 0, bank = 0 }) {
    const p = stroke ?? 5.21 * t + 0.398 * id
    const drive = power ?? 0.526 + 0.46 * sin(0.659 * t)
    const gust = 0.5 + 0.5 * sin(0.86 * t + 0.521 * id)
    const down = cos(p)
    const lift = sin(p)
    const sweep = 0.5 + 0.5 * cos(p - 0.551)
    // Stabilize the gaze on the inside of a bank. Keep the shoulders
    // and tips slightly raised, then lag the hand on the upstroke.
    bones.cowl.rotation.set(
      -0.67 * pitch - 0.051 + 0.092 * sin(0.911 * t + id * 0.617),
      0.439 * bank + 0.142 * sin(0.571 * t + 0.913 * id),
      -0.794 * bank,
    )
    bones.rudder.rotation.set(
      0.102 * pitch - 0.031 - 0.068 * drive * sin(p - 1.651),
      0.204 * bank + 0.046 * sin(0.822 * t),
      -0.223 * bank,
    )
    for (const { s, arm, tips } of sides) {
      const inside = s * bank
      arm[0].rotation.set(-0.031 * drive * down, 0, s * (0.041 + 0.394 * drive * lift - 0.045 * inside))
      arm[1].rotation.set(
        -0.037 * drive * down,
        -s * 0.079 * drive * sweep,
        s * (0.059 * drive * sin(p - 0.394)),
      )
      arm[2].rotation.set(
        -0.076 * drive * cos(p - 0.611),
        s * (0.089 - 0.144 * sweep) * drive,
        s * (-0.041 + drive * (0.259 * sin(p - 0.838) - 0.084)),
      )
      arm[3].rotation.set(
        0.022 * inside,
        -s * 0.061 * drive * sweep,
        s * (0.021 + 0.044 * gust + 0.144 * drive * sin(p - 1.318)),
      )
      for (let j = 0; j < tips.length; j++) {
        const u = j / 10,
          q = p - 1.43 - 0.044 * j
        const spring = (0.072 + 0.048 * u) * drive * sin(q) + 0.018 * sin(3.18 * t + 0.48 * j + s)
        tips[j].rotation.set(
          0.028 * spring,
          s * (u - 0.51) * (0.083 * gust + 0.026 * drive),
          s * (spring + 0.093 * (0.5 - u) + 0.021 * cos(j)),
        )
      }
    }
    for (let j = 0; j < tail.length; j++) {
      const u = (j - 6) / 6
      tail[j].rotation.set(
        -0.034 * drive * lift + 0.023 * u * bank,
        u * (0.033 + 0.137 * Math.abs(bank) + 0.028 * gust),
        0.035 * u,
      )
    }
    life.set(p, drive, ((id * 13) % 43) * 0.346, 0)
  }
  const detail = detailSwitch(animal, model, small, 119, 153, 345, 441)
  return { ...animal, pose, detail }
}
