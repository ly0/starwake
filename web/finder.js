import { bearings, transit } from './cloudpass.js'
import { nebulaPlate, cloudCompare } from './cloudreader.js'
import { heading, fieldAt } from './parallax.js'
import { heavens } from './heavens.js'
import { skyRibbon } from './skyribbon.js'
import { sightPair } from './gatebearing.js'
import { bearingCard, compareRays } from './sightdial.js'
import { direction } from './firmament.js'
import {
  wayAt,
  stars,
  regions,
  groups,
  orbitalCode,
  gateKey,
  gateWay,
  gradeTint,
  starKinds,
  starTints,
} from './galaxy.js'
import { icon } from './icons.js'
import { orbitOf, leg, separation } from './astrometry.js'

const latitude = (q) => (q.elevation >= 0 ? '+' : '') + q.elevation.toFixed(2) + '°'
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text
}
// This instrument issues no flight or target commands. Directions are to
// distant suns, not to local gate models. Picking a star changes the camera
// only. A plotted course still requires an explicit flight command.
export function finder(s, view, { toast, open, redraw }) {
  const root = document.querySelector('#finder')
  const plate = root.querySelector('aside'),
    field = root.querySelector('div[data-points]')
  const canvas = root.querySelector('canvas'),
    pen = canvas.getContext('2d')
  const toggle = document.querySelector('.viewtools [data-act=sight]')
  let group = [],
    home = -1,
    target = null,
    restore = false,
    grid = 0,
    queued = false,
    lastEye
  let cloud = null,
    proof = null
  let pair = null,
    dial = null,
    near = false
  function clearBearing() {
    pair = dial = null
    near = false
    delete root.dataset.ray
  }
  function refreshBearing() {
    const q = near ? pair.door : group[0]
    setText(plate.querySelector('[data-find-heading]'), heading(q.yaw))
    setText(plate.querySelector('[data-find-lat]'), latitude(q))
    setText(
      plate.querySelector('[data-find-range]'),
      near ? q.label : q.distance.toFixed(cloud == null ? 4 : 6) + ' ly',
    )
    if (dial) dial.refresh(pair)
  }
  function face(site) {
    if (!pair) return
    near = site
    dial.select(site)
    refreshBearing()
    queued = true
  }
  function ray(site) {
    if (cloud != null) return
    if (!pair)
      return toast(
        group[0].gate == null ? '需中转，请先选择直达星门' : '已在这座星门附近，可在总览中选中门体',
      )
    face(site)
  }
  const active = () => target != null
  function close(reset = true) {
    if (!active()) return
    target = null
    clearBearing()
    cloud = null
    proof?.close()
    proof = null
    delete root.dataset.cloud
    group = []
    lastEye = null
    queued = false
    root.hidden = true
    toggle.setAttribute('aria-pressed', 'false')
    document.body.classList.remove('sighting')
    if (restore) {
      s.exterior = false
      restore = false
      redraw()
    }
    if (reset) view.reset()
  }
  function look(id, site = false) {
    if (!view.available) return toast('寻星镜需要启用 3D 视图')
    if (!s.scene || !s.self) return
    if (['spool', 'cross', 'slip'].includes(s.self.action)) return toast('请在抵达后使用寻星镜')
    const a = stars[s.scene.sector.id]
    if (id == null && active()) return close()
    const chosen = a.links.find((n) => gateKey(a.id, n) === s.selected)
    id ??= s.route?.next() ?? chosen ?? a.links[0]
    if (!stars[id] || id === a.id) return toast('请选择另一颗主星')
    home = a.id
    grid = orbitOf(s)
    if (s.self.docked && !s.exterior) {
      restore = true
      s.exterior = true
      redraw()
    }
    view.mode(false)
    target = id
    clearBearing()
    cloud = null
    delete root.dataset.cloud
    document.body.classList.remove('cinema')
    document.body.classList.add('sighting')
    toggle.setAttribute('aria-pressed', 'true')
    root.hidden = false
    const plan = s.route?.active() ? s.route.path() : []
    const list = [...new Set([id, ...a.links, ...plan.slice(0, 8), ...plan.slice(-1)])].filter(
      (n) => n !== home,
    )
    const origin = wayAt(a, grid)
    lastEye = s.skySensor.visual(home, grid)
    group = list.map((n) => ({
      ...direction(home, n, lastEye?.origin || [origin[0], origin[6], origin[1]]),
      gate: gateWay(home, n),
      sun: stars[n],
      next: s.route?.next() === n,
    }))
    const q = group[0],
      b = q.sun,
      r = regions[b.region]
    pair = sightPair(lastEye || fieldAt(home, grid), id, q)
    root.dataset.target = String(id)
    root.style.setProperty('--beam', starTints[b.star])
    plate.innerHTML = `<div class="finder-title">${icon('orbit', 16)}寻星镜<span></span><button class="find-mode" data-find="sphere" title="从本舰看星座和远方主星">全天</button><button class="find-mode" data-find="clouds" title="对照固定星云在航道两端的方向">星云</button><button data-find="close" title="关闭寻星镜 [,]" aria-label="关闭寻星镜">${icon('close', 16)}</button></div>
    <div class="finder-info"><small>${r.name}　/　${groups[b.group].name}</small>
    <h3><i></i>${b.name}<em style="color:${gradeTint(b.security)}">${b.security.toFixed(1)}</em></h3>
    <p><span data-ray-type>${starKinds[b.star]}</span>　·　<span data-find-range>${q.distance.toFixed(4)} ly</span></p>
    <div class="angles"><span>方位<b data-find-heading>${heading(q.yaw)}</b></span><span>仰角<b data-find-lat>${latitude(q)}</b></span></div>
    ${compareRays(pair)}
    <div class="finder-legend"><i data-ray-icon>${icon(q.gate != null ? 'gate' : 'map', 13)}</i><b data-ray-legend>${q.gate != null ? orbitalCode(a, q.gate) + (q.gate === grid ? '星门 · 本地' : '星门 · ' + separation(leg(home, grid, q.gate).au)) : '需中转'}</b><span data-sky-status></span></div>
    <div class="finder-options"><button data-find="point" title="镜头重新对准主星">${icon('focus', 13)} 对准</button>
    <button data-find="glass" title="在天体观测中核对主星、门址与星座距离 [/]">${icon('optical', 13)} 观测</button>
    <button data-find="plan">${icon('map', 13)} 规划</button>
    ${q.gate != null ? '<button data-find="pin" title="在总览标记星门，等待手动起航">' + icon('flag', 13) + ' 标记</button>' : ''}</div></div>
    <div class="finder-group"><b>相邻星系<small>${a.links.length}</small></b>
    ${a.links
      .map((n) => {
        const t = group.find((o) => o.id === n)
        return `<button data-star="${n}" class="${n === target ? 'lit' : ''}"><i style="color:${starTints[t.sun.star]}"></i>${t.sun.name}<em style="color:${gradeTint(t.sun.security)}">${t.sun.security.toFixed(1)}</em><small>${t.distance.toFixed(2)} ly</small></button>`
      })
      .join('')}</div>`
    field.replaceChildren()
    for (const [i, q] of group.entries()) {
      const node = document.createElement('button')
      node.type = 'button'
      node.dataset.star = q.id
      node.className = 'sky-mark' + (!i ? ' sky-chosen' : '') + (q.next ? ' sky-next' : '')
      node.style.setProperty('--tone', starTints[q.sun.star])
      node.innerHTML = `<i></i><span>${q.sun.name}<small>${q.distance.toFixed(2)} ly</small></span>`
      node.hidden = true
      field.append(node)
      q.node = node
    }
    if (pair) {
      dial = bearingCard(root, field, pair, a, b)
      face(site)
    }
    queued = true
  }
  const eyePosition = () => {
    const w = wayAt(stars[home], grid)
    return lastEye?.origin || [w[0], w[6], w[1]]
  }
  function lookCloud(index) {
    const links = stars[home].links
    if (!links.includes(target)) target = links[0]
    lastEye = s.skySensor.visual(home, grid)
    const fields = bearings(home, eyePosition())
    if (!fields[index]) return
    clearBearing()
    cloud = index
    const q = fields[cloud]
    group = [q, ...fields.filter((k) => k !== q)]
    root.dataset.cloud = cloud
    root.dataset.target = target
    root.style.setProperty('--beam', q.source.color)
    plate.innerHTML =
      `<div class="finder-title">${icon('orbit', 16)}星云测向<span></span>
     <button data-find="suns" class="find-mode" title="返回星系选择">邻星</button>
     <button data-find="close" title="关闭寻星镜 [,]" aria-label="关闭寻星镜">${icon('close', 16)}</button></div>` +
      nebulaPlate(group, target, heading(q.yaw), latitude(q))
    field.replaceChildren()
    for (const [i, p] of group.entries()) {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.cloud = p.id
      b.className = 'sky-mark cloud-mark' + (!i ? ' sky-chosen' : '')
      b.style.setProperty('--tone', p.source.color)
      b.innerHTML = `<i></i><span>${p.source.name}<small>${p.distance.toFixed(2)} ly</small></span>`
      b.hidden = true
      field.append(b)
      p.node = b
    }
    plate.scrollTop = 0
    const chosen = plate.querySelector('.lit')
    if (chosen && innerWidth < 900) chosen.scrollIntoView({ block: 'nearest', inline: 'center' })
    queued = true
  }
  function compare() {
    if (proof || cloud == null) return
    const path = transit(home, grid, eyePosition(), target, cloud)
    if (!path) return
    proof = cloudCompare(s, path, group, (next) => {
      proof = null
      if (active() && target !== next) {
        target = next
        lookCloud(cloud)
      }
    })
  }
  function sphere() {
    if (proof || !active()) return
    proof = heavens(s, home, grid, target, (op, next) => {
      proof = null
      if (!op || !active() || s.scene?.sector.id !== home || orbitOf(s) !== grid) return
      if (op === 'port') return s.scope.beacon(home, grid, next, !(s.trueSky && s.anchorView))
      if (op === 'plan') {
        close()
        return open('map', { tab: 'planner', item: next })
      }
      look(next, op === 'door')
    })
  }
  function horizon() {
    if (proof || !pair || !active()) return
    proof = skyRibbon(s, home, grid, target, (next, site) => {
      proof = null
      if (active() && next != null && s.scene?.sector.id === home && orbitOf(s) === grid)
        look(next, site)
    })
  }
  function glass() {
    if (!active() || s.scene?.sector.id !== home || orbitOf(s) !== grid) return
    if (cloud != null) return compare()
    if (near) return s.scope.beacon(home, grid, pair.site, !(s.trueSky && s.anchorView))
    s.scope.star(home, grid, target, !(s.trueSky && s.anchorView))
  }
  function cycle(delta) {
    if (!active()) return
    if (cloud != null) {
      const order = group.slice().sort((a, b) => a.distance - b.distance)
      const i = order.indexOf(group[0])
      return lookCloud(order[(i + delta + order.length) % order.length].id)
    }
    const links = stars[home].links
    const i = links.indexOf(target)
    look(links[(i + (i < 0 && delta < 0 ? 0 : delta) + links.length) % links.length], near)
  }
  root.addEventListener('click', (ev) => {
    const button = ev.target.closest('button')
    if (!button || !active()) return
    if (button.dataset.find === 'sphere') return sphere()
    if (button.dataset.find === 'horizon') return horizon()
    if (button.dataset.find === 'clouds') return lookCloud(stars[home].region)
    if (button.dataset.find === 'suns') return look(target)
    if (button.dataset.find === 'proof') return compare()
    if (button.dataset.cloud != null) return lookCloud(+button.dataset.cloud)
    if (button.dataset.find === 'doorRay' || button.dataset.find === 'gateSpot') return face(true)
    if (button.dataset.find === 'sunRay') return face(false)
    if (button.dataset.star != null)
      return look(+button.dataset.star, button.closest('.finder-group') ? near : false)
    if (button.dataset.find === 'close') return close()
    if (button.dataset.find === 'point') queued = true
    if (button.dataset.find === 'glass') return glass()
    if (button.dataset.find === 'plan') {
      const item = target
      close()
      open('map', { tab: 'planner', item })
    }
    if (button.dataset.find === 'pin') {
      if (stars[home].links.includes(target)) {
        s.route.start([target], false, null, true)
        close()
      }
    }
  })
  function scale(yaw, w) {
    const width = Math.min(540, w * (w >= 900 ? 0.375 : 0.68)),
      r = Math.min(2, devicePixelRatio || 1)
    const inner = Math.floor(width * r)
    if (canvas.width !== inner || canvas.height !== Math.ceil(54 * r)) {
      canvas.width = inner
      canvas.height = Math.ceil(54 * r)
      canvas.style.width = width + 'px'
      canvas.style.height = '54px'
    }
    const ctx = pen
    ctx.setTransform(r, 0, 0, r, 0, 0)
    ctx.clearRect(0, 0, width, 54)
    const angle = ((yaw * 180) / Math.PI + 360) % 360
    const spacing = width / 90
    const x = (a) => width / 2 + (((540 + a - angle) % 360) - 180) * spacing
    ctx.textAlign = 'center'
    ctx.font = '10px system-ui'
    ctx.shadowColor = '#01070f'
    ctx.shadowBlur = 4
    for (let i = 0; i < 360; i += 5) {
      const p = x(i)
      if (p < 0 || p > width) continue
      const major = i % 15 === 0
      ctx.fillStyle = major ? '#dedfe4' : '#849bad'
      ctx.fillRect(p, 30, major ? 1.5 : 1, major ? 8 : 4)
      if (major) ctx.fillText(i % 90 === 0 ? ['北', '东', '南', '西'][i / 90] : i, p, 24)
    }
    ctx.beginPath()
    ctx.moveTo(width / 2 - 4, 4)
    ctx.lineTo(width / 2 + 4, 4)
    ctx.lineTo(width / 2, 10)
    ctx.fillStyle = '#c5f4fc'
    ctx.fill()
    for (let i = group.length - 1; i >= 0; i--) {
      const q = group[i],
        p = x(q.azimuth)
      ctx.fillStyle = i ? '#93abb7' : '#ffd99a'
      ctx.beginPath()
      ctx.moveTo(p, 39)
      ctx.lineTo(p + 4, 46)
      ctx.lineTo(p - 4, 46)
      ctx.fill()
    }
    if (pair) {
      const p = x(pair.door.azimuth)
      ctx.strokeStyle = '#7dffe1'
      ctx.lineWidth = near ? 1.9 : 1.2
      ctx.beginPath()
      ctx.arc(p, 44, near ? 4.6 : 3.4, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  function frame(camera, w, h) {
    if (!active()) return
    if (
      s.tactical ||
      !s.self ||
      s.scene?.sector.id !== home ||
      orbitOf(s) !== grid ||
      camera.inside ||
      ['spool', 'cross', 'slip'].includes(s.self.action)
    )
      return close(false)
    const eye = s.skySensor.visual(home, grid)
    if (proof) {
      proof.track?.(eye)
      return
    }
    if (eye && eye !== lastEye) {
      lastEye = eye
      const atlas = cloud != null ? bearings(home, eye.origin) : null
      for (const q of group)
        Object.assign(q, atlas ? atlas[q.id] : direction(home, q.id, eye.origin))
      if (pair) pair = sightPair(eye, target, group[0])
      refreshBearing()
    }
    if (queued) {
      queued = false
      view.sight(near ? pair.door : group[0])
    }
    scale(camera.yaw, w)
    const occupied = []
    const left = w >= 900 ? plate.getBoundingClientRect().right + 13 : 22
    const right =
      w >= 900 ? document.querySelector('#overview').getBoundingClientRect().left - 18 : w - 20
    const bottom =
      w >= 900 ? h * 0.778 : Math.min(h * 0.778, plate.getBoundingClientRect().top - 26)
    let entries = group
    if (pair) {
      const slot = { ...pair.door, node: dial.button }
      entries = near ? [slot, ...group] : [group[0], slot, ...group.slice(1)]
      dial.arc(pair, near, camera, w, h, {
        left: left + 10,
        right: right - 10,
        top: 82,
        bottom: bottom - 6,
      })
    }
    for (const [index, q] of entries.entries()) {
      const p = camera.distant(q)
      const door = !!dial && q.node === dial.button
      const veiled = door ? !!q.blocker : p.veiled
      const show =
        !p.back &&
        p.x > left &&
        p.x < right &&
        p.y > 74 &&
        p.y < bottom &&
        !occupied.some(
          (o) => Math.abs(o.x - p.x) < (cloud == null ? 55 : 119) && Math.abs(o.y - p.y) < 41,
        )
      if (!index) {
        const status = plate.querySelector('[data-sky-status]')
        const msg = !show ? '视野外' : veiled ? (cloud == null ? '天体遮挡' : '云心遮挡') : ''
        if (status.textContent !== msg) status.textContent = msg
      }
      q.node.hidden = !show
      if (!show) continue
      occupied.push(p)
      q.node.style.transform =
        'translate3d(' + Math.round(p.x - 14) + 'px,' + Math.round(p.y - 14) + 'px,0)'
      q.node.classList.toggle('covered', veiled)
      q.node.classList.toggle('flipped', p.x > right - 113)
    }
  }
  function sight() {
    if (!active() || cloud != null) return null
    return { home, grid, target, near, key: near ? 'w' + pair.site : 'r' + target }
  }
  return { look, close, frame, active, cycle, glass, ray, sight }
}
