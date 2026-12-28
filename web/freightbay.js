// The old hangar remains complete at a distance. Fit the latch assemblies
// to its seven load boxes and attach the reeving to the live travelling crane.
import * as T from 'three'
import { unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { occluders } from './yardshade.js'

const cases = [
  [6.2, 0.43, -6.08, 0xbd552c],
  [0.82, 0.43, -6.18, 0x9aada9],
  [-4.08, 0.43, -6.33, 0x30829b],
  [-6.74, 0.43, 6.1, 0x515764],
  [4.26, 0.43, 6.26, 0x346883],
  [6.2, 2.695, -6.08, 0x29829a],
  [1.34, 0.41, 2.32, 0xb75431, 2.8, 1.53, 1.78],
]
const angle = 0.2234766
const pieces = {
  lockset: [-0.37, 0.33, -0.052, 2.24, -1.19, 1.19],
  tractor: [-7.1, -2, 0.25, 3.8, -4, 0],
  mezzanine: [-12.5, 10.2, -0.015, 12.5, -8.45, 8.45],
  winch: [-1.4, 1.4, 7.91, 12.66, -9.4, 9.4],
}

export function readFreight(data) {
  const stock = unpackCastings(data, pieces)
  let vertices = 0
  for (const [key, part] of stock) {
    const [l, r, b, t, n, f] = pieces[key]
    const { pos, nrm, code, index } = part
    // The moving drum has its own index buffer. The other parts share one.
    if (key !== 'winch') vertices += ((key === 'lockset' ? cases.length : 1) * pos.length) / 3
    if (vertices > 65535 || index.length > 42000) throw Error('Bay detail budget')
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i],
        y = pos[i + 1],
        z = pos[i + 2]
      const normal = nrm[i] ** 2 + nrm[i + 1] ** 2 + nrm[i + 2] ** 2
      if (!(
        x >= l &&
        x <= r &&
        y >= b &&
        y <= t &&
        z >= n &&
        z <= f &&
        normal > 15600 &&
        normal < 16600 &&
        code[(i / 3) * 2] <= 2
      ))
        throw Error('Bay fitting outside its mounting')
    }
  }
  return stock
}

let loaded
function requestStock() {
  return (loaded ??= modelRequest(new URL('./media/descent/freightbay.bin', import.meta.url), async (r) =>
    readFreight(await r.arrayBuffer()),
  ).catch((error) => {
    loaded = null
    throw error
  }))
}

// Merge the fixed kit once. Repeated latch geometry carries the paint
// of its host. Both draws share the original terminal's steel material.
function fitting(stock, moving, steel) {
  const list = moving
    ? [['winch']]
    : [
        ['tractor'],
        ['mezzanine'],
        ...cases.map(([x, y, z, col, L = 3.95, h = 2.24, w = 2.15]) => [
          'lockset',
          x - L / 2,
          y,
          z,
          col,
          h / 2.24,
          w / 2.15,
        ]),
      ]
  let count = 0,
    tris = 0
  for (const [key] of list) {
    const part = stock.get(key)
    count += part.pos.length / 3
    tris += part.index.length
  }
  const pos = new Float32Array(count * 3),
    norm = new Int8Array(count * 3),
    col = new Uint8Array(count * 3)
  const details = new Int8Array(count * 2),
    index = new Uint16Array(tris)
  let first = 0,
    head = 0
  for (const [key, x = 0, y = 0, z = 0, paint, sy = 1, sz = 1] of list) {
    const d = stock.get(key)
    const ink = new T.Color(paint ?? 0xffffff)
    norm.set(d.nrm, 3 * first)
    col.set(d.col, 3 * first)
    for (let j = 0; j < d.pos.length; j += 3) {
      const k = j + first * 3
      pos[k] = d.pos[j] + x
      pos[k + 1] = d.pos[j + 1] * sy + y
      pos[k + 2] = d.pos[j + 2] * sz + z
      if (sy !== 1 || sz !== 1) {
        const nx = norm[k],
          ny = norm[k + 1] / sy,
          nz = norm[k + 2] / sz
        const f = 127 / Math.hypot(nx, ny, nz)
        norm[k] = Math.round(nx * f)
        norm[k + 1] = Math.round(ny * f)
        norm[k + 2] = Math.round(nz * f)
      }
      const style = d.code[(2 * j) / 3]
      details[(2 * k) / 3] = -style
      if (style === 1 && paint) {
        const ao = Math.min(255, col[k + 2] * 7.6)
        col[k] = Math.round(ao * ink.r)
        col[k + 1] = Math.round(ao * ink.g)
        col[k + 2] = Math.round(ao * ink.b)
      }
    }
    for (const i of d.index) index[head++] = first + i
    first += d.pos.length / 3
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(norm, 3, true))
  g.setAttribute('color', new T.BufferAttribute(col, 3, true))
  g.setAttribute('pane', new T.BufferAttribute(new Uint8Array(count), 1))
  g.setAttribute('uv', new T.BufferAttribute(details, 2))
  g.setIndex(new T.BufferAttribute(index, 1))
  g.computeBoundingSphere()
  const mesh = new T.Mesh(g, steel)
  mesh.rotation.y = angle
  if (!moving) mesh.position.set(74, 0, -42)
  mesh.name = moving ? 'Hangar / reeving' : 'Hangar / load deck'
  mesh.visible = false
  mesh.receiveShadow = true
  return mesh
}

