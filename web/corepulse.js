// Intersect a moving horizontal section with the actual model. The
// instrument samples surface points around the section, without bridging
// the gaps in arches, stalks or mushroom gills with a painted scan disk.
import * as T from 'three'
import { coreTarget } from './specimen.js'
import { basis } from './geodesy.js'
import { localPoint } from './terrainkit.js'
import { samplingHead } from './samplinghead.js'

const count = 28
const radial = Array.from(
  { length: count },
  (_, i) => new T.Vector2(Math.cos((2 * Math.PI * i) / count), Math.sin((2 * Math.PI * i) / count)),
)
export const scanLevel = (pulse) => 0.996 - 0.978 * Math.max(0, Math.min(1, (pulse ?? 0) / 12))
const slab = (y) => Math.max(0, Math.min(47, Math.floor(y * 48)))
export function sections(geometry) {
  const table = Array.from({ length: 48 }, () => [])
  const xyz = geometry.attributes.position.array
  const order = geometry.index.array
  const energy = new Float64Array(count),
    x = new Float64Array(count),
    z = new Float64Array(count)
  // One upward crossing per intersected triangle. Count the bottom
  // endpoint and skip the top to keep shared horizontal rings stable.
  for (let i = 0; i < order.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = order[i + j] * 3,
        b = order[i + ((j + 1) % 3)] * 3
      const u = xyz[a + 1],
        v = xyz[b + 1]
      if (!(u < v) || v <= 0) continue
      for (let m = slab(u); m <= slab(v); m++) table[m].push(i, a, b)
    }
  }
  const bins = table.map((t) => Uint32Array.from(t))
  return function visit(y, limit, emit) {
    if (y < 0 || y > 1) return 0
    const bin = bins[slab(y)]
    energy.fill(-Infinity)
    let hits = 0
    for (let j = 0; j < bin.length; j += 3) {
      if (bin[j] >= limit) break
      const a = bin[j + 1],
        b = bin[j + 2]
      const h = xyz[a + 1]
      if (h > y || xyz[b + 1] <= y) continue
      const w = (y - h) / (xyz[b + 1] - h)
      const u = xyz[a] + (xyz[b] - xyz[a]) * w
      const v = xyz[a + 2] + (xyz[b + 2] - xyz[a + 2]) * w
      hits++
      for (let k = 0; k < count; k++) {
        const r = radial[k],
          score = u * r.x + v * r.y
        if (score <= energy[k]) continue
        energy[k] = score
        x[k] = u
        z[k] = v
      }
    }
    if (!hits) return 0
    let n = 0,
      prev = 0
    for (let i = 0; i < count; i++) {
      if (i && Math.abs(x[i] - x[prev]) + Math.abs(z[i] - z[prev]) < 0.0025) continue
      prev = i
      emit(n++, x[i], y, z[i], i)
    }
    return n
  }
}

