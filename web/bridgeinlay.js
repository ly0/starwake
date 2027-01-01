import * as T from 'three'
import { casualtyGLSL } from './cabinheat.js'
import { finishGLSL } from './bridgefinish.js'
import { unpackCastings } from './castingstock.js'
import { driveLoad } from './propulsion.js'
import { modelRequest } from './modelrequest.js'

const bridgeParts = {
  compass: 1,
  navlights: 1,
  defence: 1,
  scope: 1,
  power: 1,
  radio: 1,
  portseal: 1,
  starseal: 1,
  selectors: 1,
  airlock: 1,
  pedals: 1,
  treads: 1,
  portbus: 1,
  starbus: 1,
  footwell: 1,
  quadrant: 1,
  repeaters: 1,
}

// Keep the bridge at three draws, including the existing readout atlas.
// A component can have both light bulbs and their cast metal sockets.
// Split by finish without duplicating the whole bridge in both batches.
export function bridgePartsFrom(data, podium = false) {
  const stock = unpackCastings(data, bridgeParts)
  if (podium) {
    for (const section of ['navlights', 'portseal', 'starseal', 'footwell', 'airlock']) stock.delete(section)
  } else stock.delete('repeaters')
  const batches = [0, 1].map(() => ({ vertices: 0, faces: 0 }))
  for (const part of stock.values()) {
    const { code, index } = part
    const remap = (part.remap = new Uint32Array(code.length / 2))
    for (let i = 0; i < remap.length; i++) {
      const id = code[2 * i] < 2 ? 0 : 1
      remap[i] = batches[id].vertices++
    }
    for (let i = 0; i < index.length; i += 3) {
      const kind = code[index[i] * 2]
      if (code[index[i + 1] * 2] !== kind || code[index[i + 2] * 2] !== kind)
        throw Error('Mixed bridge finishes')
      batches[kind < 2 ? 0 : 1].faces++
    }
  }
  return batches.map(({ vertices, faces }, batch) => {
    if (!faces) throw Error('Incomplete bridge assembly')
    const pos = new Float32Array(vertices * 3)
    const col = new Uint8Array(vertices * 3)
    const nrm = new Int8Array(vertices * 3)
    const flags = new Uint8Array(vertices)
    const index = vertices < 65536 ? new Uint16Array(3 * faces) : new Uint32Array(3 * faces)
    let count = 0
    for (const part of stock.values()) {
      const { remap, code } = part
      for (let i = 0; i < remap.length; i++) {
        if (code[2 * i] < 2 !== (batch === 0)) continue
        const j = remap[i]
        for (let k = 0; k < 3; k++) {
          pos[3 * j + k] = part.pos[3 * i + k] * 0.00625
          nrm[3 * j + k] = part.nrm[3 * i + k]
          col[3 * j + k] = part.col[3 * i + k]
        }
        flags[j] = code[2 * i]
      }
      for (const i of part.index) if (code[2 * i] < 2 === (batch === 0)) index[count++] = remap[i]
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.BufferAttribute(nrm, 3, true))
    g.setAttribute('color', new T.BufferAttribute(col, 3, true))
    g.setAttribute('circuit', new T.BufferAttribute(flags, 1))
    g.setIndex(new T.BufferAttribute(index, 1))
    if (batch === 0) {
      const slide = stock.get('selectors').remap
      const first = slide[0],
        count = slide.length
      if (!slide.every((v, i) => v === first + i) || first + count > vertices)
        throw Error('Incomplete lever travel')
      const attr = g.attributes.position
      attr.setUsage(T.DynamicDrawUsage)
      g.userData.travel = { first, count, base: pos.slice(first * 3, (first + count) * 3) }
    }
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  })
}

