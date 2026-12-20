import * as T from 'three'
import { decode } from './keel.js'
import { submesh } from './rotors.js'
import { modelRequest } from './modelrequest.js'
import { jitter, rangeBearing, saturate } from './crust.js'
import { chartMatrix } from './underfoot.js'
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
        pieces.push({ geometry, pivot, name, light })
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
function apronPaint(c, site) {
  const canvas = document.createElement('canvas'),
    w = (canvas.width = canvas.height = 2048)
  const ctx = canvas.getContext('2d'),
    r = w * 0.5
  ctx.translate(r, r)
  ctx.fillStyle = '#252e37'
  ctx.fillRect(-r, -r, w, w)
  const stroke = (x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function line(a, b, c, d, color, size = 3) {
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(c, d)
    ctx.lineWidth = size
    ctx.strokeStyle = color
    ctx.stroke()
  }
  function mark(x, y, s, label, color) {
    ctx.fillStyle = color
    ctx.font = '900 ' + s + 'px "Arial Black",sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(label, x, y)
  }
  function arc(rad, a, b, color, size = 2) {
    ctx.beginPath()
    ctx.arc(0, 0, rad, a, b)
    ctx.strokeStyle = color
    ctx.lineWidth = size
    ctx.stroke()
  }
  const dark = '#12191f',
    yellow = ['#e4a344', '#68c3cf', '#ec6743'][site],
    paper = '#d8dcd5'
  let k = c.seed
  const random = () => jitter(++k) * 0.5 + 0.5
  for (let j = -11; j < 11; j++)
    for (let i = -9; i < 9; i++) {
      const x = i * 126,
        y = j * 102
      const tone = 42 + Math.floor(random() * 12)
      stroke(x, y, 126, 102, dark)
      stroke(x + 1, y + 1, 124, 100, `rgb(${tone},${tone + 10},${tone + 17})`)
      line(x, y, x + 124, y, '#727678', 1)
      line(x, y + 1, x, y + 100, '#525e62', 1)
      stroke(x + 8, y + 9, 11, 3, '#1a252b')
      for (let z = 0; z < 4; z++) stroke(x + 119, y + 14 + z * 22, 4, 3, dark)
      if (random() > 0.62) {
        for (let z = 0; z < 6; z++) stroke(x + 86, y + 57 + z * 5, 24, 3, '#1d2a31')
      }
    }
  for (let i = 0; i < 34000; i++) {
    const g = random()
    stroke(
      random() * w - r,
      random() * w - r,
      1 + random() * 11,
      1 + random() * 2,
      g > 0.55 ? 'rgba(234,222,214,.15)' : 'rgba(0,0,0,.21)',
    )
  }
  for (let i = 0; i < 4; i++) {
    ctx.save()
    ctx.rotate((Math.PI * i) / 2)
    for (let side of [-1, 1]) {
      line(696, side * 122, 962, side * 122, yellow, 8)
      line(703, side * 147, 909, side * 147, paper, 4)
      line(204, side * 101, 642, side * 101, '#d9d3ab', 3)
      line(200, side * 205, 508, side * 205, '#151b20', 8)
      line(200, side * 202, 508, side * 202, yellow, 4)
    }
    for (let j = 0; j < 8; j++) {
      line(666 + j * 34, -81, 680 + j * 34, 0, paper, 10)
      line(680 + j * 34, 0, 666 + j * 34, 81, paper, 10)
    }
    for (let j = 0; j < 3; j++) line(142 + 122 * j, 0, 206 + 122 * j, 0, yellow, 5)
    for (let j = 0; j < 5; j++) arc(617 + j * 7, 0.079, 0.516, '#25333c', 4)
    arc(599, 0.056, 1.35, yellow, 9)
    arc(457, 0.36, 1.22, '#c8c9bb', 4)
    arc(521, 0.51, 1.07, dark, 15)
    for (let j = 0; j < 15; j++) arc(521, 0.523 + 0.036 * j, 0.535 + 0.036 * j, paper, 9)
    arc(344, 0.47, 1.08, yellow, 6)
    arc(906, 0.17, 1.4, dark, 26)
    arc(871, 0.17, 1.4, paper, 4)
    arc(922, 0.171, 1.36, yellow, 7)
    for (let j = 0; j < 39; j++) {
      ctx.save()
      ctx.rotate(0.19 + 0.0303 * j)
      line(897, -4, 919, 3, yellow, 11)
      ctx.restore()
    }
    ctx.rotate(0.7854)
    stroke(-132, -847, 264, 169, '#27323a')
    mark(0, -730, 96, `${String.fromCharCode(65 + site)} 0${site + 1}`, paper)
    mark(0, -688, 23, 'RANGE    /    ' + String(c.chart.body).padStart(3, '0'), yellow)
    for (const s of [-1, 1]) {
      stroke(s * 159 - 11, -833, 22, 129, yellow)
      for (let j = 0; j < 5; j++) stroke(s * 218 - 5, -823 + j * 24, 10, 13, paper)
    }
    ctx.restore()
  }
  arc(632, 0, Math.PI * 2, dark, 2)
  arc(168, 0, Math.PI * 2, yellow, 4)
  arc(190, 0, Math.PI * 2, paper, 5)
  mark(0, 46, 151, 'H', paper)
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48
    ctx.save()
    ctx.rotate(a)
    line(950, 0, i % 8 ? 981 : 1008, 0, i % 8 ? dark : paper, i % 8 ? 4 : 9)
    ctx.restore()
  }
  for (let i = 0; i < 1000; i++) {
    const x = random() * 2 * r - r,
      y = random() * 2 * r - r
    stroke(x, y, random() * 11, 3, '#151e233f')
  }
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function surveyPort(c, pieces) {
  const root = new T.Group(),
    group = new T.Group()
  root.matrixAutoUpdate = false
  root.add(group)
  const steel = new T.MeshStandardMaterial({ metalness: 0.33, roughness: 0.61, vertexColors: true })
  steel.onBeforeCompile = (s) => {
    s.uniforms.scree = { value: gravel() }
    s.vertexShader =
      'varying vec3 factory;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n factory=position;')
    s.fragmentShader =
      'uniform sampler2D scree; varying vec3 factory;\n' +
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
  }
  const lights = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.7, 1.54, 1.31) })
  const rotor = []
  for (const { geometry, pivot, name, light } of pieces) {
    const mesh = new T.Mesh(geometry, light ? lights : steel)
    mesh.position.copy(pivot)
    if (name === 'radar') rotor.push(mesh)
    mesh.castShadow = mesh.receiveShadow = !light
    group.add(mesh)
  }
  const paint = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.19, roughness: 0.79 })
  const deck = new T.Mesh(new T.CircleGeometry(33.23, 144), paint)
  deck.position.y = 4.399
  deck.rotation.x = -Math.PI * 0.5
  deck.receiveShadow = true
  group.add(deck)
  let live = -1
  function update(at, h, t) {
    root.visible = false
    if (h > 18100) return
    const i = c.chart.sites.findIndex((v) => rangeBearing(at, v.at, c.R).range < 15300)
    if (i < 0) return
    const site = c.chart.sites[i]
    if (i !== live) {
      paint.map?.dispose()
      paint.map = apronPaint(c, i)
      paint.needsUpdate = true
      group.position.y = site.h
      live = i
    }
    root.visible = true
    chartMatrix(root.matrix, c, at, site.at, h)
    root.matrixWorldNeedsUpdate = true
    for (const mesh of rotor) mesh.rotation.y = t * 0.67
  }
  return {
    root,
    update,
    dispose() {
      steel.dispose()
      lights.dispose()
      paint.map?.dispose()
      paint.dispose()
      deck.geometry.dispose()
      for (const v of pieces) v.geometry.dispose()
    },
  }
}
