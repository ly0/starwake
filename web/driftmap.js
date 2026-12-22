// A read-only view of the 8 m clipmap. Hardware interpolation of
// the two bytes followed by a dot product also interpolates their sum.
// Store height in the tangent frame of the terrain, not sea level.
import * as T from 'three'
import { line, stride } from './heightfield.js'
import { dustFrame, hasSand } from './wadi.js'

export function packSand(data, sheet) {
  for (let i = 0, p = 0; i < line * line; i++, p += stride) {
    const n = Math.max(0, Math.min(65535, Math.round(sheet[p + 1] * 8) + 32768))
    data[4 * i] = n >> 8
    data[4 * i + 1] = n & 255
    data[4 * i + 2] = Math.round(255 * Math.max(0, Math.min(1, sheet[p + 8])))
    data[4 * i + 3] = Math.round(127.5 * (1 + sheet[p + 6]))
  }
}

export function sandSheet(device, c) {
  const active = hasSand(c.chart)
  const size = active ? line : 1
  const layer = device.createTexture({
    label: 'Sand clearance',
    size: [size, size],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
  })
  const bytes = new Uint8Array(size * size * 4),
    inverse = new T.Matrix4()
  let previous, version
  function write(frame, layerState, at, h) {
    frame[102] = 0
    if (!active || h > 3830 || !layerState) return
    const { sky, sheet, matrix } = layerState
    const buffer = sheet?.geometry.attributes.position?.data
    if (!buffer || buffer.count < line * line || sky.load < 0.001) return
    if (previous !== buffer || version !== buffer.version) {
      packSand(bytes, buffer.array)
      device.queue.writeTexture({ texture: layer }, bytes, { bytesPerRow: line * 4 }, [line, line])
      previous = buffer
      version = buffer.version
    }
    const q = dustFrame(c.chart, at, sky.seconds)
    inverse.copy(matrix).invert().toArray(frame, 84)
    frame.set([sheet.x, sheet.z, sky.load, sky.seconds % 32], 100)
    frame.set([...q.origin, sky.wind[0]], 104)
    frame.set([...q.e, sky.wind[1]], 108)
    frame.set([...q.n, 0], 112)
    frame.set([...q.u, 0], 116)
  }
  return { view: layer.createView(), write }
}
