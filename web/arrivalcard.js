import { panelBounds } from './contactlabels.js'
import { formatAxis } from './gateaxis.js'
import { icon, dist, gateSymbol } from './icons.js'
import { jumpRange, autoDrop } from './fastest.js'
import { angle } from './parallax.js'
import { separation } from './astrometry.js'
import { stars, gateSite, plateColor, portalNames } from './galaxy.js'

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
const nearest = (x, y, w, h, px, py) => [clamp(px, x, x + w), clamp(py, y, y + h)]
function overlap(x, y, w, h, b) {
  return (
    Math.max(0, Math.min(x + w, b.right) - Math.max(x, b.left)) *
    Math.max(0, Math.min(y + h, b.bottom) - Math.max(y, b.top))
  )
}
// The range belongs to the gate in front of the camera. The remote
// port is labelled separately, never entered into local targeting.
export function locateCard(
  bounds,
  obstacles,
  card,
  p,
  radius,
  prev = -1,
  hull = null,
  portal = null,
) {
  const { width: w, height: h } = card
  const left = bounds.left,
    top = bounds.top,
    right = bounds.right - w,
    bottom = bounds.bottom - h
  if (right < left || bottom < top) return null
  const distance = radius * 1.71 + Math.min(88, (right - left) * 0.087)
  let best = null
  function evaluate(i, rawX, rawY, bias) {
    const x = clamp(rawX, left, right),
      y = clamp(rawY, top, bottom)
    let penalty = 0
    for (const b of obstacles) penalty += overlap(x - 3, y - 3, w + 6, h + 6, b)
    const frame = portal ? overlap(x - 5, y - 5, w + 10, h + 10, portal) : 0
    const ship = hull ? overlap(x - 4, y - 4, w + 8, h + 8, hull) : 0
    const [u, v] = nearest(x, y, w, h, p.x, p.y)
    const d = Math.hypot(p.x - u, p.y - v)
    // Prefer a clear route to a usable button. If a near-field gantry
    // fills the whole viewport, keep access to the button and minimise
    // the area that the card covers.
    const grade = penalty > 0 ? 3 : ship > 0 ? 2 : frame > 0 ? 1 : 0
    if (best && grade > best.grade) return
    const score =
      penalty * 3 +
      ship * 0.55 +
      frame * 0.26 +
      Math.max(0, radius * 1.04 + 12 - d) * 9 +
      Math.hypot(x - rawX, y - rawY) * 0.08 +
      (i === prev ? -30 : 0) +
      bias +
      d * 0.11
    if (!best || grade < best.grade || score < best.score)
      best = { score, index: i, x, y, u, v, d, penalty, grade }
  }
  for (const [i, [sx, sy]] of [
    [1, 0],
    [-1, 0],
    [1, -0.68],
    [-1, -0.68],
    [1, 0.63],
    [-1, 0.63],
    [0, -1],
    [0, 1],
    [0.38, -1],
    [-0.38, -1],
    [0.41, 1],
    [-0.41, 1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [1.55, 0],
    [-1.55, 0],
    [0.7, 1.3],
    [-0.7, 1.3],
  ].entries()) {
    const rawX = p.x + sx * distance - (1 - sx) * w * 0.5
    const rawY = p.y + sy * distance - (1 - sy) * h * 0.5
    evaluate(i, rawX, rawY, i * 2)
  }
  // A portrait screen can have a free horizontal strip between the
  // pilot and flight controls, outside the normal radial candidates.
  if (best.grade > 0) {
    const xs = [left, right, clamp(p.x - w * 0.5, left, right)]
    const ys = [top, bottom, clamp(p.y - h * 0.5, top, bottom)]
    for (const b of [portal, hull, ...obstacles]) {
      if (!b) continue
      xs.push(b.left - w - 8, b.right + 8)
      ys.push(b.top - h - 8, b.bottom + 8)
    }
    for (let row = 0; row < ys.length; row++) {
      const y = ys[row]
      if (y < top || y > bottom) continue
      for (let col = 0; col < xs.length; col++) {
        const x = xs[col]
        if (x >= left && x <= right) evaluate(100 + row * 128 + col, x, y, 26)
      }
    }
  }
  return best
}

// Extend the callout to the measured rim. A line crossing the pilot's
// hull suggests the text belongs to the ship, so stow it on that bearing.
export function leaderStart(p, u, v, radius, frame, hull) {
  const x = u - p.x,
    y = v - p.y,
    distance = Math.hypot(x, y)
  if (distance <= radius * 1.08 + 9) return null
  let t = (radius * 1.07) / distance
  if (frame) {
    const farX = x > 0 ? (frame.right - p.x) / x : x < 0 ? (frame.left - p.x) / x : Infinity
    const farY = y > 0 ? (frame.bottom - p.y) / y : y < 0 ? (frame.top - p.y) / y : Infinity
    t = Math.max(t, Math.min(farX, farY) + 2 / distance)
  }
  if ((1 - t) * distance < 6) return null
  if (hull) {
    let lo = t,
      hi = 1
    for (const [p0, v0, min, max] of [
      [p.x, x, hull.left, hull.right],
      [p.y, y, hull.top, hull.bottom],
    ]) {
      if (!v0) {
        if (p0 < min || p0 > max) hi = -1
        continue
      }
      const a = (min - p0) / v0,
        b = (max - p0) / v0
      lo = Math.max(lo, Math.min(a, b))
      hi = Math.min(hi, Math.max(a, b))
    }
    if (lo <= hi) return null
  }
  return [p.x + x * t, p.y + y * t]
}

export function arrivalCard(markers) {
  const root = document.createElement('button')
  root.className = 'arrival-card'
  root.hidden = true
  root.type = 'button'
  root.dataset.act = 'receiverChart'
  markers.appendChild(root)
  let active = null,
    avoid = [],
    checked = -Infinity,
    old = -1,
    sw = 0,
    sh = 0,
    lastHelm
  let near, bar, remaining
  function hide() {
    if (!root.hidden) root.hidden = true
    old = -1
  }
  function fill(site) {
    active = site
    old = -1
    const here = site.arrived
    const primary = here ? '回程门' : site.subject.kind
    const far = separation(site.portAU)
    const cone = here ? '' : angle(site.cone)
    const color = plateColor[site.kind]
    const source = stars[site.from],
      local = here ? '' : source.name.replace(/星系$/, '') + ' ' + gateSite(source, site.way)
    const image = here
      ? ''
      : site.name.replace(/星系$/, '') + (site.deep ? '' : ' ' + site.gate.replace(' 高轨', ''))
    const positions = here
      ? '<p><span>本地门区</span>' + site.gate + '</p>'
      : `<p class="relay-origin"><span>本地门址</span>${local}</p><p class="relay-image"><span>对侧投影</span><b>${image} <i>${primary}</i></b></p>`
    root.style.setProperty('--relay', color)
    root.dataset.act = here ? 'landingChart' : 'receiverChart'
    root.innerHTML = `<div>${icon(here ? 'location' : gateSymbol(site.kind), 16)}<b>${here ? '已抵达' : '星门'} · ${site.name}</b><strong></strong></div>
    ${positions}
    <section><em>${here ? '回程门 · ' + site.returnName : '视场 ' + cone}</em><small>主星间 ${site.ly.toFixed(3)} 光年</small></section>
    <footer>${icon('orbit', 14)}接收门 → 中心港 <b>${far}</b>${icon('right', 13)}</footer><aside hidden><span>通行线 ${jumpRange} km</span><output></output><i></i></aside>`
    near = root.querySelector('strong')
    bar = root.querySelector('aside')
    remaining = bar.querySelector('output')
    root.title =
      (here ? '' : local + ' · ' + portalNames[site.kind] + '。门内显示' + image + '的投影。') +
      '查看' +
      site.name +
      '的接收门到' +
      site.port +
      '的航程 · ' +
      far +
      '。两颗主星相距 ' +
      site.ly.toFixed(3) +
      ' 光年，门址间 ' +
      site.axis.ly.toFixed(6) +
      ' 光年。' +
      (here ? '出发端' : '本地') +
      '门轴方位 / 仰角 ' +
      formatAxis(site.axis) +
      (here
        ? '。选中回程门查看返航投影。'
        : '。门内的' + (site.deep ? '主星' : '') + primary + '为星表投影。')
    root.dataset.receiver = site.id
    root.dataset.gate = site.back
    root.dataset.subject = here ? 'arrived' : site.subject.key
  }
  function draw(c, t, p, relay, w, h, right, ship) {
    if (
      !relay ||
      !p ||
      !p.show ||
      p.back ||
      document.body.classList.contains('cinema') ||
      document.body.classList.contains('sighting')
    ) {
      hide()
      return false
    }
    const { site, radius } = relay
    if (active !== site) fill(site)
    if (relay.entering) {
      bar.hidden = false
      const to = Math.max(0, p.d - jumpRange)
      const msg = to > 0 ? '还差 ' + dist(to) : '通行范围内'
      if (remaining.textContent !== msg) remaining.textContent = msg
      bar.style.setProperty('--ready', clamp(1 - to / (autoDrop - jumpRange), 0, 1))
    } else if (!bar.hidden) bar.hidden = true
    const km = dist(p.d)
    if (near.textContent !== km) near.textContent = km
    if (root.hidden) root.hidden = false
    // Opening the helm moves the shortcut and reserves the whole
    // console. Do not leave the destination underneath it for a tick.
    const helm = document.getElementById('drive-console')?.hidden
    if (sw !== w || sh !== h || t - checked > 0.18 || helm !== lastHelm) {
      lastHelm = helm
      checked = t
      sw = w
      sh = h
      avoid = panelBounds(false)
    }
    const box = { width: root.offsetWidth, height: root.offsetHeight }
    const left = w >= 900 ? 86 : 10
    const bounds = {
      left,
      top: 12,
      right: Math.min(w - 12, w >= 900 ? right + 4 : w),
      bottom: h - 15,
    }
    const span = Math.min(w * 0.135, 176)
    const hull =
      ship && !ship.back
        ? {
            left: ship.x - span,
            right: ship.x + span,
            top: ship.y - 0.41 * span,
            bottom: ship.y + 0.41 * span,
          }
        : null
    const place = locateCard(bounds, avoid, box, p, radius, old, hull, relay.bounds)
    if (!place || place.penalty > box.width * box.height * 0.05) {
      hide()
      return false
    }
    const { x, y, u, v, index } = place
    old = index
    root.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'
    const start = leaderStart(p, u, v, radius, relay.bounds, hull)
    if (start) {
      const [a, b] = start
      c.save()
      c.beginPath()
      c.moveTo(a, b)
      c.lineTo(u, v)
      c.strokeStyle = '#0b172b85'
      c.lineWidth = 2.6
      c.stroke()
      const color = plateColor[site.kind]
      c.strokeStyle = color + 'd0'
      c.lineWidth = 1
      c.stroke()
      c.beginPath()
      c.arc(a, b, 2.7, 0, Math.PI * 2)
      c.fillStyle = color
      c.fill()
      c.restore()
    }
    return true
  }
  return { hide, draw }
}
