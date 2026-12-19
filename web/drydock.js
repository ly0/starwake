// Interior of a Starwake service pier. All scenery is geometry and shares
// a perspective camera with the live ship, gantries and servicing craft.
import { capsuleClass } from './capspec.js'
import * as T from 'three'
import { createVessel } from './traffic.js'
import { tugCount, tugPose, clearRange, adjustLens } from './baymotion.js'
import { mooring, hex, kmAltitude, cradle } from './pier.js'
import { windowProbe } from './windowprobe.js'
import { pierWindow } from './pierwindow.js'
import { cargoLift } from './liftart.js'
import { liftCamera } from './liftmotion.js'
import { launchDeck } from './launchdeck.js'
import { mooringMotion, moorings } from './moorings.js'

const TAU = Math.PI * 2
const { damp, clamp } = T.MathUtils
const Vec = (x, y, z) => new T.Vector3(x, y, z)
const steel = 0x525d65,
  ash = 0x313d47,
  lead = 0x1b2430,
  night = 0x0c121a,
  ivory = 0xb4b6ad,
  brass = 0xa6733a,
  tangerine = 0xe38a2d,
  sodium = 0xffb65b,
  ice = 0xb4faff,
  mint = 0x50edfc
const lights = new T.MeshBasicMaterial({ toneMapped: false, fog: false })
const metal = new T.MeshStandardMaterial({ roughness: 0.64, metalness: 0.32 })
// Etched maintenance panels in station space. Smooth at a distance.
metal.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec3 panelPos,panelNor;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    panelPos=(instanceMatrix*vec4(position,1.)).xyz;
    panelNor=normalize(mat3(instanceMatrix)*normal);`,
    )
  shader.fragmentShader =
    'varying vec3 panelPos,panelNor;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    vec3 nrm=abs(panelNor);
    vec2 axis=nrm.x>max(nrm.y,nrm.z)?panelPos.zy:(nrm.y>nrm.z?panelPos.xz:panelPos.xy);
    vec2 st=axis*vec2(1.072,1.844);
    vec2 dp=max(fwidth(st),vec2(.0001));
    vec2 uv=fract(st);
    vec2 edge=min(uv,1.-uv)/dp;
    float seam=1.-smoothstep(.12,1.28,min(edge.x,edge.y));
    float tile=fract(52.921*fract(dot(floor(st),vec2(.0738,.073))));
    float wear=fract(73.52*fract(dot(floor(st*vec2(65,139)),vec2(.1711,.0395))));
    float detail=1.-smoothstep(.097,.77,max(dp.x,dp.y));
    diffuseColor.rgb*=1.+detail*((tile-.5)*.28-.62*seam+.109*(wear-.5));
    float g=fract(462.18*fract(dot(floor(st*vec2(4.1,10.)),vec2(.17,.023))));
    float scratch=smoothstep(.75,.9,fract(dot(floor(st*vec2(9.,147.)),vec2(.777,.375))));
    diffuseColor.rgb*=.84+detail*(.47*(g-.5)-.08*scratch);
    diffuseColor.rgb*=.745+.35*smoothstep(-4.,7.,panelPos.y);
    vec2 p=abs(uv-.5);
    float bolt=1.-smoothstep(.015,.037,length(p-vec2(.41,.36)));
    diffuseColor.rgb+=vec3(.092,.085,.07)*detail*bolt;`,
    )
}
// Bevel major edges. Flat corner triangles catch grazing key lights.
function bevel() {
  const coords = []
  function poly(points) {
    const [a, b, c] = points
    if (b.clone().sub(a).cross(c.clone().sub(a)).dot(a) < 0) points.reverse()
    for (let j = 1; j + 1 < points.length; j++)
      for (const v of [points[0], points[j], points[j + 1]]) coords.push(v.x, v.y, v.z)
  }
  const corner = (k, x, y, z) => {
    const b = [x * 0.443, y * 0.443, z * 0.443]
    b[k] = [x, y, z][k] * 0.5
    return Vec(...b)
  }
  for (let k = 0; k < 3; k++) {
    const p = (x, y, z, face = k) =>
      corner(face, ...(k === 0 ? [x, y, z] : k === 1 ? [z, x, y] : [y, z, x]))
    for (const s of [-1, 1]) {
      poly([p(s, 1, 1), p(s, -1, 1), p(s, -1, -1), p(s, 1, -1)])
      for (const h of [-1, 1])
        poly([p(s, h, 1), p(s, h, -1), p(s, h, -1, (k + 1) % 3), p(s, h, 1, (k + 1) % 3)])
    }
  }
  for (const i of [-1, 1])
    for (const j of [-1, 1]) for (const k of [-1, 1]) poly([0, 1, 2].map((x) => corner(x, i, j, k)))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.computeVertexNormals()
  return g
}
const thick = bevel(),
  thin = new T.BoxGeometry(),
  rod = new T.CylinderGeometry(1, 1, 1, 12)
