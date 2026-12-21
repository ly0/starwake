import * as T from 'three'
import { flightSpan, padRadius, rangeBearing, deckRise, skidHeight } from './crust.js'

// Entry and mast lighting also work when there is no clearance reading.
// Only the landing radio can confirm a touchdown. Wait for the displayed
// ship to arrive as well, since it trails the last server sample on a turn.
export function deckSignal(c, site, state, at) {
  const pad = c.chart.sites[site]
  const centered =
    state.surface?.site === site && rangeBearing(pad.at, at, c.R).range <= padRadius - flightSpan
  if (centered) {
    if (state.phase === 'ground') return 'parked'
    if (state.surface.block) return 'hold'
    if (state.phase === 'settle' && !state.risk) return 'clear'
    if (state.phase === 'air' && !state.risk && Number.isFinite(state.skids) && state.skids <= 180)
      return 'clear'
  }
  const traffic = state.traffic?.some(
    (other) =>
      (other.phase === 'ground' ||
        other.phase === 'settle' ||
        (other.phase === 'lift' && other.height < pad.h + deckRise + skidHeight + 24)) &&
      rangeBearing(pad.at, other.at, c.R).range < flightSpan * 2 + 5,
  )
  return traffic ? 'hold' : 'approach'
}

// A lens is a connected shell of the light mesh. Its hard faces carry
// duplicate corners. Weld these for the search without changing any
// normals or source indices. The radar geometry is already pivot-local.
export function lenses(geometry, rotating = false) {
  const { position, color } = geometry.attributes
  const faces = geometry.index.array
  const parent = new Uint32Array(position.count)
  const weld = new Map()
  const root = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const p = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    const key = p.x + '/' + p.y + '/' + p.z
    const old = weld.get(key)
    parent[i] = old ?? i
    if (old === undefined) weld.set(key, i)
  }
  for (let i = 0; i < faces.length; i += 3) {
    const first = root(faces[i])
    parent[root(faces[i + 1])] = first
    parent[root(faces[i + 2])] = first
  }
  const boxes = new Map()
  for (let i = 0; i < position.count; i++) {
    const j = root(i)
    if (!boxes.has(j)) boxes.set(j, new T.Box3())
    boxes.get(j).expandByPoint(p.fromBufferAttribute(position, i))
  }
  const lights = []
  const span = new T.Vector3()
  for (const [i, box] of boxes) {
    box.getCenter(p)
    box.getSize(span)
    const size = Math.max(span.x, span.y, span.z)
    if (size > 5) continue
    const { r, g, b } = new T.Color().fromBufferAttribute(color, i)
    const deck = !rotating && p.x * p.x + p.z * p.z < 38 ** 2
    const beacon = r > 0.9 && b < 0.07
    const range = deck ? (p.y > 4 ? 1.4 : 1.05) : beacon ? 2.9 : 1.55
    const power = deck ? (p.y > 4 ? 1 : 0.69) : beacon ? 1.58 : 0.65
    lights.push(p.x, p.y, p.z, range, r, g, b, power)
  }
  return new Float32Array(lights)
}

