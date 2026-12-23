// Riparian plants. A ramet includes the sheath, leaves and complete
// inflorescence. Its root key survives the move between survey blocks.
import * as T from 'three'
import { stoneFoot } from './shingle.js'

const { sin, cos, PI, sqrt, pow } = Math,
  tau = 2 * PI,
  phi = PI * (3 - sqrt(5))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k)
const tone = (a, k) => a.map((x) => x * k)
const mix = (a, b, k) => add(tone(a, 1 - k), b, k)
const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x]
const unit = (a) => tone(a, 1 / Math.hypot(...a))
const axis = [0, 1, 0]
const ray = (a, r = 1, h = 0) => [cos(a) * r, h, sin(a) * r]
const fresh = [0.103, 0.192, 0.029],
  blue = [0.074, 0.158, 0.067],
  hay = [0.362, 0.235, 0.069]
const pollen = [0.94, 0.448, 0.035],
  linen = [0.993, 0.753, 0.394]

function pool() {
  return { position: [], color: [], blade: [], root: [], sink: [], indices: [] }
}
function compile(data, extra = false) {
  const g = new T.BufferGeometry()
  for (const key of ['position', 'color', 'blade', 'root', 'sink']) {
    if (!extra && key === 'sink') continue
    g.setAttribute(key, new T.Float32BufferAttribute(data[key], key === 'root' ? 4 : 3))
  }
  g.setIndex(data.indices)
  g.computeVertexNormals()
  g.computeBoundingBox()
  return g
}

