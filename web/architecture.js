import { cableTrays } from './inductors.js'
import { cutPlates } from './reliefs.js'
import { foundry, press } from './rolledplate.js'
import { structureMaterial, directionalPass } from './sundial.js'
import { archAngles } from './proportions.js'
import { stationFamilies } from './stationgauge.js'
import { fitTerminal } from './dockmouth.js'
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
const dark = 0x1e2531,
  trench = 0x101820,
  brass = 0xc78b44,
  copper = 0xad582b
const graphite = 0x192534,
  steel = 0x9d9d97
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
    }
    const material = lit
      ? hullMaterial(loading, cast)
      : new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    return new T.Mesh(geo, material)
  }
  const scalePlates = (k) => { for (let i = 1; i < blocks.length; i += 2) blocks[i] *= k }
  return { face, box, radial, arc, tower, beam, finish, pos, scalePlates }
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
  function finish(key) {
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
    foundry(group, shell, key)
    assembly.add(shell, light.finish(), glow)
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

// A broken arc of residential decks. The gap between sectors reveals the
// continuous transport line, notches in the trestles and the lower service ring.
function habitat(yard) {
  const { metal: m, light: l, lamp, rand, choose } = yard
  m.arc(805, 829, -68, 18, 0, tau, iron)
  m.arc(730, 746, -27, 8, 0, tau, gray)
  m.arc(687, 704, -66, 8, 0, tau, brass)
  m.arc(604, 617, 12, 8, 0, tau, pearl)
  m.arc(582, 591, 19, 6, 0, tau, iron)
  l.arc(614, 618, 9, 2, 0, tau, warm)
  for (let i = 0; i < 12; i++) {
    const start = (i * tau) / 12 + 0.028,
      end = ((i + 1) * tau) / 12 - 0.028
    const absent = i === 2 || i === 7
    const r = rand()
    if (!absent) {
      m.arc(742, 876, -60, 63, start, end, dark, true, 10)
      m.arc(738, 885, -92, 12, start, end, iron)
      m.arc(744, 878, -25, 13, start, end, gray)
      m.arc(791, 863, -14, 14, start, end, bone)
      m.arc(762, 787, -14, 5, start, end, brass)
      m.arc(815, 900, -39, 13, start + 0.021, end - 0.01, iron)
      m.arc(763, 874, -122, 42, start + 0.032, end - 0.069, dark, true)
      m.arc(763, 878, -144, 5, start + 0.032, end - 0.069, brass)
      const h = 6 + rand() * 16
      for (let k = 0; k < 6; k++) {
        const a = lerp(start, end, k / 6) + 0.006,
          b = lerp(start, end, (k + 1) / 6) - 0.003
        const paint = choose([pearl, bone, bone, gray, iron])
        m.arc(791, 863, -6, h, a, b, paint, false, 2)
        if (k % 3 === 0) {
          m.arc(867, 913, -65, 66, a, b, paint, false, 2)
          m.arc(913, 916, -60, 27, a + 0.015, b - 0.015, dark, true, 2)
          m.arc(869, 914, -27, 14, a, b, brass, false, 2)
        } else {
          l.arc(875, 878, -48, 3, a + 0.004, b - 0.004, k === 2 ? cool : warm, false, 2)
        }
        const t = (a + b) * 0.5
        m.radial(t, 841, 6 + h / 2, 24, 10, 32, iron)
        if (k % 2 === 0) lamp(polar(t, 896, -14), k === 0 ? cool : warm, 22)
        for (let j = 0; j < 4; j++) {
          const depth = 10 + rand() * 28,
            height = 3 + rand() * 16
          m.radial(
            lerp(a, b, (j + 0.5) / 4),
            766,
            -14 + height * 0.5,
            depth,
            height,
            11,
            choose([gray, iron, dark]),
          )
        }
      }
      if (i % 3 === 0 || i === 4) {
        const a = start + 0.11
        m.radial(a, 894, -105, 151, 72, 84, iron, true)
        m.radial(a, 913, -60, 125, 24, 94, pearl)
        m.radial(a, 953, -98, 56, 43, 59, dark)
        l.radial(a, 982, -102, 3, 9, 47, cool)
        lamp(polar(a, 986, -97), cool, 51)
        for (let j = -2; j <= 2; j++) {
          const t = a + j * 0.015
          m.radial(t, 939, -181, 39, 121 + rand() * 55, 8, j % 2 ? gray : iron, true)
        }
      }
    }
    const a = start - 0.026
    m.radial(a, 761, -61, 323, 22, 23, iron)
    m.radial(a, 815, -37, 189, 24, 13, gray)
    m.radial(a, 829, -29, 191, 12, 8, brass)
    m.beam(polar(a, 827, -78), polar(a + 0.15, 654, -22), 5, steel)
    m.beam(polar(a, 827, -78), polar(a - 0.15, 654, -22), 5, gray)
    for (let j = 0; j < 6; j++) {
      const t = a + (j * tau) / 72
      m.radial(t, 608, 14, 59, 11, 7, j % 3 === 0 ? bone : gray)
      if (j === 0) lamp(polar(t, 602, 30), r > 0.6 ? red : cool, 31, r > 0.6 ? 1 : 0)
    }
  }
  for (const [start, end] of [
    [-0.08, 0.75],
    [1.45, 2.28],
    [2.33, 3.42],
    [4.27, 5.75],
  ]) {
    m.arc(733, 796, -201, 12, start, end, iron)
    m.arc(757, 793, -213, 11, start, end, pearl)
    for (let j = 0; j < 10; j++) {
      const a = lerp(start, end, j / 10),
        b = lerp(start, end, (j + 1) / 10)
      m.beam(polar(a, 784, -202), polar(b, 822, -93), 4, gray)
      m.beam(polar(b, 784, -202), polar(a, 822, -93), 3, iron)
      if (j % 2) l.arc(794, 797, -210, 3, a + 0.017, b - 0.017, warm, false, 2)
    }
  }
}

function spokes(yard) {
  const { metal: m, lamp, light: l, rand, choose } = yard
  for (let i = 0; i < 6; i++) {
    const a = 0.27 + (i * tau) / 6
    // Paired steel chords frame an open truss.
    for (let s of [-1, 1]) {
      const p = (r, y) => polar(a + (s * 37) / r, r, y)
      m.beam(p(176, 37), p(735, -55), 8, gray)
      m.beam(p(176, -119), p(789, -95), 7, iron)
      m.beam(p(216, 49), p(649, -21), 3, brass)
      for (let j = 0; j < 8; j++) {
        const r = 225 + j * 64
        const v = (x, k) => p(x, k % 2 === 0 ? 26 - (x - 225) * 0.146 : -106)
        m.beam(v(r, j), v(r + 64, j + 1), 4, j % 2 ? iron : pearl)
        if (j % 3 === 0) m.beam(p(r, 23 - (r - 225) * 0.146), p(r, -105), 4, iron)
      }
    }
    m.radial(a, 482, -55, 492, 29, 38, iron, true)
    m.radial(a, 405, -41, 241, 18, 49, gray)
    m.radial(a, 651, -41, 164, 28, 67, pearl)
    m.radial(a, 537, -32, 67, 15, 70, brass)
    m.radial(a, 715, -56, 51, 105, 60, iron)
    l.radial(a, 400, -29, 229, 3, 8, warm)
    if (i % 2 === 1) {
      for (let k = 0; k < 8; k++) {
        const r = 316 + k * 41,
          height = 38 + rand() ** 2 * 163
        m.radial(a, r, -103 - height * 0.5, 31, height, 61, choose([gray, iron, pearl]), true)
        m.radial(a, r, -107 - height, 24, 10, 55, brass)
        if (k === 1) lamp(polar(a, r, -height - 118), red, 38, 1)
      }
    }
    m.beam(polar(a, 96, 318), polar(a, 744, -31), 2.2, gray)
    m.beam(polar(a, 121, -364), polar(a, 700, -104), 2.3, iron)
  }
}

function city(yard) {
  const { metal: m, light: l, rand, choose, lamp } = yard
  // The concentrated shadow at the base separates the upper city from its docks.
  m.tower(0, 0, -362, -125, 107, 201, dark, true, 20)
  m.tower(0, 0, -158, 116, 215, 231, iron, true, 24)
  m.tower(0, 0, 114, 234, 211, 178, dark, true, 24)
  m.tower(0, 0, 234, 302, 139, 112, iron, true, 16)
  for (const [r, y, h] of [
    [141, -324, 15],
    [179, -246, 16],
    [246, -153, 22],
    [308, -63, 36],
    [344, -28, 14],
    [278, 63, 31],
    [236, 119, 24],
    [207, 178, 17],
    [181, 234, 13],
    [144, 281, 17],
  ]) {
    m.arc(r * 0.66, r, y, h, iron, true)
    m.arc(r * 0.68, r + 6, y + h * 0.5, 7, bone)
    m.arc(r - 5, r + 4, y - h * 0.5, 6, brass)
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6 + 0.07
      m.arc(r, r + 13, y, Math.min(h, 13), a, a + 0.42, pearl, false, 5)
      l.arc(r, r + 5, y - 2, 2, a + 0.44, a + 0.84, i % 3 === 0 ? cool : warm, false, 4)
    }
  }
  function spire(x, z, base, height, w, main = false) {
    const a = rand() * 0.45,
      top = base + height,
      d = w * (0.66 + rand() * 0.34)
    const shell = choose([gray, bone, pearl, pearl])
    m.box(x, base + height * 0.39, z, w, height * 0.78, d, iron, a, true)
    m.box(x, base + height * 0.8, z, w * 0.72, height * 0.35, d * 0.68, dark, a, true)
    m.box(x, top - height * 0.045, z, w * 0.66, height * 0.082, d * 0.6, shell, a)
    for (let s of [-1, 1]) {
      const xo = x + s * w * 0.45,
        zo = z + s * w * 0.45 * Math.sin(a)
      m.box(xo, base + height * 0.35, zo, w * 0.168, height * 0.76, d * 1.075, shell, a)
      m.box(xo, base + height * 0.75, zo, w * 0.171, height * 0.044, d * 1.09, brass, a)
      m.box(xo, base + height * 0.06, zo, w * 0.24, height * 0.23, d * 1.26, gray, a)
    }
    if (main || height > 144) {
      const h = height * (0.12 + rand() * 0.25)
      m.box(x, top + h * 0.42, z, w * 0.218, h * 0.98, d * 0.27, gray, a)
      m.box(x, top + h, z, 3, h * 0.62, 3, pearl)
      lamp([x, top + h * 1.31 + 1, z], rand() > 0.4 ? red : cool, main ? 83 : 36, 1)
      m.box(x, top - height * 0.23, z, w * 1.09, height * 0.017, d * 1.06, gray, a)
      m.box(x, top - height * 0.45, z, w * 1.02, height * 0.037, d * 1.03, dark, a)
      l.box(x, top - height * 0.454, z, w * 1.035, 2, d * 1.045, warm, a)
    }
  }
  spire(-37, -19, 271, 475, 105, true)
  spire(29, 5, 268, 365, 67, true)
  spire(-69, 28, 262, 304, 49)
  spire(45, -47, 273, 290, 39)
  for (let i = 0; i < 21; i++) {
    const a = (tau * i) / 21,
      r = 105 + rand() * 44
    const h = 95 + rand() ** 2 * 249
    spire(Math.cos(a) * r, Math.sin(a) * r, 221, h, 19 + rand() * 25)
  }
  for (let i = 0; i < 51; i++) {
    const a = (tau * i) / 51,
      r = 190 + rand() * 68
    const h = 37 + rand() ** 3 * 159
    spire(Math.cos(a) * r, Math.sin(a) * r, 61, h, 10 + rand() * 15)
  }
  // Lower freight elevator, with container berths hanging at different levels.
  m.tower(0, 0, -671, -296, 49, 106, graphite, true, 12)
  m.tower(0, 0, -728, -620, 33, 55, steel, false)
  m.tower(0, 0, -834, -719, 7, 29, dark)
  m.tower(0, 0, -913, -807, 2, 5, pearl, false, 6)
  lamp([0, -918, 0], red, 67, 1)
  for (let i = 0; i < 22; i++) {
    const a = (i * tau) / 22,
      r = 115 + rand() * 38,
      h = 49 + rand() * 284
    m.radial(a, r, -224 - h * 0.5, 26, h, 21, choose([iron, gray, pearl]), true)
    m.radial(a, r, -225 - h, 26, 14, 24, choose([brass, iron]))
    m.beam(polar(a, r, -225 - h), polar(a, 53, -627), 2.3, gray)
    if (i % 3 === 0) lamp(polar(a, r, -240 - h), cool, 29)
  }
  for (let i = 0; i < 4; i++) {
    const r = 96 - i * 12,
      y = -448 - i * 71
    m.arc(r * 0.53, r, y, 28, 0, tau, iron, true, 28)
    m.arc(r * 0.53, r + 5, y + 13, 9, 0, tau, brass, false, 28)
    l.arc(r, r + 2, y - 8, 4, 0, tau, cool, false, 28)
  }
}

