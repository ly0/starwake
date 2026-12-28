import { markPort } from './portname.js'
import { cableTrays } from './inductors.js'
import { cutPlates } from './reliefs.js'
import { foundry, press } from './rolledplate.js'
import { structureMaterial, directionalPass } from './sundial.js'
import { archAngles } from './proportions.js'
import { stationFamilies } from './stationgauge.js'
import { fitTerminal, landmarkPort } from './dockmouth.js'
// Orbital structures are modelled in metres. Each root is normalised to a radius
// of about one, including the docking spines, and faces the positive Z axis.
import * as T from 'three'
import { district } from './ports.js'
import { harbour } from './harbours.js'
import { vanes, gantries } from './relayworks.js'

const tau = Math.PI * 2
const iron = 0x48505b,
  bone = 0xede6d3,
  pearl = 0xafb5b6,
  gray = 0x8b8c85
const trench = 0x101820,
  brass = 0xc78b44
const steel = 0x9d9d97
const warm = 0xffbd73,
  cool = 0x64e9ff,
  red = 0xff4528,
  white = 0xfff4d2
const lerp = (a, b, t) => a + (b - a) * t
const polar = (angle, radius, y) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius]
function seed(s) {
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Atlas halves share the same hull finish. One half has illuminated cabin decks.
// The luminous image is filtered independently, so lit floors survive minification.
let atlas
function finishes() {
  if (atlas) return atlas
  if (typeof document === 'undefined') return {}
  const rand = seed(56819)
  function surface(color) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1024
    const g = canvas.getContext('2d')
    g.fillStyle = color
    g.fillRect(0, 0, 1024, 1024)
    return g
  }
  const hull = surface('#eeeef0'),
    lamps = surface('#000')
  for (let y = 0; y < 1024;) {
    const h = 14 + Math.floor(rand() * 64)
    for (let x = -36 * rand(); x < 1024;) {
      const w = 22 + Math.floor(rand() * 132)
      hull.fillStyle = 'rgba(19,26,34,' + (0.03 + rand() ** 2 * 0.4) + ')'
      hull.fillRect(x, y, w, h)
      hull.strokeStyle = '#1c2836b7'
      hull.lineWidth = 1.2
      hull.strokeRect(x, y, w, h)
      hull.fillStyle = '#ffffffa0'
      hull.fillRect(x + 1, y + 1, w - 1, 1)
      if (rand() > 0.62) {
        hull.strokeRect(x + 5, y + 4, 12, 7)
        hull.fillStyle = '#212732a0'
        for (let i = 0; i < 5; i++) hull.fillRect(x + w - 5 - i * 3, y + h / 2, 2, h * 0.32)
      }
      x += w
    }
    y += h
  }
  for (let i = 0; i < 4400; i++) {
    hull.fillStyle = 'rgba(19,23,30,' + rand() * 0.3 + ')'
    hull.fillRect(rand() * 1024, rand() * 1024, 1 + rand() ** 2 * 52, rand() * 3)
  }
  const lights = ['#ffdd99', '#ffb95b', '#ffa449', '#fff3be', '#aeeaff']
  for (let y = 518; y < 1020; y += 11) {
    const step = 6 + Math.floor(rand() * 7)
    hull.fillStyle = '#15191f8a'
    hull.fillRect(0, y - 1, 1024, 5)
    for (let x = 2; x < 1024; x += step) {
      if (rand() < 0.59) continue
      lamps.fillStyle = lights[Math.floor(rand() * lights.length)]
      lamps.globalAlpha = 0.46 + rand() * 0.54
      lamps.fillRect(x, y, step * 0.62, rand() > 0.7 ? 3 : 2)
    }
  }
  function texture(ctx) {
    const t = new T.CanvasTexture(ctx.canvas)
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    t.wrapS = T.RepeatWrapping
    return t
  }
  atlas = { map: texture(hull), emissiveMap: texture(lamps) }
  return atlas
}