const w = 192,
  h = 96,
  d = 160,
  step = 0.15
const shift = [96, 4, 80]
function solids() {
  // Shadow proxies are local to the shed and never enter the flight
  // collision set. A round wheel has its axle along Z, unlike the
  // upright cylinders in the terminal. Keep the moving hoist out.
  const boxes = [],
    wheels = []
  const box = (x, y, z, a, b, c) => boxes.push(new T.Matrix4().makeScale(a, b, c).setPosition(x, y, z))
  for (const [x, y, z, , L = 3.95, H = 2.24, W = 2.15] of cases)
    box(x - 0.094, y + H * 0.5, z, L + 0.29, H + 0.039, W + 0.061)
  box(-4.28, 0.98, -1.98, 4.4, 0.83, 2.67)
  box(-4.41, 1.55, -1.98, 3.41, 0.84, 2.48)
  box(-4.214, 2.295, -2.23, 0.122, 0.717, 1.707)
  box(-5.03, 2.84, -2.23, 2.06, 0.32, 2.23)
  box(-6.64, 0.8, -1.98, 0.337, 0.54, 2.55)
  for (const s of [-1, 1]) {
    for (const x of [-5.63, -3.06]) {
      const m = new T.Matrix4().makeRotationX(Math.PI * 0.5).scale(new T.Vector3(1.163, 0.71, 1.163))
      wheels.push(m.setPosition(x, 0.92, -1.98 + s * 1.328))
      box(x, 1.58, -1.98 + s * 1.493, 1.63, 0.118, 0.71)
    }
    box(-0.54, 5.133, s * 9.785, 22.52, 10.676, 0.748)
    box(-0.34, 6.16, s * 8.85, 20.7, 0.24, 1.83)
    box(-0.34, 10.57, s * 8.77, 20.6, 0.56, 0.82)
    box(-11.91, 4.57, s * 9.36, 1.57, 9.52, 1.49)
  }
  box(-12.22, 9.553, 0, 0.452, 3.613, 18.56)
  box(-0.28, 0.057, 0, 25.32, 0.646, 19.28)
  box(9.981, 5.93, 0, 1.19, 12.78, 18.59)
  box(8.13, 6.157, 0, 2.11, 0.237, 15.9)
  box(8.932, 9.451, 0.26, 1.02, 3.352, 14.6)
  for (const z of [-7.4, -4.234, -0.863, 1.823, 5.164, 7.521]) box(9.073, 5.823, z, 0.418, 11.56, 0.391)
  const meshes = [boxes, wheels].map((rows) => ({
    count: rows.length,
    matrix: new Float32Array(rows.flatMap((m) => m.elements)),
    code: new Uint8Array(2 * rows.length),
    round: rows === wheels,
    top: 0.5,
    bottom: 0.5,
  }))
  return { w, h, d, step, shift, meshes }
}

// Only the bevelled block of glazing is replaced. All other panes on
// the hangar, including the transom, stay with their original material.
export function splitCab(layer, scale, wall) {
  const { pane, position: p } = layer.attributes
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const includes = (i) => {
    if (pane.getX(i) < 0.5) return false
    const x = p.getX(i) * scale - 74,
      y = p.getY(i) * scale,
      z = p.getZ(i) * scale + 42
    const u = c * x - s * z,
      v = s * x + c * z
    return u > -5.85 && u < -4.11 && v > -3.2 && v < -1.26 && y > 1.55 && y < 2.73
  }
  const hits = []
  for (let i = 0; i < wall.length; i += 3) {
    if (includes(wall[i]) && includes(wall[i + 1]) && includes(wall[i + 2])) hits.push(i)
  }
  if (hits.length !== 44) return null
  const glass = []
  let write = hits[0],
    next = 0
  for (let i = write; i < wall.length; i += 3) {
    if (i === hits[next]) {
      glass.push(wall[i], wall[i + 1], wall[i + 2])
      next++
    } else {
      wall[write++] = wall[i]
      wall[write++] = wall[i + 1]
      wall[write++] = wall[i + 2]
    }
  }
  wall.length = write
  return glass
}

