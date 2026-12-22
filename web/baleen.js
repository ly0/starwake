import * as T from 'three'
import { specimenModel, detailSwitch, articulate } from './naturalist.js'
import { iridescence } from './iridescence.js'

export const baleenMesh = specimenModel('baleen', new URL('./media/descent/baleen.bin', import.meta.url))

// The chevrons are fixed to the dermal plates. A different fleck and
// scar field for each individual also identifies the pale underside
// of the flukes when the animal turns to dive.
const pigment = `
float binding=finish.w;
float ax=abs(bindSite.x);
float face=camber.y;
float plate=1.-smoothstep(.043,.058,abs(camber.x-.294));
float hide=1.-smoothstep(.013,.026,abs(camber.x-.077));
float tail=1.-smoothstep(.036,.057,abs(camber.x-.575));
float wing=1.-smoothstep(.052,.071,abs(camber.x-.793));
float back=hide*smoothstep(.35,.87,face)+plate*.41;
float z=bindSite.z;
vec2 uv=vec2(z+.18*bindSite.y+.36*ax,bindSite.x+.629*bindSite.y)+life.z*vec2(.421,.732);
vec3 broad=texture2D(pores,uv*.124).rgb;
vec3 poresAt=texture2D(pores,uv*.893).rgb;
float grain=texture2D(pores,uv*2.265).g;
float tintBias=broad.x-.52;
float fin=tail+wing;
float old=(1.-.697*life.w)*binding;
float relief=.37*grain+.6*poresAt.g+.44*broad.z;
float scrape=abs(fract(uv.x*.47+.38*uv.y+.141*broad.z)-.5);
float scratch=(1.-smoothstep(.001,.009+fwidth(scrape)*.47,scrape))*smoothstep(.52,.616,broad.r);
float mottle=flecks(uv*.967,.41)+.414*flecks(uv*2.741,.676);
float arch=plate*(1.-smoothstep(.32,.44,face))+.61*fin;
float ring=face*14.+arch*.48+sin(ax*1.325)*1.614+.36*poresAt.g;
float aa=clamp(1.047-fwidth(ring),0.,1.);
float stria=plate*(.19+.22*cos(6.28*ring))*aa;
float patina=plate*smoothstep(.521,.683,poresAt.x+.198*broad.z);
float rim=plate*smoothstep(.892,.97,face);
float trail=sin(.541*z+life.z)+.33*cos(2.*z);
float mark=.76-.012*z+.038*trail;
float lateral=hide*(1.-smoothstep(.011,.04,abs(face-mark)))*smoothstep(-16.6,-11.,z);
float spot=hide*flecks(vec2(z*1.131,face*9.4)+.21*life.z,.16)*smoothstep(.416,.78,face);
float flukeMark=tail*smoothstep(.51,.731,broad.x+face*.212+.093*cos(1.17*ax+life.z));
vec3 col=pow(shell,vec3(2.2));
col*=1.+old*(relief-.687+stria);
col=mix(col,vec3(.068,.236,.207),patina*.372);
col=mix(col,vec3(.938,.779,.51),.306*rim);
col=mix(col,vec3(.774,.846,.704),flukeMark*.8);
col=mix(col,vec3(.707,.821,.722),(.071*mottle+.14*scratch)*old);
col=mix(col,vec3(.162,.755,.718),.676*spot+.283*lateral);
float wet=.81+.13*sin(life.y*2.18+uv.y+life.z);
float signal=finish.y+.527*spot+.068*rim+.121*lateral;
float bump=binding*(relief*1.659+1.469*stria+1.46*patina-.41*scratch)+.49*mottle*fin;
diffuseColor.rgb=col*(wet+life.w*.074)+.0023;
`