function hullMaterial(loading, cast) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.23,
    roughness: 0.49,
    emissive: 0xffffff,
    emissiveIntensity: 1.45,
    ...(cast ? {} : finishes()),
  })
  const light = structureMaterial(material)
  // Distant sections are seen through a little more of the dust illuminated
  // by the local sun. Use normalised depth so this also works during a zoom.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.floorGrid = { value: loading }
    const surface = 'varying vec3 yardPoint,yardNormal; '

    shader.vertexShader =
      surface +
      'varying vec3 offsetView;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        yardPoint=position; yardNormal=normal;
        offsetView = mat3(modelViewMatrix)*position*.001/length(modelViewMatrix[0].xyz);`,
      )
    shader.fragmentShader =
      surface +
      'uniform vec4 floorGrid[12]; varying vec3 offsetView;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 viewAxis=normalize(vViewPosition);
       float rim=pow(1.-clamp(dot(normal,viewAxis),0.,1.),2.65);
       float sun=max(0.,dot(normalize(yardNormal),sourceLocal));
       float lit=sun*(1.-yardShadow)*beam*localFraction;
       float dust=smoothstep(-.58,1.6,dot(offsetView,-viewAxis));
       outgoingLight=mix(outgoingLight,vec3(.15,.19,.26),dust*.145);
       outgoingLight+=starTint*rim*lit*1.63;
       outgoingLight+=vec3(.19,.35,.56)*rim*.14;
       // Fixed work lights in the yard's local metre coordinates. They
       // illuminate the neighbouring ironwork, including when backlit.
       vec3 deckRadiance=vec3(0.);
       for(int i=0;i<6;i++){
         vec4 source=floorGrid[2*i];
         if(source.w==0.)break;
         vec3 ray=source.xyz-yardPoint;
         float d2=max(dot(ray,ray),1.);
         float facing=max(.0,dot(ray,yardNormal)*inversesqrt(d2));
         float u=d2*source.w;
         float falloff=max(0.,1.-u);
         deckRadiance+=floorGrid[2*i+1].rgb*falloff*falloff*(.16+.84*facing)/(1.+u*8.);
       }
       outgoingLight+=deckRadiance*(.19+.89*diffuseColor.rgb);
       // Photometric instrument only. The two reference readings set
       // the scale. The sharp contour is the ray through the solar centre.
       if(levels.y>levels.x){
         float level=clamp((localFraction-levels.x)/(levels.y-levels.x),0.,1.);
         vec3 gauge=mix(vec3(.044,.36,.79),vec3(1.,.459,.07),level);
         float edge=abs(diskPhase)/max(.000001,fwidth(diskPhase));
         float line=1.-smoothstep(.47,1.37,edge);
         float boundary=1.-smoothstep(1.,8.,edge);
         outgoingLight=outgoingLight*mix(vec3(1.),gauge,.46)
           +gauge*(.084+.142*rim+.151*level+.124*boundary)
           +vec3(1.4,1.19,.73)*line;
       }
       #include <opaque_fragment>`,
      )
    directionalPass(shader, light)
    press(shader, material)
  }
  return material
}

