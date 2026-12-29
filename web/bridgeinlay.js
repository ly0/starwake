import * as T from 'three'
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
}

// Keep the bridge at three draws, including the existing readout atlas.
// A component can have both light bulbs and their cast metal sockets.
// Split by finish without duplicating the whole bridge in both batches.
export function bridgePartsFrom(data, podium = false) {
  const stock = unpackCastings(data, bridgeParts)
  if (podium) {
    for (const section of ['navlights', 'portseal', 'starseal', 'footwell', 'airlock']) stock.delete(section)
  }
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

// Manufacture a repeatable sanded metal grain, including long fine
// scratches. The triplanar projection is fixed in the frame of the hull.
function scuffs() {
  const n = 256
  const values = new Uint8Array(n * n)
  let seed = 71653
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let y = 0; y < n; y++) {
    const line = 15 * draw() - 7
    for (let x = 0; x < n; x++) values[y * n + x] = Math.round(105 + line + 43 * draw())
  }
  for (let k = 0; k < 430; k++) {
    const x = draw() * n,
      y = draw() * n
    const phi = (draw() < 0.8 ? 0.15 : Math.PI) * (draw() - 0.5)
    const length = 8 + draw() ** 3 * 64
    const shine = draw() < 0.5 ? 91 : -88
    for (let i = 0; i < length; i++) {
      const at =
        ((Math.floor(y + i * Math.sin(phi)) & 255) << 8) + (Math.floor(x + i * Math.cos(phi)) & 255)
      values[at] = T.MathUtils.clamp(values[at] + shine * Math.sin((Math.PI * i) / length), 0, 255)
    }
  }
  const grain = new T.DataTexture(values, n, n, T.RedFormat)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.minFilter = T.LinearMipmapLinearFilter
  grain.magFilter = T.LinearFilter
  grain.generateMipmaps = grain.needsUpdate = true
  return grain
}

const optics = `
varying float bare;
varying vec3 panelAt, panelNormal;
uniform vec3 solar, radiance;
uniform int portCount;
uniform vec3 portAxis[3], portPower[3];
uniform sampler2D wear,cabinAmbient;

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

float film(vec3 p,vec3 n){
  vec3 w=pow(abs(n),vec3(5.));
  w/=max(.0001,dot(w,vec3(1.)));
  return dot(w,vec3(texture2D(wear,p.zy).r,texture2D(wear,p.xz).r,texture2D(wear,p.xy).r));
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
  const stream = new Blob([new Uint8Array(data, 8)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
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

function panelling(uniforms) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.36 })
  const wear = scuffs()
  const blank = new T.DataTexture(new Uint8Array([255]), 1, 1, T.RedFormat)
  blank.needsUpdate = true
  const cabinAmbient = (uniforms.cabinAmbient = { value: blank })
  let active = true
  material.addEventListener('dispose', () => {
    active = false
    wear.dispose()
    cabinAmbient.value.dispose()
  })
  if (globalThis.DecompressionStream) {
    modelRequest(new URL('./media/bridgeambient.bin', import.meta.url), async (response) =>
      bridgeOcclusion(await response.arrayBuffer()),
    )
      .then((map) => {
        if (!active) return map.dispose()
        cabinAmbient.value = map
        blank.dispose()
      })
      .catch(() => {}) // Per-vertex occlusion is also baked into the castings.
  }
  material.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, uniforms, { wear: { value: wear } })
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
        float grit=film(p*3.3,n)-.49;
        float score=film(p*1.13+vec3(.11,.241,.181),n)-.49;
        vec3 V=normalize(-p);
        float fresnel=pow(1.-clamp(dot(n,V),0.,1.),3.);
        float rub=smoothstep(.106,.331,score+grit);
        diffuseColor.rgb*=1.+grit*.88+score*.45;
        diffuseColor.rgb+=vec3(.013,.012,.010)*rub;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.141*bare-.25*grit-.09*rub,.20,.71);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
        metalnessFactor+=.31*bare+.14*rub;`,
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
        float gloss=.049+.069*bare+.16*rub;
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
      #include <opaque_fragment>`,
        )
  }
  return material
}

function indicators(engine, warning) {
  const material = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  material.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, { engine, warning })
    program.vertexShader =
      'attribute float circuit;uniform float engine,warning;\n' +
      program.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        if (circuit>3.5) vColor.rgb=mix(vColor.rgb*.16,vec3(1.,.097,.018),warning);
        else if(circuit>2.5) vColor.rgb*=engine;\n        else vColor.rgb*=1.3;`,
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
      const metal = panelling(sun),
        lights = indicators(engine, warning)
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
    warning.value = (state.observation ? self.hp < self.maxHp * .22 : self.energy < 22) ? 1 : 0
  }
  update.ready=ready
  return update
}

// Recessed anti-glare glass. The original live texture, triangles and
// UVs are left in place for the instrument and radar ray tests.
export function dialGlass(atlas) {
  atlas.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map: atlas, toneMapped: false })
  material.onBeforeCompile = (program) => {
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
      'varying vec3 glassDirection; varying vec2 glassAt;\n' +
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
        diffuseColor.rgb+=vec3(.118,.30,.56)*mask*(.026*glint+.011*exp2(-5.*glassAt.y))
          +vec3(.10,.37,.54)*.069*exp2(-116.*abs(g-.013));`,
      )
  }
  return material
}