function batch(parent,skin=metal) {
  const parts = [[], [], [], []],
    temp = new T.Object3D(),
    shade = new T.Color()
  function add(color, x, y, z, w, h, d, lit = false, rot) {
    temp.position.set(x, y, z)
    temp.scale.set(w, h, d)
    if (rot?.isQuaternion) temp.quaternion.copy(rot)
    else if (rot) temp.rotation.set(...rot)
    else temp.rotation.set(0, 0, 0)
    temp.updateMatrix()
    parts[lit ? 1 : Math.min(w, h, d) > 0.105 ? 2 : 0].push([temp.matrix.clone(), color])
  }
  function strut(color, from, to, width, depth = width, lit = false) {
    const a = Vec(...from),
      b = Vec(...to),
      delta = b.clone().sub(a)
    const center = a.lerp(b, 0.5)
    const q = new T.Quaternion().setFromUnitVectors(Vec(1, 0, 0), delta.clone().normalize())
    add(color, center.x, center.y, center.z, delta.length(), width, depth, lit, q)
  }
  function compile() {
    for (const [i, items] of parts.entries()) {
      if (!items.length) continue
      const mesh = new T.InstancedMesh(
        i === 2 ? thick : i === 3 ? rod : thin,
        i === 1 ? lights : skin,
        items.length,
      )
      if (i === 2) {
        mesh.castShadow = true
        mesh.receiveShadow = true
      }
      items.forEach(([matrix, color], n) => {
        mesh.setMatrixAt(n, matrix)
        mesh.setColorAt(n, shade.setHex(color))
      })
      const paint = []
      for (let n = 0; n < items.length; n++) {
        const paintKey = items[n][1]
        if (paintKey === tangerine || paintKey === sodium || paintKey === ice || paintKey === mint)
          paint.push([n, paintKey])
      }
      if (paint.length)
        mesh.userData.tint = (site) => {
          for (const [j, key] of paint) {
            const value = key === tangerine ? site.steel : key === sodium ? site.mark : site.strip
            mesh.setColorAt(j, shade.setHex(value))
          }
          mesh.instanceColor.needsUpdate = true
        }
      mesh.computeBoundingSphere()
      parent.add(mesh)
      items.length = 0
    }
  }
  function tube(color, from, to, radius) {
    const a = Vec(...from),
      b = Vec(...to),
      delta = b.clone().sub(a)
    temp.position.copy(a.lerp(b, 0.5))
    temp.scale.set(radius, delta.length(), radius)
    temp.quaternion.setFromUnitVectors(Vec(0, 1, 0), delta.normalize())
    temp.updateMatrix()
    parts[3].push([temp.matrix.clone(), color])
  }
  return { add, strut, compile, tube }
}

let halo
function glow(parent, x, y, z, color, w, h, opacity = 0.7) {
  if (!halo) {
    const tex = document.createElement('canvas')
    tex.width = tex.height = 128
    const c = tex.getContext('2d'),
      rad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [f, v] of [
      [0, 1],
      [0.045, 0.94],
      [0.14, 0.45],
      [0.35, 0.15],
      [0.68, 0.032],
      [1, 0],
    ])
      rad.addColorStop(f, `rgba(255,255,255,${v})`)
    c.fillStyle = rad
    c.fillRect(0, 0, 128, 128)
    halo = new T.CanvasTexture(tex)
  }
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: halo,
      color,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity,
      fog: false,
    }),
  )
  sprite.position.set(x, y, z)
  sprite.scale.set(w, h, 1)
  parent.add(sprite)
  return sprite
}

function stamp(parent, x, y, z, side, sign, panel) {
  const tex = document.createElement('canvas')
  tex.width = 1024
  tex.height = 512
  const c = tex.getContext('2d')
  const map = new T.CanvasTexture(tex)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const board = new T.Mesh(new T.PlaneGeometry(6, 3), new T.MeshBasicMaterial({ map }))
  board.position.set(x, y, z)
  board.rotation.y = sign
  parent.add(board)
  return (site) => {
    const color = hex(site.mark)
    c.fillStyle = '#111e27'
    c.fillRect(0, 0, 1024, 512)
    c.fillStyle = color
    c.fillRect(0, 0, 1024, 18)
    c.fillRect(0, 482, 1024, 13)
    c.fillStyle = '#f6f3de'
    c.font = '900 338px Helvetica Neue,Arial,sans-serif'
    c.fillText(side === 1 ? site.port : site.starboard, 28, 343)
    c.fillStyle = color
    c.font = 'bold 74px Menlo,monospace'
    c.fillText(site.key, 460, 151, 513)
    c.fillStyle = '#d4e9f4'
    c.font = '700 53px "PingFang SC",sans-serif'
    c.fillText(panel ? site.station : site.branch, 460, 233, 521)
    c.font = 'bold 42px Menlo, monospace'
    c.fillText('ALT  ' + kmAltitude(site).toUpperCase(), 460, 306)
    c.fillStyle = color
    c.font = '650 46px Menlo, monospace'
    c.fillText((site.sheltered?'C12 / DRIFT':'SW ' + String(site.id).padStart(4, '0')) + ' / ' + site.parent, 46, 432)
    for (let i = 0; i < 15; i++) c.fillRect(624 + i * 25, 394, 14, 31)
    for (let i = 0; i < 12; i++) {
      c.fillStyle = '#08101964'
      c.fillRect(i * 82, 0, 2, 512)
    }
    map.needsUpdate = true
  }
}

