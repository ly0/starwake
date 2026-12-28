// Each station loads only its own terminal. The pack is in metres,
// centred on the building, with the entrance facing local -Z.
import * as T from 'three'
import { decode } from './keel.js'
import { submesh } from './rotors.js'
import { modelRequest } from './modelrequest.js'
import { lenses } from './approachlights.js'
import { concourse } from './yardroads.js'

export const halls = {
  0: 'tidehall',
  2: 'kilnhall',
  3: 'firnhall',
  4: 'domehall',
  5: 'shadehall',
  7: 'leafhall',
}
const models = new Map()
const scale = 4
const zero = new T.Vector3()
export function hallMesh(terrain) {
  const key = halls[terrain] || halls[7]
  if (models.has(key)) return models.get(key)
  const source = modelRequest(new URL(`./media/descent/${key}.bin`, import.meta.url), async (r) =>
    readHall(await r.arrayBuffer(), terrain),
  ).catch((err) => {
    models.delete(key)
    throw err
  })
  models.set(key, source)
  return source
}

// Keep the long grain on the long leg of each sawn face. The exporter
// splits normals at the arrises, so both triangles of a timber face can
// share one basis, even on an inclined brace or a raked handrail.
function cutStock(geometry) {
  const { position, normal, color, uv } = geometry.attributes
  const indices = geometry.index.array
  const faces = new Map()
  const p = new T.Vector3()
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]
    const r = color.getX(a),
      b = color.getZ(a)
    const sum = r + b + color.getY(a)
    if (!sum || Math.abs(r / sum - 0.683) > 0.052 || Math.abs(b / sum - 0.084) > 0.033) continue
    const vertices = [a, indices[i + 1], indices[i + 2]]
    let frame = faces.get(a) || faces.get(vertices[1]) || faces.get(vertices[2])
    if (!frame) {
      const pts = vertices.map((j) => new T.Vector3().fromBufferAttribute(position, j))
      const edges = pts.map((v, k) => new T.Vector3().subVectors(v, pts[(k + 1) % 3]))
      // Discard the diagonal and the shortest side.
      const length = edges.sort((x, y) => x.lengthSq() - y.lengthSq())[1].normalize()
      const n = new T.Vector3().fromBufferAttribute(normal, a)
      frame = { length, width: new T.Vector3().crossVectors(n, length).normalize() }
    }
    for (const j of vertices) {
      faces.set(j, frame)
      p.fromBufferAttribute(position, j)
      uv.setXY(j, p.dot(frame.width), p.dot(frame.length))
    }
  }
}

export function readHall(data, terrain) {
  const [x, north, high, width] = concourse(terrain)
  const turn = Math.atan2(x, -north)
  const { layers, wear } = decode(data, null)
  const [steel, glow] = layers
  const pieces = []
  try {
    if (wear.length !== steel.attributes.position.count) throw Error('航站楼材质不完整')
    steel.setAttribute('pane', new T.BufferAttribute(wear, 1, true))
    const classes = [[], []]
    const arr = steel.index.array
    for (let j = 0; j < arr.length; j += 3) {
      const a = arr[j],
        b = arr[j + 1],
        c = arr[j + 2]
      if (wear[a] === undefined || wear[a] !== wear[b] || wear[a] !== wear[c])
        throw Error('航站楼玻璃分区损坏')
      classes[Number(!!wear[a])].push(a, b, c)
    }
    const append = (layer, name, light = false) => {
      if (!layer.index.count || layer.index.count % 3) throw Error('航站楼几何分区损坏')
      const geometry = submesh(layer, 0, layer.index.count, zero)
      const pos = geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const r = Math.hypot(pos.getX(i), pos.getZ(i)) * scale
        if (!(r <= width + 0.002 && pos.getY(i) * scale <= high + 0.002 && pos.getY(i) * scale >= -1))
          throw Error('航站楼净空数据不符')
      }
      geometry.scale(scale, scale, scale)
      if (name === 'hall' && !light && (terrain === 0 || terrain === 7)) cutStock(geometry)
      geometry.rotateY(turn)
      geometry.translate(x, 0, -north)
      pieces.push({ name, geometry, light, pivot: zero, data: light ? lenses(geometry) : null })
    }
    steel.setIndex(classes[0])
    append(steel, 'hall')
    steel.setIndex(classes[1])
    append(steel, 'curtain')
    append(glow, 'hall', true)
    const entrance = new T.Vector3(0, 4.14, -12.56).applyAxisAngle(new T.Vector3(0, 1, 0), turn)
    entrance.x += x
    entrance.z -= north
    pieces[0].signs = [{ group: 'atrium', at: entrance.toArray(), width: 6.8, yaw: -Math.PI / 2 - turn }]
    pieces[0].display = {
      0: [0, 9.869, -7.218, 8.014],
      2: [0, 8.167, -9.338, 7.915],
      4: [0, 6.887, -12.186, 7.613],
      3: [0, 9.113, -7.642, 5.498],
      5: [0, 7.715, -7.289, 6.55],
      7: [0, 9.29, -8.404, 6.82],
    }[terrain]
    return pieces
  } finally {
    for (const layer of layers) layer.dispose()
  }
}