export function wetland(variant, details) {
  let state = 0x7df0c391 + variant * 739
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const range = (a, b) => a + (b - a) * rand()
  const broad = variant === 0,
    plume = variant === 1,
    sedge = variant === 2,
    flag = variant === 3
  const main = pool(),
    fine = pool(),
    bases = []
  let batch = main,
    base,
    key
  // x is the signed position across a blade or the azimuth around a
  // spike. y follows the midrib. z selects the optical properties.
  function put(p, color, light, x, y, kind, sink = p) {
    batch.position.push(...p)
    batch.color.push(...color.map((c) => Math.min(0.999, c * light)))
    batch.root.push(base[0], base[2], key, bases.length - 1)
    batch.blade.push(x, y, kind)
    if (batch === fine) batch.sink.push(...sink)
    return batch.position.length / 3 - 1
  }
  function quad(a, b, c, d) {
    batch.indices.push(a, b, c, c, b, d)
  }
  function pair(a) {
    quad(a - 2, a - 1, a, a + 1)
  }
  function leaf(p, angle, h, spread, width, bow, age, color, sections, fold = 0.41) {
    // A curved midrib and a rotating crease carry the whole cross
    // section, including the receding tips of the older leaves.
    const sweep = range(-0.69, 0.69),
      turn = range(-1.43, 1.43)
    const pigment = mix(color, hay, Math.max(0, age - 0.62) * 0.97)
    const bend = range(0.36, 0.7)
    const tip = range(0.54, 0.95)
    function center(t) {
      const u = Math.max(0, (t - bend) / (1 - bend))
      const out = spread * t * (0.19 + 0.87 * t - 0.15 * u * u)
      return add(p, ray(angle + sweep * t * 0.42, out, h * t - bow * u * u))
    }
    for (let j = 0; j <= sections; j++) {
      const t = j / sections,
        mid = center(t)
      const dir = unit(add(center(t + 0.004), center(t - 0.004), -1))
      const span = ray(angle + sweep * t + PI * 0.5)
      const lift = unit(cross(span, dir))
      const normal = add(tone(lift, cos(turn * t)), unit(cross(dir, lift)), sin(turn * t))
      const widthAxis = unit(cross(dir, normal))
      const w = width * (0.61 + 0.39 * sin(PI * pow(t, 0.68))) * (1 - 0.971 * pow(t, 3.4))
      const light = (0.31 + 0.73 * sqrt(t)) * (0.87 + 0.13 * key)
      const rim = add(mid, normal, w * fold * (1 - 0.66 * t))
      const sun = mix(pigment, hay, Math.min(0.97, Math.max(0, t - tip) * 2.6 * age))
      const a = put(add(rim, widthAxis, -w), sun, light, -1, t, 1, p)
      put(mid, sun, light * 0.81, 0, t, 1, p)
      put(add(rim, widthAxis, w), sun, light * 1.12, 1, t, 1, p)
      if (j) {
        quad(a - 3, a - 2, a, a + 1)
        quad(a - 2, a - 1, a + 1, a + 2)
      }
    }
  }
  // The frame is transported up the stalk so each head stays normal
  // to the bend. The two ends can meet at a single vertex.
  function stem(path, rings, color, sides = 5, kind = 0) {
    const start = rings[0][0],
      length = rings.at(-1)[0] - start
    let last,
      prev,
      span = [1, 0, 0]
    for (const [t, width, light] of rings) {
      const pos = path(t),
        height = (t - start) / length
      const up = unit(add(path(t + 0.0001), path(t - 0.0001), -1))
      span = unit(add(span, up, -dot(span, up)))
      const side = cross(up, span)
      const begin = batch.position.length / 3
      for (let j = 0; j < (width ? sides : 1); j++) {
        const a = (tau * j) / sides
        put(
          add(add(pos, span, width * cos(a)), side, width * sin(a)),
          color,
          light * (1 + 0.103 * cos(a)),
          cos(a),
          height,
          kind,
        )
      }
      if (last !== undefined)
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides
          if (!width) batch.indices.push(last + j, last + k, begin)
          else if (!prev) batch.indices.push(last, begin + k, begin + j)
          else quad(last + j, last + k, begin + j, begin + k)
        }
      last = begin
      prev = width
    }
  }
  // A folded triangular floret. The awns hang from the same node as
  // the seed, so they can shrink into the main stem between LODs.
  function husk(p, dir, angle, w, c, light, kind = 3, origin = p) {
    const side = ray(angle + PI * 0.5, w)
    const mid = add(p, dir, 0.57)
    const a = put(p, c, 0.47 * light, 0, 0, kind, origin)
    put(add(mid, side), c, 0.83 * light, 1, 0.53, kind, origin)
    put(add(mid, ray(angle, w * 0.53)), c, 1.1 * light, 0, 0.58, kind, origin)
    put(add(mid, side, -1), c, 0.98 * light, -1, 0.53, kind, origin)
    put(add(p, dir), c, 1.25 * light, 0, 1, kind, origin)
    batch.indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 4, a, a + 2, a + 3, a + 3, a + 2, a + 4)
  }
  function bulrush(path, h, k) {
    const top = h - 0.07,
      length = range(0.163, 0.304)
    const w = range(0.017, 0.023),
      cup = top - length
    const c = k % 2 ? [0.225, 0.069, 0.016] : [0.138, 0.044, 0.019]
    stem(
      path,
      [
        [cup - 0.013, 0, 0.4],
        [cup, 0.71 * w, 0.64],
        [cup + 0.014, w, 0.69],
        [cup + 0.53 * length, w * 0.982, 0.81],
        [top - 0.011, 0.92 * w, 0.88],
        [top - 0.002, w * 0.58, 0.97],
        [top, 0, 0.98],
      ],
      c,
      10,
      2,
    )
    stem(
      path,
      [
        [top + 0.003, 0.004, 0.61],
        [top + 0.017, 0.008, 0.89],
        [h - 0.009, 0.0045, 1.07],
        [h + 0.008, 0, 0.84],
      ],
      k % 2 ? hay : [0.568, 0.314, 0.079],
      5,
      2,
    )
    batch = fine
    const loose = k === 2 || k === 4
    for (let i = 0; i < (loose ? 96 : 47); i++) {
      const a = phi * i
      const f = rand(),
        t = cup + 0.014 + (length - 0.026) * f
      const u = path(t)
      const split = loose && cos(a + f * 8) > 0.21 && f > 0.34
      const from = add(u, ray(a, w * 0.83))
      const dir = ray(
        a,
        split ? range(0.011, 0.029) : range(0.003, 0.007),
        split ? range(0.003, 0.031) : 0.012,
      )
      husk(
        from,
        dir,
        a,
        split ? 0.005 : 0.003,
        split ? mix(c, linen, range(0.44, 0.92)) : c,
        range(0.57, 1.23),
        2,
        u,
      )
    }
    batch = main
  }
  function panicle(path, h, k) {
    const shade = mix([0.248, 0.119, 0.128], [0.657, 0.473, 0.21], k % 2 ? 0.93 : 0.27)
    const depth = range(0.196, 0.297)
    for (let j = 0; j < 17; j++) {
      const f = j / 17,
        a = j * phi + key * PI
      const point = path(h - depth * (1 - f))
      const reach = range(0.061, 0.152) * (1 - 0.83 * f)
      const rise = range(0.095, 0.161) * (1 - 0.43 * f)
      const front = ray(a, reach, rise)
      const dir = unit(add(path(h - 0.01), path(h - depth * 0.6), -1))
      const advance = add(front, dir, rise * 0.36)
      let tip
      for (let b = 0; b < 4; b++) {
        const t = b / 3
        const node = add(point, advance, t)
        tip = add(node, axis, -0.46 * reach * t * t)
        const v = ray(a + PI * 0.5, 0.0019 - 0.0011 * t)
        const i = put(add(tip, v), hay, 0.7 + t * 0.36, -1, t, 3)
        put(add(tip, v, -1), hay, 0.86 + t * 0.21, 1, t, 3)
        if (b) pair(i)
        if (b === 0) continue
        batch = fine
        for (let side = -1; side <= 1; side += 2) {
          const yaw = a + side * range(0.4, 1.32)
          const length = range(0.017, 0.076)
          const start = add(tip, advance, -0.086)
          const rib = ray(yaw, length * 0.51, length * 0.84)
          husk(start, rib, yaw, 0.0041, shade, range(0.56, 1), 3, tip)
          const pos = add(start, rib, 0.62)
          husk(
            pos,
            ray(yaw + 0.44, length * 0.31, length * 0.75),
            yaw + 0.44,
            0.0038,
            mix(shade, linen, range(0, 0.45)),
            range(0.7, 1.3),
            3,
            tip,
          )
        }
        batch = main
      }
      husk(tip, add(tone(advance, 0.31), axis, 0.025), a, range(0.0055, 0.01), shade, 0.97)
    }
  }
  // Three upright standards, three reflexed falls with a keel and
  // contrasting nectar guides. Both petal faces meet around the rim.
  function flagFlower(p, k, scale) {
    const fill = mix(linen, [1, 0.533, 0.036], k % 2 ? 0.47 : 0.84)
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3 + 0.3 * k
      const lower = j % 2 === 1
      const size = scale * (lower ? 0.126 : 0.101)
      const stem = add(p, ray(a, 0.005, 0.002))
      const offset = range(-0.23, 0.23)
      const rows = [],
        back = []
      for (let b = 0; b <= 6; b++) {
        const t = b / 6,
          q = a + offset * t
        const spread = size * (lower ? t : sin(2.51 * t) * 0.43)
        const rise = size * (lower ? t * 0.72 - 0.94 * t * t * t : t)
        const v = add(stem, ray(q, spread, rise))
        const w =
          size * (lower ? 0.355 : 0.256) * (0.048 + sqrt(Math.max(0, sin(PI * t))) * (0.59 + 0.84 * t))
        const side = ray(q + PI * 0.5, w)
        const up = ray(q, lower ? Math.max(-0.41, t * t - 0.34) : -0.91, lower ? 0.76 : 0.29)
        const cream = mix(pollen, fill, t ** 0.56)
        for (let col = -2; col <= 2; col++) {
          const u = col * 0.5,
            r = u * u
          const point = add(add(v, side, u), up, w * (0.47 * r - 0.12 + 0.067 * sin(t * 8 + u * 5)))
          const tint = mix(cream, linen, 0.43 * r)
          const i = put(point, tint, (0.57 + 0.47 * sqrt(t)) * (1 - 0.13 * r), u, t, 4)
          rows.push(i)
          // A rolled margin with tightly joined backs. The underside
          // stays a little darker even when seen through the flower.
          back.push(put(add(point, up, -0.00174 * scale), tint, 0.56 + 0.27 * t, u, t, 4))
          const n = rows.length - 1
          if (col > -2 && b) {
            quad(rows[n - 6], rows[n - 5], rows[n - 1], i)
            quad(back[n - 5], back[n - 6], back[n], back[n - 1])
          }
          if (b && col === -2) quad(back[n - 5], rows[n - 5], back[n], rows[n])
          if (b && col === 2) quad(rows[n - 5], back[n - 5], rows[n], back[n])
          if (b === 0 && col > -2) quad(back[n - 1], back[n], rows[n - 1], rows[n])
          if (b === 6 && col > -2) quad(rows[n - 1], rows[n], back[n - 1], back[n])
        }
      }
      if (lower) {
        const v = add(p, ray(a, 0.006, 0.013))
        husk(v, ray(a, 0.041, 0.054), a, 0.012, pollen, 1.04, 4)
        batch = fine
        for (let u = 0; u < 6; u++) {
          const q = a + range(-0.53, 0.53)
          husk(add(v, ray(q, 0.005, 0.006)), ray(q, 0.026, range(0.026, 0.055)), q, 0.0026, linen, 1.05, 4, v)
        }
        batch = main
      }
    }
  }
  const stems = broad ? 4 : plume ? 5 : flag ? 3 : 0
  const crowns = broad ? 7 : plume ? 6 : flag ? 5 : 9
  for (let k = 0; k < crowns; k++) {
    const a = k * phi,
      reach = k ? range(0.127, 0.411) : 0
    key = rand()
    base = ray(a, reach, sedge ? -0.019 : -0.043)
    bases.push(base)
    const az = range(0, tau)
    const tall = (broad ? 1.65 : plume ? 1.62 : flag ? 0.96 : 0.672) * range(0.76, 1.16)
    const tint = mix(fresh, blue, range(0.05, 0.96))
    const count = sedge ? 9 : broad ? 8 : plume ? 6 : 7
    for (let i = 0; i < count; i++) {
      const age = (i + rand()) / count
      const angle = broad || flag ? az + i * PI + range(-0.28, 0.28) : az + i * phi
      const arch = pow(age, 1.63)
      const stretch = tall * range(0.75, 1.064) * (1 - 0.24 * age)
      const width = (broad ? 0.0181 : plume ? 0.0125 : sedge ? 0.0175 : 0.026) * range(0.67, 1.21)
      const opening = arch * (sedge ? 0.406 : broad ? 0.534 : 0.463) + range(0.046, 0.127)
      leaf(
        add(base, ray(angle, 0.032 * age)),
        angle,
        stretch,
        opening,
        width,
        stretch * arch * range(0.42, 1.04),
        age,
        tint,
        broad || flag ? 8 : 5,
        flag ? 0.27 : 0.46,
      )
    }
    batch = fine
    for (let i = 0; i < 6; i++) {
      const angle = range(0, tau)
      const h = tall * range(0.21, 0.57)
      leaf(
        add(base, ray(angle, 0.045)),
        angle,
        h,
        range(0.167, 0.53),
        range(0.005, 0.011),
        h * range(0.37, 1.02),
        0.95,
        i % 3 === 1 ? hay : tint,
        6,
      )
    }
    batch = main
    if (k >= stems) continue
    const lean = range(0.036, 0.205)
    const turn = range(-0.21, 0.21)
    const path = (y) => {
      const t = y / tall
      const arch = plume ? Math.max(0, t - 0.59) : 0
      return add(base, ray(az + turn * t, lean * t * t + 0.93 * arch * arch, y - 0.455 * arch * arch))
    }
    const h = tall * range(1.01, 1.15)
    const w = broad ? 0.0098 : plume ? 0.0058 : 0.0076
    stem(
      path,
      [
        [0, w * 1.5, 0.29],
        [h * 0.41, w, 0.64],
        [h * 0.68, w * 0.85, 0.83],
        [h * 0.78, w * 0.71, 0.91],
        [h * 0.878, w * 0.65, 1],
        [h * 0.937, w * 0.62, 1.13],
        [h, w * 0.56, 1.06],
      ],
      [0.19, 0.23, 0.048],
    )
    if (plume) {
      for (let j = 0; j < 3; j++) {
        leaf(
          path(h * (0.319 + 0.134 * j)),
          az + j * phi,
          h * 0.251,
          range(0.21, 0.4),
          0.013,
          j ? 0.21 : 0.17,
          0.54,
          tint,
          7,
        )
      }
      panicle(path, h, k)
    } else if (flag) {
      const knot = h - 0.156
      const head = path(h)
      const root = path(knot)
      const branch = ray(az, 0.133, 0.096)
      husk(root, branch, az, 0.008, tint, 0.91, 0)
      husk(root, ray(az, 0.136, 0.153), az, 0.015, blue, 0.93, 1)
      husk(add(root, branch, 0.75), ray(az, 0.036, 0.09), az, 0.013, linen, 0.83, 4)
      flagFlower(head, k, range(0.76, 1.04))
    } else bulrush(path, h, k)
  }
  if (details) details.push(compile(fine, true))
  const shape = compile(main)
  shape.userData.bases = bases
  return shape
}

