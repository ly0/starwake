// A flat top view of the installed gate, with the correct foreshortening
// for this chord. The CPU path also works after WebGL context loss.
import { Vector3 } from 'three'
import { createGate } from './architecture.js'
import { mountGate } from './gateaxis.js'
import { plateWidth } from './proportions.js'
import { surfacePass } from './surfacepass.js'

const models = new Map(),
  plates = new Map()
const tile = 896
let textures
function finishes(material) {
  if (!material.map) return null
  if (!textures) {
    const read = (t) => t.image.getContext('2d').getImageData(0, 0, 1024, 1024).data
    textures = [read(material.map), read(material.emissiveMap)]
  }
  return textures
}
function enamel(p, mesh, rgba) {
  const attr = mesh.geometry.attributes,
    paint = attr.color.array
  const uv = attr.uv?.array
  const maps = finishes(mesh.material)
  const level = mesh.material.isMeshBasicMaterial
  const code = new Uint8ClampedArray(3)
  return {
    face(a, b, c, area) {
      const u = p[b + 2] - p[a + 2],
        v = p[c + 2] - p[a + 2]
      // The signed surface normal in screen coordinates. Chart south
      // points down the image and depth grows towards the observer.
      const x = u * (p[c + 1] - p[a + 1]) - v * (p[b + 1] - p[a + 1])
      const y = v * (p[b] - p[a]) - u * (p[c] - p[a])
      const len = Math.hypot(x, y, area)
      const key = Math.max(0, (-0.32 * x - 0.65 * y - 0.69 * area) / len)
      const rim = Math.max(0, (0.84 * x + 0.23 * y - 0.34 * area) / len)
      const light = 0.23 + 1.19 * key + 0.37 * rim
      for (let i = 0; i < 3; i++) {
        const value = paint[a + i] * (level ? 1.22 : light * (0.92 + i * 0.066))
        code[i] = 255 * Math.pow(value, 0.4545)
      }
    },
    write(pixel, a, b, c, u, v) {
      const ptr = pixel * 4
      if (!maps) {
        rgba[ptr] = code[0]
        rgba[ptr + 1] = code[1]
        rgba[ptr + 2] = code[2]
      } else {
        const x = (a / 3) * 2,
          y = (b / 3) * 2,
          z = (c / 3) * 2
        const nx = ((1 - u - v) * uv[x] + u * uv[y] + v * uv[z]) * 1024
        const ny = ((1 - u - v) * uv[x + 1] + u * uv[y + 1] + v * uv[z + 1]) * 1024
        const i = 4 * ((1023 - (ny & 1023)) * 1024 + (nx & 1023))
        const grain = maps[0][i] / 238
        for (let k = 0; k < 3; k++) rgba[ptr + k] = code[k] * grain + maps[1][i + k] * 1.2
      }
      rgba[ptr + 3] = 255
    },
  }
}
// Intersect each parallel ray with the actual tilted circular field.
// Its projected minor axis can be smaller than a single pixel.
function glass(axis, n, k, depth, rgba) {
  const [x, y, z] = axis.n,
    r = k * 0.63,
    centre = n * 0.5 - 0.5
  if (Math.abs(y) * r < 0.5) return
  const ink = [
    [104, 218, 255],
    [95, 247, 202],
    [181, 163, 255],
  ][axis.tier]
  const range = Math.min(centre, Math.ceil(r))
  for (let row = Math.ceil(centre - range); row <= centre + range; row++) {
    const v = row - centre
    for (let col = Math.ceil(centre - range); col <= centre + range; col++) {
      const u = col - centre,
        w = -(u * x + v * z) / y
      const pixel = row * n + col
      if (w <= depth[pixel]) continue
      const q = (u * u + v * v + w * w) / (r * r)
      if (q >= 1) continue
      const d = Math.sqrt(q)
      const ptr = pixel * 4,
        intensity = 0.38 + 0.56 * d ** 4 + 0.18 * Math.cos(d * 51) ** 18
      const alpha = 0.12 + 0.33 * d ** 5 + 0.52 * Math.exp(-((d - 0.925) ** 2) * 970)
      const a = rgba[ptr + 3] ? alpha : 1
      for (let i = 0; i < 3; i++) rgba[ptr + i] = ink[i] * intensity * a + (1 - a) * rgba[ptr + i]
      rgba[ptr + 3] = Math.max(rgba[ptr + 3], 255 * alpha)
    }
  }
}
export function gatePixels(axis, n = tile) {
  const tier = axis.tier
  if (!models.has(tier)) models.set(tier, createGate(tier))
  const model = models.get(tier)
  mountGate(model, axis)
  model.updateMatrixWorld(true)
  const depth = new Float32Array(n * n).fill(-Infinity)
  const rgba = new Uint8ClampedArray(n * n * 4)
  const k = n / plateWidth('gate', tier)
  const v = new Vector3()
  model.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.transparent) return
    const pos = mesh.geometry.attributes.position
    const p = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
      p[3 * i] = v.x * k + n * 0.5 - 0.5
      p[3 * i + 1] = v.z * k + n * 0.5 - 0.5
      p[3 * i + 2] = v.y * k
    }
    surfacePass(p, mesh.geometry.index.array, n, depth, enamel(p, mesh, rgba))
  })
  glass(axis, n, k, depth, rgba)
  return rgba
}
export function gatePlate(axis) {
  const key = axis.id * 256 + axis.way
  if (plates.has(key)) return plates.get(key)
  const image = document.createElement('canvas')
  image.width = image.height = tile
  const context = image.getContext('2d')
  context.putImageData(new ImageData(gatePixels(axis), tile, tile), 0, 0)
  if (plates.size >= 6) plates.delete(plates.keys().next().value)
  plates.set(key, image)
  return image
}
