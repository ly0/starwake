import * as T from 'three'
import { decode } from './keel.js'
import { submesh } from './rotors.js'
import { modelRequest } from './modelrequest.js'
import { rangeBearing, entryFix } from './crust.js'
import { apronWidth, padMarkings } from './padmarkings.js'
import { chartMatrix } from './underfoot.js'
import { lenses, fieldLights } from './approachlights.js'
import { gravel } from './gravel.js'

let source
export function portMesh() {
  if (source) return source
  source = Promise.all([
    modelRequest(new URL('./media/descent/rangeport.bin', import.meta.url), (r) => r.arrayBuffer()),
    modelRequest(new URL('./media/descent/rangeport.json', import.meta.url), (r) => r.json()),
  ])
    .then(([data, rig]) => {
      const { layers } = decode(data, null)
      let total = 0
      const set = new Map()
      for (const part of rig.parts) {
        const light = !!part.light
        const name = part.group === 'radar' ? 'radar' : 'shore'
        const key = name + Number(light)
        if (!set.has(key)) set.set(key, { name, light, indices: [] })
        const [offset, size] = part.light || part.steel
        total += size / 3
        const arr = layers[+light].index.array
        const list = set.get(key).indices
        for (let i = offset; i < offset + size; i++) list.push(arr[i])
      }
      if (total !== rig.triangles) throw Error('测站设施版本不符')
      const pieces = []
      for (const { name, light, indices } of set.values()) {
        const pivot = new T.Vector3(...(rig.units[name] || [0, 0, 0]))
        const layer = layers[+light]
        layer.setIndex(indices)
        const geometry = submesh(layer, 0, indices.length, pivot.clone().divideScalar(rig.scale))
        geometry.scale(rig.scale, rig.scale, rig.scale)
        pieces.push({ geometry, pivot, name, light, data: light ? lenses(geometry, name === 'radar') : null })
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

export function surveyPort(c, pieces, upload) {
  const root = new T.Group(),
    group = new T.Group()
  root.matrixAutoUpdate = false
  root.add(group)
  const steel = new T.MeshStandardMaterial({ metalness: 0.33, roughness: 0.61, vertexColors: true })
  steel.onBeforeCompile = (s) => {
    s.uniforms.night = field.night
    s.uniforms.scree = { value: gravel() }
    s.vertexShader =
      'varying vec3 factory;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n factory=position;')
    s.fragmentShader =
      'uniform float night; uniform sampler2D scree; varying vec3 factory;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 snap=abs(normalize(cross(dFdx(factory),dFdy(factory))));
      vec2 wall=snap.y>.59?factory.xz:snap.x>.61?factory.zy:factory.xy;
      float grit=texture2D(scree,wall*.11).r;
      float fine=texture2D(scree,wall*.44).r;
      vec2 cell=wall*vec2(.72,1.27);
      vec2 edge=abs(fract(cell)-.5)*2.;
      float joint=smoothstep(.93,1.,max(edge.x,edge.y))*(1.-smoothstep(.0,.38,length(fwidth(cell))));
      diffuseColor.rgb*=.76+.33*grit+.19*fine-.31*joint;
      diffuseColor.rgb*=.61+.39*smoothstep(.02,2.5,factory.y);
    `,
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `      #include <emissivemap_fragment>
      vec2 q=factory.xz;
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
        vec2 pier=q-vec2(-67.,36.);
        wash+=vec3(.23,.52,.74)*.48*exp2(-.012*dot(pier,pier));
        wash+=vec3(.17,.52,.81)*.41*exp2(-.19*abs(length(q)-36.));
        totalEmissiveRadiance+=night*wash*diffuseColor.rgb;
      }
`,
    )
  }
  const lights = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.7, 1.54, 1.31) })
  const rotor = []
  const paint = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.19, roughness: 0.79 })
  const field = fieldLights(c, paint)
  for (const { geometry, pivot, name, light, data } of pieces) {
    const mesh = new T.Mesh(geometry, light ? lights : steel)
    mesh.position.copy(pivot)
    if (name === 'radar') rotor.push(mesh)
    mesh.castShadow = mesh.receiveShadow = !light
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
  function closest(at, reach) {
    if (!at) return -1
    return c.chart.sites.findIndex((v) => rangeBearing(at, v.at, c.R).range < reach)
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
    return prepare(state.height < 18100 && near >= 0 ? near : dest >= 0 ? dest : near)
  }
  const wash = {
    deck: { value: new T.Vector4(0, 0, 0, 0) },
    tower: { value: new T.Vector3() },
    hangar: { value: new T.Vector3() },
  }
  function update(at, h, t, state, force, skyLevel = 1) {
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
    if (i < 0 || i !== live) return
    const site = c.chart.sites[i]
    field.update(i, state, at, skyLevel)
    root.visible = true
    chartMatrix(root.matrix, c, at, site.at, h)
    wash.deck.value.set(0, site.h + 4.4, 0, 1).applyMatrix4(root.matrix)
    wash.deck.value.w = 1 - skyLevel
    wash.tower.value.set(-76, site.h + 31, -38).applyMatrix4(root.matrix)
    wash.hangar.value.set(60, site.h + 11, -42).applyMatrix4(root.matrix)
    root.matrixWorldNeedsUpdate = true
    for (const mesh of rotor) mesh.rotation.y = t * 0.67
  }
  return {
    root,
    wash,
    prime,
    update,
    dispose() {
      closed = true
      cancel()
      steel.dispose()
      lights.dispose()
      field.dispose()
      closePaint(paint.map)
      paint.dispose()
      deck.geometry.dispose()
      for (const v of pieces) v.geometry.dispose()
    },
  }
}
