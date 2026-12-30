import { hangar, splitCab } from './freightbay.js'
import { splitLantern, watchroom } from './watchroom.js'
import { millYard } from './millworks.js'
import { hasLanding } from './geodesy.js'
import { frost } from './snowfall.js'
import { airportLights, terminalFinish } from './terminalfinish.js'
import * as T from 'three'
import { decode } from './keel.js'
import { submesh } from './rotors.js'
import { passengers } from './passengers.js'
import { dutyWatch } from './marshal.js'
import { waitingMesh, stopClocks } from './wayside.js'
import { carAxles, carModels } from './airside.js'
import { wheelHistory, tyreWater } from './rainmirror.js'
import { modelRequest } from './modelrequest.js'
import { rangeBearing, entryFix } from './crust.js'
import { apronWidth, padMarkings } from './padmarkings.js'
import { chartMatrix } from './underfoot.js'
import { lenses, fieldLights } from './approachlights.js'
import { arrivalBoard, fieldPlates } from './fieldplates.js'
import { gravel } from './gravel.js'

let source
export function portMesh() {
  if (source) return source
  source = Promise.all([
    modelRequest(new URL('./media/descent/rangeport.bin', import.meta.url), (r) => r.arrayBuffer()),
    modelRequest(new URL('./media/descent/rangeport.json', import.meta.url), (r) => r.json()),
  ])
    .then(([data, rig]) => {
      const { layers, wear } = decode(data, null)
      // Building exports reserve the paint mask for reflective glazing.
      layers[0].setAttribute('pane', new T.BufferAttribute(wear, 1, true))
      let total = 0
      const set = new Map(), tower = []
      for (const part of rig.parts) {
        const light = !!part.light
        const name = ['radar', 'hoist', 'cloche', 'tracking'].includes(part.group) ? part.group : 'shore'
        const key = name + Number(light)
        if (!set.has(key)) set.set(key, { name, light, indices: [] })
        const [offset, size] = part.light || part.steel
        total += size / 3
        const arr = layers[+light].index.array
        const list = set.get(key).indices
        if (!light && part.group === 'tower') tower.push([list.length, list.length + size])
        for (let i = offset; i < offset + size; i++) list.push(arr[i])
      }
      if (total !== rig.triangles) throw Error('测站设施版本不符')
      const wall = set.get('shore0')
      const panes = wall && splitLantern(layers[0], rig.scale, wall.indices, tower)
      if (panes) set.set('lantern0', { name: 'lantern', light: false, indices: panes })
      const cab = wall && splitCab(layers[0], rig.scale, wall.indices)
      if (cab) set.set('tug0', { name: 'tug', light: false, indices: cab })
      const pieces = []
      for (const { name, light, indices } of set.values()) {
        const pivot = new T.Vector3(...(rig.units[name] || [0, 0, 0]))
        const layer = layers[+light]
        layer.setIndex(indices)
        const geometry = submesh(layer, 0, indices.length, pivot.clone().divideScalar(rig.scale))
        geometry.scale(rig.scale, rig.scale, rig.scale)
        pieces.push({
          geometry,
          pivot,
          name,
          light,
          signs: name === 'shore' && !light ? rig.signs : undefined,
          data: light ? lenses(geometry, name === 'radar' || name === 'tracking') : null,
        })
      }
      layers.forEach((g) => g.dispose())
      return pieces
    })
    .catch((e) => {
      source = null
      throw e
    })
  return source
}
function closePaint(t) {
  t?.dispose()
  t?.image?.close?.()
}

function localMarkings(data) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = apronWidth
  padMarkings(canvas, data)
  return new T.CanvasTexture(canvas)
}

