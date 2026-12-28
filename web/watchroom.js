import * as T from 'three'
import { unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'

// The old tower has two opaque strips on a 56-sided tapered drum.
// Separate just these planes. A different shell should keep its colour
// and shadow until we have a matching room and known sill heights.
export function splitLantern(layer, scale, wall, sections) {
  const { pane, position } = layer.attributes
  const panes = []
  let top = 0
  for (const [start, end] of sections)
    for (let i = start; i < end; i += 3) {
      const a = wall[i],
        b = wall[i + 1],
        c = wall[i + 2]
      let strip = false
      if (pane.getX(a) > 0.5 && pane.getX(b) > 0.5 && pane.getX(c) > 0.5) {
        const x = position.getX(a) * scale + 76,
          z = position.getZ(a) * scale + 38
        const y0 = position.getY(a) * scale,
          y1 = position.getY(b) * scale,
          y2 = position.getY(c) * scale
        const floor = Math.min(y0, y1, y2),
          cap = Math.max(y0, y1, y2)
        strip =
          x * x + z * z < 13 * 13 &&
          ((Math.abs(floor - 29.43) < 0.02 && Math.abs(cap - 32.1) < 0.02) ||
            (Math.abs(floor - 33.3) < 0.02 && Math.abs(cap - 36.4) < 0.02))
      }
      if (strip) {
        panes.push(i)
        if (position.getY(a) * scale > 33) top++
      }
    }
  if (panes.length !== 224 || top !== 112) return null
  const glass = []
  // Compact in place only after verifying both bands. The source layer
  // and the indices of the other rotating parts are still intact.
  let write = panes[0],
    next = 0
  for (let i = write; i < wall.length; i += 3) {
    if (panes[next] === i) {
      glass.push(wall[i], wall[i + 1], wall[i + 2])
      next++
      continue
    }
    wall[write++] = wall[i]
    wall[write++] = wall[i + 1]
    wall[write++] = wall[i + 2]
  }
  wall.length = write
  return glass
}

const lower = [29.34, 32.19, 10.59],
  upper = [33.2, 36.49, 12.61]
const levels = { dispatch: lower, 'dispatch-lift': lower, tracon: upper, 'tracon-lift': upper }
export function readWatchroom(data) {
  const stock = unpackCastings(data, levels)
  for (const [name, { pos, index, code, nrm }] of stock) {
    const [floor, cap, lip] = levels[name]
    if (index.length > 18100) throw Error('Tower casting size')
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]]
      const d = Math.hypot(x, z)
      if (!(
        d > 5.8 &&
        d < lip &&
        y >= floor &&
        y <= cap &&
        Math.abs(x) < z * 0.228 &&
        Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) > 124
      ))
        throw Error('Tower casting outside shell ' + name)
    }
    if (!code.includes(name === 'tracon' ? 3 : 4)) throw Error('Tower displays')
  }
  return stock
}

let plans
function floorPlans() {
  return (plans ??= modelRequest(new URL('./media/descent/watchroom.bin', import.meta.url), async (r) =>
    readWatchroom(await r.arrayBuffer()),
  ).catch((e) => {
    plans = null
    throw e
  }))
}