function rays() {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  const ends = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('strike', ends)
  const uniforms = {
    sourceA: { value: new T.Vector3() },
    sourceB: { value: new T.Vector3() },
    screen: { value: new T.Vector2() },
    returnPhase: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `
     #include <common>
     #include <logdepthbuf_pars_vertex>
     uniform vec3 sourceA,sourceB;
     uniform vec2 screen;
     attribute vec4 strike;
     varying vec3 sampleLine;
     void main(){
       vec3 source=mix(sourceA,sourceB,step(.5,strike.w));
       vec3 start=(viewMatrix*vec4(source,1.)).xyz;
       vec3 end=(viewMatrix*vec4(strike.xyz,1.)).xyz;
       // Clip the source to the eye plane before projecting a beam that
       // passes the observer. Never expand a ribbon behind both endpoints.
       float gap=min(start.z,end.z);
       float near=-.35;
       if(start.z>near&&end.z<near)start=mix(start,end,(near-start.z)/(end.z-start.z));
       if(end.z>near&&start.z<near)end=mix(end,start,(near-end.z)/(start.z-end.z));
       vec4 a=projectionMatrix*vec4(start,1.),b=projectionMatrix*vec4(end,1.);
       vec2 d=(a.xy*max(.01,b.w)-b.xy*max(.01,a.w))*screen;
       vec2 perp=vec2(-d.y,d.x)*inversesqrt(max(.0001,dot(d,d)));
       vec4 clip=mix(a,b,position.y);
       float width=clamp(screen.y*.00195,1.52,4.5);
       clip.xy+=position.x*width*perp*clip.w*2./screen;
       gl_Position=gap>=near?vec4(0.,0.,-2.,1.):clip;
       sampleLine=vec3(position.xy,strike.w);
       #include <logdepthbuf_vertex>
     }
   `,
    fragmentShader: `
     #include <common>
     #include <logdepthbuf_pars_fragment>
     uniform float returnPhase;
     varying vec3 sampleLine;
     void main(){
       #include <logdepthbuf_fragment>
       float beam=pow(1.-abs(sampleLine.x),4.);
       float edge=1.-smoothstep(.08,1.,abs(sampleLine.x));
       float travel=sampleLine.y;
       float ping=.5+.5*cos(31.*travel-returnPhase*32.+sampleLine.z*6.28);
       float focus=.45+.4*pow(ping,6.)+.5*smoothstep(.892,1.,travel);
       float scattered=(.195*beam+.043*edge)*focus;
       gl_FragColor=vec4(.075,.67,.93,scattered);
       #include <colorspace_fragment>
     }
   `,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.name = 'Survey returns'
  mesh.renderOrder = 4
  return {
    mesh,
    uniforms,
    ends,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export function corePulse(c, craft, ground) {
  const head = samplingHead(craft.node),
    beams = rays(),
    lookup = new WeakMap()
  const sweep = ground.sweep.value
  const basisModel = new T.Matrix4(),
    centre = new T.Vector3(),
    spot = new T.Vector3(),
    contact = new T.Vector3()
  function update(state, at, height, canvas, dt, cut, watchingAnimal) {
    const { reading } = state
    const k = reading || state.target
    const active =
      coreTarget(k) && !state.legs && !state.recall && (state.phase === 'air' || state.phase === 'ground')
    const site = active && c.chart.samples[k - 8]
    const scanning = !!site && k === reading && !state.err
    const level = scanLevel(state.pulse)
    sweep.w = 0
    beams.mesh.visible = false
    let point
    if (site) {
      centre.fromArray(localPoint(basis(at), c.R, site.at, site.h))
      centre.y -= height
      spot.copy(centre)
      spot.y += scanning ? 21 * level : 10.5
      if (spot.distanceToSquared(craft.node.position) < 1450 ** 2) point = spot
    }
    head.aim(point, scanning, dt, cut)
    if (!point || !scanning || watchingAnimal) return false
    const layer = ground.site(k - 8)
    if (!layer?.visible || layer.count !== 1 || !layer.geometry.userData.ranges) return false
    basisModel.fromArray(layer.instanceMatrix.array).premultiply(ground.root.matrix)
    contact.setFromMatrixPosition(basisModel)
    if (contact.distanceToSquared(centre) > 4) return false
    const g = layer.geometry
    let emit = lookup.get(g)
    if (!emit) {
      emit = sections(g)
      lookup.set(g, emit)
    }
    const amount = emit(level, g.drawRange.count, (i, x, y, z, key) => {
      contact.set(x, y, z).applyMatrix4(basisModel)
      beams.ends.setXYZW(i, contact.x, contact.y, contact.z, key / count)
    })
    const u = beams.uniforms
    u.screen.value.set(canvas.width, canvas.height)
    u.sourceA.value.copy(head.left)
    u.sourceB.value.copy(head.right)
    u.returnPhase.value = 1 - level
    sweep.set(centre.x, centre.z, level * 21, 1)
    beams.ends.needsUpdate = true
    beams.mesh.geometry.instanceCount = amount
    beams.mesh.visible = amount > 0
    return true
  }
  return {
    head,
    mesh: beams.mesh,
    update,
    dispose() {
      head.dispose()
      beams.dispose()
    },
  }
}