export function surveyPort(c, pieces, upload, sky, cars, apron, suit, travellers) {
  const root = new T.Group(),
    group = new T.Group()
  root.matrixAutoUpdate = false
  root.add(group)
  const shelters = []
  const clocks = pieces.some((p) => p.name === 'waiting') ? stopClocks() : null
  if (clocks) group.add(clocks.mesh)
  const cabin = travellers && passengers(travellers, sky, group)
  const watch = suit && dutyWatch(suit, sky, group)
  const fleet = cars && carModels(cars, sky)
  if (fleet) for (const { root } of fleet.vehicles) group.add(root)
  const history = [wheelHistory(), wheelHistory()]
  const plumes =
    fleet && sky?.storm && sky.starTime && [0, 7].includes(c.terrain) && c.chart.gravity > 0
      ? fleet.vehicles.map((car, i) =>
          tyreWater(car.root, carAxles[i], i ? -44.45 : 47.55, c.chart.gravity, sky),
        )
      : null
  function groundCrew(i, at, h, state, zoom) {
    if (!fleet) return
    const distance =
      i < 0 ? Infinity : Math.hypot(h - c.chart.sites[i].h, rangeBearing(at, c.chart.sites[i].at, c.R).range)
    for (const mesh of shelters) mesh.visible = distance / zoom < 2630
    clocks?.paint(i, state, distance / zoom)
    watch?.pose(i, state, distance / zoom, field.night.value)
    cabin?.pose(i, state, distance / zoom, field.night.value)
    fleet.vehicles.forEach((car, j) => {
      const q = distance < 1700 && state.service?.find((v) => v.id === i * 2 + j + 1)
      car.root.visible = !!q
      history[j].mark(sky?.starTime?.value, q)
      if (!q) {
        apron?.[j].set(1e4, 1e4, 0, 1)
        return
      }
      car.pose(q, distance / zoom)
      plumes?.[j].run(q, distance / zoom)
      apron?.[j].set(q.x, q.z, Math.sin(q.turn), Math.cos(q.turn))
    })
  }
  const steel = new T.MeshStandardMaterial({ metalness: 0.33, roughness: 0.61, vertexColors: true })
  const yardFrame = { value: new T.Matrix4() }
  const freight = hangar(group, steel)
  const finish = terminalFinish(steel, c.terrain)
  steel.name = 'Concourse / cladding and frames'
  steel.onBeforeCompile = (s) => {
    frost(s, sky?.flurry, 'hangar')
    s.uniforms.yardFrame = yardFrame
    s.uniforms.night = field.night
    s.uniforms.airLine = sky?.mist || { value: new T.Vector3(0.54, 0.64, 0.69) }
    s.uniforms.airTop = sky?.upper || { value: new T.Vector3(0.22, 0.45, 0.62) }
    s.uniforms.portSun = sky?.daylight || { value: new T.Vector3(0, 1, 0) }
    s.uniforms.showers = sky?.storm || { value: new T.Vector4() }
    s.uniforms.scree = { value: gravel() }
    s.vertexShader =
      'attribute float pane; uniform mat4 yardFrame; varying vec3 canopyLocal; varying float glazing; varying vec3 factory;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n canopyLocal=position; vec4 panelWorld=vec4(position,1.);\n#ifdef USE_INSTANCING\n panelWorld=instanceMatrix*panelWorld;\n#endif\nfactory=(yardFrame*modelMatrix*panelWorld).xyz;glazing=pane;',
      )
    s.fragmentShader =
      'uniform float night; uniform sampler2D scree; varying vec3 factory; varying vec3 canopyLocal; varying float glazing; uniform vec3 airLine,airTop,portSun; uniform vec4 showers;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 snap=abs(normalize(cross(dFdx(factory),dFdy(factory))));
      float bayExposure=shedWeather(factory);
      vec3 grain=mix(canopyLocal,factory,bayExposure);
      vec2 wall=snap.y>.59?grain.xz:snap.x>.61?grain.zy:grain.xy;
      float grit=texture2D(scree,wall*.11).r;
      float fine=texture2D(scree,wall*.44).r;
      vec2 cell=wall*vec2(.72,1.27);
      vec2 edge=abs(fract(cell)-.5)*2.;
      float joint=smoothstep(.93,1.,max(edge.x,edge.y))*(1.-smoothstep(.0,.38,length(fwidth(cell))));
      #ifdef SHUTTLE_CANOPY
        if(canopyLocal.y<.327 && snap.y>.74){
          vec2 square=(canopyLocal.xz+vec2(.23,.352))*vec2(.75,.751);
          vec2 tile=abs(fract(square)-.5)*2.;
          joint=smoothstep(.96,1.,max(tile.x,tile.y))*(1.-smoothstep(.045,.188,length(fwidth(square))));
        }else joint=0.;
      #endif
      // Keep the concrete courses off tyres, door hardware and rolling stock.
      joint*=mix(1.,bayExposure,smoothstep(.43,.52,factory.y));
      float film=showers.z*(.44+.51*snap.y)*(1.-glazing)*bayExposure;
      diffuseColor.rgb*=1.-.31*film;
      float drip=(texture2D(scree,wall*vec2(.22,.032)).x-.47)*(.11+.32*film);
      diffuseColor.rgb*=.846+.27*grit+.15*fine-(.292*joint+drip)*(1.-glazing);
      diffuseColor.rgb*=.61+.39*smoothstep(.02,2.5,factory.y);
    `,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
       #include <roughnessmap_fragment>
       roughnessFactor=mix(clamp(.65+.24*(grit-.6)+.18*joint,.31,.91),.194+fine*.117,film);
       roughnessFactor=mix(roughnessFactor,.135,glazing);
      `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
       #include <metalnessmap_fragment>
       metalnessFactor=mix(.26, .043, glazing);
      `,
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `      #include <emissivemap_fragment>
      // The room behind the façade remains visible through the tinted
      // pane. Sky reflection grows towards grazing incidence.
      vec3 eye=normalize(vViewPosition);
      vec3 bounce=normalize((vec4(reflect(-eye,normal),0.)*viewMatrix).xyz);
      float incidence=pow(1.-clamp(dot(normal,eye),0.,1.),4.);
      float dusk=1.-night;
      vec3 skyL=mix(airLine*airLine,airTop*airTop,clamp(bounce.y*1.6,0.,1.));
      float reflection=smoothstep(-.195,.41,bounce.y);
      float valley=texture2D(scree,vec2((bounce.x-bounce.z)*.052,.23)).x;
      vec3 skyline=mix(vec3(.049,.064,.055)*(.27+.73*dusk),skyL,smoothstep(-.038,.044,bounce.y-.11*valley));
      vec3 reflectionColor=mix(skyline,skyL,incidence*.42);
      if(glazing>.5){
        float edgeLight=pow(max(0.,dot(bounce,portSun)),114.);
        float panel=fract(factory.y*.303+eye.y*.29);
        float rib=.36+.64*smoothstep(.06,.29,panel)*(1.-smoothstep(.88,.97,panel));
        vec2 behind=vec2(factory.x+factory.z+eye.x*.87,factory.y+eye.y*.67);
        float blind=texture2D(scree,behind*.05).r;
        vec3 occupied=mix(vec3(.116,.265,.44),vec3(.88,.586,.311),smoothstep(.37,.74,blind));
        float beam=pow(max(.0,1.-abs(panel-.75)*7.),2.);
        totalEmissiveRadiance+=occupied*(.038+night*.41)*(.37+blind)*(.16+.38*rib+.52*beam);
        totalEmissiveRadiance+=reflectionColor*vec3(.63,.79,.982)*(.31+.62*incidence);
        totalEmissiveRadiance+=vec3(.87,.835,.7)*edgeLight*.67*dusk;
      }else{
        float skyFactor=(.027+.082*incidence)*(.19+.81*reflection);
        totalEmissiveRadiance+=reflectionColor*(skyFactor*(.31+.69*grit)+film*(.045+.27*incidence));
      }
      vec2 q=factory.xz;
      // Light from the two rows of work lamps and the high door strip.
      // Evaluate in hall space so the shafts follow the radial approach.
      vec2 bay=q-vec2(74.,-42.);
      if(dot(bay,bay)<414. && factory.y<15.){
         vec2 lengthwise=normalize(vec2(44.,-10.));
         vec2 crosswise=vec2(-lengthwise.y,lengthwise.x);
         vec2 local=vec2(dot(bay,lengthwise),dot(bay,crosswise));
         float walls=1.-smoothstep(9.05,10.67,abs(local.y));
         float volume=walls*(1.-smoothstep(8.6,10.1,local.x))*smoothstep(-15.,-9.2,local.x)
                        *(1.-smoothstep(10.5,13.,factory.y));
         float pointLight=0.;
         for(int k=0;k<2;k++){
            float position=clamp(floor((local.x+8.6)/3.79+.5)*3.79-8.6,-8.6,6.56);
            vec2 axis=lengthwise*position+crosswise*((float(k)*2.-1.)*8.52);
            vec3 delta=vec3(axis.x-bay.x,9.82-factory.y,axis.y-bay.y);
            float lambert=max(0.,dot(normal,normalize(mat3(viewMatrix)*delta)));
            pointLight+=(.19+.81*lambert)*121./(17.+dot(delta,delta));
         }
         float stripe=exp2(-.044*pow(abs(local.x+12.43),2.))*walls*(1.-smoothstep(8.,11.,factory.y));
         vec3 lamps=vec3(1.,.754,.527)*(.86*stripe+.67*pointLight*volume)+vec3(.35,.53,.78)*volume*.6;
         totalEmissiveRadiance+=lamps*(diffuseColor.rgb*.96+vec3(.014,.013,.012));
      }
      // Warm concourse lights and a cooler pool under the outer canopy.
      vec2 terminal=q-vec2(30.,76.);
      if(dot(terminal,terminal)<442.){
        vec2 ref=vec2(dot(terminal,normalize(vec2(76.,-30.))),dot(terminal,normalize(vec2(30.,76.))));
        float lobby=exp2(-.047*pow(abs(ref.y+7.),2.))*(1.-smoothstep(4.7,10.1,factory.y));
        float boarding=exp2(-.166*abs(ref.x)-.43*abs(ref.y+12.5))*(1.-smoothstep(4.2,6.3,factory.y));
        float pool=.26+.74*pow(abs(cos(.802*ref.x)),5.);
        float openRoom=(1.-smoothstep(9.15,10.17,abs(ref.y)))*(1.-smoothstep(13.88,15.74,abs(ref.x)));
        float aisle=smoothstep(.61,1.24,factory.y)*(1.-smoothstep(5.69,6.14,factory.y));
        float upper=smoothstep(5.82,6.22,factory.y)*(1.-smoothstep(10.91,14.22,factory.y));
        float ceiling=exp2(-.117*pow(abs(factory.y-5.68),2.));
        float lightwell=exp2(-.197*abs(ref.x)-.112*abs(ref.y));
        vec3 indirect=vec3(.656,.816,1.)*upper*(.434+1.42*lightwell)
           +vec3(1.,.688,.356)*aisle*(.715+.71*ceiling+.55*pool);
        totalEmissiveRadiance+=indirect*openRoom*(diffuseColor.rgb+.035)*(.51+.72*night)*(1.-glazing*.63);
        totalEmissiveRadiance+=(vec3(1.,.658,.314)*lobby*pool+vec3(.266,.648,1.)*boarding)
              *(.684+1.6*night)*(diffuseColor.rgb+.042);
      }
      // Four growing racks with overhead lights, behind transparent glass.
      vec2 greenhouse=q-vec2(-68.,47.);
      if (dot(greenhouse,greenhouse)<286.) {
        vec2 lengthwise=normalize(vec2(36.,-16.));
        vec2 garden=vec2(dot(greenhouse,lengthwise),dot(greenhouse,vec2(-lengthwise.y,lengthwise.x)));
        float crop=1.-smoothstep(5.71,9.14,abs(garden.x+.91));
        float bare=1.-smoothstep(6.62,8.31,abs(garden.y));
        float overhead=.6+.45*cos((abs(garden.y)-2.21)*1.671);
        float box=smoothstep(3.81,4.83,factory.y)*(1.-smoothstep(8.62,10.13,factory.y));
        float pool=crop*bare*box*overhead;
        vec3 grow=vec3(1.11,1.,.712);
        totalEmissiveRadiance+=pool*(grow*(diffuseColor.rgb*2.49+vec3(.041))+.012);
        totalEmissiveRadiance+=night*glazing*vec3(.028,.134,.115);
      }
      vec3 wash=vec3(.0);
      if(night>.001){
        float tower=length(q-vec2(-76.,-38.));
        float head=1.-smoothstep(2.6,7.,abs(factory.y-31.));
        wash+=vec3(.18,.54,.84)*(1.-smoothstep(13.,17.,tower))*(.145+.85*head);
        vec2 door=(q-vec2(60.,-42.))*vec2(.54,1.);
        float gate=exp2(-.023*dot(door,door));
        wash+=vec3(.95,.54,.19)*gate*(.12+.88*smoothstep(.0,11.,factory.y));
        vec2 dish=q-vec2(.0,-90.);
        wash+=vec3(.32,.53,.97)*(.31+.23*smoothstep(12.,22.,factory.y))*exp2(-.004*dot(dish,dish));
        // Lamps on the catwalks face down the service ladders.
        vec2 tanks=q-vec2(83.,29.);
        if (dot(tanks,tanks)<300.) {
          vec2 localTank=mat2(.99716,.07526,-.07526,.99716)*tanks;
          vec2 delta=localTank-vec2(2.,5.);
          float height=16.1;
          if (localTank.y<0.) {
             delta=localTank-(localTank.x<-.92?vec2(-6.,-6.21):vec2(4.,-5.95));
             height=localTank.x<-.92?11.75:14.2;
          }
          vec2 outward=normalize(delta+vec2(.001));
          float lamps=pow(abs(outward.x*outward.x-outward.y*outward.y),6.);
          float skirt=smoothstep(.05,.69,factory.y/height)*(1.-smoothstep(height-3.,height-.6,factory.y));
          wash+=vec3(1.,.683,.332)*(.19+.52*lamps)*skirt;
          wash+=vec3(.36,.53,.81)*(.21+.32*smoothstep(.78,1.,factory.y/height));
        }
        vec2 pier=q-vec2(-67.,36.);
        wash+=vec3(.23,.52,.74)*.48*exp2(-.012*dot(pier,pier));
        wash+=vec3(.17,.52,.81)*.41*exp2(-.19*abs(length(q)-36.));
        totalEmissiveRadiance+=night*wash*diffuseColor.rgb;
        #ifdef SHUTTLE_CANOPY
          // Integrate four facing elements per soffit strip in the shelter
          // frame. The pools stay on the pavement during a terrain rebase.
          vec3 panelN=normalize(cross(dFdx(canopyLocal),dFdy(canopyLocal)));
          float irradiance=0.;
          for(int strip=0;strip<2;strip++){
             vec2 head=strip==0?vec2(2.746,3.048):vec2(4.876,2.913);
             for(int l=0;l<4;l++){
                vec3 emitter=vec3(head,-5.461+float(l)*1.119)-canopyLocal;
                float rec=1./(.634+dot(emitter,emitter));
                // The seats overhang the rail. Weight their projected
                // shadows by each light's distance and its line of sight.
                float clearLamp=1.;
                if(canopyLocal.y<.57){
                  vec2 hit=canopyLocal.xz+emitter.xz*((.713-canopyLocal.y)/emitter.y);
                  vec2 seat=abs(hit-vec2(5.536,-3.817))-vec2(.31,1.693);
                  float edgeSeat=max(seat.x,seat.y);
                  clearLamp=.064+.936*smoothstep(-.052,.119,edgeSeat);
                }
                irradiance+=clearLamp*max(.0,dot(emitter,panelN))*max(.0,emitter.y)*rec*rec;
             }
          }
          vec3 route=canopyLocal-vec3(5.224,1.639,-1.073);
          float boardLobe=abs(dot(route.xz,vec2(.362,.932)));
          float signage=boardLobe*max(.0,-dot(panelN,route))/pow(.8+dot(route,route),2.);
          float foot=1.;
          if(canopyLocal.y<.272){
             vec2 base=abs(canopyLocal.xz-vec2(5.44,-3.8145));
             vec2 bench=max(vec2(0.),vec2(base.x-.27,abs(base.y-1.5075)-.111));
             vec2 signAt=canopyLocal.xz-vec2(5.224,-1.073);
             vec2 post=max(vec2(0.),abs(mat2(.932,.362,-.362,.932)*signAt)-vec2(.692,.182));
             foot-=.932*exp2(-38.*min(dot(post,post),dot(bench,bench)));
          }
          vec3 reflected=diffuseColor.rgb+.027;
          vec3 warm=irradiance*vec3(1.,.674,.361)*2.596;
          totalEmissiveRadiance+=foot*reflected*(warm+vec3(.38,.977,.893)*signage)*(.146+.886*night);
        #endif
      }
`,
    )
    finish.apply(s)
    freight.apply(s)
  }
  // Three defines USE_INSTANCING for vertex programs. The matching
  // fragment program needs an explicit flag for local lighting.
  const waitingSteel = steel.clone()
  waitingSteel.onBeforeCompile = steel.onBeforeCompile
  waitingSteel.defines = { ...steel.defines, SHUTTLE_CANOPY: 1 }
  const shell = steel.clone()
  shell.onBeforeCompile = steel.onBeforeCompile
  shell.transparent = true
  shell.opacity = 0.37
  const lights = airportLights()
  const plates = fieldPlates(pieces.flatMap((x) => x.signs || []))
  if (plates) group.add(plates.mesh)
  const board = arrivalBoard(c, pieces.find((p) => p.display)?.display)
  if (board) group.add(board.mesh)
  const rotor = [],
    tracker = []
  let hoist, control
  // The coarse shell is still fitted at compile time. Submit the clear
  // glass with the exact same attributes, without another live draw.
  function warmWindow(frame, glass) {
    const stub = new T.Mesh(frame.geometry, glass)
    stub.visible = false
    frame.add(stub)
  }
  const paint = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.19, roughness: 0.79 })
  const field = fieldLights(c, paint)
  const runway = paint.onBeforeCompile
  paint.onBeforeCompile = (s) => {
    runway(s)
    frost(s, sky?.flurry, 'deck')
    s.uniforms.driftMap = { value: gravel() }
    s.uniforms.showers = sky?.storm || { value: new T.Vector4() }
    s.fragmentShader =
      'uniform sampler2D driftMap;uniform vec4 showers;\n' +
      s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
         #include <roughnessmap_fragment>
         float film=showers.z*(.43+.57*texture2D(driftMap,plateAt*.105).b);
         float heated=1.-smoothstep(16.2,20.,length(plateAt));
         roughnessFactor=mix(roughnessFactor,.215,film*(1.-.37*heated));
         diffuseColor.rgb*=1.-.146*film;
       `,
      )
  }
  for (const { geometry, pivot, name, light, data, glass: pane } of pieces) {
    const glass = pane || name === 'cloche' || name === 'curtain'
    const material = light ? lights : glass ? shell : name === 'waiting' ? waitingSteel : steel
    const mesh = name === 'waiting' ? waitingMesh(geometry, material) : new T.Mesh(geometry, material)
    if (name === 'lantern') {
      mesh.name = 'Tower / facade'
      control = watchroom(group, mesh, sky, field.night, yardFrame, finish.bind)
      warmWindow(mesh, control.glass)
    }
    if (name === 'tug') warmWindow(mesh, freight.attach(mesh))
    if (name === 'waiting') shelters.push(mesh)
    if (name === 'hall' || name === 'curtain')
      mesh.name = glass ? 'Terminal windows' : light ? 'Terminal lights' : 'Terminal hall'
    if (glass) mesh.renderOrder = 2
    mesh.position.copy(pivot)
    if (name === 'radar') rotor.push(mesh)
    if (name === 'hoist') hoist = mesh
    if (name === 'tracking') tracker.push(mesh)
    mesh.castShadow = !light && !glass
    mesh.receiveShadow = !light
    if (data) field.connect(mesh, data)
    group.add(mesh)
  }
  const deck = new T.Mesh(new T.CircleGeometry(33.23, 144), paint)
  deck.position.y = 4.399
  deck.rotation.x = -Math.PI * 0.5
  deck.receiveShadow = true
  group.add(deck)
  let live = -1,
    pending,
    closed = false
  const industry = millYard(group,sky)
  function closest(at, reach) {
    if (!at) return -1
    return c.chart.sites.findIndex((v, i) => hasLanding(c.chart, i) && rangeBearing(at, v.at, c.R).range < reach)
  }
  function cancel() {
    if (!pending) return
    clearTimeout(pending.timeout)
    pending.worker?.terminate()
    pending.resolve()
    pending = null
  }
  // One destination per approach. An old reply cannot change the number
  // on another pad. Retain the previous texture until the new one uploads.
  function prepare(site, force = false) {
    if (closed || site < 0) return
    finish.open()
    if (pending?.site === site && !force) return pending.ready
    cancel()
    if (site === live) return
    const data = { site, seed: c.seed, body: c.chart.body }
    const job = (pending = { site })
    job.ready = new Promise((r) => {
      job.resolve = r
    })
    function accept(image) {
      if (closed || pending !== job) {
        image?.close()
        return
      }
      const texture = image ? new T.Texture(image) : localMarkings(data)
      texture.flipY = !image
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = 8
      texture.needsUpdate = true
      try {
        upload?.(texture)
        const old = paint.map
        paint.map = texture
        if (!old) paint.needsUpdate = true
        plates?.number(site)
        group.position.y = c.chart.sites[site].h
        live = site
        closePaint(old)
      } finally {
        if (paint.map !== texture) closePaint(texture)
        cancel()
      }
    }
    if (!force && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
      try {
        const worker = (job.worker = new Worker(new URL('./padworker.js', import.meta.url), {
          type: 'module',
        }))
        worker.onmessage = ({ data }) => accept(data.image)
        worker.onerror = (e) => {
          e.preventDefault()
          accept()
        }
        worker.onmessageerror = () => accept()
        job.timeout = setTimeout(() => accept(), 4000)
        worker.postMessage(data)
      } catch {
        accept()
      }
    } else accept()
    return job.ready
  }
  function destination(state) {
    return state.auto || state.phase === 'entry' ? closest(entryFix(state), 31000) : -1
  }
  function prime(state) {
    const near = closest(state.at, 31000)
    const dest = destination(state)
    const pad = prepare(state.height < 18100 && near >= 0 ? near : dest >= 0 ? dest : near)
    if (closed || near < 0) return pad
    // A save can open on the apron, skipping the normal streaming bands.
    // Allow for the eccentric position of each building on the pad.
    const site = c.chart.sites[near]
    const distance = Math.hypot(state.height - site.h, rangeBearing(state.at, site.at, c.R).range)
    if (!(distance < 1060)) return pad
    const rooms = [control?.start(), steel.userData.ready]
    if (hoist && distance < 735) rooms.push(freight.start(hoist))
    // A missing interior must never strand an approach on the loading screen.
    let timer
    const limit = new Promise((resolve) => {
      timer = setTimeout(resolve, 1800)
    })
    return Promise.all([pad, Promise.race([Promise.all(rooms), limit])]).finally(() => clearTimeout(timer))
  }
  const wash = {
    deck: { value: new T.Vector4(0, 0, 0, 0) },
    tower: { value: new T.Vector3() },
    hangar: { value: new T.Vector3() },
  }
  function update(at, h, t, state, force, skyLevel = 1, zoom = 1) {
    wash.deck.value.w = 0
    root.visible = false
    const near = h < 42000 ? closest(at, 31000) : -1
    const i =
      h <= 18100 && near >= 0 && rangeBearing(at, c.chart.sites[near].at, c.R).range < 15300 ? near : -1
    if (i >= 0) prepare(i, force)
    else {
      const dest = destination(state)
      prepare(dest >= 0 ? dest : near)
    }
    groundCrew(i === live ? i : -1, at, h, state, zoom)
    if (i < 0 || i !== live) return
    const site = c.chart.sites[i]
    field.update(i, state, at, skyLevel)
    board?.paint(i, state, at)
    const mill = c.chart.ports?.mills?.[i] || 0
    const range = mill ? rangeBearing(at,site.at,c.R).range : 0
    industry.update(mill, t, Math.hypot(range,h-site.h) / Math.max(1,zoom),c.chart.air,state.wind,skyLevel)
    root.visible = true
    chartMatrix(root.matrix, c, at, site.at, h)
    yardFrame.value.copy(root.matrix).invert()
    yardFrame.value.elements[13] -= site.h
    wash.deck.value.set(0, site.h + 4.4, 0, 1).applyMatrix4(root.matrix)
    wash.deck.value.w = 1 - skyLevel
    wash.tower.value.set(-76, site.h + 31, -38).applyMatrix4(root.matrix)
    control?.pose(wash.tower.value.length() / Math.max(1, zoom), t, i)
    wash.hangar.value.set(60, site.h + 11, -42).applyMatrix4(root.matrix)
    root.matrixWorldNeedsUpdate = true
    for (const mesh of rotor) mesh.rotation.y = t * 0.67
    for (const mesh of tracker) mesh.rotation.y = 0.59 * Math.sin(t * 0.047 + 1.14 + i * 2.34)
    if (hoist) {
      const d = 4.61 * Math.sin(0.219 * t + i)
      freight.update(hoist, wash.hangar.value.length() / Math.max(1, zoom), d, t)
      hoist.position.set(74 + d * Math.cos(-0.2234766), 0, -42 + d * Math.sin(-0.2234766))
    }
  }
  return {
    root,
    wash,
    yardFrame,
    control,
    freight,
    dutyHead: watch?.head,
    passengerHead: cabin?.head,
    trackSpan: history.map((t) => t.span),
    prime,
    update,
    dispose() {
      closed = true
      cancel()
      industry.dispose()
      waitingSteel.dispose()
      control?.dispose()
      steel.dispose()
      freight.dispose()
      shell.dispose()
      plates?.dispose()
      board?.dispose()
      for (const mesh of shelters) mesh.dispose()
      clocks?.dispose()
      watch?.dispose()
      cabin?.dispose()
      if (plumes) for (const trail of plumes) trail.dispose()
      fleet?.dispose()
      lights.dispose()
      field.dispose()
      closePaint(paint.map)
      paint.dispose()
      deck.geometry.dispose()
      for (const v of pieces) v.geometry.dispose()
    },
  }
}