// The view through a pane is a real depth-tested room. The outer
// reflection grows towards a grazing angle and follows the weather.
function floatGlass(sky, night, frame) {
  const cover = new T.MeshBasicMaterial({ color: 0x435363, transparent: true, depthWrite: false })
  cover.name = 'Tower / observation glass'
  cover.customProgramCacheKey = () => 'watch-lantern-1'
  cover.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      horizon: sky?.mist || { value: new T.Vector3(0.54, 0.64, 0.69) },
      upperSky: sky?.upper || { value: new T.Vector3(0.22, 0.45, 0.62) },
      keyLight: sky?.daylight || { value: new T.Vector3(0, 1, 0) },
      rain: sky?.storm || { value: new T.Vector4() },
      night,
      frame,
    })
    const v = 'varying vec3 paneN,paneV,paneMetres;\n'
    s.vertexShader =
      v +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      paneN=normalMatrix*normal; paneV=-mvPosition.xyz;
      paneMetres=position-vec3(-76.,0.,-38.);
   `,
      )
    s.fragmentShader =
      v +
      'uniform mat4 frame;uniform vec3 horizon,upperSky,keyLight;uniform float night;uniform vec4 rain;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 n=normalize(paneN);
      vec3 look=normalize(paneV);
      vec3 ray=inverseTransformDirection(reflect(-look,n),viewMatrix);
      float coast=pow(1.-max(.0,dot(look,n)),4.);
      float yard=smoothstep(-.18,.18,ray.y+.031*sin(15.*ray.x));
      vec3 sky=mix(horizon*horizon,upperSky*upperSky,smoothstep(.0,.78,ray.y));
      vec3 reflected=mix(vec3(.073,.081,.064)*(.23+.77*(1.-night)),sky,yard);
      vec3 fieldRay=mat3(frame)*ray;
      // The section seen in reflection depends on the pane, so the
      // runway stripe tracks the deck when the camera orbits the tower.
      vec2 ground=paneMetres.xz-vec2(76.,38.)+fieldRay.xz*max(.0,paneMetres.y-4.4)/max(.074,-fieldRay.y);
      float radius=length(ground);
      float deck=1.-smoothstep(34.,37.,radius);
      float rim=1.-smoothstep(.248,.81+fwidth(radius),abs(radius-23.67));
      float strip=1.-smoothstep(.5,1.+fwidth(ground.x),abs(ground.x));
      vec3 apron=mix(vec3(.021,.036,.045),vec3(.157,.171,.168),(.24+.76*(1.-night)));
      apron+=vec3(.83,.649,.319)*(rim*.63+strip*.514);
      reflected=mix(reflected,apron,deck*(1.-smoothstep(-.23,-.12,fieldRay.y)));
      float bearing=atan(paneMetres.x,paneMetres.z);
      float tape=abs(fract(bearing*5.09295818+.5)-.5);
      float rail=1.-smoothstep(.041,.047+fwidth(tape),tape);
      float light=pow(max(.0,dot(ray,keyLight)),184.);
      float drag=.5+.32*sin(bearing*782.31+.51*sin(bearing*1133.32+paneMetres.y*1.14))+.18*cos(616.6*bearing);
      float streak=drag*(1.-smoothstep(.003,.012,fwidth(bearing)))*(.026+.137*rain.z);
      float layer=.5+.5*sin(161.*bearing+paneMetres.y*.144);
      float tint=fract(floor(32.*bearing/6.283185)*.7179);
      vec3 blue=reflected*vec3(.31,.54,.76)+vec3(.003,.014,.017);
      blue*=.491+.492*tint+.051*layer;
      outgoingLight=mix(blue,vec3(.014,.032,.041),rail*.67)+vec3(.918,.867,.701)*light*(1.-night)*1.87;
      outgoingLight+=vec3(.29,.38,.44)*streak;
      diffuseColor.a=clamp(.214+.323*coast+.133*tint+.081*(1.-night)+.61*rail+.45*light+streak,.12,.975);
      #include <opaque_fragment>
   `,
      )
  }
  return cover
}
// Single type plate for all screens. Keep the type and tick marks in
// mipmaps. The sweep and local transponder are computed in the shader.
function enamelCharts(site) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 768
  const g = canvas.getContext('2d')
  const ice = '#84dfe6',
    soft = '#36627a',
    gold = '#eead62',
    paper = '#bdd8cb',
    background = '#031323'
  function line(x, y, u, v, shade, w = 1) {
    g.strokeStyle = shade
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(u, v)
    g.stroke()
  }
  function words(label, x, y, size, shade = paper) {
    g.font = '600 ' + size + 'px monospace'
    g.fillStyle = shade
    g.fillText(label, x, y)
  }
  function circle(x, y, r, stroke, w = 1) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.lineWidth = w
    g.strokeStyle = stroke
    g.stroke()
  }
  function header(title) {
    g.fillStyle = background
    g.fillRect(0, 0, 512, 384)
    words(title, 25, 28, 16)
    words('A-0' + (site + 1), 421, 28, 17, gold)
    line(24, 42, 488, 42, soft, 2)
  }
  function ring() {
    header('APPROACH    /    232 M')
    const x = 192,
      y = 192
    for (let n = 0; n < 72; n++) {
      const a = (n * Math.PI) / 36,
        dx = Math.cos(a),
        dy = Math.sin(a)
      const d = n % 9 === 0 ? 128 : n % 3 === 0 ? 132 : 138
      line(x + d * dx, y + d * dy, x + 141 * dx, y + 141 * dy, ice, n % 3 === 0 ? 2 : 1)
    }
    for (let m = 1; m < 4; m++) circle(x, y, m * 42, soft, 1.5)
    for (let n = 0; n < 8; n++) {
      const a = (Math.PI * n) / 4
      line(x, y, x + 122 * Math.cos(a), y + 122 * Math.sin(a), soft)
    }
    for (const [sx, sz, label] of [
      [0, 0, 'A'],
      [-76, -38, 'T'],
      [74, -42, 'H'],
      [30, 76, 'C'],
    ]) {
      const u = x + (sx * 356) / 232,
        v = y + (sz * 374) / 232
      circle(u, v, sx ? 4 : 11, ice, 1.65)
      words(label, u + 7, v - 9, 11, gold)
    }
    for (const [n, s] of ['PAD', 'TOWER', 'HANGAR', 'HALL'].entries()) {
      const h = 81 + 61 * n
      words('0' + (n + 1), 356, h, 15, ice)
      words(s, 392, h, 17)
      line(357, h + 9, 481, h + 9, soft, 1)
      for (let k = 0; k < 17; k++)
        line(359 + 7 * k, h + 21, 361 + 7 * k, h + 21, k < 14 - n * 3 ? ice : soft, 5)
    }
    words('LOCAL    /   APRON', 26, 360, 15, gold)
    words('PLAN', 427, 360, 14, ice)
  }
  function board() {
    header('GROUND    /    MOVEMENTS')
    for (const [i, s] of [
      'APRON',
      'HANGAR',
      'FUELLING',
      'DISPATCH',
      'TRANSFER',
      'FREIGHT',
      'SERVICE',
    ].entries()) {
      const h = 77 + 39 * i
      line(23, h + 12, 485, h + 12, soft)
      words('0' + (i + 1), 27, h, 17, ice)
      words(s, 79, h, 18, paper)
      words('ABCACAB'[i] + '  /  0' + (1 + (i % 3)), 249, h, 16, soft)
      for (let k = 0; k < 12; k++) {
        const wide = (i * 3 + 7 * k) % 11
        line(386 + k * 8, h - 11, 386 + k * 8, h - 1, wide < 3 ? soft : wide < 9 ? ice : gold, 5)
      }
    }
    words('SURVEY    PORT', 25, 360, 14, gold)
    line(327, 354, 473, 354, soft, 2)
  }
  function profile() {
    header('SURFACE    /    CLEARANCE')
    for (let i = 0; i < 12; i++) line(38 + i * 38, 78, 38 + i * 38, 309, soft)
    for (let i = 0; i < 7; i++) line(36, 78 + i * 38, 462, 78 + i * 38, soft)
    for (let i = 0; i < 66; i++) {
      const h = 276 - Math.pow(Math.abs(Math.sin(i * 0.083)), 2) * 68 + Math.cos(i * 0.331) * 11
      line(39 + i * 6.43, h, 39 + i * 6.43, 309, i % 3 ? ice : soft, 3)
    }
    line(36, 114, 462, 254, gold, 3)
    words('4.4 M    /    DECK', 25, 357, 16, gold)
  }
  g.save()
  ring()
  g.restore()
  g.save()
  g.translate(512, 0)
  board()
  g.restore()
  g.save()
  g.translate(0, 384)
  profile()
  g.restore()
  g.save()
  g.translate(512, 384)
  g.fillStyle = background
  g.fillRect(0, 0, 512, 384)
  words('LIFT', 41, 221, 74)
  words('A-0' + (site + 1), 287, 221, 57, ice)
  line(41, 245, 467, 245, gold, 7)
  g.restore()
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.name = 'Tower / panel type'
  texture.anisotropy = 4
  return texture
}

