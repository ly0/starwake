// Relief tones for the near chart. Stops are metres relative to the
// local datum, except for the two liquid scales, which measure depth.
import { smooth, saturate } from './geodesy.js'
const { abs, max, min, round, sqrt } = Math

const highlands = [
  [-900, 0x243b46],
  [0, 0x507f74],
  [86, 0x4a7668],
  [270, 0x3f655c],
  [590, 0x6b816a],
  [950, 0x858775],
  [1350, 0xa09b89],
  [1610, 0x9da6a3],
  [2100, 0xc2d3d8],
  [3200, 0xe2eff5],
]
const regions = [
  [
    [-900, 0x13333d],
    [0, 0xbda982],
    [14, 0x779974],
    [64, 0x477d65],
    [183, 0x3b6858],
    [400, 0x807f6c],
    [950, 0xafab9c],
    [1830, 0xd1d5ce],
  ],
  null,
  [
    [-100, 0x2b2326],
    [0, 0x4b3633],
    [80, 0x674a42],
    [424, 0x73564c],
    [900, 0xa18061],
    [1920, 0xc5aba0],
    [3080, 0xe8ded8],
  ],
  [
    [-1000, 0x3e677d],
    [0, 0x719db2],
    [243, 0x94b7c4],
    [570, 0x95a5ad],
    [910, 0xacbfc2],
    [1730, 0xd4e7e9],
    [3000, 0xe8f6fb],
  ],
  [
    [-1510, 0x322e39],
    [-100, 0x464552],
    [380, 0x68676c],
    [1150, 0x948f8a],
    [2280, 0xc4bfc0],
    [3800, 0xd4d0cb],
  ],
  [
    [-910, 0x3c3742],
    [0, 0x995f45],
    [210, 0x927258],
    [480, 0xb8946d],
    [870, 0xa0806a],
    [1510, 0xc0a48d],
    [2700, 0xe3ccad],
  ],
  null,
  highlands,
]
const shoals = [
  [0, 0x99cfbe],
  [3, 0x4ca495],
  [9, 0x338288],
  [19, 0x256978],
  [45, 0x175367],
  [95, 0x103f58],
  [180, 0x0c2d46],
  [360, 0x071b31],
  [800, 0x061628],
]
const melt = [
  [0, 0xffc56a],
  [3, 0xf28739],
  [14, 0xde591c],
  [60, 0xb63817],
  [150, 0x7e2514],
  [480, 0x4d1712],
]

const colored = new Map()
function scale(stops) {
  if (colored.has(stops)) return colored.get(stops)
  const size = stops.at(-1)[0] - stops[0][0]
  const arr = new Uint8ClampedArray((size + 1) * 3)
  let row = 0
  for (let i = 0; i <= size; i++) {
    const h = stops[0][0] + i
    if (h > stops[row + 1][0]) row++
    const [a, src] = stops[row],
      [b, dst] = stops[row + 1]
    const k = (h - a) / (b - a)
    for (let c = 0; c < 3; c++) {
      const shift = 16 - c * 8
      arr[3 * i + c] = ((src >> shift) & 255) * (1 - k) + ((dst >> shift) & 255) * k
    }
  }
  colored.set(stops, arr)
  return arr
}

export function lineSpacing(metres) {
  return [5, 10, 20, 50, 100, 200, 500, 1000].find((v) => v >= metres * 2.1) || 2000
}

// Integrate a hairline over the projected elevation gradient. Fade
// crowded lines before a pixel spans multiple contours.
function ink(h, spacing, delta, size) {
  if (delta < 0.012 || delta > spacing * 0.5) return 0
  const x = abs(spacing * round(h / spacing) - h) / delta
  return saturate(size + 0.48 - x) * (1 - smooth((delta / spacing - 0.17) / 0.32))
}

// Combine southwest, west, northwest and north hillshades. As in USGS
// OFR 92-422, prefer the oblique light directions. Use a broader aspect
// estimate than the normals and a neutral blend on level ground.
function relief(dx, dy, gx, gy, m) {
  const slope = 1 / sqrt(m * m + dx * dx + dy * dy)
  const base = 0.5 * m * slope
  const x = 0.8660254 * dx * slope,
    y = 0.8660254 * dy * slope
  const flat = 0.0007 * m * m
  const a = 0.5 * ((gx + gy) ** 2 + flat)
  const b = gy * gy + 0.5 * flat
  const c = 0.5 * ((gx - gy) ** 2 + flat)
  const d = gx * gx + 0.5 * flat
  const blend =
    (a * max(0, base + 0.707107 * (x - y)) +
      b * max(0, base + x) +
      c * max(0, base + 0.707107 * (x + y)) +
      d * max(0, base + y)) /
    (2 * (gx * gx + gy * gy + flat))
  const key = max(0, base + 0.707107 * (x + y))
  return 0.71 * blend + 0.29 * key
}

