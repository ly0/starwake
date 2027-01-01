// A low-frequency interstellar emission field centred on the actual
// navigable stars. Chart coordinates are (east, south, elevation).
// This is a visual field only. No generated particles are chart contacts.
export const lattice = { origin: [-480, -360, -104], size: [232, 184, 50], cell: 4 }
export function emissivity(list, scenery) {
  const {
    origin: [ox, oy, oz],
    size: [w, h, l],
    cell,
  } = lattice
  const count = w * h * l
  const values = new Float32Array(count * 4)
  const radius = 7
  const curve = new Float32Array(64 * 256)
  for (let i = 0; i < curve.length; i++) {
    const d = i / 256
    curve[i] =
      (Math.exp(-d / (2 * 2.63 ** 2)) + 0.69 * Math.exp(-d / 2.4)) * Math.max(0, Math.min(1, (49 - d) / 11))
  }
  const dyes = scenery.map((s) => {
    const n = Number.parseInt(s.color.slice(1), 16)
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
  })
  for (const p of list) {
    const cx = (p.x - ox) / cell - 0.5,
      cy = (p.y - oy) / cell - 0.5,
      cz = (p.z - oz) / cell - 0.5
    const [r, g, b] = dyes[p.region]
    const lowX = Math.ceil(cx - radius),
      highX = Math.floor(cx + radius)
    for (let z = Math.ceil(cz - radius); z <= cz + radius; z++) {
      const dz = (cz - z) ** 2
      for (let y = Math.ceil(cy - radius); y <= cy + radius; y++) {
        const yz = dz + (cy - y) ** 2
        if (yz >= 49) continue
        let j = ((z * h + y) * w + lowX) * 4
        for (let x = lowX; x <= highX; x++, j += 4) {
          const d = yz + (cx - x) ** 2
          if (d >= 49) continue
          const f = curve[(d * 256) | 0]
          values[j] += r * f
          values[j + 1] += g * f
          values[j + 2] += b * f
          values[j + 3] += f
        }
      }
    }
  }
  const field = new Uint8Array(count * 4)
  // Smoothly compress crowded clusters. Premultiply the emissive colour
  // so trilinear filtering never desaturates the edges.
  for (let j = 0; j < field.length; j += 4) {
    const a = values[j + 3]
    if (!a) continue
    const v = 255 / (a + 11)
    for (let c = 0; c < 4; c++) field[j + c] = Math.round(values[j + c] * v)
  }
  return field
}

// Repeating 3D grain is sampled in galactic coordinates, not screen UVs.
export function grains() {
  const noise = new Uint8Array(4 * 64 ** 3)
  let n = 0x31942657
  for (let i = 0; i < noise.length; i++) {
    n ^= n << 13
    n ^= n >>> 17
    n ^= n << 5
    noise[i] = n >>> 24
  }
  return noise
}

// Finite sources instead of a light at the centre of each region. These
// are relative visual weights by spectral class (not navigation distances or
// the irradiance used by the flight computer). A dark primary supplies no
// light. The radius floor keeps a star crossing a voxel face continuous.
const spectra = [
  [1, 0.71, 0.36],
  [0.44, 0.94, 2.4],
  [2.15, 0.42, 0.12],
  [0.37, 0.45, 0.61],
  [1.16, 0.86, 1.61],
  [0, 0, 0],
  [0.13, 0.77, 1.18],
]

export function irradiation(list) {
  const {
    origin,
    size: [nx, ny, nz],
    cell,
  } = lattice
  const count = nx * ny * nz
  const field = new Float32Array(4 * count)
  const kernel = new Float32Array(36 * 256)
  for (let j = 0; j < kernel.length; j++) {
    const r2 = j / 256
    const t = 1 - r2 / 36
    kernel[j] = (t * t) / (1 + 0.74 * r2)
  }
  for (const p of list) {
    const [r, g, b] = spectra[p.star]
    if (r + g + b === 0) continue
    const u = (p.x - origin[0]) / cell - 0.5
    const v = (p.y - origin[1]) / cell - 0.5
    const w = (p.z - origin[2]) / cell - 0.5
    for (let z = Math.max(0, Math.ceil(w - 6)); z <= Math.min(nz - 1, w + 6); z++) {
      for (let y = Math.max(0, Math.ceil(v - 6)); y <= Math.min(ny - 1, v + 6); y++) {
        const yz = (y - v) ** 2 + (z - w) ** 2
        if (yz >= 36) continue
        for (let x = Math.max(0, Math.ceil(u - 6)); x <= Math.min(nx - 1, u + 6); x++) {
          const d = (x - u) ** 2 + yz
          if (d >= 36) continue
          const j = 4 * ((z * ny + y) * nx + x)
          const f = kernel[(d * 256) | 0]
          field[j] += f * r
          field[j + 1] += f * g
          field[j + 2] += f * b
          field[j + 3] += f * f
        }
      }
    }
  }
  const packed = new Uint8Array(4 * count)
  for (let i = 0; i < field.length; i += 4) {
    const gain = 255 / (2.3 + Math.max(field[i], field[i + 1], field[i + 2]))
    for (let j = 0; j < 3; j++) packed[i + j] = Math.round(field[i + j] * gain)
    packed[i + 3] = Math.round((255 * field[i + 3]) / (1.14 + field[i + 3]))
  }
  return packed
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    const colour = emissivity(data.stars, data.palette)
    const texture = grains()
    const light = irradiation(data.stars)
    self.postMessage({ colour, texture, light }, [colour.buffer, texture.buffer, light.buffer])
  }
}
