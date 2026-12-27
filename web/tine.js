import * as T from 'three'
import { combScale } from './specimen.js'
import { specimenModel, articulate, detailSwitch } from './naturalist.js'
import { iridescence } from './iridescence.js'
import { offsetPoint } from './geodesy.js'
import { strides } from './strides.js'

export const tineMesh = specimenModel('tine', new URL('./media/descent/tine.bin', import.meta.url))

const coat = `
vec3 base=pow(max(shell,vec3(.002)),vec3(2.2));
float ax=abs(bindSite.x);
float side=step(.341,camber.x)*(1.-step(.63,camber.x));
float face=.17+.61*camber.y;
float back=side*smoothstep(3.296,3.852,bindSite.y);
float binding=finish.w;
vec2 skinSite=vec2(bindSite.z+.216*ax,bindSite.y-.32*ax);
vec2 tex=skinSite+vec2(life.z,-life.z*.413);
vec3 poresAt=texture2D(pores,tex*2.791).rgb;
float grain=texture2D(pores,tex*12.43).y;
float tintBias=(poresAt.y-.5)*.357;
vec2 direction=vec2(tex.x,tex.y+.614*tex.x+.159*sin(2.14*tex.x)+.076*ax);
float tufts=texture2D(pores,direction*vec2(2.18,15.54)).x;
float strand=texture2D(pores,direction*vec2(7.91,61.176)).r;
float fibre=(.391*(tufts-.5)+.282*(strand-.5)+.252*(grain-.5));
float pelt=furCover(side,bindSite);
float brush=sweepFur(bindSite,mantleNormal,life.z,2.72);
float locks=.542*brush;
fibre=mix(fibre,locks-.1365,pelt);
tintBias=mix(tintBias,-.145+.063*(poresAt.r-.46),pelt);
float moss=texture2D(pores,tex*.929).z;
float patches=sin(4.02*tex.x+2.783*tex.y+.477*moss+1.22*sin(tex.x*1.8));
vec2 mantle=vec2(bindSite.z+.149*ax+.101*poresAt.x,bindSite.y-.18*ax+.028*poresAt.y);
mantle.y+=.013*brush;
float speck=flecks(mantle*vec2(5.6,6.19)+.138*life.z,.37);
float fleck=flecks(mantle*vec2(2.66,3.24)-.786*life.z,.17);
float warm=smoothstep(.123,.543,base.r)*(1.-smoothstep(.19,.52,base.b));
float velvet=smoothstep(5.19,5.31,bindSite.y);
float dapple=side*smoothstep(-1.46,-.42,bindSite.z)*smoothstep(2.419,3.006,bindSite.y);
float dapples=min(1.,fleck+speck)*dapple;
float down=1.-velvet;
vec3 pigmentValue=base*(1.+binding*down*(.094*patches+tintBias+.19*(moss-.5)+.986*fibre));
pigmentValue*=mix(vec3(1.),vec3(1.16,1.087,.786),life.w*warm);
pigmentValue=mix(pigmentValue,vec3(.984,.838,.532)*(1.+.42*locks),dapples*(.169+.799*life.w));
float tips=velvet*smoothstep(6.13,7.18,bindSite.y);
pigmentValue=mix(pigmentValue,vec3(.343,.781,.714),tips*.784);
diffuseColor.rgb=max(pigmentValue,vec3(.0006));
float signal=finish.y+.176*tips;
float bump=binding*(mix(fibre*1.31+.128*(tufts-.5),.395*locks,pelt)+.089*speck*dapple);
`