function docks({ metal: m, light: l, lamp, rand }) {
  // A pair of shipyards hangs from the inner face of the cargo ring. Each
  // dock has independently lit channels opening toward the orbital lane.
  for (const [a, r, y, w] of [
    [1.23, 793, -268, 154],
    [0.56, 812, -204, 83],
    [2.106, 842, -193, 87],
  ]) {
    const h = -y - 117
    m.radial(a, r, -85, 89, 56, w * 0.64, iron)
    m.radial(a, r, -66, 87, 22, w * 0.86, gray)
    m.radial(a, r, -111 - h * 0.5, 73, h, w, dark, true)
    m.radial(a, r + 42, -112 - h * 0.5, 25, h, w * 0.56, gray)
    m.radial(a, r + 61, -111 - h * 0.4, 17, h * 0.71, w * 0.16, copper)
    for (let s of [-1, 1]) {
      const t = a + (s * w * 0.44) / r
      m.beam(polar(t, r, y), polar(t, r - 136, -65), 6, steel)
      m.radial(t, r + 8, y + 17, 197, 46, w * 0.145, pearl)
      m.radial(t, r + 32, y - 19, 147, 41, w * 0.125, brass)
      m.radial(t, r + 32, y - 73, 71, 88, w * 0.136, gray)
      m.radial(t, r + 32, y - 142, 23, 52, w * 0.081, iron)
      for (let j = 0; j < 6; j++) {
        m.radial(t, r - 40 + j * 24, y + 46, 12, 17, w * 0.178, iron)
      }
      lamp(polar(t, r + 108, y + 14), red, 45, 1)
    }
    m.radial(a, r + 28, y + 16, 127, 48, w * 0.87, trench)
    m.radial(a, r + 54, y + 43, 119, 14, w * 0.85, pearl)
    m.radial(a, r + 35, y - 17, 176, 8, w * 0.84, iron)
    for (let j = -1; j <= 1; j++) {
      const t = a + (j * w * 0.22) / r
      m.radial(t, r + 73, y + 12, 22, 32, w * 0.152, iron)
      l.radial(t, r + 94, y + 12, 5, 12, w * 0.14, cool)
      lamp(polar(t, r + 99, y + 12), cool, 53)
    }
    m.radial(a, r + 27, y - 108, 81, 24, w, iron, true)
  }
  // Lights marking the rapid transit lane circle the city in small groups.
  for (let j = 0; j < 13; j++) {
    const a = rand() * tau
    for (let k = 0; k < 4; k++) {
      lamp(polar(a + 0.014 * k, 609, 30), k === 0 ? white : warm, 25 - 4 * k, -0.124)
    }
  }
}

export function createStation(type = 0) {
  const family = stationFamilies[type] ?? type
  const b = yard(833442 + family * 79231)
  // Later yards have their own load paths starting at the sill. They
  // inherit a physical gauge, never the district of an older design.
  if (type >= 13) return b.finish('port' + type)
  if (harbour(b, family) || district(b, family)) return b.finish('port' + type)
  habitat(b)
  spokes(b)
  city(b)
  docks(b)
  b.assembly.rotation.set(0.274, -0.83, -0.122, 'ZXY')
  return b.finish('port' + type)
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