// One instanced draw for the stationary lenses and one for the radar.
// Keep light spread above a subpixel at distance. Attenuate smoothly
// towards the horizon, and depth-test even the faint edges of each halo.
function lightSpread(night) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { night },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 lens, tint;
      uniform float night;
      varying vec4 glow;
      varying vec2 beam;
      void main(){
        vec4 q=modelViewMatrix*vec4(lens.xyz,1.);
        float d=max(.01,-q.z);
        float footprint=max(.0047*d,lens.w*(1.+.65*night));
        float attenuation=(1.-smoothstep(1350.,4800.,d))*min(1.,1.8*lens.w/footprint);
        glow=vec4(tint.rgb,tint.w*attenuation*(.36+.66*night));
        beam=position.xy;
        q.xy+=beam*footprint;
        q.z+=min(.1*d,.24);
        gl_Position=projectionMatrix*q;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec4 glow;
      varying vec2 beam;
      void main(){
        #include <logdepthbuf_fragment>
        float d2=dot(beam,beam);
        float f=.52*exp2(-122.*d2)+.20*exp2(-17.0*d2)+.062*exp2(-5.5*d2);
        gl_FragColor=vec4(glow.rgb,glow.a*f);
        #include <colorspace_fragment>
      }
    `,
  })
}
function lensMesh(data, material) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  const buf = new T.InstancedInterleavedBuffer(data, 8)
  geometry.setAttribute('lens', new T.InterleavedBufferAttribute(buf, 4, 0))
  geometry.setAttribute('tint', new T.InterleavedBufferAttribute(buf, 4, 4))
  geometry.instanceCount = data.length / 8
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return mesh
}

// Lit paint and recessed strips use metres in the plane of the deck.
// The outer rim is structural. Only the inner circle admits the hull
// without an overhanging wing. The cross remains legible without colour.
function approachPaint(material, night, signal) {
  material.onBeforeCompile = (s) => {
    s.uniforms.night = night
    s.uniforms.signal = signal
    s.vertexShader =
      'varying vec2 plateAt;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n plateAt=position.xy;')
    s.fragmentShader =
      `
      uniform float night;
      uniform vec2 signal;
      varying vec2 plateAt;
      float stroke(float d,float width,float footprint){
        float aa=max(.018,footprint*.6);
        return (1.-smoothstep(max(0.,width-aa),width+aa,d))*min(1.,width/aa);
      }
      ` +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        vec2 pos=abs(plateAt);
        float r=length(pos), axis=min(pos.x,pos.y);
        float diagonal=abs(pos.x-pos.y)*.707;
        float px=length(fwidth(plateAt))*.71;
        float margin=${(padRadius - flightSpan).toFixed(2)}-r;
        float distanceRing=abs(margin-.135);
        float fine=1.-smoothstep(.55,2.2,px);
        float gaps=smoothstep(1.5,2.5,axis);
        float arcs=stroke(distanceRing,.135,px)*mix(gaps,1.,signal.x);
        float centering=stroke(abs(r-5.68),.098,px)*signal.x;
        float caution=stroke(diagonal,.65,px)*signal.y*smoothstep(4.7,7.1,r)*(1.-smoothstep(12.8,14.6,r));
        float guidelines=stroke(abs(axis-3.96),.115,px)*smoothstep(20.9,22.4,r)*(1.-smoothstep(30.9,31.4,r));
        float pavement=dot(diffuseColor.rgb,vec3(.24,.62,.14));
        vec3 lane=vec3(.025,.48,.82);
        vec3 guide=mix(lane,vec3(.02,1.,.52),signal.x);
        guide=mix(guide,vec3(1.,.29,.015),signal.y);
        float spill=exp2(-.19*distanceRing*distanceRing)*.055;
        float rail=.025*exp2(-.16*axis*axis)*smoothstep(16.,24.,r);
        float wall=exp2(-.065*(33.-r)*(33.-r));
        vec3 ramp=vec3(.91,.92,1.15)*(.19+.56*wall+.48*exp2(-.057*axis*axis));
        totalEmissiveRadiance+=night*diffuseColor.rgb*(ramp+.32*smoothstep(.13,.48,pavement));
        // An approach rail outside the safe circle never indicates
        // clearance. Its colour remains neutral even during a hold.
        float gain=.83+.64*night;
        totalEmissiveRadiance+=lane*(guidelines*.85*gain+fine*rail*night);
        totalEmissiveRadiance+=guide*((arcs+centering+caution)*gain+
           fine*spill*mix(gaps,1.,signal.x)*night*smoothstep(-.05,.38,margin));
      `,
      )
  }
}
export function fieldLights(c, paint) {
  const night = { value: 0 },
    signal = { value: new T.Vector2() }
  const spread = lightSpread(night)
  const fixtures = []
  approachPaint(paint, night, signal)
  return {
    night,
    connect(parent, data) {
      const halo = lensMesh(data, spread)
      parent.add(halo)
      fixtures.push(halo)
    },
    update(i, state, at, skyLevel) {
      night.value = 1 - skyLevel
      const mode = deckSignal(c, i, state, at)
      signal.value.set(mode === 'clear' ? 1 : 0, mode === 'hold' ? 1 : 0)
    },
    dispose() {
      for (const q of fixtures) q.geometry.dispose()
      spread.dispose()
    },
  }
}