// Board coordinates are in the level's own frame. The pip on the upper
// scope uses the same local flight datum as the lights on the apron.
const repeater = `
uniform float roomTime,night;
uniform vec3 traffic;
float dash(float d,float w,float aa){
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}
uniform sampler2D boardface, grain, vents;
uniform vec3 skinReady,brushReady;
vec3 drawBoard(vec3 p,float sector,float upper,float aa){
  vec2 point=p.xy-vec2(.0,1.601);
  bool lift=p.y>2.184;
  bool plot=upper>.5&&sector!=3.&&sector!=8.&&sector!=12.;
  vec2 tile=plot?vec2(0.,1.):mod(sector,3.)==1.?vec2(0.):vec2(1.);
  vec2 uv=point/vec2(1.439,1.026)+.5;
  if(lift){
     tile=vec2(1.,.0);
     uv=vec2(p.x/.665,(p.y-2.299)/.444)+.5;
  }
  vec3 ink=texture2D(boardface,(tile+clamp(uv,.004,.996))*.5).rgb;
  if(lift)return ink*1.89;
  if(plot){
    vec2 r=point+vec2(.179875,.0);
    float az=atan(r.y,r.x);
    float cursor=mod(roomTime*.965-az+6.283185,6.283185);
    float sweep=exp2(-4.9*cursor);
    float cut=1.-smoothstep(.385-aa,.385+aa,length(r));
    float mark=length(r-traffic.xy);
    float size=.018+.004*sin(roomTime*2.43);
    ink+=vec3(.019,.378,.427)*(.059+sweep)*cut;
    ink+=vec3(2.69,.79,.098)*(1.-smoothstep(size-aa,size+aa,mark));
    ink+=vec3(.72,.418,.083)*dash(mark-.042,.003,aa);
  }
  ink+=vec3(.004,.018,.028);
  return ink;
}
float pool(vec3 point,vec3 source,vec3 normal){
  vec3 d=source-point;
  return (.28+.72*max(0.,dot(normalize(d),normal)))/(1.+dot(d,d)*.96);
}
`

