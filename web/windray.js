// The wing is continuous, from the dorsal saddle through two flexible
// margins to the amber tips. Markings live in the unposed skin space.
import * as T from 'three'
import { specimenModel, detailSwitch, articulate } from './naturalist.js'
import { iridescence } from './iridescence.js'

export const windrayMesh = specimenModel('windray', new URL('./media/descent/windray.bin', import.meta.url))

const pigment = `
vec3 pigmentValue=pow(max(shell,vec3(0.)),vec3(2.2));
vec2 uv=bindSite.xz+vec2(.265,.719)*bindSite.y;
float ax=abs(bindSite.x);
float chord=camber.x;
float face=camber.y;
float binding=finish.w;
vec2 at=uv+vec2(life.z,-life.z*.73);
vec3 stain=texture2D(pores,at*.14).rgb;
float tintBias=(stain.x-.5)*.49+(stain.z-.5)*.18;
vec3 poresAt=texture2D(pores,at*.839).rgb;
float grain=texture2D(pores,at*4.184).y;
float cells=(poresAt.g-.5)*1.6+(grain-.5)*1.13;
vec2 lateral=vec2(ax,bindSite.z-.33*ax+.21*sin(ax*1.414));
vec2 curve=lateral+.411*(stain.rb-.5);
float island=sin(curve.x*2.94+curve.y*1.72+2.*sin(.91*curve.x+2.6*curve.y));
float ridge=smoothstep(.65,.91,island)*smoothstep(.173,.73,chord);
float pin=flecks((at+.156*stain.rb)*vec2(2.62,1.94),.34);
float spray=flecks((uv+stain.gb*.452)*vec2(8.43,6.7),.67);
float margin=smoothstep(2.,7.,ax)*(1.-smoothstep(9.86,11.41,ax));
float ribs=sin(25.3*ax-16.12*chord-.67*poresAt.x);
float web=step(.99,face)*margin*smoothstep(.442,.81,chord);
float flash=exp(-abs(chord-.231-.086*sin(1.573*ax+.4*curve.y)-.38*tintBias)*27.);
float belt=flash*margin*face;
float back=(1.-smoothstep(.142,.52,pigmentValue.r));
float rain=pin*.79*ridge+spray*.29+.183*flash;
pigmentValue*=1.+binding*(tintBias+.162*cells)+web*(.113*ribs+.084*ridge);
pigmentValue+=vec3(.014,.121,.104)*back*face*(.552*ridge+.24*flash);
pigmentValue=mix(pigmentValue,vec3(.62,.86,.814),face*back*min(1.,rain)*(.83+.16*life.w));
pigmentValue=mix(pigmentValue,vec3(.911,.589,.228),.451*face*margin*flash);
pigmentValue*=mix(vec3(1.),vec3(1.24,1.06,.849),life.w);
diffuseColor.rgb=max(pigmentValue,vec3(.0003));
float signal=finish.y*(.829+.168*cos(.49*ax-1.3*life.x));
float bump=(cells*.88+web*.54*ribs+.42*pin)*binding;
`

const { sin, cos } = Math
const ease = (v) => {
  v = Math.max(0, Math.min(1, v))
  return v * v * (3 - 2 * v)
}
export function windray(model, sky, small) {
  const life = new T.Vector4(0, 0, 0, small ? 1 : 0)
  const animal = articulate(model, iridescence('windray', pigment, life, sky), small)
  const { bones } = animal
  animal.rig.name = 'Cloud ray'
  const collect = (stem, n) => Array.from({ length: n }, (_, i) => bones[stem + '.' + i])
  const tail = collect('tail', 12)
  const wings = [-1, 1].map((s) => ({
    s,
    main: collect('wing' + s, 8),
    fan: collect('web' + s, 8),
    lobe: collect('horn' + s, 4),
    ribbons: [0, 1].map((j) => collect('thread' + s + '.' + j, 8)),
  }))
  const pose = (time, state) => {
    const id = state.id || 0,
      t = time + 0.561 * id
    const beat = t * (small ? 2.196 : 1.794) + 0.48 * sin(0.561 * t) + 0.72 * sin(0.351 * t + 0.7)
    const glide = ease(0.487 + 0.661 * sin(0.551 * t + id))
    const alarm = ease(((state.speed || 0) - 18) / 11)
    const drive = 1 - 0.612 * glide * (1 - 0.61 * alarm)
    const bank = 0.064 * sin(0.648 * t) + 0.05 * sin(0.344 * t + 0.189)
    const heave = cos(beat - 0.745)
    bones.heart.position.y = 0.286 * heave * drive + 0.159 * sin(0.725 * t)
    bones.heart.rotation.set(0.054 * heave * drive + 0.018 * sin(0.747 * t), 0.026 * sin(0.81 * t), bank)
    for (const { s, main, fan, lobe, ribbons } of wings) {
      let bend = 0
      for (let i = 0; i < 8; i++) {
        // Different speeds on the up and down strokes. Delay the distal
        // sections and flex the thin trailing margin behind each rib.
        const u = i / 7,
          phase = beat - 1.48 * u ** 1.139 + s * 0.049
        const alpha = phase + 0.21 * cos(phase)
        const angle =
          (0.276 + 0.544 * u) * sin(alpha) * drive +
          0.098 * glide +
          0.106 * u +
          s * (bank - 0.22 * (state.bank || 0)) * (0.612 - 0.325 * u)
        main[i].rotation.set(
          (i ? 0.021 : 0.078) * cos(phase - 0.766) * drive,
          s * 0.026 * cos(0.615 * phase + u),
          s * (angle - bend),
          'ZYX',
        )
        fan[i].rotation.x = (0.14 + 0.244 * u) * drive * sin(alpha - 1.737) + 0.079 * glide
        bend = angle
      }
      for (let i = 0; i < 4; i++)
        lobe[i].rotation.set(
          0.064 * sin(beat - 0.33 * i) + 0.071 * cos(t - 0.526 * i),
          s * 0.063 * cos(0.73 * t + 0.376 * i),
          s * 0.101 * sin(t - 0.711 * i),
        )
      for (const [j, links] of ribbons.entries()) {
        for (let i = 0; i < links.length; i++) {
          const wave = beat * 1.4 - 0.501 * i + j
          links[i].rotation.set(
            0.055 * sin(wave) + 0.016 * cos(t),
            s * 0.046 * cos(wave * 0.813 + 0.844),
            s * 0.031 * sin(0.587 * wave),
          )
        }
      }
    }
    for (let i = 0; i < tail.length; i++) {
      const p = beat - 1.16 - 0.358 * i
      tail[i].rotation.set(
        (0.033 + 0.017 * drive) * sin(p),
        0.066 * sin(0.93 * t - 0.413 * i) + 0.024 * sin(1.139 * p),
        0.03 * cos(p),
      )
    }
    life.set(beat, drive, ((id * 13) % 61) * 0.389, small ? 1 : 0)
  }
  // Keep all levels registered on the same skeleton with a common
  // phase. One draw per individual, with hysteresis in both directions.
  const detail = detailSwitch(animal, model, small, 146, 182, 466, 583)
  return { ...animal, pose, detail }
}