// Each solid face has four vertices so corners retain hard normals. All panels,
// buildings, rings and braces end up in one indexed mesh. A second batch is
// reserved for the telltale lights and guide rails.
function geometry(lit, rand) {
  const pos = [],
    col = [],
    tex = [],
    indices = []
  const blocks = []
  const formed = []
  const boards=[]
  function board(a,b,c,d,from=0,to=1,panel=0){
    boards.push([pos.length/3,from,to,panel])
    face(a,b,c,d,0xffffff)
  }
  // Rolled skin uses explicit corner normals. It never shares a vertex
  // with the hard edges of window reveals, recesses or service rails.
  function skin(a,b,c,d,color,normals,coating=1,chart) {
    formed.push([pos.length/3, normals, coating,chart])
    face(a,b,c,d,color)
  }
  const paint = new T.Color()
  function face(a, b, c, d, color, windows = false, shade = 1, depth = 0) {
    if (color === null) return
    const i = pos.length / 3
    paint.setHex(color).multiplyScalar(shade)
    const ds = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 490
    const dt = Math.min(0.465, Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 490)
    if (lit && depth >= 5 - 1e-8 && Math.min(ds, dt) > 0.035 + 1e-10 && ds * dt > 0.0045 + 1e-10)
      blocks.push(i, depth)
    const u = rand(),
      v = (windows ? 0.008 : 0.51) + rand() * (0.478 - dt)
    pos.push(...a, ...b, ...c, ...d)
    for (let j = 0; j < 4; j++) col.push(paint.r, paint.g, paint.b)
    if (lit) tex.push(u, v, u + ds, v, u + ds, v + dt, u, v + dt)
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  function box(x, y, z, w, h, d, color, angle = 0, windows = false) {
    const ca = Math.cos(angle),
      sa = Math.sin(angle)
    const p = (i, j, k) => [x + ca * w * i - sa * d * k, y + h * j, z + sa * w * i + ca * d * k]
    const a = p(-0.5, -0.5, -0.5),
      b = p(0.5, -0.5, -0.5),
      c = p(0.5, -0.5, 0.5),
      e = p(-0.5, -0.5, 0.5)
    const f = p(-0.5, 0.5, -0.5),
      g = p(0.5, 0.5, -0.5),
      k = p(0.5, 0.5, 0.5),
      m = p(-0.5, 0.5, 0.5)
    face(e, c, k, m, color, windows, 1, d)
    face(b, a, f, g, color, windows, 1, d)
    face(c, b, g, k, color, windows, 0.9, w)
    face(a, e, m, f, color, windows, 0.9, w)
    face(f, m, k, g, color, false, 1, h)
    face(a, b, c, e, color, false, 0.54, h)
  }
  function radial(a, r, y, length, height, width, color, windows = false) {
    box(...polar(a, r, y), length, height, width, color, a, windows)
  }
  function arc(
    ri,
    ro,
    y,
    h,
    start,
    end,
    color,
    windows = false,
    count = Math.ceil((end - start) * 14),
  ) {
    function section(t) {
      return [
        polar(t, ri, y - h / 2),
        polar(t, ro, y - h / 2),
        polar(t, ro, y + h / 2),
        polar(t, ri, y + h / 2),
      ]
    }
    let [a, b, c, d] = section(start)
    const closed = end - start >= tau - 0.0001
    if (!closed) face(b, a, d, c, color)
    for (let i = 1; i <= count; i++) {
      const [e, f, g, k] = section(lerp(start, end, i / count))
      face(f, b, c, g, color, windows, 1, ro - ri)
      face(a, e, k, d, color, windows, 0.68, ro - ri)
      face(d, k, g, c, color, false, 1, h)
      face(a, b, f, e, color, false, 0.58, h)
      a = e
      b = f
      c = g
      d = k
    }
    if (!closed) face(a, b, c, d, color)
  }
  function tower(x, z, base, top, r1, r2, color, windows = false, sides = 10, angle = 0.31) {
    const p = (i, r, y) => {
      const t = (i * tau) / sides + angle
      return [x + r * Math.cos(t), y, z + r * Math.sin(t)]
    }
    for (let i = 0; i < sides; i++) {
      const a = p(i, r1, base),
        b = p(i + 1, r1, base),
        c = p(i + 1, r2, top),
        d = p(i, r2, top)
      face(b, a, d, c, color, windows)
      face(c, d, [x, top, z], [x, top, z], color)
      face(a, b, [x, base, z], [x, base, z], color, false, 0.56)
    }
  }
  function beam(start, end, r, color) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end)
    const axis = b.clone().sub(a).normalize()
    const u = new T.Vector3(0, 1, 0)
    if (Math.abs(axis.y) > 0.93) u.set(0, 0, 1)
    u.cross(axis).normalize().multiplyScalar(r)
    const v = axis.clone().cross(u)
    const p = (o, s, t) => [o.x + s * u.x + t * v.x, o.y + s * u.y + t * v.y, o.z + s * u.z + t * v.z]
    function ring(o) {
      return [p(o, -1, -1), p(o, 1, -1), p(o, 1, 1), p(o, -1, 1)]
    }
    const f = ring(a),
      g = ring(b)
    for (let i = 0; i < 4; i++) face(f[i], f[(i + 1) % 4], g[(i + 1) % 4], g[i], color)
  }
  function finish(loading, cast) {
    const panels = cast ? cutPlates(blocks, pos, col, tex, indices) : 0
    const geo = new T.BufferGeometry()
    geo.userData.panels = panels
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    geo.setIndex(indices)
    if (lit) {
      geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
      geo.computeVertexNormals()
      const coatings = new Uint16Array(pos.length)
      const normal = geo.attributes.normal
      for(const [start,shape,coating,chart] of formed){
        for(let k=0;k<4;k++){
          if(shape)normal.setXYZ(start+k,...shape[k])
          const j=3*(start+k)
          coatings[j]=coating
          if(chart){
            coatings[j+1]=Math.round(65535*chart[k][0])
            coatings[j+2]=Math.round(160*chart[k][1])
          }
        }
      }
      geo.setAttribute('swCoat',new T.BufferAttribute(coatings,3))
    }
    const material = lit
      ? hullMaterial(loading, cast)
      : new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    return new T.Mesh(geo, material)
  }
  const scalePlates = (k) => { for (let i = 1; i < blocks.length; i += 2) blocks[i] *= k }
  // Rotate explicit corner normals together with the rolled skin.
  function orient(turn) {
    for (const row of formed) if (row[1]) row[1] = row[1].map(turn)
  }
  return { face, skin, board, boards, box, radial, arc, tower, beam, finish, pos, scalePlates, orient }
}

