import * as T from 'three'
import { specimenModel, articulate, detailSwitch } from './naturalist.js'
import { iridescence } from './iridescence.js'
import { strides } from './strides.js'

export const bristleMesh = specimenModel('bristle', new URL('./media/descent/bristle.bin', import.meta.url))

// Pigment stays in bind space. Displace the outlines of the copper
// rosettes with fine directional fur and integrate their thin rims
// over the footprint of the fragment as the camera pulls out.
const coat = `
float ax=abs(bindSite.x);
vec3 base=pow(max(shell,vec3(.002)),vec3(2.2));
float binding=finish.w;
float side=step(.385,camber.x)*(1.-step(.58,camber.x));
float back=side*smoothstep(2.567,3.32,bindSite.y);
float face=.234+.263*camber.y;
vec2 skin=vec2(bindSite.z-.083*ax,bindSite.y-.212*ax);
vec2 tex=skin+vec2(.317,-.872)*life.z;
vec3 poresAt=texture2D(pores,tex*2.113).rgb;
float grain=texture2D(pores,tex*13.12).x;
float tintBias=.392*(poresAt.y-.5);
vec2 follicle=vec2(tex.x,tex.y+.411*bindSite.z+.126*sin(bindSite.z*2.183)+.034*ax);
float nap=texture2D(pores,follicle*vec2(3.416,20.12)).g;
float strands=texture2D(pores,follicle*vec2(6.158,63.473)).b;
float fibre=(nap-.5)*.441+(strands-.5)*.328+(grain-.5)*.29;
float pelt=furCover(side,bindSite);
float brush=sweepFur(bindSite,mantleNormal,life.z,2.12);
float locks=.542*brush;
fibre=mix(fibre,locks-.201,pelt);
tintBias=mix(tintBias,-.159+.063*(poresAt.r-.46),pelt);
vec2 area=vec2(2.641,3.128)*(tex+.075*poresAt.xy+.021*fibre+.104*vec2(cos(2.31*tex.y),sin(3.831*tex.x)));
vec3 cell=fleckHash(floor(area));
vec2 local=(fract(area)-(.316+.368*cell.xy))*vec2(.981,1.053);
float aa=clamp(.521*length(fwidth(area)),.016,.46);
float r=length(local)+.033*sin(19.329*(local.x+local.y)+cell.y*4.58);
float disk=.184+.126*cell.z;
float fill=1.-smoothstep(disk-aa,disk+aa,r);
float rim=fill*smoothstep(.612*disk-aa,.628*disk+aa,r);
float spots=side*smoothstep(-1.889,-1.11,bindSite.z)*smoothstep(.981,1.699,skin.y);
spots*=1.-smoothstep(.118,.318,aa);
float stripes=sin(8.943*bindSite.y+6.821*bindSite.z+.793*sin(7.23*skin.x+4.328*ax)+1.424*poresAt.g);
float bands=smoothstep(.179,.81,stripes)*smoothstep(.37,.89,side)*(1.-smoothstep(.738,2.863,skin.y));
vec3 pigmentValue=base*max(.073,1.+binding*(tintBias+.994*fibre-.431*bands));
pigmentValue=mix(pigmentValue,pigmentValue*.262,spots*fill);
vec3 ring=vec3(.47,.183,.052)*(.318+.849*cell.x+.536*fibre);
pigmentValue=mix(pigmentValue,ring,spots*rim*.834);
diffuseColor.rgb=max(pigmentValue,vec3(.0007));
float signal=finish.y+.031*spots*rim;
float bump=binding*(mix(fibre*1.216+.167*(nap-.5),.395*locks,pelt)+.063*spots*rim);
`

const { cos, sin, min, max } = Math
export function bristle(model, sky, small) {
  const life = new T.Vector4()
  const animal = articulate(model, iridescence('bristle', coat, life, sky), small)
  const { bones } = animal
  animal.rig.name = 'Bristleback'
  const step = strides(bones, small)
  const tail = Array.from({ length: 6 }, (_, k) => bones['tail.' + k])
  const ridge = Array.from({ length: 16 }, (_, k) => bones['ridge.' + k])
  const ears = [bones['ear-1'], bones.ear1]
  const eyelids = [-1, 1].map((s) => ({
    hinge: new T.Vector3(0.802, 0, s * 0.597).normalize(),
    upper: bones['upper' + s],
    lower: bones['lower' + s],
  }))
  const detail = detailSwitch(animal, model, small, 77, 94, 218, 275)
  function pose(t, v, field, distance = 0) {
    const { id = 1, speed = 0, stroke = 0, curl = 0, power = 0 } = v
    const pace = min(1, speed / 9)
    const phase = id * 1.713
    const breath = sin(phase + t * 2.591)
    const waves = sin(t * 0.891 + phase)
    const contact = min(1, max(0, (149 - distance) / 51))
    step(v, breath, contact > 0 ? field : null, contact)
    const spring = sin(stroke + 1.09) * power
    bones.withers.rotation.set(
      -0.064 - 0.093 * pace - 0.074 * spring + 0.018 * breath,
      -0.169 * curl,
      0.021 * waves,
    )
    bones.mask.rotation.set(
      0.059 + 0.029 * breath + 0.126 * pace + 0.018 * spring,
      0.187 * waves * (1 - pace) - 0.12 * curl,
      0.054 * curl - 0.016 * waves,
    )
    bones.jaw.rotation.x = -0.021 - 0.013 * breath - 0.055 * pace - 0.041 * power
    for (let i = 0; i < 2; i++) {
      const twitch = max(0, sin(t * 3.153 + phase + 4.9 * i) - 0.783)
      const lid = eyelids[i]
      const beat = (t + phase) % (4.07 + (id % 3) * 0.342)
      const fold = min(1, max(0, min(beat / 0.078, (0.251 - beat) / 0.15)))
      const blink = fold * fold * (3 - 2 * fold)
      const guard = 0.128 * power * (1 - blink)
      lid.upper.quaternion.setFromAxisAngle(lid.hinge, -0.638 * blink - guard)
      lid.lower.quaternion.setFromAxisAngle(lid.hinge, 0.312 * blink + 0.028 * guard)
      ears[i].rotation.set(
        0.089 * breath + 0.557 * pace,
        (i * 2 - 1) * (0.245 * waves - 0.217 * curl + 1.27 * twitch),
        0.16 * twitch,
      )
    }
    for (let i = 0; i < tail.length; i++) {
      const sway = sin(phase + 2.63 * t - 0.61 * i)
      const roll = sin(phase + 1.92 * t - 0.467 * i)
      const pulse = sin(stroke - 0.788 * i) * power
      tail[i].rotation.set(
        0.037 * roll + 0.049 * pulse + 0.034 * pace,
        -0.147 * curl + 0.196 * sway * (1 - 0.649 * pace) + 0.033 * pulse,
        0.027 * sway,
      )
    }
    for (let i = 0; i < ridge.length; i++) {
      const lift = sin(stroke - 0.39 * i) * power
      ridge[i].rotation.set(
        0.181 * pace + 0.018 * lift - 0.082 - 0.023 * breath,
        0,
        0.031 * sin(t * 1.723 - 0.497 * i + phase),
      )
    }
    life.set(stroke, pace, ((id * 11) % 47) * 0.493, power)
  }
  return { ...animal, pose, detail }
}
