// The same four boarding points are used by the road display, the shuttle
// timetable and the survey clearance test. Their geometry is shared.
import * as T from 'three'
import { decode } from './keel.js'
import { submesh } from './rotors.js'
import { modelRequest } from './modelrequest.js'
import { waysides, coachStages, supplyStages, roadStops } from './yardroads.js'

const origin = new T.Vector3()
let source
export function waysideMesh() {
  return (source ??= modelRequest(new URL('./media/descent/wayside.bin', import.meta.url), async (r) =>
    readShelter(await r.arrayBuffer()),
  ).catch((e) => {
    source = null
    throw e
  }))
}

export function readShelter(bytes) {
  const { layers, wear } = decode(bytes, null)
  const [frame, lamps] = layers
  const parts = []
  try {
    if (frame.attributes.position.count !== wear.length) throw Error('候车区玻璃分区不完整')
    frame.setAttribute('pane', new T.BufferAttribute(wear, 1, true))
    const opaque = [],
      windows = []
    for (const layer of layers) {
      const p = layer.attributes.position
      const idx = layer.index.array
      if (!idx.length || idx.length % 3) throw Error('候车区三角面缺失')
      for (let j = 0; j < idx.length; j += 3) {
        const a = idx[j],
          b = idx[j + 1],
          c = idx[j + 2]
        if (Math.max(a, b, c) >= p.count) throw Error('候车区缺失顶点')
        if (layer === frame) {
          if (wear[a] !== wear[b] || wear[a] !== wear[c]) throw Error('候车区玻璃边缘损坏')
          ;(wear[a] ? windows : opaque).push(a, b, c)
        }
      }
    }
    const append = (layer, glass = false, light = false) => {
      if (!layer.index.count) throw Error('候车区材质缺失')
      const geometry = submesh(layer, 0, layer.index.count, origin)
      geometry.scale(2, 2, 2)
      parts.push({ name: 'waiting', glass, light, geometry, pivot: origin })
      const p = geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        if (!(
          Math.hypot(x - 4.41, z + 1.6) <= 7.84 &&
          y >= -0.185 &&
          y <= 3.65 &&
          Math.hypot(47.55 + x, z) >= 49.01
        ))
          throw Error('候车区净空与车道不符')
      }
    }
    frame.setIndex(opaque)
    append(frame)
    frame.setIndex(windows)
    append(frame, true)
    append(lamps, false, true)
    return parts
  } catch (e) {
    for (const q of parts) q.geometry.dispose()
    throw e
  } finally {
    for (const layer of layers) layer.dispose()
  }
}

export function waitsAt({ angle, c, s }) {
  return new T.Matrix4().makeRotationY(-angle).setPosition(47.55 * c, 0, 47.55 * s)
}

export function waitingMesh(geometry, material) {
  const mesh = new T.InstancedMesh(geometry, material, waysides.length)
  for (const [i, stop] of waysides.entries()) mesh.setMatrixAt(i, waitsAt(stop))
  mesh.name = 'Shuttle shelters'
  // A sequential union of four spheres on the ring can overshoot the
  // entire apron by 20 m. Rotation preserves each point's hub radius.
  const p = geometry.attributes.position
  let reach = 0
  for (let i = 0; i < p.count; i++)
    reach = Math.max(reach, Math.hypot(p.getX(i) + 47.55, p.getY(i) - 1.65, p.getZ(i)))
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1.65, 0), reach + 0.002)
  return mesh
}

// All eight faces use one atlas. After the first upload we only change
// the texture coordinates for a digit or status that has actually changed.
const w = 384,
  h = 576
function atlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 3 * w
  canvas.height = 2 * h
  const ctx = canvas.getContext('2d')
  const mint = '#92ffe1',
    gold = '#ffd07d',
    silver = '#edf5f6',
    ink = '#071924',
    rail = '#213e4b'
  function patch(x, y, dx, dy, col = ink) {
    ctx.fillStyle = col
    ctx.fillRect(x, y, dx, dy)
  }
  function title(label, x, y, scale, col = silver, align = 'left', bold = 540) {
    ctx.font = bold + ' ' + scale + 'px "PingFang SC","Microsoft YaHei",sans-serif'
    ctx.fillStyle = col
    ctx.textAlign = align
    ctx.fillText(label, x, y)
  }
  patch(0, 0, canvas.width, canvas.height)
  for (const [i, stop] of coachStages.entries()) {
    ctx.save()
    ctx.translate((i % 2) * w, (i >> 1) * h)
    patch(6, 5, w - 12, 67, mint)
    title('0' + (i + 1), 28, 54, 43, ink, 'left', 680)
    title('环场接驳', w - 24, 50, 31, ink, 'right', 660)
    title(roadStops[stop], 28, 161, 68, silver, 'left', 660)
    for (let j = 0; j < 4; j++) {
      const x = 60 + j * 88
      if (j < 3) patch(x, 210, 90, 6, rail)
      ctx.beginPath()
      ctx.arc(x, 213, i === j ? 14 : 10, 0, Math.PI * 2)
      ctx.fillStyle = i === j ? mint : '#728f9e'
      ctx.fill()
      title(roadStops[coachStages[j]], x, 265, 22, i === j ? mint : silver, 'center')
    }
    patch(28, 288, w - 56, 2, rail)
    patch(28, 426, w - 56, 2, rail)
    title('接驳车', 28, 345, 31, mint)
    title('秒', 339, 392, 21, '#b2d4df', 'center')
    if (supplyStages.includes(stop)) {
      title('货运车', 28, 480, 31, gold)
      title('秒', 339, 527, 21, '#b2d4df', 'center')
    } else {
      title('下一站', 28, 489, 27, '#b2d4df')
      title('→  ' + roadStops[coachStages[(i + 1) % 4]], w - 29, 509, 45, silver, 'right')
    }
    ctx.restore()
  }
  const digits = []
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 10; i++) {
      const x = w * 2 + (i % 5) * 74,
        y = row * 484 + Math.floor(i / 5) * 116
      title(String(i), x + 37, y + 92, 96, row ? gold : mint, 'center', 640)
      digits.push([x, y, 74, 116])
    }
  }
  const tiles = [
    [w * 2, 240, 170, 49],
    [w * 2, 303, 170, 49],
    [w * 2, 366, 170, 49],
    [w * 2, 427, 170, 49],
  ]
  for (const [i, text] of ['等待信号', '抵达', '发车', ''].entries()) {
    const [x, y] = tiles[i]
    title(text, x + 4, y + 36, 27, i === 2 ? mint : silver)
  }
  for (const [i, tag] of ['A-01', 'B-02', 'C-03'].entries()) {
    const x = w * 2 + 199,
      y = 243 + i * 68
    patch(x + 3, y + 2, 144, 54, rail)
    title(tag, x + 75, y + 41, 33, silver, 'center', 650)
    tiles.push([x, y, 150, 60])
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, tiles, digits }
}

export function stopClocks() {
  const { texture, tiles, digits } = atlas()
  const geometry = new T.BufferGeometry()
  const positions = [],
    indices = [],
    uv = [],
    slots = []
  const p = new T.Vector3()
  const yAxis = new T.Vector3(0, 1, 0)
  for (const [i, stop] of waysides.entries()) {
    const matrix = waitsAt(stop)
    for (const face of [1, -1]) {
      const angle = 0.37 + (face < 0 ? Math.PI : 0)
      function quad(left, top, width, height, plane, region) {
        const start = uv.length,
          base = start / 2
        for (const [u, v] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
        ]) {
          p.set(((left + u * width) / w - 0.5) * 1.36, (0.5 - (top + v * height) / h) * 2.065, plane)
          p.applyAxisAngle(yAxis, angle)
            .add(new T.Vector3(5.224, 1.639, -1.073))
            .applyMatrix4(matrix)
          positions.push(p.x, p.y, p.z)
          uv.push(0, 0)
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
        let last
        const show = (area, out) => {
          if (last === area) return false
          last = area
          const [x, y, dx, dy] = area,
            l = (x + 2) / texture.image.width,
            r = (x + dx - 2) / texture.image.width,
            t = 1 - (y + 2) / texture.image.height,
            b = 1 - (y + dy - 2) / texture.image.height
          const values = [l, t, l, b, r, b, r, t]
          for (let k = 0; k < 8; k++) out[start + k] = values[k]
          return true
        }
        if (region) show(region, uv)
        return show
      }
      quad(0, 0, w, h, 0.09, [(i % 2) * w, (i >> 1) * h, w, h])
      slots.push({ id: quad(231, 104, 129, 53, 0.096) })
      for (let line = 0; line < 2; line++) {
        const index = line ? supplyStages.indexOf(stop.stop) : i
        if (index < 0) continue
        const y = 299 + line * 135
        slots.push({
          line,
          index,
          text: quad(24, y + 61, 148, 46, 0.095),
          tens: quad(179, y + 9, 69, 105, 0.095),
          ones: quad(249, y + 9, 69, 105, 0.095),
        })
      }
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const attr = new T.Float32BufferAttribute(uv, 2).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('uv', attr)
  geometry.setIndex(indices)
  const material = new T.MeshBasicMaterial({ map: texture, toneMapped: false })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Shuttle departures'
  mesh.visible = false
  return {
    mesh,
    paint(site, state, range) {
      mesh.visible = site >= 0 && site < 3 && range < 279
      if (!mesh.visible) return false
      let dirty = false
      for (const slot of slots) {
        if (slot.id) {
          dirty = slot.id(tiles[site + 4], attr.array) || dirty
          continue
        }
        const line = slot.line,
          car = state.service?.find((v) => v.id === 2 * site + line + 1)
        const t = car?.boards?.[slot.index]
        const valid = Number.isInteger(t) && t !== 0 && Math.abs(t) <= 495
        const sec = Math.ceil(Math.abs(t) / 5)
        dirty = slot.text(tiles[!valid ? 0 : t < 0 ? 2 : 1], attr.array) || dirty
        dirty = slot.tens(valid ? digits[line * 10 + Math.floor(sec / 10)] : tiles[3], attr.array) || dirty
        dirty = slot.ones(valid ? digits[line * 10 + (sec % 10)] : tiles[3], attr.array) || dirty
      }
      if (dirty) attr.needsUpdate = true
      return dirty
    },
    dispose() {
      texture.dispose()
      material.dispose()
      geometry.dispose()
    },
  }
}
