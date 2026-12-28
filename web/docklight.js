// Indirect light from the lamps of the actual installation. A field in
// the A-01 tangent can be sampled both by the steel and by the moving
// mist. Reuse it across turns instead of issuing a light per shipway.
import * as T from 'three'
const width = 176,
  height = 88,
  depth = 192
const spacing = 66
const offset = [(width * spacing) / 2, 330, depth * spacing - 2640]
export const yardLight = `
  uniform highp sampler3D yardFlux;
  vec3 yardUV(vec3 p){
    return (p+vec3(${offset[0]}.,${offset[1]}.,${offset[2]}.))/vec3(${width * spacing}.,${height * spacing}.,${depth * spacing}.);
  }
  vec3 yardIrradiance(vec3 p) {
    vec3 q=yardUV(p);
    vec3 f=texture(yardFlux,q).rgb;
    float bound=max(max(abs(q.x-.5),abs(q.z-.5)),abs(q.y-.5));
    return f*f*(1.-smoothstep(.466,.499,bound));
  }`

export function floodlights(marks, installed, carriers) {
  const data = new Uint8Array(width * height * depth * 4)
  // Compact smooth radial kernel for diffuse work lamps. Blend in
  // linear light. Saturate softly so that crowded deck windows keep
  // their colour and solitary lamps do not disappear at the next pier.
  function add(x, y, z, r, c, power, warning = false) {
    x = (x + offset[0]) / spacing - 0.5
    y = (y + offset[1]) / spacing - 0.5
    z = (z + offset[2]) / spacing - 0.5
    r /= spacing
    const left = Math.max(1, Math.ceil(x - r)),
      right = Math.min(width - 2, x + r)
    const near = Math.max(1, Math.ceil(z - r)),
      far = Math.min(depth - 2, z + r)
    const lo = Math.max(1, Math.ceil(y - r)),
      hi = Math.min(height - 2, y + r)
    const fall = 1 / (r * r)
    const warm = c.r >= c.b
    const red = power * (warm ? 1 : 0.23),
      green = power * (warning ? .063 : warm ? .383 : .588),
      blue = power * (warning ? .018 : warm ? .102 : 1)
    for (let k = near; k <= far; k++) {
      const dz = (k - z) * (k - z)
      for (let j = lo; j <= hi; j++) {
        const d = dz + (j - y) * (j - y)
        if (d >= r * r) continue
        let p = ((k * height + j) * width + left) * 4
        for (let i = left; i <= right; i++, p += 4) {
          const h = (d + (x - i) * (x - i)) * fall
          if (h >= 1) continue
          const u = ((1 - h) * (1 - h)) / (1 + 7 * h)
          data[p] = Math.min(255, data[p] + red * u + 0.5)
          data[p + 1] = Math.min(255, data[p + 1] + green * u + 0.5)
          data[p + 2] = Math.min(255, data[p + 2] + blue * u + 0.5)
        }
      }
    }
  }
  for (const { at, color, size, warning } of marks) {
    if (warning) add(at.x, at.y, at.z, 158, color, 71, true)
    else add(at.x, at.y, at.z, 142 + Math.min(size, 90) * 2.85, color, 27 + size * .47)
  }
  const color = new T.Color()
  for (const { matrix, c } of installed) {
    const e = matrix.elements
    add(e[12], e[13], e[14], 213, color.set(c), 38)
  }
  // Work lights point down the navigable side of each ore bridge.
  // Deposit their beams in alpha at constant metre spacing. Alpha is
  // never added to the shadow map or to the direct lamp brightness.
  const bulb = new T.Vector3()
  for (const { matrix, w, h, d, rope } of carriers) {
    if (rope) continue
    const n = Math.ceil(w / 155)
    for (let i = 2; i < n; i += 3)
      for (const side of [-1, 1]) {
        const x = ((i + 0.5 - n / 2) * w) / n
        for (let k = 1; k <= 13; k++) {
          const y = 0.424 * h + 40 * k
          bulb.set(x, -y, side * (d * 0.1533 + 12 * k)).applyMatrix4(matrix)
          const a = (bulb.x + offset[0]) / spacing - 0.5,
            b = (bulb.y + offset[1]) / spacing - 0.5,
            c = (bulb.z + offset[2]) / spacing - 0.5
          const r = 0.87 + 0.109 * k
          for (let row = Math.max(1, Math.floor(b)); row <= Math.min(height - 2, b + 1); row++)
            for (let col = Math.max(1, Math.floor(a - r)); col < Math.min(width - 1, a + r); col++)
              for (let z = Math.max(1, Math.floor(c - r)); z < Math.min(depth - 1, c + r); z++) {
                const id = 4 * (col + width * (row + height * z)) + 3
                const l = ((col - a) ** 2 + (z - c) ** 2) / (r * r)
                const power = 229 * Math.exp(-l * 2.61) * (1 - Math.abs(b - row)) * (1 - k / 16)
                data[id] = Math.min(255, data[id] + Math.max(0, power))
              }
        }
      }
  }
  for (let i = 0; i < data.length; i += 4) {
    for (let j = 0; j < 3; j++) {
      const k = data[i + j]
      data[i + j] = Math.round(255 * Math.sqrt(k / (k + 91)))
    }
  }
  const tex = new T.Data3DTexture(data, width, height, depth)
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