// Object-space finishes remain fixed on the frame as the pilot looks around.
const optics = `
varying float bare;
varying vec3 panelAt, panelNormal;
uniform vec3 solar, radiance, eyeOrigin;
uniform int portCount;
uniform vec3 portAxis[3], portPower[3];
uniform sampler2D cabinAmbient;
${casualtyGLSL}
${finishGLSL}
uniform vec4 scars[4];
uniform highp sampler3D burnNoise;
float gritAt(vec3 p){
  return textureLod(burnNoise,(p+.5)/64.,0.).r;
}
vec3 scorched(vec3 color,vec3 p,vec3 n){
  // Keep the soot and pitting in housing space. The fracture has a hot
  // broken edge but the front face of the instrument is a cold absorber.
  for(int k=0;k<4;k++) {
    vec4 point=scars[k];
    vec3 d=p-point.xyz;
    if(dot(d,d)>.055||point.w<=.001) continue;
    vec3 seam=vec3(.842,0.,.54*sign(point.x));
    float along=dot(d,seam);
    vec3 off=d-seam*clamp(along,-.063,.063);
    float fine=gritAt(p*393.);
    float peel=gritAt(p*131.+fine*1.5);
    float clump=gritAt(p*41.+peel*.43);
    float ash=gritAt(p*16.+clump*.48);
    float tooth=.057*(ash-.5)+.046*(clump-.5)+.027*(peel-.5)+.022*(fine-.5);
    float r=length(off)+tooth;
    float soot=1.-smoothstep(.022,.113,r);
    float flake=1.-smoothstep(.038,.06,r);
    float mask=r-.024+.008*peel;
    float spark=exp2(-650.*abs(mask))*smoothstep(.42,.72,clump);
    float fissure=smoothstep(.25,.99,peel*fine)*flake;
    float edge=smoothstep(-.027,.014,d.y)*(.39+.61*max(0.,n.y));
    float metal=smoothstep(.006,.036,.043-r)*edge;
    vec3 coal=color*(.067+.29*peel*peel)+vec3(.012,.009,.007)*fine;
    vec3 hot=vec3(1.62,.174,.013)*(spark*.67+fissure*.33+.23*metal*clump);
    color=mix(color,coal+hot*point.w,soot*smoothstep(.0,.21,point.w));
  }
  return color;
}

// Test a ray against the forward, side and overhead apertures. Their
// rubber seals and posts cast a soft edge. The aft bulkhead blocks light.
float aperture(vec3 p, vec3 l) {
  float f = (1.466+p.z+.135*p.y)/max(.0001,-l.z-.135*l.y);
  float wall = (1.148-sign(l.x)*p.x-.149*p.z)/max(.0001,abs(l.x)+.149*l.z);
  float roof=(.903-p.y)/max(.0001,l.y);
  float d = max(0.,min(f,min(wall,roof)));
  vec3 q=p+d*l;
  float x=abs(q.x);
  float opening;
  if (f<wall && f<roof) {
    opening=min(min(.785-q.y,.38+q.y),min(1.224+.145*q.y-x,1.25-q.y-x*.62));
  } else {
    float rib=abs(q.z+.48);
    if(wall<roof)
      opening=min(min(.388-q.y,.279+q.y),min(q.z+1.418,rib-.052));
    else
      opening=min(min(.595-x,x-.042),min(q.z+1.49,rib-.038));
    opening=min(opening,.49-q.z);
  }
  float s=.017+.017*d;
  return (1.-smoothstep(3.,4.,d))*smoothstep(-s,s,opening);
}


`