function dutyLight(night, roomTime, traffic, boardface, bind, azimuth) {
  const skin = new T.MeshBasicMaterial({ vertexColors: true })
  skin.name = 'Tower / duty decks'
  skin.customProgramCacheKey = () => 'watch-decks-1'
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      night,
      roomTime,
      traffic,
      boardface,
      azimuth,
      grain: bind.swBrushed,
      vents: bind.swRecess,
      skinReady: bind.swFinish,
      brushReady: bind.swJoinery,
    })
    // At grazing angles an MSAA pixel centre can lie outside a narrow
    // rail. Sampling depth inside coverage keeps the rail behind the roof.
    for (const stage of ['vertex', 'fragment']) {
      const key = 'logdepthbuf_pars_' + stage
      const src = T.ShaderChunk[key].replace(
        'varying float vFragDepth',
        'centroid varying float vFragDepth',
      )
      s[stage + 'Shader'] = s[stage + 'Shader'].replace('#include <' + key + '>', src)
    }
    const v = 'centroid varying vec3 station,fixture; varying vec2 role;\n'
    s.vertexShader =
      v +
      'attribute float device; uniform vec3 azimuth[11];\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       station=position;
       fixture=normal;
       vec3 turn=azimuth[gl_InstanceID];
       transformed.xz=mat2(turn.y,-turn.x,turn.x,turn.y)*position.xz;
       role=vec2(device,turn.z);
    `,
      )
    s.fragmentShader =
      v +
      repeater +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
       float mode=role.x,sector=floor(role.y+.5);
       float upper=step(32.77,station.y);
       vec3 p=station-vec3(0.,mix(29.421,33.293,upper),mix(10.26,11.31,upper));
       vec3 n=normalize(fixture);
       float cap=mix(2.688,3.113,upper);
       float choose=fract(sector*.387+upper*.18);
       float shift=mix(.24,1.,smoothstep(.021,.411,choose));
       float warm=clamp(.43+.289*upper+.582*sin(sector*1.839+upper*.78),.0,1.);
       vec3 stripe=mix(vec3(.487,.841,1.14),vec3(1.31,.654,.294),warm);
       float aa=clamp(max(length(dFdx(p)),length(dFdy(p))),.0005,.125);
       if(mode>2.5){
         if(p.z< -2.76)outgoingLight=drawBoard(p,sector,upper,aa)*1.61*shift;
         else outgoingLight=vec3(.053,.431,.519)*(.76+.28*sin(32.*p.y));
       }else if(mode>1.5){
         float diffuser=step(cap-.48,p.y);
         vec3 tint=mix(diffuseColor.rgb,stripe,diffuser);
         outgoingLight=tint*mix(1.29,1.574,diffuser)*shift;
       }else{
         vec3 source=vec3(1.046,cap-.357,-.701);
         float caseLight=pool(p,source,n)+pool(p,vec3(-source.x,source.yz),n);
         float scope=pool(p,vec3(.0,1.621,-3.379),n);
         float glass=(.24+.76*max(.0,n.z))*(1.-night)*smoothstep(-5.8,.58,p.z);
         vec3 room=vec3(.093,.134,.166)+vec3(.522,.596,.741)*glass;
         float bay=pool(p,vec3(0.,2.147,-3.18),n);
         room+=shift*(2.33*caseLight*stripe+vec3(.118,.684,.936)*scope);
         room+=vec3(1.31,.727,.365)*bay*(.314+.974*shift);
         vec3 body=diffuseColor.rgb;
         float ceiling=smoothstep(cap-.326,cap-.05,p.y);
         vec3 axis=abs(n);
         vec2 map=axis.y>max(axis.x,axis.z)?p.xz:axis.x>axis.z?p.zy:p.xy;
         map+=vec2(12.17,24.1)+vec2(.159,.083)*sector;
         float worn=0.,cut=0.;
         if(skinReady.z>.5){
            vec3 groove=texture2D(vents,map*.176).rgb;
            cut=clamp(dot(groove,vec3(.24,.62,.14))-.229,-.18,.16);
         }
         if(brushReady.x>.5){
            vec3 metal=texture2D(grain,map*.727).rgb;
            worn=clamp(dot(metal,vec3(.24,.62,.14))-.585,-.17,.147);
         }
         float tray=1.-smoothstep(-1.86,-.15,p.z);
         float shadow=clamp(.58+1.12*caseLight-.317*ceiling,.34,1.);
         body*=mix(vec3(.737,.836,.874),vec3(.93,.749,.522),warm*.59);
         body*=clamp(.903+worn*2.13+cut*(1.62+.631*tray),.253,1.435);
         body*=1.-.388*ceiling;
         float contrast=mix(.396,.818,shift)*mix(.69,1.,smoothstep(.18,.954,p.y));
         // Ridges on the backs of the fixtures catch the glazed slot.
         vec3 bevel=vec3(1.,.93,.76)*max(0.,n.y)*(.025+.48*max(0.,worn));
         outgoingLight=(body*room*shadow+bevel)*contrast;
         outgoingLight+=stripe*(.012+.044*ceiling)*caseLight*shift;
         outgoingLight+=vec3(.107,.045,.020)*bay*shift*smoothstep(.421,1.28,p.y);
         outgoingLight+=vec3(.063,.081,.092)*cut*caseLight;
         outgoingLight=max(outgoingLight,vec3(.0001));
       }
       #include <opaque_fragment>
    `,
      )
  }
  return skin
}