export function yard(seedValue) {
  const group = new T.Group(),
    assembly = new T.Group(),
    rand = seed(seedValue)
  const metal = geometry(true, seed(1812)),
    light = geometry(false, seed(37))
  const points = [],
    colors = [],
    attrs = [],
    tint = new T.Color()
  const uniforms = {
    clock: { value: 0 },
    flux: { value: 0 },
    farField: { value: 0 },
    wave: { value: new T.Vector3(-1, -1, 0) },
  }
  group.userData.farField = uniforms.farField
  const choose = (palette) => palette[Math.floor(rand() * palette.length)]
  const loading = Array.from({ length: 12 }, () => new T.Vector4(0, 0, 0, 0))
  let index = 0
  function flood(x, y, z, r, color, flux = 1) {
    if (index >= 12) throw Error('Too many local lights')
    const c = new T.Color(color).multiplyScalar(flux)
    loading[index++].set(x, y, z, 1 / (r * r))
    loading[index++].set(c.r, c.g, c.b, 1)
  }
  function lamp(pos, color, size, blink = 0) {
    tint.setHex(color).convertLinearToSRGB()
    points.push(...pos)
    colors.push(tint.r, tint.g, tint.b)
    attrs.push(size, blink, rand() * tau)
  }
  // An extra signal channel carries distance along each bus, from
  // the optical bore (0) to the outer pylon or collector tip (1).
  function runner(pos, color, size, step) {
    // Do not advance the yard seed here. Adding a light to an existing
    // rail must not move any pylons or change a surveyed dimension.
    tint.setHex(color).convertLinearToSRGB()
    points.push(...pos)
    colors.push(tint.r, tint.g, tint.b)
    attrs.push(size, 2 + step, 0)
  }
  function finish(key, name) {
    if (key?.startsWith('port')) fitTerminal({ assembly, metal, light, points, loading, lamp, runner }, Number(key.slice(4)))
    const stars = new T.BufferGeometry()
    stars.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    stars.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    stars.setAttribute('signal', new T.Float32BufferAttribute(attrs, 3))
    const glow = new T.Points(
      stars,
      new T.ShaderMaterial({
        uniforms,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `
        uniform float clock,flux,farField;
        uniform vec3 wave;
        attribute vec3 signal;
        varying vec3 tint;
        void main() {
          vec3 loc=position;
          if(signal.y<0.) {
            float phase=signal.y*clock;
            loc.xz=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*loc.xz;
          }
          vec4 p = modelViewMatrix * vec4(loc,1.);
          float flash=pow(max(.0,cos(signal.z+clock*2.5)),6.);
          float gain=1.;
          if(signal.y>=2.){
            float s=signal.y-2.;
            // A ship approaching the gate lights the arrays inwards. A
            // handoff at the far end sends one pulse back to the tips.
            float outflow=exp(-abs(s-1.12+wave.x*1.35)*11.);
            float inflow=exp(-abs(s+.12-wave.y*1.35)*11.);
            float drive=smoothstep(.22,1.5,flux);
            float phase=fract(.7*clock+s*.61);
            float wake=wave.z*(max(outflow,inflow)+drive*pow(phase,7.)*.87);
            tint=mix(color,vec3(.99,.99,1.),.53*wake)*(.16+2.21*wake);
            gain=1.+.78*wake;
          }else tint=color*(mix(1.,.28+1.12*flash,max(0.,signal.y))+flux*.22);
          gl_Position = projectionMatrix*p;
          float size=gain*signal.x*615.*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz)/gl_Position.w;
          // A subpixel window must not turn into an ever-brighter lamp
          // as a station recedes, even on drivers with a 1px point floor.
          float footprint=clamp(size/2.6,0.,1.);
          tint*=mix(1.,footprint*footprint,farField);
          gl_PointSize=clamp(size,2.6,84.);
        }`,
        fragmentShader: `
        varying vec3 tint;
        void main(){
          vec2 d=gl_PointCoord-.5;
          float r=dot(d,d);
          float s=exp(-r*290.)+.27*exp(-r*25.)+.22*exp(-d.y*d.y*660.-d.x*d.x*16.);
          gl_FragColor=vec4(tint,clamp(s,0.,1.));
        }`,
      }),
    )
    assembly.scale.setScalar(0.001)
    const shell = metal.finish(loading, key)
    const inlay = light.finish()
    foundry(group, shell, key, inlay, light.boards)
    markPort(group, inlay, light.boards, name)
    assembly.add(shell, inlay, glow)
    group.add(assembly)
    group.userData.animate = (time, power = 0) => {
      uniforms.clock.value = time
      uniforms.flux.value = power
    }
    return group
  }
  // Build a rigid subassembly in its own metres, then transform just
  // the appended vertices before normals and the light map are baked.
  const pos = new T.Vector3()
  function part(x, y, z, rx, ry, rz, render) {
    const layers = [metal.pos, light.pos, points]
    const first = layers.map((list) => list.length)
    render()
    const transform = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
    transform.setPosition(x, y, z)
    for (let j = 0; j < layers.length; j++) {
      const list = layers[j]
      for (let i = first[j]; i < list.length; i += 3)
        pos.fromArray(list, i).applyMatrix4(transform).toArray(list, i)
    }
  }
  return {
    group,
    assembly,
    metal,
    light,
    rand,
    choose,
    lamp,
    runner,
    uniforms,
    finish,
    part,
    flood,
  }
}

