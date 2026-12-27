// The map is north-up in its own azimuthal plane. Each terminal and
// shelter stays aligned to the landing site's east/south axes.
import { hasLanding, basis, dot3, rangeBearing, saturate, smooth } from './geodesy.js'
import { service, serviceRoutes, yardRoads } from './yardroads.js'
import { density, roofSide, roofs } from './roofprints.js'
const { min, max, abs, floor, ceil, sin, cos, sqrt } = Math

function unpack(height, key) {
  const runs = atob(roofs[key])
  let at = 0
  for (let i = 0; i < runs.length;) {
    let hi = 1,
      step
    do {
      step = runs.charCodeAt(i++)
      at += (step & 127) * hi
      hi *= 128
    } while (step > 127)
    const n = 1 + runs.charCodeAt(i++)
    const v = runs.charCodeAt(i++)
    if (!v || at + n > height.length) throw Error('Invalid port section')
    for (let j = 0; j < n; j++, at++) if ((v & 127) >= (height[at] & 127)) height[at] = v
  }
}
export function roofSurvey(terrain, mill = false) {
  const height = new Uint8Array(roofSide * roofSide)
  unpack(height, 'apron')
  unpack(height, roofs[terrain] ? terrain : 7)
  if (mill) {
    // Mirror the projected workers' deck, walking beam, retort and store.
    // Values use the same half-metre roof samples as the terminal.
    for (let j = 0; j < 66 * density; j++) {
      for (let i = 35*density; i < 102*density; i++) {
        const a = (i + .5 - roofSide*.5) / density + 42.5
        const b = (j + .5 - roofSide*.5) / density + 77
        const x = a*.814 - b*.581, z = a*.581 + b*.814
        if (abs(x) > 24 || abs(z) > 5.3) continue
        const at = j*roofSide+i
        let roof = 1
        if (abs(x+16)<3.2 && abs(z-.4)<3.2) roof = abs(x+16)<1 ? 26 : 21
        else if (abs(x-.27)<4.1 && abs(z+.36)<2.7) roof = abs(x)<1.6 ? 30 : 10
        else if (abs(x-17)<4.3 && abs(z+.38)<3.8) roof = 128 + 13
        else if (x>-12 && x<14 && abs(z-3)<1.2) roof = 4
        height[at] = roof
      }
    }
  }
  return height
}

function kerb(x, z, d, mill) {
  if (d < 51) {
    if (d < 39) return 0.25
    if (abs(d - 48.2) < 0.53 || abs(d - 42.1) < 0.48) return 0.53
    if (abs(d - 45.2) < 0.29 && sin(Math.atan2(x, z) * 45) > -0.44) return 0.81
    return 0
  }
  for (const [a, b, u, v] of mill ? yardRoads : serviceRoutes) {
    const k = u - a,
      m = v - b
    const t = saturate(((x - a) * k + (z - b) * m) / (k * k + m * m))
    const dx = x - a - t * k,
      dz = z - b - t * m
    const lane = dx * dx + dz * dz
    if (lane < 0.26 && t < 1) return 0.63
    if (lane > 13 && lane < 17 && t > 0.12 && t < 0.75) return 0.42
  }
  return 0.13
}

// The game paints a 33.23 m disc inside the supporting deck. At chart
// scale use solid arcs wide enough to survive the last mip level.
function markings(x, z, d) {
  const a = abs(x),
    b = abs(z)
  const edge = max(a, b),
    cross = min(a, b)
  if (cross < 0.53 && edge > 6 && edge < 30.2) return 0.87
  if (abs(d - 29.3) < 0.56 || abs(d - 19.45) < 0.41 || abs(d - 11.1) < 0.42) return cross > 3.1 ? 0.98 : 0
  if (abs(d - 25) < 0.75 && cos(32 * Math.atan2(x, z)) > 0.0) return 0.73
  if (abs(d - 4.84) < 0.5) return 0.68
  return 0.035 + ((0.12 * floor(d / 8)) % 0.21)
}
const colors = [
  [245, 182, 94],
  [135, 217, 238],
  [250, 158, 117],
]
function build(terrain, site, mill) {
  const ink = colors[site] || colors[0]
  const heights = roofSurvey(terrain,mill)
  const stride = roofSide
  const image = new Uint8ClampedArray(stride * stride * 4)
  const shade = new Float32Array(heights.length)
  const h = (i) => (heights[i] & 127) * 0.5
  for (let j = 0; j < stride; j++) {
    for (let i = 0; i < stride; i++) {
      const index = j * stride + i,
        k = index * 4
      const high = h(index)
      const x = (i + 0.5 - stride * 0.5) / density,
        z = (j + 0.5 - stride * 0.5) / density
      const d = sqrt(x * x + z * z)
      const prior = i && j ? shade[index - stride - 1] : 0
      const mask = saturate((prior - high - 0.35) * 0.67)
      shade[index] = max(high, prior - 1.74 / density)
      let red, green, blue
      if (d < 33.23) {
        const paint = markings(x, z, d)
        red = 48 + paint * (ink[0] - 48)
        green = 66 + paint * (ink[1] - 66)
        blue = 77 + paint * (ink[2] - 77)
      } else if (high > 0) {
        const dx = h(index + 1) - h(index - 1),
          dz = h(index + stride) - h(index - stride)
        const light = (dx + dz) / sqrt(0.36 + dx * dx + dz * dz)
        const rim = min(1, (abs(dx) + abs(dz)) * 0.7)
        const pane = !!(heights[index] & 128)
        const lightness = light * 43 + min(28, high * 1.6) - rim * 12
        red = (pane ? 100 : 144) + lightness
        green = (pane ? 178 : 163) + lightness
        blue = (pane ? 202 : 166) + lightness
      } else if (service(x, z, mill)) {
        const paint = kerb(x, z, d, mill)
        red = 52 + paint * 164
        green = 64 + paint * 138
        blue = 72 + paint * 98
      } else if (mask) {
        image[k] = 12
        image[k + 1] = 25
        image[k + 2] = 37
        image[k + 3] = 121 * mask
        continue
      } else continue
      const light = 1 - mask * 0.36
      image[k] = red * light
      image[k + 1] = green * light
      image[k + 2] = blue * light
      image[k + 3] = 255
    }
  }
  const levels = [{ image, stride }]
  while (levels.at(-1).stride >= 32) {
    const prev = levels.at(-1),
      size = prev.stride / 2
    const pixels = new Uint8ClampedArray(size * size * 4)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4,
          j = 2 * (y * prev.stride + x) * 4
        let a = 0,
          r = 0,
          g = 0,
          b = 0
        for (const u of [j, j + 4, j + prev.stride * 4, j + prev.stride * 4 + 4]) {
          const opacity = prev.image[u + 3]
          a += opacity
          r += prev.image[u] * opacity
          g += prev.image[u + 1] * opacity
          b += prev.image[u + 2] * opacity
        }
        if (a) {
          pixels[i] = r / a
          pixels[i + 1] = g / a
          pixels[i + 2] = b / a
          pixels[i + 3] = a * 0.25
        }
      }
    levels.push({ image: pixels, stride: size })
  }
  return levels
}