// A fly-by, belly zoom and the wet-apron reflection can see completely
// different parts of the same floor. Compact per view, after the camera
// is known, without changing a shared instance buffer between passes.
function visibleRooms(room, slots, azimuth, lip) {
  const part = room.geometry
  part.computeBoundingBox()
  const turn = new T.Matrix4(),
    frustum = new T.Frustum(),
    eye = new T.Vector3()
  const cells = slots.map((i) => {
    const angle = (i * Math.PI) / 8
    turn.makeRotationY(angle)
    const box = part.boundingBox.clone().applyMatrix4(turn)
    return { i, s: Math.sin(angle), c: Math.cos(angle), box }
  })
  part.instanceCount = 0
  const height = part.boundingBox.getCenter(new T.Vector3()).y
  part.boundingSphere = new T.Sphere(new T.Vector3(0, height, 0), lip + 0.36)
  const frame = new T.Matrix4()
  room.onBeforeRender = (_gl, _scene, camera) => {
    frame.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(room.matrixWorld)
    frustum.setFromProjectionMatrix(frame, camera.coordinateSystem, camera.reversedDepth)
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(frame.copy(room.matrixWorld).invert())
    const r = Math.hypot(eye.x, eye.z)
    // The inner equipment wall closes a cylinder of radius 5.8 m.
    // Only reject when even the outermost corner lies behind the core.
    const limit =
      camera.isPerspectiveCamera && r > lip
        ? r * Math.cos(Math.acos(5.8 / r) + Math.acos(5.8 / lip) + 0.236)
        : -r - 1
    // Project the tapered sector onto the solid visor or floor between
    // the eye and the room. For a given azimuth the projected outline is
    // convex. Check both end radii at both heights before hiding a bay.
    const [low, high] = lip > 12 ? upper : lower
    const sill = lip > 12 ? 11.31 : 10.26
    const below = eye.y < low - 0.08,
      above = eye.y > high + 0.08
    const plane = below ? low - 0.02 : high + 0.02
    const radius = below ? sill + 0.105 : lip + 0.165
    const cross = camera.isPerspectiveCamera && (below || above) && (r > lip || eye.y > 39.5 || eye.y < 24)
    const cos = Math.cos(0.225),
      sin = Math.sin(0.225)
    const t0 = cross ? (eye.y - plane) / (eye.y - low) : 0,
      t1 = cross ? (eye.y - plane) / (eye.y - high) : 0
    function covered(t, d, radial) {
      const k = 1 - t
      return (k * r) ** 2 + (t * d) ** 2 + 2 * k * t * d * radial < radius * radius
    }
    let n = 0
    for (const { i, s, c, box } of cells) {
      const dot = eye.x * s + eye.z * c
      if (dot < limit || !frustum.intersectsBox(box)) continue
      if (cross) {
        const radial = dot > cos * r ? r : dot * cos + Math.abs(eye.x * c - eye.z * s) * sin
        if (
          covered(t0, sill + 0.04, radial) &&
          covered(t1, lip + 0.04, radial) &&
          covered(t0, 5.78, radial) &&
          covered(t1, 5.78, radial)
        )
          continue
      }
      azimuth.value[n++] = s
      azimuth.value[n++] = c
      azimuth.value[n++] = i
    }
    part.instanceCount = n / 3
  }
}