export function createStation(type = 0, name) {
  const family = stationFamilies[type] ?? type
  const b = yard(833442 + family * 79231)
  if (type < 13 && !landmarkPort(type) && !harbour(b, family))
    district(b, family)
  return b.finish('port' + type, name)
}

// The transit arch consists of two opposing half-yokes. It is built along
// local Z and then tipped upright, with an unobstructed channel down Y.
function arch(yard, cool) {
  const { metal: m, light: l, lamp, rand, choose } = yard
  for (let side of [0, Math.PI]) {
    const lo = side - 1.294,
      hi = side + 1.294
    m.arc(667, 777, 0, 149, lo, hi, iron, true)
    m.arc(654, 709, -83, 27, lo, hi, brass)
    m.arc(748, 803, -84, 13, lo + 0.16, hi - 0.16, steel)
    m.arc(632, 655, -55, 35, lo, hi, iron)
    m.arc(615, 632, -55, 22, lo, hi, bone)
    m.arc(625, 683, 69, 25, lo, hi, brass)
    m.arc(824, 838, 53, 17, lo + 0.105, hi - 0.105, pearl)
    m.arc(850, 864, 30, 14, lo + 0.26, hi - 0.26, gray)
    l.arc(608, 621, -66, 8, lo, hi, cool)
    l.arc(646, 654, -88, 8, lo + 0.12, hi - 0.12, cool)
    l.arc(637, 645, 83, 5, lo, hi, cool)
    for (let j = 0; j < 16; j++) {
      const a = lerp(lo, hi, j / 16) + 0.008,
        b = lerp(lo, hi, (j + 1) / 16) - 0.008,
        c = (a + b) * 0.5
      const r = 834 - 68 * Math.abs(c - side)
      m.arc(686, r, -99, 45, a, b, choose([pearl, bone, bone, gray]), false, 5)
      m.arc(712, r - 19, -127, 17, a + 0.011, b - 0.011, iron, true, 5)
      m.arc(719, 749, -136, 5, a + 0.014, b - 0.015, brass, false, 5)
      m.arc(716, 770, 83, 32, a + 0.01, b - 0.01, bone, false, 4)
      if (j % 4 !== 2) l.arc(697, 707, -122, 4, a + 0.015, b - 0.015, warm, false, 4)
      const blade = j < 2 || j > 13 || j === 7 || j === 8
      m.radial(c, r - 25, -132, blade ? 92 : 47, 28, 31, iron)
      m.radial(c, r - 24, -149, blade ? 72 : 34, 6, 23, blade ? bone : gray)
      if (blade) {
        m.radial(c, 626, -106, 96, 64, 37, iron)
        m.radial(c, 597, -141, 50, 12, 24, brass)
        l.radial(c, 578, -147, 15, 7, 20, cool)
        lamp(polar(c, 575, -153), cool, 91)
      }
      for (let k = 0; k < 5; k++) {
        const t = lerp(a, b, k / 5)
        m.radial(t, 638, -96, 26, 19, 10, pearl)
        l.radial(t, 637, -108, 15, 5, 7, k % 2 ? cool : white)
        m.radial(t, ro(c) + 4, -13, 52, 145, 7, choose([gray, brass, iron, iron]))
      }
      m.beam(polar(a, 756, -34), polar(b, 842, 51), 6, gray)
      m.beam(polar(b, 756, -34), polar(a, 842, 51), 6, pearl)
      m.beam(polar(a, 773, -84), polar(b, 833, 57), 4, brass)
      m.radial(c, 849, 21, 48, 86, 12, iron)
      lamp(polar(c, 649, -119), cool, j % 3 === 0 ? 56 : 25)
      if (j % 3 === 2) lamp(polar(c, 866, -35), warm, 46)
    }
    for (let j = -2; j <= 2; j++) {
      const a = side + j * 0.41
      m.radial(a, 812, -16, 119, 198, 71, iron, true)
      m.radial(a, 847, -116, 146, 47, 66, bone)
      m.radial(a, 868, -149, 104, 20, 68, gray)
      m.radial(a, 855, -162, 71, 13, 26, trench)
      l.radial(a, 853, -171, 53, 4, 8, cool)
      m.radial(a, 912, 7, 18, 188, 35, brass)
      lamp(polar(a, 851, -178), cool, 66)
      for (let k = 0; k < 10; k++) {
        yard.runner(polar(a, 643 + k * 24, -179), cool, 45, k / 10)
        yard.runner(polar(a, 643 + k * 24, 117), cool, 39, k / 10)
      }
      for (let k = -2; k <= 2; k++) {
        const h = rand() * 76 + 38,
          t = a + k * 0.022
        m.radial(t, 880 + h * 0.5, -15, h, 27, 12, k % 2 ? iron : gray)
        if (k === 0) lamp(polar(a, 881 + h, -15), red, 54, 1)
      }
    }
    for (let s of [-1, 1]) {
      const a = side + s * 1.269
      m.radial(a, 788, -7, 221, 221, 86, iron, true)
      m.radial(a, 844, -125, 179, 36, 67, bone)
      m.radial(a, 799, -147, 60, 17, 56, brass)
      m.radial(a, 863, 102, 147, 41, 43, gray)
      m.radial(a, 932, 1, 104, 102, 49, iron)
      l.radial(a, 956, -62, 51, 9, 18, warm)
      lamp(polar(a, 961, -68), warm, 68)
      m.beam(polar(a, 909, 49), polar(a - s * 0.29, 862, 30), 7, pearl)
      m.beam(polar(a, 911, -92), polar(a - s * 0.39, 810, -89), 4, brass)
      m.radial(a + s * 0.044, 717, 3, 51, 148, 76, iron)
      for (let k = 0; k < 3; k++) {
        const u = a + s * (0.104 + k * 0.032)
        m.radial(u, 722, -28, 116 - k * 19, 147 - k * 34, 14, gray)
        l.radial(u, 701, -106 + k * 17, 59, 5, 11, cool)
      }
      lamp(polar(a + s * 0.096, 707, -121), cool, 82)
    }
    function ro(c) {
      return Math.max(762, 810 - 53 * Math.abs(c - side))
    }
  }
}