// This 1-channel angular texture comes from an occlusion pass over the
// assembled bridge. Rays originate at the exact centre of the pilot's
// eye for all cabin views. It has no vessel, sky or illuminated readout.
export async function bridgeOcclusion(data) {
  const header = new DataView(data)
  const width = header.getUint16(4, true),
    height = header.getUint16(6, true)
  if (header.getUint32(0) !== 0x5357414f || width !== 4096 || height !== 2048)
    throw Error('Invalid bridge occlusion')
  const stream = new Blob([new Uint8Array(data, 8)]).stream().pipeThrough(new DecompressionStream('deflate'))
  const pixels = new Uint8Array(width * height)
  let offset = 0
  for await (const block of stream) {
    pixels.set(block, offset)
    offset += block.length
  }
  if (offset !== pixels.length) throw Error('Incomplete bridge occlusion')
  const map = new T.DataTexture(pixels, width, height, T.RedFormat)
  map.name = 'Bridge ambient occlusion'
  map.wrapS = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

function panelling(uniforms, podium) {
  uniforms.eyeOrigin = { value: podium ? new T.Vector3(0, 0.201, 0.141) : new T.Vector3() }
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.36 })
  const blank = new T.DataTexture(new Uint8Array([255]), 1, 1, T.RedFormat)
  blank.needsUpdate = true
  const cabinAmbient = (uniforms.cabinAmbient = { value: blank })
  let active = true
  material.addEventListener('dispose', () => {
    active = false
    cabinAmbient.value.dispose()
  })
  if (globalThis.DecompressionStream) {
    const path = podium
      ? new URL('./media/bridgepodium.bin', import.meta.url)
      : new URL('./media/bridgeambient.bin', import.meta.url)
    modelRequest(path, async (response) => bridgeOcclusion(await response.arrayBuffer()))
      .then((map) => {
        if (!active) return map.dispose()
        cabinAmbient.value = map
        blank.dispose()
      })
      .catch(() => {}) // Per-vertex occlusion is also baked into the castings.
  }
  material.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, uniforms)
    program.vertexShader =
      'attribute float circuit; varying float bare; varying vec3 panelAt, panelNormal;\n' +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        bare=circuit;
        panelAt=position;
        panelNormal=normal;`,
      )
    program.fragmentShader =
      optics +
      program.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 n=normalize(panelNormal);
        vec3 p=panelAt;
        vec2 sheet=millUV(p,n);
        vec2 uvGrain=sheet*mix(2.74,4.75,bare);
        vec4 grains=tooling(uvGrain,mix(3.,1.,bare));
        vec4 scores=tooling(sheet*1.26+vec2(.41,.55),1.);
        n=relief(n,p,uvGrain,grains.rg+scores.rg*.48,.69);
        float grit=grains.a-1.;
        float score=scores.a-1.;
        vec3 V=normalize(eyeOrigin-p);
        float fresnel=pow(1.-clamp(dot(n,V),0.,1.),3.);
        float rub=smoothstep(.126,.339,score+grit);
        diffuseColor.rgb*=1.+grit*.96+score*.71;
        diffuseColor.rgb+=vec3(.013,.012,.010)*rub;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor=clamp(.19*roughnessFactor+.81*grains.b-.158*grit-.118*rub,.19,.76);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
        metalnessFactor+=.31*bare+.14*rub;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        normal=normalize(mat3(viewMatrix)*n);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        vec3 finish=diffuseColor.rgb;
        // Narrow warm pools under the overhead lights, cool reflection
        // from the main display and two flanking instruments.
        vec3 r=reflect(-V,n);
        vec3 side=vec3(abs(p.x),p.yz);
        vec3 cap=side-vec3(.60,.761,-1.400);
        vec3 lamp=vec3(1.,.58,.24)*exp2(-11.*length(cap));
        vec3 centre=abs(side-vec3(0.,-.302,-1.052));
        vec3 wing=abs(side-vec3(.386,-.32,-1.016));
        float panel=min(length(max(vec3(0.),centre-vec3(.188,.069,.016))),
                        length(max(vec3(0.),wing-vec3(.095,.08,.033))));
        float led=exp2(-32.*panel);
        vec3 fill=vec3(.15,.62,1.)*led;
        // Recessed light bars under the glareshield and the amber
        // armrest lamps give the pilot's instruments their own spill.
        vec3 sill=vec3(max(0.,side.x-.573),p.y+.187,p.z+1.039);
        vec3 desk=vec3(side.x-.726,side.y+.406,max(0.,abs(p.z+.599)-.27));
        float cold=exp2(-15.*length(sill));
        float warm=exp2(-10.*length(desk));
        vec3 line=vec3(.27,.67,1.)*cold+vec3(1.,.424,.124)*warm;
        vec3 litEdge=vec3(.61,.89,1.)*exp2(-33.*abs(r.y-.73))*smoothstep(.12,.79,-r.z);
        vec3 bank=max(vec3(0.),abs(side-vec3(.451,-.59,-.874))-vec3(.112,.015,.009));
        vec3 bankHue=p.x<0.?vec3(.22,.72,1.):vec3(1.,.47,.13);
        line+=bankHue*exp2(-23.*length(bank))*step(.1,eyeOrigin.y);
        totalEmissiveRadiance+=line*(finish*1.81+.037+.068*bare);
        totalEmissiveRadiance+=litEdge*(.007+.074*bare+.067*fresnel);
        vec3 sky=vec3(.56,.74,1.)*smoothstep(-.25,.9,r.y);
        float shine=pow(max(0.,dot(n,normalize(V+solar))),mix(42.,158.,bare));
        float key=max(0.,dot(n,solar));
        vec3 sun=radiance*aperture(p,solar);
        float edge=.036*fresnel;
        totalEmissiveRadiance+=sun*(finish*key*.31+shine*(.06+.13*bare)*min(1.,key*8.));
        totalEmissiveRadiance+=(.022+finish*.69)*(.64*lamp+.77*fill)
          +(.002+edge+.018*bare)*sky+fresnel*finish*.32;
        // Follow the same soft shadows that the sun casts through the
        // three panes. Bright edges are cut metal, the remaining light
        // is a broad diffuse return from the opposite wall. The dial
        // atlas and lamp colours are separate and never pass through here.
        for(int i=0;i<3;i++){
          if(i>=portCount) break;
          vec3 l=portAxis[i];
          float pane=aperture(p,l);
          float sideLight=max(0.,dot(n,l));
          vec3 b=V+l;
          float h=clamp(dot(n,b)*inversesqrt(max(.0001,dot(b,b))),0.,1.);
          float glint=pow(h,mix(15.,108.,bare));
          float rim=pow(clamp(1.-abs(dot(n,l)),0.,1.),3.);
          float spill=.57+.43*dot(V,l);
          vec3 keyFire=(finish*.57+(.098+.34*bare+.38*rub)*glint)*sideLight;
          float edgeFire=((.004+.026*bare+.011*rub)*rim+.014*fresnel)*(.82+.35*rub);
          vec3 bounce=(.0012+finish*.062)*spill;
          totalEmissiveRadiance+=portPower[i]*(pane*(keyFire+edgeFire)+bounce);
        }
        // Reflections of both overhead lamps and daylight on machined
        // edges. Retain the warm local pool if the ship turns from its sun.
        vec3 up=normalize(vec3(.66,.84,-.10)-vec3(0.,p.y,.0)*.21);
        vec3 b=-normalize(cap-vec3(0.,-.002,.014));
        float bulb=pow(max(0.,dot(n,normalize(V+b))),42.);
        float strip=pow(max(0.,dot(n,normalize(V+up))),31.);
        float sheared=pow(max(0.,dot(n,normalize(V+vec3(-.73,.38,-.31)))),54.);
        float gloss=(.047+.081*bare+.13*rub)*(1.39-grains.b);
        totalEmissiveRadiance+=gloss*((.23+1.8*bulb)*lamp
          +vec3(.77,.90,1.)*strip+vec3(1.,.69,.45)*sheared);
        vec3 apertureGlow=max(abs(cap)-vec3(.055,.016,.012),vec3(0.));
        vec3 dialGlow=max(abs(side-vec3(.0,.752,-1.36))-vec3(.059,.005,.01),vec3(0.));
        vec3 nearLED=vec3(.14,.46,.81)*exp2(-83.*length(dialGlow));
        totalEmissiveRadiance+=vec3(.69,.32,.08)*exp2(-74.*length(apertureGlow))+nearLED;
        // Painted parts sit behind the knurled controls.
        vec3 lip=side-vec3(.0,-.205,-1.035);
        float overhang=1.-smoothstep(.09,.16,length(lip.yz));
        diffuseColor.rgb*=1.-.21*overhang*(1.-bare);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `vec2 angle=vec2(atan(-V.x,V.z)/6.2831853,asin(clamp(-V.y,-1.,1.))/3.14159265)+.5;
      float shade=texture2D(cabinAmbient,angle).r;
      outgoingLight*=.13+.87*pow(shade,1.67);
      if(casualty.x+casualty.w>.0001){
        outgoingLight*=1.-.31*casualty.x-.413*casualty.y;
        vec3 spill=distressLight(p-eyeOrigin,n,V,.28+.28*bare);
        outgoingLight+=spill*(vec3(.14)+finish*(1.26+.74*bare));
        outgoingLight+=mix(vec3(.014,.066,.105),vec3(.154,.064,.022),casualty.x)*casualty.w*(1.-.74*casualty.y);
      }
      if(casualty.y>.001)outgoingLight=scorched(outgoingLight,p-eyeOrigin,n);
      #include <opaque_fragment>`,
        )
  }
  return material
}