// Roof elevations are quantised in half metres above the local apron.
// Pick the original survey, never the shaded and mipmapped chart.
let lastKind, section
export function roofAt(c, point) {
  if (!c.chart?.sites) return 0
  for(const a of c.chart.buildings || []) {
    if(rangeBearing(a.at,point,c.R).range<=16) return a.h+24-c.surface(point).h
  }
  for (const [site, place] of c.chart.sites.entries()) {
    if (!hasLanding(c.chart,site)) continue
    const q = rangeBearing(place.at, point, c.R)
    if (q.range > 160 || q.range < 33.23) continue
    const x = floor(roofSide * 0.5 + sin(q.az) * q.range * density)
    const z = floor(roofSide * 0.5 - cos(q.az) * q.range * density)
    if (x < 0 || x >= roofSide || z < 0 || z >= roofSide) continue
    const mill = !!c.chart.ports?.mills?.[site]
    const key = 2*c.terrain + Number(mill)
    if (!section || lastKind !== key) {
      lastKind = key
      section = roofSurvey(c.terrain,mill)
    }
    return (section[z * roofSide + x] & 127) * 0.5
  }
  return 0
}
const plans = new Map()
export function drawAirfields(c, dim, metres, pixels) {
  if (metres > 8 || !c.chart?.sites) return
  const { width: w, height: h, point } = dim
  const axis = basis(point)
  const fade = 1 - smooth((metres - 3) / 5)
  for (const [site, place] of c.chart.sites.entries()) {
    if (!hasLanding(c.chart,site)) continue
    const fix = rangeBearing(point, place.at, c.R)
    if (fix.range > sqrt(w * w + h * h) * 0.5 * metres + 161) continue
    const cx = w * 0.5 + (sin(fix.az) * fix.range) / metres - 0.5
    const cy = h * 0.5 - (cos(fix.az) * fix.range) / metres - 0.5
    const span = 160 / metres
    const startX = max(0, floor(cx - span)),
      endX = min(w, ceil(cx + span))
    const startY = max(0, floor(cy - span)),
      endY = min(h, ceil(cy + span))
    if (endX <= startX || endY <= startY) continue
    const local = basis(place.at)
    const east = dot3(axis.e, local.e),
      north = dot3(axis.n, local.e)
    const mill = !!c.chart.ports?.mills?.[site]
    const key = 4 * c.terrain + site + (mill ? 64 : 0)
    if (!plans.has(key)) plans.set(key, build(c.terrain, site, mill))
    const set = plans.get(key)
    const lod = max(0, min(set.length - 1, Math.round(Math.log2(metres * density))))
    const { stride, image } = set[lod]
    const scale = (metres * density) / 2 ** lod
    for (let y = startY; y < endY; y++)
      for (let x = startX; x < endX; x++) {
        const u = floor(0.5 * stride + ((x - cx) * east - (y - cy) * north) * scale)
        const v = floor(0.5 * stride + ((x - cx) * north + (y - cy) * east) * scale)
        if (u < 0 || v < 0 || u >= stride || v >= stride) continue
        const j = (v * stride + u) * 4
        const a = (fade * image[j + 3]) / 255
        if (!a) continue
        const i = (y * w + x) * 4
        for (let k = 0; k < 3; k++) pixels[i + k] += (image[j + k] - pixels[i + k]) * a
      }
  }
}