function windscreen() {
  const glass = new T.MeshBasicMaterial({ transparent: true, depthWrite: false })
  glass.name = 'Hangar / laminated cab'
  glass.onBeforeCompile = (s) => {
    const io = 'varying vec3 bayEye,bayN,bayP;\n'
    s.vertexShader =
      io +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 sight=isOrthographic?vec3(0.,0.,1.):-(modelViewMatrix*vec4(position,1.)).xyz;
      bayEye=vec3(vec4(sight,0.)*modelViewMatrix);
      bayN=normal;
      bayP=position-vec3(74.,0.,-42.);
    `,
      )
    s.fragmentShader =
      io +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 ray=normalize(bayEye);
      vec3 n=normalize(bayN);
      vec3 look=reflect(-ray,n);
      float rim=pow(1.-clamp(dot(n,ray),0.,1.),3.);
      mat2 basis=mat2(.97513,.22162,-.22162,.97513);
      vec2 origin=basis*bayP.xz, slope=basis*look.xz;
      vec2 rail=origin+slope*max(0.,9.81-bayP.y)/max(.001,look.y);
      float lamp=1.-smoothstep(.238,.42,abs(abs(rail.y)-8.47));
      lamp*=1.-smoothstep(1.,1.21,3.79*abs(fract((rail.x+8.6)/3.79+.5)-.5));
      lamp*=step(-10.1,rail.x)*step(rail.x,7.68);
      vec2 transom=vec2(bayP.y,origin.y)+vec2(look.y,slope.y)*(12.1+origin.x)/max(.001,-slope.x);
      float front=step(slope.x,-.1);
      float reveal=(1.-smoothstep(8.,8.6,abs(transom.y)))*front;
      float open=reveal*smoothstep(.2,1.4,transom.x)*(1.-smoothstep(7.32,7.98,transom.x));
      float panel=reveal*(1.-smoothstep(.11,.156,abs(transom.x-8.38)));
      float sill=1.-smoothstep(.031,.146,min(abs(bayP.y-2.698),abs(bayP.y-2.096)));
      outgoingLight=mix(vec3(.016,.041,.063),vec3(.132,.246,.317),open*.77);
      outgoingLight+=vec3(1.4,1.1,.651)*lamp+vec3(.53,.277,.065)*panel;
      outgoingLight*=1.-.528*sill;
      diffuseColor.a=.185+.45*rim+.071*open+.112*sill;
      #include <opaque_fragment>
    `,
      )
  }
  return glass
}