// Wind travels in the survey's east/north frame. Leaf tips flutter,
// while every part of a seed head gets the displacement of its parent
// stem. In a shadow pass only the final projection changes.
export const reedAttributes = `
 attribute vec4 root;
 attribute vec3 crownPads;
 float padHeight(){
    int index=int(root.w+.5);
    float scale=index%3==0?1.:(index%3==1?256.:65536.);
    return (mod(floor(crownPads[index/3]/scale),256.)-128.)/256.;
 }
 attribute vec3 blade;
 #ifdef AWNS
   attribute vec3 sink;
 #endif
 varying vec3 wetLeaf;
 vec3 reedUp(){
   // The ground plane carries the rhizomes. Stalks recover towards the
   // sky above the sheath. Match the inclined portrait at a distance.
   mat3 mat=mat3(modelMatrix)*mat3(instanceMatrix);
   vec3 foot=(modelMatrix*instanceMatrix[3]).xyz;
   float strength=.87*(1.-smoothstep(28.,62.,max(length(foot.xz),abs(foot.y))));
   vec3 up=vec3(mat[0].y,mat[1].y,mat[2].y)/max(.12,length(mat[1]));
   return mix(vec3(0.,1.,0.),up,strength);
 }
`
export const reedMotion = `
  wetLeaf=blade;
  #ifdef AWNS
    float close=1.-smoothstep(14.,31.,max(reach,abs(anchor.y)*.83));
    transformed=mix(sink,transformed,close);
  #endif
  vec2 stemPair=instanceMatrix[0].xz;
  float seed=.5+.48*cos(dot(stemPair,vec2(4.3,-7.38))+root.z*27.8);
  float stretch=sin(28.42*root.z+seed*7.14);
  float age=smoothstep(.13,.74,seed+.16*root.z);
  float tip=max(0.,transformed.y+.06);
  float open=.86+age*.22-.09*stretch;
  transformed.xz=root.xy+(transformed.xz-root.xy)*open;
  transformed.y+=tip*((.057*stretch-.19*(1.-age))*smoothstep(.1,.52,tip));
  float gust=showers.x*(.79+.21*sin(.86*breeze));
  float wave=sin(breeze*1.24+root.z*1.84+seed*.63);
  float jitter=sin(breeze*2.61+seed*6.1+.53*tip);
  float head=tip*tip/(1.+tip*.81);
  transformed+=transformed.y*(reedUp()-vec3(0.,1.,0.));
  mat3 basis=mat3(modelMatrix)*mat3(instanceMatrix);
  vec3 dir=vec3(.033+wave*.051+jitter*.012,0.,.016*wave+.009*jitter);
  dir+=gust*vec3(.141+wave*.065,0.,.023*jitter);
  transformed+=head*(dir*basis)/max(.12,length(basis[1]));
  transformed.y-=head*dot(dir,dir)*.51;
  vec3 vertical=vec3(instanceMatrix[0].y,instanceMatrix[1].y,instanceMatrix[2].y);
  transformed+=padHeight()*vertical/max(.12,length(vertical));
`

