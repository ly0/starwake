import { bearingMarks, traceSight } from './gatebearing.js'
import { angle } from './parallax.js'
import { icon } from './icons.js'
import { orbitalCode, gradeTint, starKinds, starTints } from './galaxy.js'

const mint = '#7dffe1'
const gold = '#ffcf80'

// Keep the observation a camera action. The two sight buttons cannot
// initiate motion, change a selected object, or activate a gate.
export function compareRays(pair) {
  if (!pair) return ''
  return `<div class="sight-pair" role="group" aria-label="切换视线">
   <button data-find="sunRay" title="转向目标星系的主星 [↑]">${icon('siphon', 13)}主星</button>
   <button data-find="doorRay" title="转向本星系的出发门 [↓]">${icon('gate', 13)}门址</button>
   <button data-find="horizon" title="沿天球大圆展开主星与门址，量取视线夹角" aria-label="同屏比较主星与门址">同屏 <b data-separation></b></button>
  </div>`
}

export function bearingCard(root, field, pair, local, remote) {
  if (!pair) return null
  const pick = (sel) => root.querySelector(sel)
  const gate = pair.site
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.find = 'gateSpot'
  button.className = 'sky-mark door-mark'
  button.style.setProperty('--tone', mint)
  button.innerHTML = `<i></i><span>${remote.name}门<small>${orbitalCode(local, gate)} · <b></b></small></span>`
  button.title = local.name + ' · 本地星门'
  button.hidden = true
  field.append(button)
  const body = pick('.finder-info')
  const original = body.firstElementChild.textContent
  const arc = makeArc(field)
  const sun = pair.sun.node
  sun.title = remote.name + ' · 主星'
  const label = button.querySelector('b')
  const span = pick('[data-separation]')
  const legend = body.querySelector('[data-ray-legend]')
  function refresh(q) {
    pair = q
    const info =
      root.dataset.ray === 'gate'
        ? remote.name + '主星 · ' + q.sun.distance.toFixed(4) + ' ly'
        : orbitalCode(local, gate) + '星门 · ' + q.door.label
    if (legend.textContent !== info) legend.textContent = info
    if (label.textContent !== q.door.label) label.textContent = q.door.label
    const text = angle(q.angle)
    if (span.textContent !== text) span.textContent = text
  }
  function select(near) {
    root.dataset.ray = near ? 'gate' : 'star'
    root.style.setProperty('--beam', near ? mint : starTints[remote.star])
    body.firstElementChild.textContent = near
      ? local.name + '　/　' + orbitalCode(local, gate)
      : original
    const grade = near ? local.security : remote.security
    body.querySelector('h3').innerHTML =
      `<i></i>${remote.name}${near ? '门' : ''}<em style="color:${gradeTint(grade)}">${grade.toFixed(1)}</em>`
    body.querySelector('[data-ray-type]').textContent = near ? '本地门址' : starKinds[remote.star]
    body.querySelector('[data-ray-icon]').innerHTML = icon(near ? 'siphon' : 'gate', 13)
    button.classList.toggle('sky-chosen', near)
    sun.classList.toggle('sky-chosen', !near)
    pick('.sight-pair [data-find=doorRay]').setAttribute('aria-pressed', String(near))
    pick('.sight-pair [data-find=sunRay]').setAttribute('aria-pressed', String(!near))
    pick('[data-find=point]').title = near ? '镜头重新对准门址' : '镜头重新对准主星'
    pick('[data-find=glass]').title = near
      ? '在天体观测中核对门址 [/]'
      : '在天体观测中核对主星、门址与星座距离 [/]'
    refresh(pair)
  }
  return { select, refresh, arc, button }
}

// The arc is an angle ruler, never a physical flight path. Clip the
// great-circle trace to the space between the flight UI panels. A small
// arrow gives the direction of the other ray when it falls off screen.
function makeArc(field) {
  const canvas = document.createElement('canvas')
  canvas.className = 'sky-arc'
  canvas.setAttribute('aria-hidden', 'true')
  field.prepend(canvas)
  const pen = canvas.getContext('2d')
  let stamp = ''
  return function draw(pair, near, cam, w, h, box) {
    const a = cam.sightScreen(pair.start),
      b = cam.sightScreen(pair.end)
    const px = Math.min(2, devicePixelRatio || 1)
    const key = [w, h, px, near, box.bottom, box.left, box.right, ...a, ...b]
      .map((v) => (typeof v === 'number' ? v.toFixed(5) : v))
      .join(',')
    if (stamp === key) return
    stamp = key
    const W = Math.round(w * px),
      H = Math.round(h * px)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
    }
    const c = pen
    c.setTransform(px, 0, 0, px, 0, 0)
    c.clearRect(0, 0, w, h)
    const cut = traceSight(a, b, box)
    if (!cut || pair.angle >= Math.PI - 1e-7) return
    const [x, y] = cut.from,
      [u, v] = cut.to
    const len = Math.hypot(x - u, y - v)
    const first = cut.u < 1e-9,
      last = cut.v > 1 - 1e-9
    const l = first ? 19 : 0,
      r = last ? 19 : 0
    if (len < l + r + 14) return
    const dx = (u - x) / len,
      dy = (v - y) / len
    c.save()
    c.beginPath()
    c.rect(box.left - 8, box.top - 8, box.right - box.left + 16, box.bottom - box.top + 16)
    c.clip()
    c.shadowColor = '#000e'
    c.shadowBlur = 3
    const gradient = c.createLinearGradient(x, y, u, v)
    gradient.addColorStop(0, first ? gold : '#c5e4f7')
    gradient.addColorStop(1, last ? mint : '#b9f1de')
    c.strokeStyle = gradient
    c.globalAlpha = 0.78
    c.beginPath()
    c.moveTo(x + dx * l, y + dy * l)
    c.lineTo(u - dx * r, v - dy * r)
    c.setLineDash([3, 5])
    c.lineWidth = 1.1
    c.stroke()
    c.setLineDash([])
    c.beginPath()
    for (const [sx, sy, deg] of bearingMarks(pair.angle, a, b)) {
      const dot = (sx - x) * dx + (sy - y) * dy
      if (dot < l + 3 || dot > len - r - 3) continue
      const d = deg % 10 === 0 ? 5 : 2.7
      c.moveTo(sx - dy * d, sy + dx * d)
      c.lineTo(sx + dy * d, sy - dx * d)
    }
    c.stroke()
    if (near ? !first : !last) {
      c.translate(near ? x : u, near ? y : v)
      c.rotate(Math.atan2(dy, dx) + (near ? Math.PI : 0))
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(-12, -5)
      c.lineTo(-9, 0)
      c.lineTo(-12, 5)
      c.closePath()
      c.fillStyle = near ? gold : mint
      c.fill()
    }
    c.restore()
  }
}