const litDeck = `
  uniform highp sampler3D bayGrid;
  uniform vec4 bayState;
  vec3 hangarPoint(vec3 at){
    const mat2 basis=mat2(.97513,.22162,-.22162,.97513);
    return vec3(basis*at.xz,at.y).xzy;
  }
  float shedWeather(vec3 at){
    vec3 wall=at-vec3(74.,0.,-42.);
    if(dot(wall.xz,wall.xz)>382.)return 1.;
    vec3 p=hangarPoint(wall);
    float under=smoothstep(-12.763,-10.13,p.x)*(1.-smoothstep(8.75,10.02,p.x));
    under*=1.-smoothstep(8.77,9.61,abs(p.z));
    return 1.-under*(1.-smoothstep(12.28,13.66,p.y));
  }
  // x selects the equipment paint, y the tyres and z the relief on
  // their outer sidewalls. Fade the mould marks as the pixel widens.
  vec3 equipmentFinish(vec3 at,float cover,float aperture){
    if(cover<.001)return vec3(0.);
    vec3 p=hangarPoint(at-vec3(74.,0.,-42.));
    float inside=1.-smoothstep(7.62,8.36,abs(p.z));
    inside*=1.-smoothstep(8.41,9.11,p.x);
    float gear=cover*inside*smoothstep(.402,.469,p.y)*(1.-smoothstep(4.98,5.41,p.y));
    if(gear<.001)return vec3(0.);
    float side=abs(p.z+1.98);
    vec2 hub=vec2(abs(p.x+4.345)-1.285,p.y-.92);
    float radius=length(hub);
    float band=smoothstep(1.058,1.16,side)*(1.-smoothstep(1.694,1.728,side));
    float tyre=band*smoothstep(.321,.382,radius)*(1.-smoothstep(.638,.66,radius));
    float wall=tyre*smoothstep(1.632,1.681,side)*(1.-smoothstep(.002,.015,aperture));
    float rib=0.;
    if(wall>.001){
       float outer=1.-smoothstep(.001,.006,abs(abs(radius-.517)-.009));
       float inner=1.-smoothstep(.002,.007,abs(radius-.404));
       float angle=atan(hub.y,hub.x);
       float lug=abs(fract(angle*5.72958+.57)-.5);
       float hard=1.-smoothstep(.187,.291,lug);
       float sector=1.-smoothstep(.009,.017,abs(radius-.459));
       float lettering=step(.18,sin(3.*angle+.39))*hard*sector;
       rib=wall*(.23*outer+.3*inner+.22*lettering);
    }
    return vec3(gear,tyre*gear,rib);
  }
  // Give the moving block a travelling penumbra instead of stamping a
  // shadow below the crane's rest position.
  vec3 hangarLight(vec3 at,vec3 n,vec3 paint,vec3 glow,vec3 flux,float casing,float grime){
    vec3 p=hangarPoint(at);
    vec3 dir=hangarPoint(n);
    float depth=smoothstep(-15.,-10.67,p.x)*(1.-smoothstep(8.91,10.1,p.x));
    float walls=1.-smoothstep(8.89,10.02,abs(p.z));
    float room=depth*walls*(1.-smoothstep(11.33,13.35,p.y))*smoothstep(-.17,.26,p.y);
    vec3 color=flux;
    float close=1.;
    if(room>.001&&bayState.x>.001){
      vec3 cell=1./vec3(${w}.,${h}.,${d}.);
      vec3 uv=cell*(p/${step}+vec3(${shift.map((v) => v.toFixed(1)).join(',')}));
      vec3 normalStep=cell*dir;
      float contact=textureLod(bayGrid,uv+normalStep*.856,.37).r;
      float middle=textureLod(bayGrid,uv+normalStep*1.562,1.28).r;
      float far=textureLod(bayGrid,uv+normalStep*3.27,2.27).r;
      float farUp=textureLod(bayGrid,uv+normalStep*6.01+cell*vec3(0.,2.44,0.),3.11).r;
      float coverage=max(0.,dot(vec4(contact,middle,far,farUp),vec4(.39,.41,.38,.48))-.045);
      close=mix(1.,exp2(-coverage*4.11),bayState.x);
    }
    float floorHit=(1.-smoothstep(.47,.54,p.y))*max(0.,dir.y)*walls;
    float edge=exp2(-.055*pow(abs(p.x+12.08),2.));
    float shadow=exp2(-.189*pow(abs(p.x-bayState.y),2.));
    float overhead=shadow*(1.-smoothstep(7.6,10.4,p.y))*(.138+.58*exp2(-.164*p.z*p.z));
    float heel=abs(abs(p.z+1.98)-1.33);
    float tracks=(1.-smoothstep(.09,.361,heel))*(1.-smoothstep(-4.37,-2.69,p.x));
    float wear=tracks*floorHit;
    // Warm low beams run along the concrete towards the threshold. The
    // beam edge broadens with travel and cuts off above the lamp axis.
    float ahead=-6.64-p.x;
    float radius=max(0.,ahead)*.362+.189;
    float side=abs(abs(p.z+1.98)-.965);
    float lens=smoothstep(.041,1.99,ahead)*(1.-smoothstep(4.9,10.43,ahead));
    lens*=exp2(-1.84*side*side/(radius*radius));
    float cutoff=1.-smoothstep(.9,1.07,p.y);
    float beam=lens*cutoff*floorHit;
    // Scatter from the cold slit luminaires under the service landing
    // and the high warm rails ends at the inside of the frame.
    vec2 delta=vec2((p.x-7.07)*.52,(p.y-5.64)*.783);
    float landing=exp2(-dot(delta,delta))*(1.-smoothstep(5.91,6.34,p.y));
    float wash=exp2(-.321*pow(abs(p.x-7.27),2.)-.66*pow(abs(p.y-10.29),2.));
    float stripe=exp2(-.227*pow(abs(p.x+12.43),2.));
    float beacon=exp2(-1.27*pow(abs(p.x+4.94),2.)-.717*pow(abs(p.z+2.19),2.)-3.62*pow(abs(p.y-3.23),2.));
    vec3 cold=vec3(.207,.617,.894);
    vec3 amber=vec3(1.,.441,.138);
    vec3 lamps=amber*(.38*edge+.47*stripe+1.36*beacon+.938*wash)+cold*(landing*1.41);
    // The amber beacon and the cab cast different pools. Keep the sweep
    // low, and stop it at the sides of the bay.
    vec3 lampRay=p-vec3(-4.92,3.231,-2.21);
    float beaconSide=clamp(dot(lampRay.xz,bayState.zw)/max(.09,length(lampRay.xz)),0.,1.);
    float sweep=pow(beaconSide,17.)*exp2(-.036*dot(lampRay,lampRay)-abs(lampRay.y)*.62);
    float strike=max(0.,dot(dir,-lampRay))/max(.14,length(lampRay));
    lamps+=amber*(sweep*strike*3.9);
    float dirt=.815+.29*grime;
    vec3 pool=vec3(1.,.734,.448)*beam*3.1*dirt;
    vec3 steel=mix(vec3(.36,.408,.451),vec3(.85,.893,.92),.57*edge+.42*max(0.,dir.y));
    vec3 base=color*steel*(1.-.38*wear*dirt);
    base+=(paint+.027)*(lamps+pool)*(.817+.536*max(dir.y,0.));
    base*=mix(vec3(.049,.078,.107),vec3(1.),close)*(1.-.49*overhead);
    if(p.x> -5.83&&p.x< -4.16&&abs(p.z+2.23)<.908&&p.y>2.07&&p.y<2.646){
      float key=exp2(-4.*pow(abs(p.x+4.73),2.));
      float down=.31+.69*max(0.,dir.y-.591*dir.x);
      vec3 ceiling=mix(vec3(.466,.909,1.14),vec3(2.82,1.42,.72),key);
      base=color*.77+(paint+.013)*ceiling*down*(.35+.65*close);
    }
    color=mix(color,base,room);
    if(casing< -1.5)color+=glow*vec3(1.71,1.63,1.38);
    return color;
  }
`

