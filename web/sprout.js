// Shoreline plants. Distances are in metres before the meadow's scale
// and ground rotation. The same ribs and petals are photographed into
// seventeen distant views. All wind deformation is shared with depth.
import * as T from 'three'
import { jitter, tau } from './crust.js'
const { sin, cos, abs, sqrt, min, max } = Math
const turn = 2.399963229728653
const tip = (a, r, y) => new T.Vector3(r * sin(a), y, r * cos(a))
const add = (p, a, r, y) => tip(a, r, y).add(p)
const ink = (hex) => new T.Color(hex)
const root = tip(0, 0, -0.052)
const midrib = ink(0xa3bb63)
const shade = ink(0x2c4926)
const ground = ink(0x4e491e)

export function coastalSprig(type) {
  const xyz = [],
    colors = [],
    indices = [],
    ribs = []
  let salt = 4147 + type * 9887
  const rand = () => jitter(++salt)
  const odd = (type & 1) !== 0
  function put(p, dye, light = 1, cross = 0, tip = 0, blade = 0, phase = 0) {
    ribs.push(cross, tip, blade, phase)
    xyz.push(p.x, p.y, p.z)
    colors.push(dye.r * light, dye.g * light, dye.b * light)
  }
  function bridge(n) {
    const start = xyz.length / 3 - 2 * n
    for (let i = start; i < start + n - 1; i++) indices.push(i, i + 1, i + n, i + n, i + 1, i + n + 1)
  }
  // A solid tapered petiole. Transport the sections through the bend
  // so a side view retains the stem supporting each blade.
  function stem(path, radius, dye, base = 0.62) {
    let u = tip(0.354, 1, 0)
    for (let i = 0; i < path.length; i++) {
      const p = path[i],
        t = i / (path.length - 1)
      const axis = path[min(path.length - 1, i + 1)]
        .clone()
        .sub(path[max(0, i - 1)])
        .normalize()
      const v = new T.Vector3().crossVectors(axis, u).normalize()
      u.crossVectors(v, axis)
      const w = radius * (1 - 0.61 * t)
      for (let j = 0; j < 4; j++) {
        const a = (j * tau) / 3
        const q = p
          .clone()
          .addScaledVector(u, w * sin(a))
          .addScaledVector(v, w * cos(a))
        put(q, dye, (base + 0.42 * t) * (1 + 0.095 * cos(a)))
      }
      if (i) bridge(4)
    }
  }
  // A folded blade, with a lighter crease and the edge turned down.
  function leaf(base, a, length, lift, bow, width, color, hook = 0, stages = 4) {
    const spin = rand() * 0.29
    for (let i = 0; i <= stages; i++) {
      const t = i / stages,
        age = sin(t * Math.PI)
      const axis = add(base, a, length * t, lift * t + bow * age)
      const r = width * (0.04 + 0.91 * sqrt(age)) * (1 + hook * (t - 0.5))
      const light = 0.44 + 0.84 * t
      for (let k = -1; k <= 1; k++) {
        const h = k * r * (spin - 0.24 * k)
        const v = add(axis, a + tau / 4, k * r, h)
        put(v, color, light * (k === 0 ? 1.19 : 0.87), k, t, length > 0.109 ? 1 : 0, length * 6)
      }
      if (i) bridge(3)
    }
  }
  function bell(p, a, size) {
    // Five joined petals and a white throat.
    const lip = ink(odd ? 0xf186bc : 0xed82f0)
    for (let i = 0; i < 4; i++) {
      const t = [0, 0.49, 0.868, 1][i],
        w = [0.056, 0.255, 0.698, 1][i]
      const q = add(p, a, size * 0.32 * t, size * 1.49 * t)
      const dye = [ink(0x68234c), ink(0xfcd4df), lip, lip][i]
      for (let j = 0; j <= 15; j++) {
        const k = a + (tau * j) / 15,
          notch = j % 3 === 0
        put(
          add(q, k, w * size * (notch ? 0.92 : 1), notch ? -0.094 * size : 0),
          dye,
          notch ? 0.69 : 1.16,
          j / 15,
          t,
          4,
          size,
        )
      }
      if (i) bridge(16)
    }
  }
  function runner(p, a, rise, count) {
    const path = [root]
    let q = p
    for (let i = 0; i < count; i++) {
      const d = i % 2 ? 1 : -1
      const s = i / count
      const joint = add(q, a + 0.36 * rand(), 0.116 + 0.025 * rand(), rise * (1 - s) * 0.2)
      path.push(joint)
      const e = a + d * (1.26 + 0.29 * rand())
      const ear = add(joint, e, 0.034, 0.046)
      const color = shade.clone().lerp(ink(odd ? 0x68a55c : 0x87b843), 0.41 + 0.24 * rand() + 0.18 * s)
      // The tip of the thick trailing leaf is notched between two lobes.
      for (let k = 0; k < 4; k++) {
        const t = [0, 0.43, 0.79, 1][k]
        const w = [0.006, 0.069, 0.096, 0.072][k]
        const h = [0, 0.038, 0.051, 0.04][k]
        const u = add(ear, e, 0.159 * t, h)
        for (let j = -1; j <= 1; j++) {
          const v = add(u, e + tau / 4, w * j, 0.026 * abs(j))
          if (k === 3) v.add(tip(e, j === 0 ? -0.044 : 0.012, 0))
          put(v, color, (k === 3 ? 1.2 : 0.87) * (j === 0 ? 1.12 : 0.94), j, t, 1, s)
        }
        if (k) bridge(3)
      }
      stem([joint, ear], 0.008, midrib)
      if (odd && i === count - 2) bell(ear, e + 0.28, 0.086 + 0.007 * rand())
      q = joint
    }
    stem(path, 0.008, shade)
  }
  function fern() {
    const count = odd ? 8 : 7
    for (let j = 0; j < count; j++) {
      const a = turn * j + 0.387 * rand()
      const k = j / count
      const v = tip(a, 0.012, -0.079)
      const height = 0.142 + 0.692 * k + 0.068 * rand()
      const bow = 0.266 - 0.13 * k
      const radius = 0.712 - 0.426 * k + 0.084 * rand()
      const blade = (t) => add(v, a, radius * sqrt(t * t * t), (height + bow * 4 * (1 - t)) * t)
      const tint = ink(odd ? 0x325332 : 0x365222).lerp(
        ink(odd ? 0x8dbc6d : 0xb6cc52),
        0.2 + 0.56 * k + 0.12 * rand(),
      )
      const path = Array.from({ length: 6 }, (_, i) => blade(i / 5))
      stem(path, 0.011, midrib)
      for (let m = 0; m < 23; m++) {
        const t = 0.134 + (0.849 * m) / 23
        const sign = m % 2 ? 1 : -1
        const i = Math.floor(t * 5)
        const p = path[i].clone().lerp(path[i + 1], 5 * t - i)
        const r = (0.122 + 0.031 * rand()) * sqrt(sin(t * Math.PI))
        const angle = a + sign * (1.26 - 0.64 * t + 0.09 * rand())
        const high = (0.054 + 0.064 * k - 0.09 * t + 0.012 * rand()) * sqrt(sin(t * Math.PI))
        const end = add(p, angle, r, high)
        const mid = p.clone().lerp(end, 0.57)
        mid.y += 0.017
        const w = (0.016 + 0.004 * rand()) * (1 - 0.41 * t)
        for (let n = 0; n < 3; n++) {
          const wing = [p, mid, end][n]
          const wide = n === 1 ? w : n === 0 ? w * 0.46 : w * 0.11
          put(add(wing, angle - tau / 4, wide, 0.002), tint, 0.49 + 0.37 * t + 0.18 * n)
          put(add(wing, angle + tau / 4, wide, -0.004), tint, 0.63 + 0.48 * t + 0.29 * n)
          if (n) bridge(2)
        }
      }
    }
  }

  function shield() {
    const count = odd ? 8 : 6
    for (let i = 0; i < count; i++) {
      const a = i * turn + 0.22 * rand(),
        t = i / count
      const height = 0.38 + 0.49 * t + 0.07 * rand()
      const arc = 0.31 - 0.24 * t
      const rib = tip(a, arc, height)
      const tint = shade.clone().lerp(ink(odd ? 0x579952 : 0x76943e), 0.72 + 0.23 * rand())
      stem([root, tip(a, arc * 0.16, height * 0.71), rib], 0.028, tint.clone().lerp(midrib, 0.39))
      // Large shield leaf. Sweep the two ear lobes backwards, then
      // fold the lamina around a curving midrib into a long drip tip.
      const w = 0.227 + 0.069 * rand()
      const length = 0.49 + 0.14 * rand() - 0.097 * t
      const slope = -0.401 + 0.411 * t + 0.063 * rand()
      const cant = 0.31 * rand(),
        rip = 0.061 + 0.018 * rand()
      // Wide backward ears at the root, vein folds and a tapering drip tip.
      for (let j = 0; j <= 12; j++) {
        const f = j / 12,
          arch = sin(f * Math.PI)
        const center = add(rib, a, f * length, f * slope + 0.109 * arch)
        for (let k = -3; k <= 3; k++) {
          const side = k / 3,
            lobe = abs(side)
          const wide = 0.032 + 0.533 * sin(Math.PI * (f + 0.039)) + 0.511 * (1 - f)
          const r = w * side * max(0.033, wide)
          const curl = (0.016 * sin(f * 12 + side * 4 + i) + rip * arch + 0.033 * (1 - f)) * lobe
          const q = add(center, a + tau / 4, r, curl + r * cant - 0.048 * lobe ** 3 * arch)
          const swept = 0.147 * length * f * arch
          const ears = 0.191 * (1 - f) ** 4 * sin(lobe * 2.29)
          q.add(tip(a, lobe * swept - ears, 0.017 * lobe * sin(f * 17 + side * 1.83 + i)))
          const light = (0.819 + 0.41 * f) * (k === 0 ? 1.28 : 0.976 + 0.082 * rand())
          put(q, tint, light, side, f, 2, i * 0.192)
        }
        if (j) bridge(7)
      }
    }
  }
  function lance() {
    const gold = ink(0xf7bd32)
    const red = ink(odd ? 0xf06a18 : 0xd82c22)
    const green = ink(odd ? 0x789328 : 0x31743c)
    for (let i = 0; i < 11; i++) {
      const a = i * turn + 0.159 * rand(),
        u = i / 11
      const base = tip(a, 0.141 + 0.119 * rand(), 0.227 + 0.335 * u + 0.053 * rand())
      stem([root, tip(a, 0.058, base.y * 0.64), base], 0.023, green)
      const tint = green.clone().lerp(midrib, 0.104 + 0.103 * rand())
      const l = 0.434 + 0.196 * rand()
      // The blade rises from a boat-shaped petiole. Tears follow the
      // lateral veins on one side of older leaves.
      const height = 0.369 * u - 0.072 + 0.143 * rand()
      const width = 0.124 + 0.027 * rand()
      const spin = 0.41 * rand()
      for (let j = 0; j <= 12; j++) {
        const t = j / 12
        const center = add(base, a, l * t, height * t + 0.124 * sin(t * Math.PI))
        const tear = (j === 9 || j === 4) && rand() > 0.08
        for (let d = -2; d <= 2; d++) {
          const k = d * 0.5
          const nick = tear && d === (i % 2 ? -2 : 2)
          const r = (0.034 + sqrt(sin(t * Math.PI))) * width * k * (nick ? 0.531 : 1)
          const p = add(
            center,
            a + tau / 4,
            r,
            abs(r) * (0.17 + 0.12 * sin(t * 13 + i)) + spin * r - 0.017 * k * k,
          )
          p.add(
            tip(a, nick ? -0.023 : 0.053 * abs(k) * sin(t * Math.PI), 0.016 * k * k * sin(t * 24 + 1.2 * k)),
          )
          put(p, tint, (0.623 + 0.682 * t) * (d ? 1 : 1.31), k, t, 3, i * 0.124)
        }
        if (j) bridge(5)
      }
    }
    for (let j = 0; j < 3; j++) {
      const a = turn * j,
        base = tip(a, 0.142 + 0.081 * rand(), 0.713 + 0.144 * rand())
      const end = add(base, a, 0.058, 0.203)
      stem([root, base, end], 0.016, ink(0x9f8835))
      for (let i = 0; i < 6; i++) {
        const p = base.clone().lerp(end, i / 6),
          direction = a + (i % 2) * Math.PI
        const r = 0.132 - 0.011 * i
        leaf(p, direction, r, 0.083, -0.029, 0.041, red.clone().lerp(gold, 0.076 * i), -0.58, 3)
        leaf(add(p, direction, r * 0.374, 0.016), direction + 0.2, 0.04, 0.081, 0.006, 0.012, gold, 0, 2)
      }
    }
  }
  function hedge() {
    const wood = ink(0x837055)
    const green = ink(odd ? 0x255539 : 0x306230)
    const top = ink(odd ? 0x80b15a : 0x9ac158)
    for (let j = 0; j < 8; j++) {
      const a = turn * j,
        arc = j / 8,
        r = 0.49 - 0.36 * arc + 0.061 * rand()
      const m = tip(a + 0.239, 0.44 * r, 0.299 + 0.049 * rand())
      const p = tip(a, r, 0.395 + 0.405 * arc + 0.046 * rand())
      stem([root, m, p], 0.028, wood)
      for (let k = 0; k < 2; k++) {
        const f = k ? a + 0.779 : a
        const q = k ? add(m, f, 0.231, 0.159 + 0.074 * rand()) : p
        if (k) stem([m, q], 0.018, wood)
        for (let i = 0; i < 8; i++) {
          const d = i * turn + f
          const light = 0.21 + 0.51 * arc + 0.18 * rand() + 0.032 * i
          leaf(
            q,
            d,
            0.172 + 0.061 * rand(),
            0.025 * i - 0.043,
            0.049,
            0.079,
            green.clone().lerp(top, light),
            0.56,
            2,
          )
        }
        if (!k && odd && j % 2 === 0) {
          const dot = ink(0xfff6c3)
          for (let i = 0; i < 5; i++) {
            const floret = add(q, i * turn, 0.106, 0.064)
            leaf(q, i * turn, 0.105, 0.074, 0, 0.009, ground, 0, 1)
            for (let r = 0; r < 5; r++)
              leaf(floret, i * turn + 0.564 * r, 0.048, 0.024, 0.004, 0.014, dot, 0.5, 1)
          }
        }
      }
    }
  }
  switch (type >> 1) {
    case 0:
      for (let j = 0; j < 4; j++) runner(tip(0, 0, 0.038), j * turn + 0.43 * rand(), 0.035, 6)
      break
    case 1:
      fern()
      break
    case 2:
      shield()
      break
    case 3:
      lance()
      break
    case 4:
      hedge()
      break
    default:
      throw RangeError('shoreline plant')
  }
  const mesh = new T.BufferGeometry()
  mesh.name =
    ['Trailing vine', 'Shore fern', 'Shield leaf', 'Fire lance', 'Salt bush'][type >> 1] + (odd ? ' B' : ' A')
  mesh.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh.setAttribute('lamina', new T.Float32BufferAttribute(ribs, 4))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

// The midrib and both lateral fans use coordinates across and along the
// sheet. Filter each band by its own footprint, even on a foreshortened
// leaf. Derivatives are taken before any per-species branch.
const channels = `
  vec2 st=vLamina.xy;
  float wide=abs(st.x),height=st.y;
  float spear=step(2.5,vLamina.z);
  float pitch=mix(6.9,21.,spear);
  float across=wide*(1.23-.61*wide+.26*height);
  float rows=height*pitch-across*(1.+spear)+.24*vLamina.w+.15*st.x;
  float vein=abs(fract(rows)-.5);
  float stripe=abs(fract(3.*rows+.13*wide)-.5);
  float filterU=max(.002,fwidth(st.x));
  float filterV=max(.004,fwidth(rows));
  float relief=(1.-smoothstep(.06,.36,filterV));
  float trunk=1.-smoothstep(.006,.031+.61*filterU,wide);
  trunk*=1.-smoothstep(.022,.281,filterU);
  float rib=(1.-smoothstep(.006,.043+filterV*.53,vein))*relief;
  float silk=(1.-smoothstep(.02,.089+filterV,stripe))*(1.-smoothstep(.02,.13,filterV));
  float rim=smoothstep(.891,.998,wide)*(1.-smoothstep(.034,.29,filterU));
  float petal=1.-smoothstep(.005,.26+filterU*2.,abs(fract(st.x*5.+.5)-.5));
  float ripple=sin(rows*6.283185)*relief;
  float crease=sin(st.x*22.)*sin(st.y*12.+vLamina.w*18.)*.05;
  float kind=step(.51,vLamina.z)*(1.-step(3.5,vLamina.z));
  float bump=kind*(.0011*trunk+.00041*rib+.00053*ripple+.0012*crease*relief);
  if(kind>.5){
     float tones=crease*relief+.067*ripple-.17*rim;
     diffuseColor.rgb*=1.+tones;
     diffuseColor.rgb+=vec3(.067,.096,.019)*(trunk+.357*rib+.108*silk+.381*rim)*(1.-.24*height);
     roughnessFactor*=mix(.836,.975,min(1.,.611*trunk+rim));
  }
  if(vLamina.z>3.5){
     diffuseColor.rgb*=.954+.165*petal;
     diffuseColor.rgb+=vec3(.12,.115,.166)*petal*height;
  }
`
const ridges = `
  vec3 deltaX=dFdx(-vViewPosition),deltaY=dFdy(-vViewPosition);
  vec3 aSide=cross(deltaY,normal),bSide=cross(normal,deltaX);
  float signedArea=dot(deltaX,aSide);
  vec3 slope=sign(signedArea)*(dFdx(bump)*aSide+dFdy(bump)*bSide);
  normal=normalize(normal-slope/max(max(abs(signedArea),.00000001),1.76*length(slope)));
`
export function bladeSurface(shader) {
  shader.vertexShader =
    'attribute vec4 lamina; varying vec4 vLamina;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLamina=lamina;')
  shader.fragmentShader =
    'varying vec4 vLamina;\n' +
    shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + channels)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + ridges)
}