export function reedSurface(s) {
  s.vertexShader = s.vertexShader.replace(
    '#include <beginnormal_vertex>',
    `
   #include <beginnormal_vertex>
   vec3 column=reedUp();
   objectNormal.y+=(objectNormal.y-dot(objectNormal,column))/max(.55,column.y);
  `,
  )
  s.fragmentShader =
    'varying vec3 wetLeaf;\n' +
    s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    float s=wetLeaf.x,t=wetLeaf.y;
    float type=wetLeaf.z;
    float side=abs(s), ds=fwidth(s), dt=fwidth(t);
    float clear=1.-smoothstep(.23,.89,ds);
    float close=1.-smoothstep(.012,.11,dt);
    float shine=(1.-smoothstep(.011,.105+ds,side))*clear;
    float rim=smoothstep(.82,1.,side)*clear;
    if(type>.5&&type<1.5){
      float pinstripe=sin(41.*s+1.3*t)+.6*sin(77.*s-2.*t);
      diffuseColor.rgb*=1.+(.073*pinstripe)*(1.-smoothstep(.04,.19,ds));
      diffuseColor.rgb+=vec3(.042,.033,.008)*shine+vec3(.062,.048,.017)*rim;
      roughnessFactor*=.86-.12*shine;
    }
    if(type>1.5&&type<2.5){
      float row=sin(247.*t+sin(36.*s))+cos(91.*s+11.*t);
      diffuseColor.rgb*=1.+.151*row*close*(1.-smoothstep(.019,.21,ds));
      roughnessFactor=.89;
    }
    if(type>3.5){
      float eye=clear*(1.-smoothstep(.014,.41,side))*(1.-smoothstep(.39,.77,t));
      float guide=sin(26.*s+.69*t)*(1.-smoothstep(.061,.29,ds));
      diffuseColor.rgb*=1.+.09*guide-vec3(.051,.25,.53)*eye;
      diffuseColor.rgb+=vec3(.081,.055,.021)*rim;
      roughnessFactor*=.78;
    }
  `,
    )
}

// Up to nine separate root corrections, packed as three exactly
// representable 24-bit integers. Each crown, including its close details,
// samples its own triangle. The one-post apron survives tile handover.
const ramp = [0, 0]
export function seatCrowns(radius, tile, at, bases, out, start) {
  const m = tile.understory,
    size = Math.hypot(m[at + 4], m[at + 5], m[at + 6])
  out[start] = out[start + 1] = out[start + 2] = 0
  for (let i = 0; i < bases.length; i++) {
    const [x, , z] = bases[i]
    const u = m[at + 12] + x * m[at] + z * m[at + 8]
    const y = m[at + 13] + x * m[at + 1] + z * m[at + 9]
    const v = m[at + 14] + x * m[at + 2] + z * m[at + 10]
    const k = radius / (radius + y)
    const floor = stoneFoot(tile.loose, u * k - tile.x, v * k - tile.z, ramp)
    const rise = (floor - y) / size - 0.058
    const byte = Math.min(255, Math.max(0, 128 + Math.round(256 * rise)))
    out[start + Math.floor(i / 3)] += byte * (1 << (8 * (i % 3)))
  }
}

// Portraits keep the complete block. Stems and close details each have
// their own ordered subset, so dropping the awns outside their fade
// cannot shuffle intersecting leaves in the colour or shadow pass.
export function rushDraw(plant, source, pads, count, horizontal, vertical) {
  const sphere = new T.Sphere(),
    global = new T.Vector3()
  const matrix = source.instanceMatrix.array
  const active = new Uint32Array(count)
  const sources = [matrix, source.instanceColor.array, pads]
  const targets = [plant.instanceMatrix, plant.instanceColor, plant.geometry.attributes.crownPads]
  for (let i = 0; i < count; i++) active[i] = i
  const shade = new Uint32Array(count)
  let previous = count,
    colour = count,
    shadow = count
  // The shadow pass needs the off-camera casters, with the same
  // transformations. It can draw the longer prefix of this buffer.
  plant.onBeforeShadow = () => {
    plant.count = shadow
  }
  plant.onAfterShadow = () => {
    plant.count = colour
  }
  const scatter = (n) => {
    for (let f = 0; f < 3; f++) {
      const attr = targets[f],
        stride = attr.itemSize
      const input = sources[f],
        out = attr.array
      for (let k = 0; k < n; k++) {
        let p = active[k] * stride
        for (let dst = k * stride, end = dst + stride; dst < end;) out[dst++] = input[p++]
      }
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, n * stride)
      attr.needsUpdate = true
    }
  }
  plant.count = count
  plant.visible = count > 0
  if (count) scatter(count)
  return function trim(frame, views) {
    let n = 0,
      hidden = 0,
      changed = false
    for (let k = 0; k < count; k++) {
      const offset = k * 16
      sphere.center.fromArray(matrix, offset + 12)
      global.copy(sphere.center).applyMatrix4(frame)
      // The displacement shader uses this same pivot. Allow for
      // float32 roundoff on the edge of a chart.
      if (
        Math.abs(global.y) > vertical + 0.32 ||
        global.x * global.x + global.z * global.z > (horizontal + 0.32) ** 2
      )
        continue
      if (views) {
        // Largest bent offsets, measured in the scaled local frame:
        // lateral extent < 1.6, bent stalk < 2.6, root offset <= 0.5.
        const x = matrix[offset + 4],
          y = matrix[offset + 5],
          z = matrix[offset + 6]
        sphere.radius = 5 * Math.sqrt(x * x + y * y + z * z)
        if (!views.view.intersectsSphere(sphere)) {
          if (!views.shadow || views.shadow.intersectsSphere(sphere)) shade[hidden++] = k
          continue
        }
      }
      if (active[n] !== k) changed = true
      active[n++] = k
    }
    plant.count = colour = n
    for (let j = 0; j < hidden; j++) {
      const k = shade[j]
      if (active[n] !== k) changed = true
      active[n++] = k
    }
    shadow = n
    plant.visible = n > 0
    if (n && (changed || n !== previous)) scatter(n)
    previous = n
  }
}