export function hangar(group, steel) {
  const grid = { value: null },
    state = { value: new T.Vector4() }
  const glass = windscreen()
  let cab,
    target,
    deck,
    crane,
    closed = false,
    pending,
    effective = Infinity
  function apply(shader) {
    shader.uniforms.bayGrid = grid
    shader.uniforms.bayState = state
    shader.fragmentShader =
      litDeck +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
       vec3 civilNormal=normalize(cross(dFdx(factory),dFdy(factory)));
       vec3 shedLocal=factory-vec3(74.,0.,-42.);
       if(dot(shedLocal.xz,shedLocal.xz)<382.&&factory.y<13.5){
         outgoingLight=hangarLight(shedLocal,civilNormal,diffuseColor.rgb,swMetal,outgoingLight,swGrain.x,grit);
       }
       #include <opaque_fragment>`,
      )
  }
  function show() {
    if (!deck) return
    if (!deck.parent) {
      if (effective >= 645) return
      group.add(deck)
      target.add(crane)
    }
    deck.visible = crane.visible = effective < (deck.visible ? 359 : 317)
    cab.material = deck.visible ? glass : steel
    cab.castShadow = !deck.visible
    cab.renderOrder = deck.visible ? 2 : 0
  }
  function start(carrier) {
    if (closed) return
    if (carrier) target = carrier
    if (!target || !cab) return
    if (!pending) {
      const light = occluders(solids(), grid, steel, 'Hangar / stationary inventory').then((ok) => {
        if (closed) {
          grid.value?.dispose()
          grid.value = null
          return false
        }
        if (ok) state.value.x = 1
        return ok
      })
      const parts = requestStock()
        .then((stock) => {
          if (closed) return false
          deck = fitting(stock, false, steel)
          crane = fitting(stock, true, steel)
          show()
          return true
        })
        .catch(() => false)
      pending = Promise.all([light, parts])
    }
    return pending
  }
  function update(hoist, range, travel, t) {
    if (closed) return
    target = hoist
    const a = (t || 0) * 3.56
    state.value.set(state.value.x, travel, Math.cos(a), Math.sin(a))
    effective = range
    if (range < 645) start()
    show()
  }
  function dispose() {
    if (closed) return
    closed = true
    for (const item of [deck, crane])
      if (item) {
        item.removeFromParent()
        item.geometry.dispose()
      }
    if (cab) {
      cab.material = steel
      cab.castShadow = true
      cab.renderOrder = 0
    }
    glass.dispose()
    grid.value?.dispose()
    grid.value = null
    state.value.x = 0
  }
  function attach(mesh) {
    cab = mesh
    mesh.name = 'Hangar / cab'
    return glass
  }
  return { apply, update, start, attach, dispose }
}