function lightshaft(parent, start, target, width, hue, amount) {
  const a = Vec(...start),
    b = Vec(...target),
    axis = b.clone().sub(a)
  const geometry = new T.CylinderGeometry(0.09, width, axis.length(), 18, 1, true)
  const beam = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { tint: { value: new T.Color(hue) }, gain: { value: amount } },
      vertexShader: `varying float fall; varying vec3 normalView,p;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        p=eye.xyz;normalView=normalize(normalMatrix*normal);fall=uv.y;
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `varying float fall;varying vec3 normalView,p;
      uniform float gain;uniform vec3 tint;
      void main(){
        float f=abs(dot(normalize(p),normalize(normalView)));
        gl_FragColor=vec4(tint,pow(f,1.8)*gain*pow(fall,1.55));
      }`,
    }),
  )
  beam.quaternion.setFromUnitVectors(Vec(0, -1, 0), axis.normalize())
  beam.position.copy(a).lerp(b, 0.5)
  parent.add(beam)
  return beam
}

// The apron is rebuilt when the flight crew changes station.
function enclosure(parent, blocks, rnd, boards) {
  const { add, strut } = blocks
  add(night, 0, -13, 2, 47, 1, 55)
  add(lead, 0, 16, 1, 46, 1, 54)
  add(lead, 0, 1, 24, 46, 32, 1)
  // Heavy knee braces define the volume. Smaller utility trenches, lamps,
  // suspended conduits and clerestories give a reference for the scale.
  for (const s of [-1, 1]) {
    add(night, 21 * s, 0, 2, 2, 34, 53)
    for (let i = -4; i <= 5; i++) {
      const z = i * 4.22
      const tint = i % 4 === 0 ? tangerine : i % 2 ? ash : lead
      add(ash, 18 * s, 0, z, 2, 29, 3.93)
      add(steel, 17.2 * s, 0.5, z, 1.6, 21, 0.63)
      strut(ash, [9 * s, -12, z], [17 * s, -4, z], 1.69, 3.33)
      strut(tint, [8 * s, 14, z], [17 * s, 6, z], 1.41, 2.4)
      strut(night, [8 * s, 13, z - 0.93], [17 * s, 5, z - 0.93], 0.62, 0.38)
      strut(ice, [9 * s, 11.46, z - 0.93], [14 * s, 6.97, z - 0.93], 0.081, 0.072, true)
      strut(steel, [8 * s, 11.9, z - 0.93], [16 * s, 4.57, z - 0.93], 0.37, 0.52)
      add(ash, 6 * s, 13.95, z, 13, 1.17, 1.22)
      add(lead, 7 * s, 13.42, z + 1.1, 14, 0.41, 3.08)
      add(steel, s * 2.96, 12.99, z, 2.75, 0.31, 1.02)
      add(i % 4 === 0 ? sodium : ice, s * 2.96, 12.78, z, 2.62, 0.12, 0.49, true)
      for (let l = 0; l < 7; l++) {
        const y = -9.72 + l * 2.99
        const out = (15.2 + rnd() * 1.21) * s
        add(l % 2 ? ash : lead, out, y, z, 1.59, 2.71, 3.82)
        add(night, out - 0.83 * s, y + 0.12, z, 0.24, 1.72, 3.67)
        for (let deck = 0; deck < 4; deck++) {
          for (let seg = 0; seg < 12; seg++) {
            if (rnd() < 0.45) continue
            add(
              deck % 3 ? 0xb1d6e3 : 0xfba961,
              out - 0.956 * s,
              y - 0.38 + deck * 0.36,
              z - 1.59 + seg * 0.29,
              0.035,
              0.058,
              0.12 + rnd() * 0.093,
              true,
            )
          }
        }
        add(steel, out - 0.94 * s, y - 0.91, z, 0.83, 0.162, 3.92)
        for (let m = 0; m < 4; m++) {
          const z0 = z + 1.97 - m * 0.17
          add(m % 3 ? steel : brass, out - 1.26 * s, y, z0, 0.095, 2.97, 0.088)
          add(lead, out - 1.26 * s, y - 0.17, z0, 0.117, 0.24, 0.121)
        }
        if (l % 3 === 0) add(sodium, out - 1.37 * s, y - 0.88, z, 0.065, 0.036, 2.98, true)
      }
      for (let l = 0; l < 11; l++) {
        const y = rnd() * 17 - 9,
          x = s * (13.6 + rnd()),
          f = z + rnd() * 3.4 - 1.7
        add(l % 3 === 0 ? steel : ash, x, y, f, 0.86 + rnd(), 0.3 + rnd(), 1.76 * rnd() + 0.1)
      }
      // Outline the suspended side tracks.
      add(night, s * 10.9, -2.31, z, 3, 0.55, 4.21)
      add(steel, s * 9.48, -2.13, z, 0.39, 0.36, 4.19)
      add(brass, s * 9.21, -2.23, z, 0.11, 0.24, 3.71)
      add(sodium, s * 9.142, -2.17, z, 0.052, 0.062, 2.27, true)
      for (let m = 0; m < 6; m++) {
        add(ash, s * 9.27, -1.91, z + 2 - m * 0.72, 0.059, 0.42, 0.056)
        strut(
          steel,
          [s * 9.46, -2.56, z + 1.8 - m * 0.72],
          [s * 13.6, -7.29, z + 1.8 - m * 0.72],
          0.23,
          0.24,
        )
      }
      add(steel, s * 9.26, -1.72, z, 0.062, 0.039, 4.22)
      for (let m = 0; m < 7; m++)
        add(m % 3 ? lead : brass, s * (5.1 + m * 0.25), 12.93, z, 0.151, 0.175, 4.26)
    }
    for (let j = -2; j <= 2; j++) {
      const z = j * 7.25 + 1.38
      const tint = j % 2 === 0 ? brass : steel
      strut(lead, [s * 12.44, 10.84, z], [s * 10.15, 5.17, z], 1.27, 1.92)
      add(ash, s * 8.3, 6.53, z, 6.93, 0.58, 0.94)
      add(tint, s * 8.1, 6.22, z, 6.35, 0.18, 1.04)
      for (let k = 0; k < 8; k++) {
        add(night, s * (5.23 + k * 0.81), 6.48, z, 0.23, 0.88, 1.15)
        add(ice, s * (5.34 + k * 0.81), 6.082, z, 0.274, 0.072, 0.58, true)
      }
      if (j <= 0 && !(s === 1 && j === -1)) {
        for (let n = 0; n < 4; n++) {
          const endZ = z + (n % 2 ? 0.23 : -0.23)
          const x = s * (10.18 + (n < 2 ? 0.58 : 0))
          add(night, x, 4.53, endZ, 0.022, 3.54, 0.021)
        }
        add(tint, s * 10.47, 2.82, z, 1.39, 0.62, 0.93)
        add(lead, s * 10.49, 2.55, z, 0.86, 0.53, 0.7)
        add(sodium, s * 10.47, 2.79, z + 0.48, 1.18, 0.08, 0.02, true)
        strut(ash, [s * 10.47, 2.17, z], [s * 9.48, 1.65, z], 0.19, 0.32)
      }
      if (j < 2) {
        glow(parent, s * 5.17, 6.01, z, 0x9cceff, 3.6, 1.38, 0.87)
        lightshaft(parent, [s * 5.17, 5.94, z], [s * 1.64, -4.81, z + 0.58], 2.15, 0x98d9ff, 0.088)
      }
    }
  }
  // Fill the spaces around the circular launch iris.
  for (let j = 0; j < 32; j++) {
    const a = ((j + 0.5) * TAU) / 32
    add(j % 3 ? lead : ash, 16 * Math.cos(a), 1 + 16 * Math.sin(a), -16.9, 11, 3.72, 4.05, false, [
      0,
      0,
      a,
    ])
  }
  for (let j = 0; j < 12; j++) {
    const x = -19.25 + j * 3.5
    add(ash, x, 0, 22.72, 3.45, 26, 1.24)
    for (let n = 0; n < 17; n++) {
      const y = -10.3 + n * 1.35
      add(n % 3 === 0 ? steel : night, x, y, 21.54, 2.89, 0.77, 1.4)
      for (let i = 0; i < 6; i++)
        if (rnd() > 0.31)
          add(n % 2 ? sodium : ice, x + i * 0.41 - 1.05, y + 0.12, 20.79, 0.29, 0.08, 0.11, true)
    }
  }
  for (const side of [-1, 1]) {
    boards.push(stamp(parent, 12.831 * side, 2.64, 5.4, side, (-Math.PI / 2) * side, true))
    boards.push(stamp(parent, 10.31 * side, 3.58, -13.87, side, 0, false))
    add(ash, 12.997 * side, 2.64, 5.4, 0.29, 3.4, 6.43)
    add(lead, 10.31 * side, 3.58, -14.04, 6.3, 3.24, 0.29)
  }
}

function platform(parent, blocks, rnd, struts) {
  const { add, strut, tube } = blocks
  // A deep service well; illuminated rings descend into the maintenance deck.
  for (let i = 0; i < 8; i++) {
    const r0 = 6.03 + i * 0.54,
      alt = -3.67 - (i === 0 ? 0.66 : 0) + (i % 2 ? 0.11 : 0)
    for (let j = 0; j < 96; j++) {
      const a = ((j + 0.5) * TAU) / 96
      const radial = (color, r, y, w, h, d, lit = false) =>
        add(color, r * Math.cos(a), y, r * Math.sin(a), w, h, d, lit, [0, -a, 0])
      radial(i === 2 ? brass : i % 2 ? ash : steel, r0, alt, 0.532, 0.61, r0 * 0.063)
      radial(j % 7 ? lead : steel, r0, alt + 0.35, 0.48, 0.102, r0 * 0.056)
      if (i === 0 || i === 3 || i === 7)
        radial(i === 0 ? ice : sodium, r0, alt + 0.42, 0.059, 0.062, r0 * 0.047, true)
      if (i === 4 && j % 2 === 0) {
        radial(steel, r0, alt + 0.58, 0.75, 0.31, 0.062)
        radial(steel, r0, alt + 0.73, 0.76, 0.068, 0.85)
      }
      if (i === 0 || i === 1) {
        radial(night, r0 - 0.19, -4.045, 0.113, 1.08, 0.052)
        radial(steel, r0 - 0.19, -3.51, 0.113, 0.061, 0.421)
        radial(i ? sodium : mint, r0 - 0.16, -3.511, 0.062, 0.087, 0.067, true)
      }
      if (i === 1) {
        radial(lead, r0 - 1.34, -7.94, 2.28, 7.33, 0.42)
        radial(sodium, r0 - 0.74, -7.69, 0.122, 4.6, 0.21, true)
      }
      if (i === 0) {
        for (let tier = 0; tier < 4; tier++) {
          radial(tier % 2 ? steel : night, r0 - 2.51, -4.55 - tier * 1.42, 1.28, 1.35, 0.242)
          if (rnd() < 0.64)
            radial(
              tier % 2 ? sodium : ice,
              r0 - 3.171,
              -4.26 - tier * 1.42,
              0.11,
              0.11,
              0.146,
              true,
            )
        }
      }
    }
  }
  for (let j = 0; j < 16; j++) {
    const a = (j * TAU) / 16,
      r = 5.32
    const p = (x, y, z) => [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)]
    const pad = (color, x, y, z, w, h, d, lit = false) =>
      add(color, ...p(x, y, z), w, h, d, lit, [0, -a, 0])
    pad(ash, r, -3.68, 0, 2.83, 0.91, 1)
    pad(steel, r, -3.19, 0, 2.54, 0.094, 0.84)
    for (let side of [-1, 1]) {
      pad(tangerine, r, -3.132, 0.402 * side, 2.18, 0.047, 0.054)
      strut(ash, p(7.57, -3.37, 0.33 * side), p(5.55, -5.92, 0.31 * side), 0.18, 0.16)
    }
    for (let i = 0; i < 11; i++) {
      pad(i % 7 ? lead : brass, r - 0.81 + i * 0.216, -3.118, 0, 0.083, 0.036, 0.59)
    }
    if (j % 2 === 0) continue
    for (let j = 0; j < 13; j++) {
      const s = -0.416 + j * 0.068
      pad(j % 2 ? ash : steel, r + 0.38, -2.91, s, 1.26, 0.27, 0.036)
      pad(j % 2 ? night : brass, r + 0.478, -2.29, s, 1.056, 0.05, 0.057)
    }
    for (const sign of [-1, 1]) {
      tube(lead, p(r - 0.697, -1.32, 0.54 * sign), p(r - 0.697, -1.32, 0.417 * sign), 0.153)
      tube(brass, p(r - 0.697, -1.32, 0.562 * sign), p(r - 0.697, -1.32, 0.538 * sign), 0.13)
      tube(steel, p(r - 0.697, -1.32, 0.578 * sign), p(r - 0.697, -1.32, 0.555 * sign), 0.061)
      tube(lead, p(r + 0.19, -2.32, 0.491 * sign), p(r + 0.19, -2.32, 0.563 * sign), 0.181)
      tube(steel, p(r + 0.19, -2.32, 0.563 * sign), p(r + 0.19, -2.32, 0.593 * sign), 0.128)
      for (let n = 0; n < 4; n++) {
        const x = r + 0.69 + 0.059 * n
        tube(n === 1 ? steel : lead, p(x, -3.33, 0.501 * sign), p(x, -1.9, 0.501 * sign), 0.023)
        tube(
          n === 1 ? steel : lead,
          p(x, -1.9, 0.501 * sign),
          p(x - 0.41, -1.81, 0.231 * sign),
          0.023,
        )
      }
      for (let n = 0; n < 7; n++) {
        pad(n % 2 ? brass : ivory, r - 0.963 + 0.091 * n, -1.116, 0.36 * sign, 0.043, 0.037, 0.14)
        pad(n % 2 ? steel : night, r + 0.004 + n * 0.112, -2.813, 0.503 * sign, 0.056, 0.22, 0.039)
      }
      tube(steel, p(r - 0.419, -2.11, 0.24 * sign), p(r - 1.36, -1.63, 0.24 * sign), 0.064)
      tube(lead, p(r - 0.419, -2.11, 0.24 * sign), p(r - 0.927, -1.837, 0.24 * sign), 0.095)
      strut(lead, p(r + 0.35, -2.04, 0.39 * sign), p(r - 0.45, -1.24, 0.39 * sign), 0.06)
      strut(brass, p(r + 0.34, -2.02, 0.39 * sign), p(r - 0.16, -1.37, 0.39 * sign), 0.036)
      for (let m = 0; m < 8; m++)
        pad(steel, r + 0.061 + 0.086 * m, -1.98, 0.39 * sign, 0.043, 0.22, 0.19)
    }
    pad(ash, r + 0.39, -2.7, 0, 1.09, 1.26, 0.94)
    pad(brass, r + 0.41, -2.46, 0, 1.122, 0.38, 0.96)
    pad(lead, r + 0.387, -2, 0, 0.88, 0.33, 0.84)
    for (const b of [-1, 1]) {
      strut(tangerine, p(r + 0.21, -2.45, b * 0.29), p(r - 0.71, -1.3, b * 0.29), 0.19, 0.12)
      strut(steel, p(r - 0.41, -2.71, b * 0.32), p(r - 0.62, -1.32, b * 0.32), 0.081, 0.075)
    }
    pad(night, r - 0.695, -1.32, 0, 0.63, 0.41, 0.89)
    pad(sodium, r - 0.87, -1.104, 0, 0.057, 0.031, 0.41, true)
    pad(steel, r - 0.617, -1.108, 0, 0.28, 0.047, 0.49)
    for (let n = 0; n < 8; n++)
      pad(n % 2 ? lead : steel, r - 0.75 + n * 0.034, -1.069, 0, 0.015, 0.032, 0.39)
    for (let n = 0; n < 6; n++) {
      pad(brass, r - 0.685, -1.289, -0.31 + n * 0.119, 0.649, 0.023, 0.036)
      pad(ash, r - 1.12 - n * 0.06, -1.51, 0, 0.032, 0.044, 0.54)
    }
    pad(steel, r - 1.19, -1.64, 0, 0.81, 0.22, 0.57)
    pad(ice, r - 1.46, -1.512, 0, 0.178, 0.057, 0.36, true)
    struts.push(lightshaft(parent, p(r - 1.51, -1.48, 0), p(r - 3.12, 0.18, 0), 0.63, 0x77c9ff, 0.18))
  }
  glow(parent, 0, -8, 0, 0x388bec, 11, 5, 0.7)
  glow(parent, 0, -7, 0, 0x80e4ff, 12, 0.17, 0.65)
}

export function drydock(lens, load, stellarChart, relief, canvas) {
  const scene = new T.Scene()
  const cam = new T.PerspectiveCamera(36, 1, 0.08, 154)
  const blocks = batch(scene)
  let seed = 59643
  const rnd = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  scene.fog = new T.FogExp2(0x142331, 0.0228)
  scene.background = new T.Color(0x162631)
  const boards = []
  const view = pierWindow(scene, load, stellarChart)
  const probe = windowProbe(scene, cam, view)
  const apron = launchDeck(scene, { batch, glow, lightshaft })
  enclosure(scene, blocks, rnd, boards)
  const struts = [], lamps = []
  platform(scene, blocks, rnd, struts)
  blocks.compile()
  const light = (color, intensity, x, y, z) => {
    const l = new T.DirectionalLight(color, intensity)
    l.position.set(x, y, z)
    scene.add(l)
    return l
  }
  scene.add(new T.HemisphereLight(0xc4d9ff, 0x614736, 0.54))
  const overhead = light(0xffe4b4, 3.56, 3.9, 7.3, -2)
  const fill = light(0x77bbff, 1.12, -4, 2, 2)
  const rim = light(0x7df0ff, 1.72, -1, -3, -4)
  for (const s of [-1, 1]) {
    const point = new T.PointLight(0xff9237, 17, 7, 2)
    point.position.set(5.4 * s, -1.95, 3.34)
    scene.add(point)
    lamps.push(point)
  }
  const illuminate = moorings(scene, new T.Color(0x85eaff), glow, lamps, struts)
  const motion = {}
  let run
  function stage(value) {
    if (!canvas || (canvas.dataset.mooring || '') === value) return
    if (value) canvas.dataset.mooring = value
    else delete canvas.dataset.mooring
  }
  function finish() {
    run = null
    stage('')
    illuminate(null)
  }
  const tugs = []
  const pose = {}
  for (let j = 0; j < tugCount; j++) {
    const craft = createVessel(j % 3 ? 'guard' : 'trader')
    // A service launch is five to thirteen metres long. It must not
    // become the size of a frigate when boarding a heavy hull.
    craft.userData.metres = 5.6 + 7.03 * rnd()
    glow(craft, -0.49, 0.016, 0, j % 3 ? ice : sodium, 0.56, 0.25, 0.75)
    scene.add(craft)
    tugs.push(craft)
  }
  const cranes = []
  for (let j = 0; j < 4; j++) {
    const boom = new T.Group(),
      b = batch(boom)
    for (const side of [-1, 1]) {
      b.add(lead, 0.63, 0, side * 0.075, 1.47, 0.22, 0.116)
      b.add(tangerine, 0.65, 0.019, 0.151 * side, 1.08, 0.133, 0.047)
      b.add(steel, 0.77, 0.111, side * 0.053, 1.32, 0.045, 0.03)
      b.strut(steel, [1.31, 0, 0.111 * side], [1.86, -0.54, 0.111 * side], 0.128, 0.094)
      b.strut(brass, [1.17, -0.09, 0.095 * side], [1.78, -0.57, 0.095 * side], 0.046)
    }
    b.add(ash, 1.81, -0.54, 0, 0.31, 0.29, 0.38)
    b.add(ice, 1.988, -0.49, 0, 0.09, 0.072, 0.26, true)
    b.compile()
    glow(boom, 2.04, -0.49, 0, 0x86edff, 1.48, 0.89, 0.76)
    boom.position.set(j % 2 ? 6.25 : -6.25, -1.67, j > 1 ? 1.83 : -1.83)
    scene.add(boom)
    cranes.push(boom)
  }
  const motes = new Float32Array(960 * 3)
  for (let i = 0; i < motes.length; i++) motes[i] = (rnd() - 0.5) * 24
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(motes, 3))
  const dust = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xa8e0ff,
      size: 0.018,
      transparent: true,
      opacity: 0.38,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  scene.add(dust)
  const coats = []
  scene.traverse((o) => {
    if (o.userData.tint) coats.push(o.userData.tint)
  })
  let site
  function arrive(s) {
    const next = mooring(s, site)
    if (!next) return null
    if (next === site) return false
    site = next
    for (const board of boards) board(site)
    for (const recolor of coats) recolor(site)
    apron.arrive(site)
    fill.color.setHex(site.ambient)
    rim.color.setHex(site.strip)
    scene.fog.color.setHex(site.fog)
    scene.background.copy(scene.fog.color)
    return true
  }
  const focus = Vec(0, 0.29, 0)
  const galleryLens={}
  let gallery
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)')
  let shot = 'ship',
    sequence = 0,
    work = 0,
    glass = 0,
    hide = 0
  let ship,
    slip,
    yaw = 0,
    yawGoal = 0,
    pitch = 0.215,
    tilt = 0.215,
    range = 1,
    zoom = 1
  function reset() {
    finish()
    if (shot === 'porthole'||shot === 'lift') {
      yawGoal = 0
      tilt = 0
      zoom = 1
      return
    }
    if (shot === 'works') {
      yawGoal = -0.39
      tilt = 0.183
      zoom = 1
      return
    }
    yawGoal = [-0.32, -0.308, -0.25, -0.36, -0.277, -0.224, -0.267][site?.role || 0]
    tilt = site?.role === 2 ? 0.274 : 0.24
    zoom = 1.035
  }
  function drag(dx, dy) {
    if (run) run.steer = false
    yawGoal -= dx * 0.005
    if(shot==='lift') {
      yawGoal=clamp(yawGoal,-.53,.53)
      tilt=clamp(tilt+dy*.004,-.27,.32)
      return
    }
    if (shot !== 'ship')
      yawGoal = clamp(yawGoal, shot === 'works' ? -0.99 : -0.39, shot === 'works' ? 0.2 : 0.39)
    tilt = clamp(
      tilt + dy * 0.005,
      shot === 'porthole' ? -0.42 : -0.104,
      shot === 'ship' ? 1.18 : 0.42,
    )
  }
  function wheel(n) {
    if (run) run.steer = false
    zoom = clamp(zoom * Math.exp(n * 0.0011), shot === 'ship' ? 0.43 : 0.67, 1.35)
  }
  function exit() {
    finish()
    gallery?.dispose()
    gallery=null
    if (ship) {
      view.leave()
      scene.remove(ship)
      ship = null
    }
  }
  function draw(s, t, dt, width, height, model, id) {
    const changed = arrive(s)
    if (changed === null) return
    const back = ship !== model || changed
    const lift = s.pierView==='lift' && s.lift?.frame(t)
    const angle = lift ? 'lift' : s.pierView==='lift' ? 'ship' : s.pierView || 'ship'
    if (shot !== angle || sequence !== (s.pierSeq || 0)) {
      shot = angle
      sequence = s.pierSeq || 0
      reset()
      if (lift) {
        yaw=pitch=0
        range=1
      } else yaw = yawGoal + Math.atan2(Math.sin(yaw - yawGoal), Math.cos(yaw - yawGoal))
    }
    if (back) {
      glass = Number(shot === 'porthole')
      work = Number(shot === 'works')
      exit()
      view.align(site)
      probe.site = site
      ship = model
      slip = cradle(id, s.catalog)
      for (const tug of tugs) {
        tug.visible = id !== capsuleClass
        tug.scale.setScalar(tug.userData.metres / slip.metres)
      }
      scene.add(ship)
      reset()
      yaw = yawGoal
      pitch = tilt
      range = zoom
    }
    if(back && lift) {
      yaw=pitch=0
      range=1
    }
    const still = prefersStill.matches
    const cue = s.entryShot
    if (cue) {
      s.entryShot = null
      if (!still && !document.hidden && cue.id === id && shot === 'ship' &&
          (s.portFilm || cue.replay) && performance.now() - cue.since < 1800) {
        reset()
        run = { id, start:t, steer:true, replay:cue.replay }
      }
    }
    if (run && (run.id !== id || shot !== 'ship' || still || document.hidden ||
        (!s.portFilm && !run.replay) || s.self.shuttle)) finish()
    if (run) {
      mooringMotion(slip, t - run.start, motion)
      if (motion.u >= 1) finish()
      else stage(motion.stage)
    }
    const docking = run ? motion : null
    illuminate(docking, s.saver)
    const arrival = docking?.power || 0
    ship.scale.setScalar(slip.scale)
    ship.position.set(
      0.18 - (docking?.remaining || 0),
      0.31 + (lift || still ? 0 : 0.061 * Math.sin(t * 0.89) + (docking?.lift || 0)),
      -0.1,
    )
    ship.rotation.set(0.033 + (lift || still ? 0 : 0.014 * Math.cos(t * 0.561)), 0.087, 0.021, 'YXZ')
    ship.userData.setFit(id === capsuleClass ? 0 : s.self?.fit || 0, s.me?.livery || 0)
    ship.userData.animate(t, arrival * 0.4)
    ship.traverse((obj) => {
      if (obj.material?.uniforms?.pulse) obj.material.uniforms.pulse.value *= 0.105 + arrival * 0.64
    })
    dust.position.y = Math.sin(t * 0.18)
    dust.rotation.y = 0.014 * t
    for (const [i, craft] of tugs.entries()) {
      tugPose(i, t, pose)
      craft.position.set(pose.x, pose.y, pose.z)
      craft.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
    }
    for (const [i, b] of cranes.entries())
      b.rotation.set(
        0,
        (i % 2 ? Math.PI : 0) + 0.29 * Math.sin(t * 0.32 + i),
        0.36 + 0.275 * Math.cos(t * 0.54 + i) - .37 * (docking?.arm || 0),
        'YXZ',
      )
    const portrait = width / height < 1.16
    if (run?.steer) {
      const blend = motion.lens
      yaw = yawGoal - (portrait ? .42 : .548) * blend
      pitch = tilt - .196 * blend
      range = zoom * (1 - .134 * blend)
    } else {
      yaw = damp(yaw, yawGoal, 8, dt)
      pitch = damp(pitch, tilt, 7, dt)
      range = damp(range, zoom, 8, dt)
    }
    const speed = prefersStill.matches ? 900 : 4.42
    glass = damp(glass, Number(shot === 'porthole'), speed, dt)
    work = damp(work, Number(shot === 'works'), speed, dt)
    hide = damp(hide, Number(document.body.classList.contains('cinema')), 6, dt)
    if(lift && lift.run.site.id===id) {
      const {run,pose,wide,gap}=lift
      const port=run.site
      if(!gallery) gallery=cargoLift(scene,port,{batch,glow})
      gallery.update(pose,s.catalog.goods)
      const margin=width/innerWidth*gap*(1-hide)
      const aspect=(width-margin)/height
      const l=liftCamera(port,pose,aspect,wide,yaw,pitch,range,galleryLens)
      const k=1/port.metres
      cam.near=.31*k
      cam.position.set(port.x+k*l.x,port.y+k*l.y,port.z+k*l.z)
      cam.lookAt(port.x,port.y+k*l.aimY,port.z+k*l.aimZ)
      cam.fov=l.fov
      cam.setViewOffset(width,height,margin*.5-width*.018*(1-hide),height*.045*(1-hide),width,height)
      cam.updateProjectionMatrix()
      view.update(t)
      apron.update(t,s)
      lens.draw(scene,cam)
      return
    }
    if(gallery) {
      gallery.dispose()
      gallery=null
    }
    cam.near=.08
    const hull = Math.max(0, 1 - work - glass)
    const tablet = width > 600 && width < 900 && width / height >= 1.16
    const scaled = portrait ? Math.max(13.93, (13.68 * height) / width) : tablet ? 17.97 : 15.11
    const a = yaw + (still ? 0 : 0.026 * Math.sin(t * 0.11) * (1 - 0.94 * glass))
    const sin = Math.sin(a) * Math.cos(pitch),
      cos = Math.cos(a) * Math.cos(pitch)
    const requested = scaled * range
    const travel = clearRange(sin, Math.sin(pitch), cos, requested)
    const workRange =
      range * (portrait ? Math.max(14.6, (8.43 * height) / width) : tablet ? 15 : 12.7)
    const workStandOff = Math.min(workRange, 17.35)
    const dist = travel * hull + workStandOff * work
    const arc = 4 * glass * (1 - glass)
    cam.position.set(
      8.67 * work + dist * sin,
      0.41 * hull + 1.34 * glass + 1.38 * work + dist * Math.sin(pitch) + 3.94 * arc,
      -8.75 * work - 10 * glass + dist * cos,
    )
    focus.set(
      8.67 * work - 19 * glass * sin,
      0.29 * hull + 1.29 * work + (1.34 - 19 * Math.sin(pitch)) * glass,
      -8.75 * work + glass * (-10 - 19 * cos),
    )
    cam.lookAt(focus)
    cam.fov =
      adjustLens(portrait ? 49 : 36, requested / travel) * hull +
      adjustLens(portrait ? 53 : 40, workRange / workStandOff) * work +
      range * glass * (portrait ? 51 : 35)
    cam.setViewOffset(
      width,
      height,
      width * (portrait ? 0 : tablet ? 0.18 : 0.092) * (1 - hide),
      height * (portrait ? -0.008 : 0.036) * (1 - hide) * (1 - work),
      width,
      height,
    )
    cam.updateProjectionMatrix()
    view.update(t)
    apron.update(t, s)
    try {
      if (!s.saver && shot === 'ship') relief?.coat(scene, cam, overhead, ship)
      lens.draw(scene, cam)
    } finally {
      relief?.release()
    }
    if (shot === 'porthole' && glass > 0.994) return probe
  }
  return { draw, exit, drag, wheel, reset }
}