function aperture({ assembly, uniforms, group }, color) {
  uniforms.projection = { value: 0 }
  uniforms.tone = { value: new T.Color(color).convertLinearToSRGB() }
  const disk = new T.Mesh(
    new T.PlaneGeometry(1260, 1260),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms,
      vertexShader: `
      varying vec2 loc;
      void main() {
        loc = uv*2.-1.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform float clock,flux,projection;
      uniform vec3 tone;
      varying vec2 loc;
      void main() {
        float r=length(loc);
        if(r>1.)discard;
        float a=atan(loc.y, loc.x);
        float d=1.-r;
        float curl=sin(a*5.+d*16.-clock*.67)+.42*sin(a*13.+d*31.+clock*1.46);
        float line=pow(.5+.5*sin(d*107.+curl*2.8+clock*2.),4.);
        float plasma=.2+.28*line+.17*curl;
        float v=exp(-d*54.)*1.15+exp(-d*7.)*plasma;
        float beam=.075*pow(.5+.5*sin(a*72.+curl),9.)*r*r;
        float wave=fract(d*2.1+clock*.27);
        float sparks=pow(.5+.5*sin(42.*a-4.*clock+13.*d),11.)*exp(-abs(d-.102)*270.);
        v+=beam+pow(wave,26.)*.29*r*r+.74*sparks;
        v+=flux*(.26+.18*line+.14*curl)*r*r;
        float power=smoothstep(.47,1.9,flux);
        // Five-fold focusing field. The ripples travel inwards as the
        // ship climbs onto the aperture axis. At idle the core is open.
        if(power>.001){
          float z=1./(.18+r);
          float lobes=sin(5.*a+cos(z*3.-clock*1.18)*.62);
          float phase=d*30.+z*13.-clock*6.1+lobes*1.25;
          float filament=pow(.5+.5*cos(phase),15.);
          float bridge=pow(.5+.5*lobes,9.)*r;
          float core=exp(-r*7.)*(.72+.49*power);
          float fringe=exp(-abs(r-mix(.83,.18,power))*51.);
          v+=power*(.13+.12*filament+bridge*.34+core+fringe*.26+.09*curl);
        }
        v*=1.-projection*(1.-smoothstep(.69,1.,r))*(.84+.127*power);
        gl_FragColor=vec4(tone+v*.337,clamp(v,0.,1.));
      }`,
    }),
  )
  disk.rotation.x = Math.PI / 2
  disk.material.forceSinglePass = true
  assembly.add(disk)
  group.userData.aperture = disk
}

// The three structures follow the same classes as the navigation chart.
export function createGate(tier = 0) {
  const b = yard(761 + tier)
  b.group.userData.wave = b.uniforms.wave.value
  const tint = [cool, 0x46f9c7, 0xc195ff][tier]
  if (tier === 1) vanes(b, tint)
  else if (tier === 2) gantries(b, tint)
  else arch(b, tint)
  cableTrays(b, tier, tint)
  aperture(b, tint)
  b.assembly.rotation.set(...archAngles(tier), 'XYZ')
  return b.finish('gate' + tier)
}