const { cos, sin } = Math
const smooth = (x) => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}
export function tine(model, sky, small) {
  const life = new T.Vector4()
  const animal = articulate(model, iridescence('tine', coat, life, sky), small)
  const { bones } = animal
  animal.rig.name = 'Combcrown'
  const step = strides(bones, small)
  const neck = [0, 1, 2, 3].map((n) => bones['neck.' + n])
  // A model already cached before the mane was rigged still has a usable neck.
  const locks = bones['mane.1']
    ? neck.slice(1).concat(bones.poll).map((parent, j) => ({ parent, lock: bones['mane.' + (j + 1)] }))
    : []
  const horns = bones.crown
  const muzzle = new T.Vector3()
  const unit = small ? 0.59 : 1
  // The grazing point can lie more than two metres beyond the front
  // hooves. Sample below the lip in bind scale before the world camera
  // is applied, including the animal's neck pose and jaw movement.
  function clearance(v, field, bone, y, z) {
    muzzle.set(0, y, z)
    for (let joint = bone; joint !== animal.rig; joint = joint.parent) {
      muzzle.applyQuaternion(joint.quaternion).add(joint.position)
    }
    const east = unit * (cos(v.yaw) * muzzle.x - sin(v.yaw) * muzzle.z)
    const north = -unit * (sin(v.yaw) * muzzle.x + cos(v.yaw) * muzzle.z)
    return muzzle.y + (v.height - field.level(offsetPoint(v.at, east, north, field.R))) / unit
  }
  const ears = [bones['ear-1'], bones.ear1]
  const detail = detailSwitch(animal, model, small, 76, 93, 214, 267)
  function pose(t, v, field, distance = 0) {
    const { id = 1, stroke = 0, speed = 0 } = v
    const phase = 0.731 * id
    const stride = Math.min(1, speed / (small ? 6 : 8))
    const breath = sin(t * 2.681 + phase)
    const grazing = v.graze || 0
    const alert = smooth((speed / (small ? 0.59 : 1) - 2.7) / 6.4)
    const lift = 0.061 * sin(2 * stroke + 0.89) * stride
    const contact = 1 - smooth((distance - 98) / 57)
    step(v, breath, contact > 0 ? field : null, contact)
    horns.scale.setScalar(combScale(id, small))
    for (let j = 0; j < 4; j++) {
      const wave = (0.04 * sin(0.923 * t + phase) + 0.015 * breath) * (1 - grazing)
      neck[j].rotation.set(
        [-1.018, -0.74, -0.385, 0.049][j] * grazing + (wave + lift - stride * 0.361 + 0.083 * alert) * 0.25,
        (0.046 * sin(0.826 * t + phase) + 0.61 * lift) * (1 - grazing),
        0.031 * sin(0.463 * t + phase),
      )
    }
    bones.poll.rotation.set(
      0.147 * stride - 0.077 * sin(1.749 * t + phase) * (1 - grazing) + 1.306 * grazing - 0.091 * lift,
      (0.264 * sin(0.711 * t + phase) + 0.052 * cos(1.63 * t)) * (1 - grazing),
      -0.079 * sin(0.486 * t + phase),
    )
    bones.jaw.rotation.x = -0.024 - 0.167 * (0.51 + 0.49 * sin(8.59 * t + phase)) * (grazing + 0.143)
    if (grazing > 0.6 && contact > 0 && field) {
      const gap = Math.min(
        clearance(v, field, bones.poll, -0.64, -1.4),
        clearance(v, field, bones.jaw, -0.655, -1.15),
      )
      const press = 0.056 - gap
      const raise = 0.5 * (press + Math.sqrt(press * press + 0.0004))
      neck[0].rotation.x += Math.min(0.162, 0.422 * raise) * smooth((grazing - 0.6) * 2.5) * contact
    }
    // Counter the upward sweep of the lower neck while grazing.
    // Drive the small flutter from the same gait clock as the feet.
    let pitch = neck[0].rotation.x
    for (let i = 1; i <= locks.length; i++) {
      const { parent, lock } = locks[i - 1]
      pitch += parent.rotation.x
      const sway = sin(stroke * 2 + 0.42 * i + phase)
      const drop = 0.635 + (0.461 - 0.083 * i) * grazing
      const curl = -drop * pitch + stride * (0.061 * sway + 0.015)
      lock.rotation.set(curl, 0, 0.022 * sin(2.61 * t + phase + i * 0.46))
    }
    for (let j = 0; j < 2; j++) {
      const twitch = smooth((sin((2.63 + j * 0.394) * t + phase) - 0.844) * 6.9)
      ears[j].rotation.set(
        0.052 * breath,
        (2 * j - 1) * (0.226 * sin(0.813 * t + phase) + 0.678 * twitch - 0.197 * stride),
        0.083 * twitch,
      )
    }
    bones.tail.rotation.set(
      -0.327 * stride - 0.096 * breath,
      0.066 * cos(phase + t * 0.493),
      (0.321 + 0.268 * stride) * sin(phase + t * 2.65),
    )
    life.set(stroke, stride, ((19 * id) % 31) * 0.736, small ? 1 : 0)
  }
  return { ...animal, pose, detail }
}