function indicators(engine, warning, casualty) {
  const material = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  material.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, { engine, warning, casualty })
    program.vertexShader =
      'attribute float circuit;uniform float engine,warning;uniform vec4 casualty;\n' +
      program.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        if (circuit>3.5) vColor.rgb=mix(vColor.rgb*.16,vec3(1.,.097,.018),warning);
        else if(circuit>2.5) vColor.rgb*=engine;
        else vColor.rgb*=1.3;
        if(casualty.x>.001){
          bool rail=position.y>-.22||circuit>3.5||abs(position.x)>1.2;
          float live=step(.12,abs(position.x));
          vec3 alert=vec3(1.,.042,.004)*(.144+1.49*casualty.z);
          vColor.rgb=rail ? mix(vColor.rgb,alert,casualty.x) : vColor.rgb*(1.-live*.993*casualty.y);
        }`,
      )
  }
  return material
}

// Follow the same load used by the ship's exhaust, even when momentum
// carries it forward after the pilot asks for idle. Translate along the
// tilted slots; update the picking mesh as well as the GPU subrange.
function throttle(geometry, load) {
  const { first, count, base } = geometry.userData.travel
  const range = geometry.attributes.position
  const shift = 0.165 * load - 0.122
  const a = Math.cos(1.027) * shift,
    b = -Math.sin(1.027) * shift
  for (let i = 0; i < count; i++) {
    range.setY(first + i, base[3 * i + 1] + a)
    range.setZ(first + i, base[3 * i + 2] + b)
  }
  range.clearUpdateRanges()
  range.addUpdateRange(first * 3, count * 3)
  range.needsUpdate = true
}

export function refitBridge(casing, lamps, fire, renderer, camera, podium = false) {
  const sun = { ...fire, solar: { value: new T.Vector3() }, radiance: { value: new T.Color() } }
  const rotation = new T.Quaternion()
  const warning = { value: 0 },
    engine = { value: 0 }
  let fitted = false,
    lever = -1,
    last = 0
  function replace(mesh, geometry, material, name) {
    mesh.geometry.dispose()
    mesh.material.dispose()
    mesh.geometry = geometry
    mesh.material = material
    mesh.name = name
  }
  const ready = modelRequest(new URL('./media/bridgeinlay.bin', import.meta.url), async (response) =>
    bridgePartsFrom(await response.arrayBuffer(), podium),
  )
    .then(async ([frame, bulbs]) => {
      if (!casing.parent) {
        frame.dispose()
        bulbs.dispose()
        return
      }
      const metal = panelling(sun, podium),
        lights = indicators(engine, warning, fire.casualty)
      // Keep the working low-detail instruments until both programs
      // are ready. Compile for this room's lights and output, separate
      // from the floating point orbital pass behind the windows.
      if (renderer.extensions?.has('KHR_parallel_shader_compile')) {
        const fittings = new T.Group()
        fittings.add(new T.Mesh(frame, metal), new T.Mesh(bulbs, lights))
        try {
          await renderer.compileAsync(fittings, camera, casing.parent)
          for (const item of fittings.children) {
            const program = renderer.properties.get(item.material).currentProgram
            if (program?.program && program.isReady()) program.getUniforms()
          }
        } catch {
          // The renderer can still compile the usual way on first draw.
        }
      }
      if (!casing.parent) {
        for (const part of [frame, bulbs, metal, lights]) part.dispose()
        return
      }
      replace(casing, frame, metal, 'Bridge castings')
      replace(lamps, bulbs, lights, 'Power and reserve lamps')
      fitted = true
    })
    .catch(() => {}) // The existing functional deck is still mounted.
  function update(camera, seat, state, light, t) {
    if (!fitted) return
    // camera = ship * head. Turning in the seat leaves highlights and
    // window shadows fixed, steering the ship moves them across the deck.
    rotation.copy(camera.quaternion).invert().premultiply(seat.head)
    if (light) {
      sun.solar.value.copy(light.position).normalize().applyQuaternion(rotation)
      sun.radiance.value.copy(light.color).multiplyScalar(light.intensity)
    } else {
      sun.solar.value.set(0, 1, 0)
      sun.radiance.value.setRGB(0, 0, 0)
    }
    const self = state.self
    const demand = state.observation ? 0 : driveLoad(state)
    let next =
      lever < 0 || t < last || t - last > 0.55 ? demand : T.MathUtils.damp(lever, demand, 14, t - last)
    last = t
    if (Math.abs(next - demand) < 0.001) next = demand
    if (Math.abs(lever - next) > 0.0001) {
      lever = next
      throttle(casing.geometry, lever)
    }
    engine.value = self.boost > 0 ? 1 : 0.17
    warning.value = (state.observation ? self.hp < self.maxHp * 0.22 : self.energy < 22) ? 1 : 0
  }
  update.ready = ready
  return update
}

// Recessed anti-glare glass. The original live texture, triangles and
// UVs are left in place for the instrument and radar ray tests.
export function dialGlass(atlas, fault) {
  atlas.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map: atlas, toneMapped: false })
  material.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, fault)
    program.vertexShader =
      'varying vec3 glassDirection; varying vec2 glassAt;\n' +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
          glassDirection=position;
          int k=gl_VertexID%6;
          glassAt=vec2(k==2||k>=4?1.:0., k==1||k==2||k==4?1.:0.);`,
      )
    program.fragmentShader =
      'uniform vec4 casualty; uniform float incidentClock; varying vec3 glassDirection; varying vec2 glassAt;\n' +
      program.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 gap=min(glassAt,1.-glassAt);
        float g=min(gap.x,gap.y);
        vec3 sight=normalize(glassDirection);
        float glint=pow(clamp(sight.x+.24-sight.y*.46,0.,1.),5.);
        // A shallow gasket shadow, no tint on white text.
        float mask=1.-smoothstep(.04,.47,dot(diffuseColor.rgb,vec3(.31,.51,.18)));
        diffuseColor.rgb*=.61+.39*smoothstep(0.,.029,g);
        if(casualty.x>.001){
          float scan=fract(glassAt.y+.32*incidentClock);
          float drift=exp2(-280.*abs(scan-.5));
          float backup=step(vMapUv.y,.324);
          diffuseColor.rgb*=1.-.81*backup*casualty.y*(1.-step(.265,vMapUv.x)*step(vMapUv.x,.5));
          diffuseColor.rgb+=vec3(.48,.126,.018)*casualty.y*drift*backup;
          diffuseColor.rgb+=vec3(.54,.023,.002)*casualty.z*(.02+.16*exp2(-24.*g));
        }
        diffuseColor.rgb+=vec3(.118,.30,.56)*mask*(.026*glint+.011*exp2(-5.*glassAt.y))
          +vec3(.10,.37,.54)*.069*exp2(-116.*abs(g-.013));`,
      )
  }
  return material
}
