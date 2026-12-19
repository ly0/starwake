import { atMeter } from './probefeed.js'
import { controls, responseList } from './arrayframe.js'
import { orbitPoint } from './astrometry.js'
import { reachMix } from './reach.js'

const tau = 2 * Math.PI
export function signalMap(canvas, c, q, plan) {
  const { s, v } = c
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!(w * h)) return
  const d = Math.min(devicePixelRatio || 1, 2)
  const ms = atMeter(q)
  const moving = q.feed?.out && q.feed?.transit && ms < q.feed.arriveMs
  clearTimeout(canvas._travel)
  if (moving && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    canvas._travel = setTimeout(() => {
      if (canvas.isConnected && c.s.survey === q && !document.hidden) signalMap(canvas, c, q, plan)
    }, 50)
  const fingerprint = JSON.stringify([
    w,
    h,
    d,
    q.realm,
    q.site,
    q.rows,
    plan,
    v.sig,
    v.projection,
    v.zoom,
    v.turn,
    v.tilt,
    v.shift,
    v.custom,
    v.antenna,
    v.list,
    !!q.ready,
    q.feed?.queued,
    q.feed?.out,
    moving ? Math.floor(ms / 50) : 0,
  ])
  if (fingerprint === canvas._stamp) return
  canvas._stamp = fingerprint
  canvas.width = w * d
  canvas.height = h * d
  const g = canvas.getContext('2d')
  g.scale(d, d)
  const center = plan.point.map((n) => n / 1000),
    radius = plan.radius / 1000
  const axis = v.projection || 'tilt'
  const pitch = axis === 'top' ? 0 : axis === 'side' ? Math.PI / 2 : Number(v.tilt ?? 0.92)
  const turn = axis === 'tilt' ? Number(v.turn ?? -0.21) : 0
  const focused = v.zoom === 'array',
    coords = focused ? center : [0, 0, 0]
  const visible = responseList(q, v)
  const extent = visible
    .filter((r) => r.percent > 0)
    .reduce(
      (a, r) => Math.max(a, Math.hypot(...r.point) / 1000),
      Math.max(15, ...plan.worlds.map((x) => x.distance)),
    )
  const scale = Math.min(w, h) / (focused ? Math.max(0.7, radius * 2.7) : Math.min(568, extent * 2.42))
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    ct = Math.cos(turn),
    st = Math.sin(turn)
  const project = ([a, b, z]) => {
    const x = a - coords[0],
      y = b - coords[1]
    return [
      w * 0.5 + (v.shift?.[0] || 0) + scale * (x * ct - y * st),
      h * 0.51 + (v.shift?.[1] || 0) - scale * (cp * (x * st + y * ct) + (z - coords[2]) * sp),
    ]
  }
  function path(pts, color, width = 1, dash = []) {
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x, y)
    g.setLineDash(dash)
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke()
    g.setLineDash([])
  }
  function circ([x, y], r, fill, line, ratio = 1) {
    g.beginPath()
    g.ellipse(x, y, r, Math.max(0.25, r * ratio), 0, 0, tau)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (line) {
      g.lineWidth = 1
      g.strokeStyle = line
      g.stroke()
    }
  }
  function flare([x, y], r, color) {
    const f = g.createRadialGradient(x, y, 0, x, y, r)
    f.addColorStop(0, color)
    f.addColorStop(1, '#13273c00')
    circ([x, y], r, f)
  }
  function text(t, x, y, tint, font = '11px monospace') {
    g.font = font
    g.lineJoin = 'round'
    g.lineWidth = 3
    g.strokeStyle = '#030c17df'
    g.strokeText(t, x, y)
    g.fillStyle = tint
    g.fillText(t, x, y)
  }
  const origin = project([0, 0, 0])
  const root = project(center)
  const color = q.realm >= 4096 ? '#7143799b' : '#2152768a'
  g.fillStyle = '#050c17'
  g.fillRect(0, 0, w, h)
  flare([w * 0.65, h * 0.56], w * 0.74, color)
  flare([w * 0.18, h * 0.22], w * 0.4, '#31616c54')
  for (let k = 0; k < w * 1.3; k++) {
    const p = reachMix(k, q.realm),
      x = (w * (p >>> 16)) / 65535,
      y = (h * (p & 65535)) / 65535
    g.fillStyle = k % 9 ? '#a9d8ff54' : '#ddf2ffd6'
    g.fillRect(x, y, k % 6 ? 0.7 : 1.2, k % 6 ? 0.7 : 1.2)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    path([origin, project([40 * Math.cos(a), 40 * Math.sin(a), 0])], '#87b5dc22', 0.65, [2, 4])
  }
  if (!focused)
    for (const km of [2, 4, 8, 12, 16, 24, 32]) {
      circ(origin, km * scale, null, '#82c2e333', cp)
      if (origin[0] + km * scale < w - 40)
        text(km + ' AU', origin[0] + km * scale - 6, origin[1] + 14, '#7298b4', '10px monospace')
    }
  const planets = []
  for (const a of plan.worlds) {
    const pt = project(a.pos)
    if (pt[0] < 0 || pt[0] > w || pt[1] < 0 || pt[1] > h) continue
    const near = plan.point.every((p, i) => Math.abs(p - a.point[i]) <= 1)
    if (near || (!focused && a.distance > 3)) {
      const orbit = Math.hypot(a.pos[0], a.pos[1]) * scale
      if (orbit > 15 && orbit < Math.max(w, h) * 1.5) circ(origin, orbit, null, '#7091b632', cp)
    }
    if (near) circ(pt, 4 * scale, null, '#deb8779e')
    flare(pt, near ? 11 : 6, '#60d9ff95')
    circ(pt, near ? 3.3 : 2, '#c8e5f6')
    if (near || !planets.some((y) => Math.hypot(pt[0] - y.xy[0], pt[1] - y.xy[1]) < 21))
      text(a.name, pt[0] + 5, pt[1] + 12, '#a6c6d7', '10px monospace')
    planets.push({ ...a, xy: pt })
  }
  if (Math.abs(origin[0]) < w * 2 && Math.abs(origin[1]) < h * 2) {
    flare(origin, 32, '#fabd70ca')
    circ(origin, 3.5, '#ffefcc')
  }
  const points = [],
    band = radius * scale
  const ordered = plan.layout
    .map(([x, y, z, slot], i) => {
      const pt = center.map((a, j) => a + ([x, y, z][j] * radius) / 1000)
      const at = project(pt)
      points.push(at)
      const depth = cp * pt[2] - sp * (st * pt[0] + ct * pt[1])
      return { at, i, depth, size: band * 2 ** (slot - plan.slot), pt }
    })
    .sort((a, b) => a.depth - b.depth)
  for (const { at, i, size, pt } of ordered) {
    const sel = v.custom && Number(v.antenna || 0) === i
    const tint = sel ? '#f9d792' : '#75d6fb'
    if (size < Math.max(w, h) * 4) {
      circ(at, size, sel ? '#d3b66912' : '#4b9feb06', sel ? '#f1d089b5' : '#85cbf029')
      circ(at, size, null, sel ? '#ffe6ae5b' : '#85cbf01c', cp)
    }
    path([at, root], tint + '5e', 0.6, [3, 3])
    if (sel || v.custom) path([at, project([pt[0], pt[1], center[2]])], tint + '59', 0.8)
    if (at[0] < 0 || at[0] > w || at[1] < 0 || at[1] > h) continue
    flare(at, sel ? 15 : 10, sel ? '#ffac75aa' : '#70dbff94')
    circ(at, sel ? 4 : 3, '#141d3b', tint)
    circ(at, 1, tint)
    if (v.custom || v.zoom === 'array') text(String(i + 1), at[0] + 5, at[1] - 3, tint)
  }
  // Cyan handles preview the next order. Amber points follow the last
  // server-approved paths, even when the cursor moves that preview.
  if (moving) {
    canvas.dataset.formation = 'moving'
    let flying = 0
    for (const { from, to, travel } of q.feed.transit) {
      const elapsed = ms - q.feed.moveMs
      const unit = travel ? Math.min(1, Math.max(0, elapsed / travel)) : 1
      if (unit >= 1) continue
      flying++
      const spot = (n) => project(from.map((a, i) => (a + (to[i] - a) * n) / 1000))
      const at = spot(unit)
      path([at, spot(1)], '#ebb86357', 0.85, [3, 5])
      path([spot(Math.max(0, unit - 0.09)), at], '#f6cf82b1', 1.5)
      flare(at, 11, '#ffa83d84')
      circ(at, 2.65, '#ffe0a1', '#fff1cd')
    }
    text(
      (ms < q.feed.moveMs ? '发射' : '转场') + '　' + flying + ' / ' + q.feed.out,
      12,
      65,
      '#ffdda4',
      '11px system-ui',
    )
  } else canvas.dataset.formation = q.feed?.queued ? 'waiting' : q.feed?.out ? 'out' : 'idle'
  g.lineWidth = 1
  g.strokeStyle = '#9fe9ff'
  if (q.ready) flare(root, Math.min(w * 0.7, band), '#56e1ff51')
  const [rx, ry] = root
  path(
    [
      [rx - 7, ry - 5],
      [rx, ry - 9],
      [rx + 7, ry - 5],
      [rx, ry - 1],
      [rx - 7, ry - 5],
      [rx - 7, ry + 4],
      [rx, ry + 8],
      [rx + 7, ry + 4],
      [rx + 7, ry - 5],
    ],
    '#b4ecff',
    1.3,
  )
  path(
    [
      [rx, ry + 8],
      [rx, ry - 1],
    ],
    '#b4ecff',
  )
  const hits = [],
    spots = []
  for (const r of visible.filter((r) => r.percent).sort((a, b) => +(a.code === v.sig) - (b.code === v.sig))) {
    const p = r.point.map((n) => n / 1000),
      pt = project(p)
    const [x, y] = pt
    if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue
    const tint = r.known ? '#6df0b1' : r.percent >= 7500 ? '#ffca7d' : '#fe7878'
    const selected = v.sig === r.code
    const foot = project([p[0], p[1], 0])
    path([pt, foot], tint + '88', 1, [2, 2])
    if (!r.known) {
      const d = Math.min(19, Math.max(5, (1 - r.percent / 10000) * 14))
      if (r.rank === 3) {
        circ([pt[0] - d, pt[1]], 2, tint)
        circ([pt[0] + d, pt[1]], 2, tint)
        path(
          [
            [pt[0] - d, pt[1]],
            [pt[0] + d, pt[1]],
          ],
          tint,
          0.65,
          [2, 2],
        )
      } else if (r.rank < 4) circ(pt, d, tint + '23', tint + '9f', r.rank === 2 ? 0.56 : 1)
      else circ(pt, d, null, tint + '53')
    }
    circ(pt, selected ? 5 : 3, tint, '#061525')
    if (selected) {
      circ(pt, 10, null, '#ffffffdd')
      path(
        [
          [x, y - 11],
          [x, y - 18],
        ],
        '#fff',
      )
    }
    if (w < 390 && !selected && r.public) continue
    const length = r.code.length * 6.65
    let tx = x + 10,
      ty = y - 5
    if (tx + length > w - 10) tx = x - 10 - length
    tx = Math.max(3, Math.min(w - length - 4, tx))
    let slide = 0
    while (
      (spots.some(([a, b]) => Math.abs(a - tx) < length + 3 && Math.abs(b - ty) < 13) ||
        ty < 43 ||
        ty > h - 25) &&
      slide < 16
    ) {
      slide++
      ty = y - 5 + Math.ceil(slide / 2) * 13 * (slide % 2 ? 1 : -1)
    }
    if (slide >= 16 && !selected) {
      hits.push({ r, x, y, tx: -1000, ty: 0, length })
      continue
    }
    ty = Math.max(43, Math.min(h - 26, ty))
    if (slide > 0)
      path(
        [
          [x, y],
          [tx - 2, ty - 4],
        ],
        tint + '82',
        0.8,
      )
    text(r.code, tx, ty, selected ? '#fff' : r.snapshot ? '#f9dc9f' : tint)
    spots.push([tx, ty])
    hits.push({ r, x, y, tx, ty, length })
  }
  const home = project(orbitPoint(s.scene.sector.id, q.site))
  if (home[0] > -10 && home[0] < w + 10 && home[1] > -10 && home[1] < h + 10) {
    const [x, y] = home
    path(
      [
        [x, y - 9],
        [x + 6, y + 5],
        [x, y + 2],
        [x - 6, y + 5],
        [x, y - 9],
      ],
      '#fff',
      1.5,
    )
  }
  text('X', w - 19, h - 20, '#f59494')
  text(axis === 'side' ? 'Z' : 'Y', w - 40, h - 41, '#a1e9d2')
  path(
    [
      [w - 38, h - 37],
      [w - 38, h - 23],
      [w - 22, h - 23],
    ],
    '#8fb6cd',
  )
  text(focused ? '阵列局部' : '恒星系', 13, h - 15, '#99adc5', '12px system-ui')
  text('1 ∶ ' + ((1 / scale) * 1000).toFixed(1) + ' mAU / px', 77, h - 15, '#7ba1bd', '10px monospace')
  controls(canvas, c, plan, { scale, cp, ct, st, sp, root, turn, pitch, points, hits, axis, planets })
}
