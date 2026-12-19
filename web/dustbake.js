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
      (Math.exp(-d / (2 * 2.63 ** 2)) + 0.69 * Math.exp(-d / 2.4)) *
      Math.max(0, Math.min(1, (49 - d) / 11))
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

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    const colour = emissivity(data.stars, data.palette)
    const texture = grains()
    self.postMessage({ colour, texture }, [colour.buffer, texture.buffer])
  }
}