const { cos, sin, abs, min, max } = Math
const ease = (a, b, t) => {
  const y = min(1, max(0, (t - a) / (b - a)))
  return y * y * (3 - 2 * y)
}
export function baleen(model, sky, small) {
  const life = new T.Vector4()
  const animal = articulate(model, iridescence('baleen', pigment, life, sky), small)
  const { rig, bones } = animal
  rig.name = 'Tidewall whale'
  const spine = Array.from({ length: 16 }, (_, i) => bones['vertebra.' + (i + 1)])
  const wings = [-1, 1].map((s) => ({
    s,
    valves: [-1, 1].map((k) => {
      const flap = bones['valve' + s + '.' + k]
      return { flap, sign: k, rest: flap.position.x }
    }),
    lids: [-1, 1].map((k) => bones['lid' + s + '.' + k]),
    fluke: Array.from({ length: 6 }, (_, i) => bones['fluke' + s + '.' + (i + 1)]),
    arms: Array.from({ length: 7 }, (_, i) => bones['paddle' + s + '.' + i]),
  }))
  function pose(time, state) {
    const id = state.id || 0
    const t = time + id * 0.713
    const phase = state.stroke ?? t * 1.421
    const breath = state.breath ?? t * 0.186
    const blow = Math.atan2(sin(breath), cos(breath))
    const open = ease(-0.164, -0.062, blow) * (1 - ease(0.101, 0.26, blow))
    const arch = ease(0.133, 0.92, blow) * (1 - ease(1.093, 1.94, blow))
    const drive = ease(5.85, 13.48, state.speed || 0)
    const yaw = state.curl || 0
    const braced = 1 - 0.387 * arch
    life.set(phase, cos(breath), ((id * 37) % 53) * 0.419, small ? 1 : 0)
    bones.heart.rotation.set(
      0.018 * cos(phase) - 0.016 * arch,
      0.024 * sin(phase + 0.69),
      0.059 * sin(breath + 0.625),
    )
    bones.jaw.rotation.x = -(0.019 + 0.068 * ease(0.02, -0.94, cos(breath)) + 0.017 * (1 + cos(phase)))
    let bend = 0,
      tail = 0
    for (let j = 0; j < spine.length; j++) {
      const u = (j + 1) / spine.length
      // Integrate pitch down the spine so the wave reaches the tips
      // after the peduncle. Hold the stock up as the head dives.
      const a =
        (0.224 + 0.149 * drive) * u * (0.296 + 0.704 * u) * braced * sin(phase - 3.89 * u) - 0.28 * arch * u
      const b = u * yaw * 0.48 + 0.079 * sin(phase - 1.098 * u) * u
      spine[j].rotation.set(a - bend, b - tail, 0)
      bend = a
      tail = b
    }
    bones.fork.rotation.x = braced * (0.251 + 0.103 * drive) * sin(phase - 4.413) + 0.095 * arch
    const blink = Math.pow(max(0, cos(breath + 1.58)), 93)
    for (const { s, valves, lids, fluke, arms } of wings) {
      for (const { flap, sign, rest } of valves) {
        flap.rotation.z = sign * open * 0.726
        flap.position.x = rest + sign * 0.097 * open
      }
      lids[0].rotation.z = s * blink * 0.922
      lids[1].rotation.z = -s * blink * 0.701
      for (let j = 0; j < 6; j++) {
        const u = (j + 1) / 6
        fluke[j].rotation.set(
          0.018 * cos(phase - 4.61 - 0.96 * u),
          s * (0.014 * drive + 0.011 * cos(phase - 2 * u)),
          s * (0.036 * sin(phase - 4.221 - u) + 0.012 * arch),
        )
      }
      for (let j = 0; j < 7; j++) {
        const u = j / 6
        const caress = sin(phase - 0.959 * u + 0.827)
        arms[j].rotation.set(
          0.012 * cos(phase - 1.57 * u),
          -s * (0.022 * drive - 0.017 * caress),
          s * (0.032 * caress + 0.013 * arch) + 0.079 * yaw,
        )
      }
    }
  }
  const detail = detailSwitch(animal, model, small, 224, 287, 658, 812)
  return { ...animal, detail, pose }
}
