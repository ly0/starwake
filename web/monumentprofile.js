// Orthographic survey looking down the entry bearing. Project the same
// oriented solids as the flight controller, including the inclined rings.
// This is a drawing of the main structure, not a clearance certificate.
import { escapeHTML as esc } from './icons.js'
import { plotName } from './monumentnames.js'

const shipLength = 32
const round = (x) => Math.round(x * 10) / 10

// The footprint of a convex beam projected into XY is the hull of its
// two end faces. Use a circular section for the augers, fans and drums.
function profile({ center: [x, y], size: [w, h, d], turn = 0, lean = 0, round }) {
  const a = Math.sin(lean),
    b = Math.cos(lean)
  const s = Math.sin(turn),
    c = Math.cos(turn)
  const points = []
  for (const v of [-h / 2, h / 2]) {
    const add = (u, r) => points.push([x + c * (b * u - a * v) + s * r, y + a * u + b * v])
    if (round) {
      for (let j = 0; j < 40; j++) {
        const angle = (j * Math.PI) / 20
        add((w / 2) * Math.cos(angle), (d / 2) * Math.sin(angle))
      }
    } else for (const u of [-w / 2, w / 2]) for (const r of [-d / 2, d / 2]) add(u, r)
  }
  const cross = ([x, y], [u, v], [a, b]) => (u - x) * (b - y) - (v - y) * (a - x)
  function edge(list) {
    const hull = []
    for (const p of list) {
      while (hull.length >= 2 && cross(hull.at(-2), hull.at(-1), p) <= 0) hull.pop()
      hull.push(p)
    }
    hull.pop()
    return hull
  }
  points.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  return edge(points).concat(edge(points.reverse()))
}

// Intersect each projected member with the centreline and merge the
// occupied intervals. The aim mark belongs in the opening in the works.
// The navigation fix is 4.48 km in front and can be above a ridge.
function passage(solids, top) {
  const occupied = []
  for (const shape of solids) {
    const hits = []
    for (const [i, [x, y]] of shape.entries()) {
      const [u, v] = shape[(i + 1) % shape.length]
      if (x === 0) hits.push(y)
      if (x * u < 0) hits.push(y + ((v - y) * x) / (x - u))
    }
    if (hits.length) occupied.push([Math.min(...hits), Math.max(...hits)])
  }
  // The lower side of an open gantry is the local construction datum.
  // Coils have a raised sill. Ignore narrow seams between the segments.
  let floor = 0
  for (const [low, high] of occupied.sort(([a], [b]) => a - b)) {
    if (low - floor > 2 * shipLength) return (floor + low) / 2
    floor = Math.max(floor, high)
  }
  return (floor + top) / 2
}

export function elevation(m, large) {
  if (!m?.parts?.length) return ''
  const solids = m.parts
    .slice()
    .sort((a, b) => a.center[2] - b.center[2])
    .map(profile)
  const points = solids.flat()
  const left = Math.min(...points.map(([x]) => x))
  const right = Math.max(...points.map(([x]) => x))
  const top = Math.max(...points.map(([, y]) => y))
  const width = right - left
  const height = passage(solids, top)
  const x0 = round(left - 218),
    y0 = round(-top - 416)
  const box = [x0, y0, round(width + 436), round(-y0 + 115)].join(' ')
  const hulls = solids
    .map(
      (shape) => '<polygon points="' + shape.map(([x, y]) => round(x) + ',' + round(-y)).join(' ') + '"/>',
    )
    .join('')
  const span = (width / 1000).toFixed(2) + ' km'
  const scale = Math.round(width / shipLength)
  const label = esc(m.name)
  const tag = plotName(m)
  const tick = round(-top - 212)
  return `<button type="button" class="da-elevation" data-air="elevation" aria-expanded="${large}"
    aria-label="入口图　${tag} ${label}　主结构宽 ${span}，约为矶鹬舰长的 ${scale} 倍">
    <svg viewBox="${box}" aria-hidden="true">
      <defs>
        <pattern id="da-mesh" width="500" height="500" patternUnits="userSpaceOnUse">
          <path d="M500 0H0V500" fill="none" stroke="#78bac7" stroke-opacity=".34" stroke-width="8"/>
        </pattern>
        <clipPath id="da-apron"><rect x="${x0}" y="${y0}" width="${round(width + 436)}" height="${-y0}"/></clipPath>
      </defs>
      <rect x="${x0}" y="${tick}" width="${round(width + 436)}" height="${-tick}" fill="url(#da-mesh)"/>
      <g stroke="#9be0eb" fill="#255567" stroke-opacity=".88" fill-opacity=".83"
        class="da-projection da-gate-frame" stroke-linejoin="round" clip-path="url(#da-apron)">${hulls}</g>
      <image x="${x0}" y="${y0}" width="${round(width + 436)}" height="${round(-y0 + 115)}" preserveAspectRatio="none"/>
      <path d="M${round(left)} ${tick - 54}v108m0 -54H${round(right)}m0 -54v108M${x0} 0H${round(right + 218)}"
        fill="none" stroke="#adced6" class="da-gate-dimension"/>
      <g transform="translate(0 ${round(-height)})" fill="#ffd599">
        <path d="M-170 0h88M82 0h88M0 -172v88M0 82v88" stroke="#ffd599" class="da-gate-tick"/>
        <circle r="76" stroke="#ffc875" class="da-gate-frame" fill="none"/>
        <path d="M-${shipLength / 2} -7h${shipLength}v14h-${shipLength}z"/>
      </g>
    </svg>
    <b>${label}</b>
    <i>${tag}　/　入口正视图</i>
    <em>主结构宽 ${span}　·　约 ${scale} 倍舰长</em>
    <small>每格 500 m　·　橙标指向主通道，短横线长 32 m</small>
    <strong></strong>
  </button>`
}