function rooms(stock, skin) {
  const ring = new T.Group()
  ring.name = 'Tower / approach control'
  ring.position.set(-76, 0, -38)
  for (const [name, { pos, nrm, col, code, index }] of stock) {
    const part = new T.InstancedBufferGeometry()
    part.setAttribute('position', new T.BufferAttribute(pos, 3))
    part.setAttribute('normal', new T.BufferAttribute(nrm, 3, true))
    part.setAttribute('color', new T.BufferAttribute(col, 3, true))
    const mode = Uint8Array.from({ length: code.length / 2 }, (_, i) => code[2 * i])
    part.setAttribute('device', new T.BufferAttribute(mode, 1))
    part.setIndex(new T.BufferAttribute(index, 1))
    const aisles = name.startsWith('tracon') ? [0, 3, 7, 10, 14] : [1, 2, 6, 9, 12, 14]
    const slots = Array.from({ length: 16 }, (_, i) => i).filter(
      (i) => aisles.includes(i) === name.endsWith('-lift'),
    )
    const azimuth = { value: new Float32Array(33) }
    const room = new T.Mesh(part, skin(azimuth))
    room.name = 'Tower / ' + name
    visibleRooms(room, slots, azimuth, levels[name][2])
    ring.add(room)
  }
  return ring
}

export function watchroom(group, panes, sky, night, matrix, bind) {
  const cover = floatGlass(sky, night, matrix)
  const board = { value: null }
  let shown = -1
  const time = { value: 0 },
    target = { value: new T.Vector3() }
  const interior = (azimuth) => dutyLight(night, time, target, board, bind, azimuth)
  const opaque = panes.material
  let room,
    pending,
    closed = false
  const show = (visible) => {
    room.visible = visible
    panes.material = visible ? cover : opaque
    panes.renderOrder = visible ? 2 : 0
    panes.castShadow = !visible
  }
  function start() {
    if (closed) return
    if (!pending)
      pending = floorPlans()
        .then((stock) => {
          if (closed) return false
          room = rooms(stock, interior)
          group.add(room)
          show(false)
          return true
        })
        .catch(() => false)
    return pending
  }
  function pose(distance, t, site) {
    if (distance < 960) start()
    if (!room) return
    show(distance < (room.visible ? 603 : 554))
    if (!room.visible) return
    time.value = t || 0
    if (shown !== site) {
      board.value?.dispose()
      board.value = enamelCharts(site)
      shown = site
    }
    target.value.setFromMatrixPosition(matrix.value)
    target.value.set(target.value.x / 232, -target.value.z / 232, target.value.y)
    const r = Math.hypot(target.value.x, target.value.y)
    if (r > 0.37) {
      target.value.x *= 0.37 / r
      target.value.y *= 0.37 / r
    }
  }
  function dispose() {
    closed = true
    if (room) {
      show(false)
      group.remove(room)
      for (const inst of room.children) {
        inst.geometry.dispose()
        inst.material.dispose()
      }
      room = null
    }
    board.value?.dispose()
    cover.dispose()
  }
  return { start, pose, glass: cover, dispose }
}
