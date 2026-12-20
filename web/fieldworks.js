// Surveying instruments and field locks, drawn in their own frame. Repeated
// sections share one indexed mesh per surface, including the smallest lamps.
import * as T from 'three'
import { labModel } from './sortietags.js'
import { installScreen } from './vesselscreen.js'
import { reachMix } from './reach.js'
import { labMetal, tideCasting } from './portcast.js'
const tau = 2 * Math.PI
const box = new T.BoxGeometry(1, 1, 1)
const bevel = () => {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3)
  const { position: p, normal: n } = g.attributes
  const point = new T.Vector3()
  for (let j = 0; j < p.count; j++) {
    point.fromBufferAttribute(p, j)
    const c = point.clone().clampScalar(-0.433, 0.433)
    point.set(...point.toArray().map((x) => Math.sign(x) * (Math.abs(x) > 0.3 ? 0.5 : 0.433)))
    point.sub(point.clone().clampScalar(-0.433, 0.433)).normalize()
    n.setXYZ(j, point.x, point.y, point.z)
    c.set(...c.toArray().map((x) => Math.sign(x) * 0.433))
    c.addScaledVector(point, 0.067)
    p.setXYZ(j, c.x, c.y, c.z)
  }
  return g
}
const chine = bevel(),
  jewel = new T.OctahedronGeometry(1, 0)
const enamel = new T.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.42,
  metalness: 0.53,
  emissive: 0x03070d,
})
const gild = new T.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.3,
  metalness: 0.72,
  emissive: 0x100905,
})
const quartz = new T.MeshStandardMaterial({
  color: 0xffffff,
  flatShading: true,
  roughness: 0.39,
  metalness: 0.51,
  emissive: 0x0a1821,
})
const torch = new T.MeshBasicMaterial({ color: new T.Color(1.7, 1.75, 1.8), toneMapped: false })
const voidBlue = 0x273646,
  tar = 0x111c29,
  slate = 0x5e7385,
  pearl = 0xc4c0a9,
  brass = 0xe1994e,
  bronze = 0x794f34,
  light = 0x94dfff,
  amber = 0xffab55