export function reliefPlate(crust, width, height, metres, depth, water) {
  const out = new Uint8ClampedArray(width * height * 4)
  const stride = width + 2,
    hot = crust.terrain === 2
  const stops = regions[crust.terrain] || highlands
  const low = stops[0][0],
    high = stops.at(-1)[0]
  const ground = scale(stops),
    sea = scale(hot ? melt : shoals)
  const contour = lineSpacing(metres),
    major = 5 * contour
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const j = (y + 1) * stride + x + 1,
        k = (y * width + x) * 4,
        h = depth[j]
      const left = depth[j - 1],
        right = depth[j + 1],
        down = depth[j + stride],
        up = depth[j - stride]
      const a = min(5, 1 + x, width - x),
        b = min(5, 1 + y, height - y)
      const west = depth[j - a],
        east = depth[j + a],
        north = depth[j - b * stride],
        south = depth[j + b * stride]
      const dx = (right - left) * 0.5,
        dy = (down - up) * 0.5
      const gx = (east - west) * (0.5 / a),
        gy = (south - north) * (0.5 / b)
      const delta = sqrt(dx * dx + dy * dy)
      const level = water ? water[j] : 0
      const draft = level - h
      const light = relief(dx, dy, gx, gy, metres)
      const scale = 1 / (metres + delta * 0.43)
      const form = saturate(0.5 + (4 * h - west - east - north - south) * 0.058 * scale) - 0.5
      const ridge = saturate(0.5 + (4 * h - left - right - up - down) * 0.31 * scale) - 0.5
      if (crust.liquid && draft > 0) {
        const edge = 1 - smooth(draft / max(0.89, delta * 1.22))
        // Interpolate the colour at fractional water depths. A metre of
        // water can fill an entire terrace near a channel mouth.
        const index = min(sea.length / 3 - 1, draft)
        const cell = 3 * (index | 0),
          t = index - (index | 0),
          next = min(cell + 3, sea.length - 3)
        const bed = (1 - smooth(draft / 173)) * (0.39 * (light - 0.5) + 0.11 * ridge + 0.14 * form)
        const bands = ink(draft, contour, delta, 0.39) * 0.12 + ink(draft, major, delta, 0.43) * 0.14
        for (let i = 0; i < 3; i++)
          out[k + i] =
            (sea[cell + i] + (sea[next + i] - sea[cell + i]) * t) * (1 + bed - bands) +
            edge * (i === 2 ? 36 : 39)
      } else {
        const index = 3 * (round(max(low, min(h, high))) - low)
        const majorLine = ink(h, major, delta, 0.66)
        const minor = ink(h, contour, delta, 0.375)
        const line = max(majorLine * 0.305, minor * 0.195)
        const shade = (0.526 + 0.94 * light + 0.275 * form + 0.177 * ridge) * (1 - line)
        const air = 1 - smooth(light * 2.1)
        const crest = (1 - smooth(abs(h - level) / max(0.7, delta * 1.11))) * (crust.liquid ? 1 : 0)
        for (let i = 0; i < 3; i++)
          out[k + i] = ground[index + i] * shade + air * (i * 4 + 1) + crest * (hot ? (i == 2 ? 9 : 40) : 22)
      }
      out[k + 3] = 255
    }
  }
  return out
}

// A static chart key stays independent of focus, weather and sun angle.
export function reliefLegend(ctx, terrain, x, y, step, room) {
  if (!step || room < 90) return
  const hot = terrain === 2
  const sea = hot ? melt : shoals
  const coloredWater = room >= 255 && (hot || terrain === 0 || terrain === 7)
  const d = lineSpacing(step)
  ctx.save()
  ctx.fillStyle = '#031322cf'
  const w = coloredWater ? 242 : 88
  ctx.fillRect(x, y - 17, w, 24)
  ctx.font = '11px system-ui'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#d7e9f1'
  ctx.fillText('等高距 ' + d + ' m', x + 7, y - 5)
  if (coloredWater) {
    ctx.fillStyle = hot ? '#ffcd92' : '#9bd5d9'
    ctx.fillText(hot ? '浅熔岩' : '浅水', x + 90, y - 5)
    ctx.fillText('深', x + w - 18, y - 5)
    const ramp = ctx.createLinearGradient(x + 128, 0, x + w - 25, 0)
    for (const [i, [, color]] of sea.entries())
      ramp.addColorStop(i / (sea.length - 1), '#' + color.toString(16).padStart(6, '0'))
    ctx.fillStyle = ramp
    ctx.fillRect(x + 128, y - 9, w - 153, 8)
    ctx.strokeStyle = '#b0d2e35c'
    ctx.lineWidth = 1
    ctx.strokeRect(x + 127.5, y - 9.5, w - 152, 9)
  }
  ctx.restore()
}