function assembly(parent) {
  const parts = new Map()
  const die = new T.Object3D()
  function add(x, y, z, u, v, w, c, roll = 0, material = enamel, shape = box, rx = 0, ry = 0) {
    const id = shape.uuid + material.uuid
    if (!parts.has(id)) parts.set(id, { shape, material, frames: [] })
    die.position.set(x, y, z)
    die.rotation.set(rx, ry, roll, 'ZXY')
    die.scale.set(u, v, w)
    die.updateMatrix()
    parts.get(id).frames.push([die.matrix.clone(), new T.Color(c)])
  }
  function sector(a, r, z, u, v, w, hue, m = enamel, shape = box, slant = 0, az = 0) {
    add(
      Math.cos(a) * r - Math.sin(a) * az,
      Math.sin(a) * r + Math.cos(a) * az,
      z,
      u,
      v,
      w,
      hue,
      a,
      m,
      shape,
      0,
      slant,
    )
  }
  function drum(r, z, thick, span, count, hue, m = enamel, frac = 1) {
    for (let i = 0; i < count; i++)
      sector((i * tau) / count, r, z, thick, (((r + thick * 0.27) * tau) / count) * frac, span, hue, m)
  }
  function finish() {
    for (const { shape, material, frames } of parts.values()) {
      const mesh = new T.InstancedMesh(shape, material, frames.length)
      frames.forEach(([mx, c], i) => {
        mesh.setMatrixAt(i, mx)
        mesh.setColorAt(i, c)
      })
      mesh.computeBoundingSphere()
      parent.add(mesh)
    }
  }
  return { add, sector, drum, finish }
}
function spindle(station, spin) {
  const g = new T.Group()
  station.add(g)
  station.userData.moving.push([g, spin])
  return assembly(g)
}
function column(station, c, r, half) {
  const glow = new T.ShaderMaterial({
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;
  uniform vec3 dye;uniform float clock,ignition;
  void main(){
   float y=st.y;float x=st.x*6.2831853;
   float strength=.22+ignition*.93;
   float hoop=fract(y*3.4-clock*.45);
   float coil=exp(-hoop*10.);
   float stripes=pow(.5+.5*sin(x*41.+sin(y*12.+x*5.-clock*1.35)),10.);
   float rim=.020+.071*stripes+.29*coil;
   float fade=smoothstep(.0,.23,y)*(1.-smoothstep(.78,1.,y));
   gl_FragColor=vec4(dye,rim*fade*strength);
  }`,
    uniforms: { clock: { value: 0 }, ignition: { value: 1 }, dye: { value: new T.Color(c) } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const tube = new T.Mesh(new T.CylinderGeometry(r * 0.78, r, half * 2, 64, 1, true), glow)
  tube.rotation.x = Math.PI / 2
  station.add(tube)
  station.userData.coil = glow
}
function rail(root, deep, variant) {
  const { sector, drum, finish } = assembly(root)
  const railHue = deep ? [0x62deff, 0x99b7ff, 0xff8746, 0x9a6cff, 0x7df7b9][variant % 5] : light
  const skeleton = deep ? 0x483b5f : slate
  const count = deep ? 6 : 3
  for (let k = 0; k < count; k++) {
    const a = (k * tau) / count + 0.3
    const inner = k % 2 === 0 && deep
    const r = inner ? 0.56 : 0.62
    const w = deep ? 0.68 : 1
    sector(a, r, -0.01, 0.102, 0.244 * w, 1.96, tar, enamel, chine)
    sector(a, r + 0.077, -0.08, 0.04, 0.101 * w, 1.81, skeleton)
    for (const side of [-1, 1]) {
      sector(a, r - 0.024, 0.04, 0.067, 0.021, 1.85, brass, gild, box, 0, 0.124 * side * w)
      sector(a, r - 0.093, 0, 0.008, 0.026, 1.75, railHue, torch, box, 0, side * 0.078 * w)
    }
    for (let j = 0; j < 14; j++) {
      const z = (j - 6.5) * 0.132
      const tongue = 0.08 + 0.04 * Math.cos(0.34 * j + variant)
      const color = j % 4 === 0 ? pearl : j % 2 ? slate : 0x354756
      sector(a, r + 0.042, z, tongue, 0.222 * w, 0.114, color, enamel, chine)
      sector(a, r + 0.093, z, 0.062, 0.084 * w, 0.102, voidBlue)
      sector(a, r + 0.127, z, 0.009, 0.055 * w, 0.07, j % 3 === 0 ? bronze : tar)
      for (let d = -2; d <= 2; d++)
        sector(
          a,
          r + 0.132,
          z + d * 0.012,
          0.006,
          0.051 * w,
          0.004,
          j % 3 === 1 && d === 0 ? amber : slate,
          d === 0 && j % 3 === 1 ? torch : enamel,
        )
      for (const h of [-1, 1]) {
        sector(a, r - 0.054, z + 0.011, 0.065, 0.043 * w, 0.077, bronze, gild, box, 0, 0.098 * h * w)
        sector(
          a,
          r - 0.095,
          z,
          0.019,
          0.042 * w,
          0.033,
          j % 4 === 0 ? amber : railHue,
          torch,
          box,
          0,
          h * 0.091 * w,
        )
      }
    }
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      sector(a, r - 0.043, 1.02 * side, 0.144, 0.124 * w, 0.28, pearl, enamel, chine, side * -0.39)
      sector(a, r - 0.089, 1.16 * side, 0.056, 0.046, 0.208, bronze, gild)
      sector(a, r - 0.085, 1.262 * side, 0.061, 0.055, 0.022, amber, torch)
    }
  }
  for (const sign of [-1, 1]) {
    drum(0.56, 0.68 * sign, 0.075, 0.145, 64, tar)
    drum(0.49, 0.68 * sign, 0.066, 0.134, 48, skeleton, enamel, 0.935)
    drum(0.451, 0.68 * sign, 0.009, 0.074, 64, railHue, torch, 0.96)
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48
      sector(a, 0.575, 0.68 * sign, 0.091, 0.051, 0.18, i % 7 === 0 ? brass : slate, enamel, chine)
      sector(
        a,
        0.512,
        0.784 * sign,
        0.052,
        0.037,
        0.048,
        i % 4 === 1 ? amber : pearl,
        i % 4 === 1 ? torch : enamel,
      )
    }
    const hub = spindle(root, sign * (deep ? 0.21 : 0.108))
    hub.drum(0.46, sign * 0.25, 0.03, 0.14, 56, voidBlue)
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36
      hub.sector(a, 0.434, sign * 0.25, 0.095, 0.055, 0.074, i % 6 === 0 ? brass : pearl, enamel, chine)
      hub.sector(a, 0.392, sign * 0.25, 0.02, 0.052, 0.048, railHue, torch)
      if (i % 3 === 0) hub.sector(a, 0.53, sign * 0.236, 0.09, 0.044, 0.04, bronze, gild)
    }
    hub.finish()
  }
  finish()
  column(root, railHue, 0.354, 1.37)
  root.rotation.set(0.29, 1.54, 0.14)
}

function reliquary(root, variant, stone) {
  const body = assembly(root)
  const dye = stone ? 0x91e3f2 : variant > 4 ? 0xf79971 : 0xe2c8ff
  body.add(0, 0, 0, 0.25, 0.25, 0.63, 0x877eae, 0.4, quartz, jewel)
  for (let side of [-1, 1]) {
    const disk = spindle(root, side * 0.16)
    disk.drum(0.236, 0.36 * side, 0.085, 0.122, 24, tar)
    disk.drum(0.239, 0.42 * side, 0.08, 0.02, 24, dye, torch, 0.9)
    disk.drum(0.162, 0.55 * side, 0.11, 0.135, 18, bronze, gild, 0.83)
    disk.drum(0.121, 0.65 * side, 0.052, 0.081, 16, voidBlue)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      disk.sector(a, 0.136, 0.718 * side, 0.047, 0.055, 0.185, pearl, enamel, chine)
      disk.sector(a, 0.136, 0.81 * side, 0.039, 0.04, 0.056, dye, torch)
    }
    disk.finish()
  }
  const rack = spindle(root, 0.085)
  const count = stone ? 4 : 6
  for (let j = 0; j < count; j++) {
    const a = (tau * j) / count,
      sign = j % 2 ? 1 : -1
    rack.sector(a, 0.485, sign * 0.09, 0.195, 0.244, 0.813, voidBlue, enamel, chine, sign * 0.24)
    for (let z = -3; z <= 3; z++) {
      const r = 0.589 + sign * z * 0.034
      rack.sector(
        a,
        r,
        z * 0.129 + 0.09 * sign,
        0.132,
        0.324,
        0.105,
        z % 3 ? 0x7e7788 : brass,
        enamel,
        chine,
        0.24 * sign,
      )
      rack.sector(a, r + 0.067, z * 0.129 + 0.082 * sign, 0.019, 0.28, 0.065, tar, enamel, box, 0.24 * sign)
      for (let m = -3; m <= 3; m++) {
        const lit = ((j + z + 7) * 3 + m) % 6 === 0
        rack.sector(
          a,
          r + 0.081,
          z * 0.129 + 0.085 * sign,
          0.009,
          0.028,
          0.037,
          lit ? dye : slate,
          lit ? torch : enamel,
          box,
          0.24 * sign,
          m * 0.036,
        )
      }
    }
    for (const side of [-1, 1]) {
      rack.sector(a, 0.452, 0.57 * side + 0.08 * sign, 0.14, 0.087, 0.405, bronze, gild, chine, 0.44 * side)
      rack.sector(a, 0.499, 0.68 * side + 0.08 * sign, 0.121, 0.055, 0.238, brass, gild, chine, 0.44 * side)
    }
  }
  rack.finish()
  for (let i = 0; i < (stone ? 106 : 27); i++) {
    const n = reachMix(i, variant)
    const a = (tau * (n & 255)) / 256,
      r = 0.87 + ((n >>> 12) % 77) * 0.004
    const s = (stone ? 0.024 : 0.012) * (1 + ((n >>> 7) % 93) / 27)
    const z = ((n % 37) - 18) * 0.036
    body.sector(
      a,
      r,
      z,
      s * 1.37,
      s * 0.64,
      s * 1.78,
      i % 7 === 0 ? dye : stone ? 0x74818a : brass,
      i % 11 === 0 ? torch : quartz,
      stone ? jewel : box,
      n % 37,
    )
  }
  body.finish()
  root.rotation.x = 1.22
  root.rotation.y = 0.42
  column(root, dye, 0.31, 0.67)
}
function tower(root, e) {
  const a = assembly(root),
    dye = e.variant === 4 ? 0xffde8a : 0xce9aff
  a.add(0, 0, 0, 0.12, 0.123, 1.94, tar, 0, enamel, chine)
  a.add(0, 0, 0.91, 0.063, 0.063, 0.58, dye, 0, torch, jewel)
  for (let i = 0; i < 5; i++) {
    const v = (tau * i) / 5 + 0.18
    a.sector(v, 0.168, -0.29, 0.084, 0.118, 1.38, steelTone(i), enamel, chine, -0.11)
    for (let j = 0; j < 12; j++) {
      a.sector(
        v,
        0.133 + j * 0.012,
        0.28 - 0.1 * j,
        0.043,
        0.067,
        0.035,
        j % 3 ? brass : dye,
        j % 3 ? gild : torch,
      )
    }
    a.sector(v, 0.25, 0.653, 0.065, 0.092, 0.866, bronze, gild, chine, 0.29)
    a.sector(v, 0.367, 1.055, 0.047, 0.047, 0.047, dye, torch)
  }
  for (let i = 0; i < 3; i++) {
    const piece = spindle(root, 0.14 + 0.081 * i)
    const radius = 0.56 - 0.086 * i,
      depth = 0.03 + i * 0.155
    piece.drum(radius, depth, 0.025, 0.033, 36, voidBlue)
    piece.drum(radius - 0.021, depth, 0.014, 0.02, 36, dye, torch, 0.92)
    for (let j = 0; j < 9; j++) {
      const angle = i * 0.311 + (j * tau) / 9
      piece.sector(angle, radius, depth, 0.082, 0.121, 0.055, slate, enamel, chine)
    }
    piece.finish()
  }
  a.finish()
  root.rotation.x = -1.52
  column(root, dye, 0.264, 1.52)
}
function steelTone(i) {
  return [slate, pearl, voidBlue][i % 3]
}
function capsule(root, e) {
  const open = e.kind === 'remnant',
    dye = e.kind==='flotsam'?0x44e5cf:open ? 0x69f4ce : 0xffb739
  const g = assembly(root)
  g.add(0, 0, 0, 0.33, 0.33, 0.66, dye, 0.2, torch, jewel)
  g.drum(0.278, 0, 0.123, 0.68, 13, voidBlue)
  for (const side of [-1, 1]) {
    const ring = spindle(root, 0.123 * side)
    ring.drum(0.38, 0.29 * side, 0.1, 0.06, 24, brass)
    ring.drum(0.425, 0.289 * side, 0.025, 0.041, 28, dye, torch, 0.74)
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8
      const r = open ? 0.49 + 0.068 * (i % 3) : 0.421
      const h = open ? 0.53 : 0.38
      const tilt = open ? 0.94 * side : 0.073 * side
      ring.sector(a, r, h * side, 0.121, 0.227, 0.62, slate, enamel, chine, tilt)
      ring.sector(a, r + 0.072, h * side, 0.026, 0.178, 0.31, i % 2 ? brass : pearl, gild, box, tilt)
      ring.sector(a, r + 0.091, h * side, 0.017, 0.103, 0.12, dye, torch, box, tilt)
      for (let j = 0; j < 4; j++)
        ring.sector(a, r + 0.076, (h + j * 0.047 - 0.228) * side, 0.026, 0.12, 0.014, tar, enamel, box, tilt)
    }
    ring.finish()
  }
  g.finish()
  root.rotation.set(1.08, 0.8, -0.27)
  column(root, dye, 0.55, 0.69)
}
export function fieldworks(e) {
  const root = new T.Group(),
    g = new T.Group()
  g.add(root)
  root.userData.moving = []
  const lab = labModel(e)
  const fair = e.kind === 'beacon'
  if (fair) {
    reliquary(root, 1, false)
    root.rotation.set(1.27, 0.3, -0.1)
    root.userData.coil.uniforms.dye.value.set(e.variant === 7316 ? 0xffa441 : 0x51eada)
  } else if (e.kind === 'rail') rail(root, e.name.includes('深渊'), e.variant || 0)
  else if (e.kind === 'pylon') tower(root, e)
  else if (e.kind === 'coffer' || e.kind === 'remnant' || e.kind==='flotsam') capsule(root, e)
  else reliquary(root, e.variant || 1, e.kind === 'quarry')
  const coil = root.userData.coil
  if (lab) {
    root.rotation.set(-Math.PI / 2, 0, 0)
    root.scale.setScalar(.448)
    root.userData.coil.uniforms.dye.value.set(lab===9410?0xffad67:0x7bd9f2)
  }
  const target = coil.uniforms.dye.value.clone()
  let cast
  if (fair || e.kind === 'archive' || e.kind === 'rail') {
    const archive = e.kind === 'archive'
    const detail = lab || (fair
      ? 7604 + (e.variant - 7316)
      : archive
        ? e.name.includes('数据')
          ? 7602
          : 7603
        : e.name.includes('深渊')
          ? 7601
          : 7600)
    const standIn = new T.Group()
    for (const item of root.children.slice()) if (lab || item.material !== coil) standIn.add(item)
    root.add(standIn)
    cast = tideCasting(detail, root, standIn, target, lab ? labMetal : null)
  }
  const waiting = new T.Color(0xff855b),
    open = new T.Color(0x5df8ae)
  let still = false
  g.userData.read = (a, freeze) => {
    still = freeze
    const blocked = e.kind!=='flotsam' && e.kind !== 'pylon' && (a.livery || 0) & 1
    coil.uniforms.ignition.value = blocked ? 0.18 : 1
    coil.uniforms.dye.value.copy(blocked ? waiting : a.kind === 'archive' && a.livery === 2 ? open : target)
  }
  g.userData.animate = (time, k = 0) => {
    const t = still ? 0 : time
    coil.uniforms.clock.value = t
    cast?.frame(t, coil.uniforms.dye.value)
    for (const [part, rate] of root.userData.moving) part.rotation.z = t * rate
    if (!lab && e.kind !== 'rail') root.rotation.z = t * (fair ? 0.006 : 0.041)
  }
  g.userData.release = () => {
    cast?.dispose()
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      else if (o.isMesh) o.geometry.dispose()
    })
    coil.dispose()
  }
  return installScreen(g)
}
