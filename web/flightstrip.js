import { diverted } from './interdiction.js'
// A quiet alternative to the helm. Identify the nearest complementary
// installation from the chart, and local range from a server entity.
// Heliocentric range, approach-to-beacon range and jump length never share
// a progress bar. All actions use the same helm as the full overview.
import { range3 } from './spatial.js'
import { sideName } from './approachplan.js'
import {
  wayAt,
  stars,
  starKinds,
  bodyCode,
  gateDest,
  gateSite,
  gateWay,
  samePlanetGates,
  portList,
  passages,
  gateType,
  groups,
  regions,
  gradeTint,
  edgeLength,
} from './galaxy.js'
import { placeName, gateSpanLY } from './lightyear.js'
import {
  manifest,
  arrivalPlan,
  arrivalRange,
  orbitOf,
  leg,
  KM_AU,
  separation,
  travelTo,
  needsCharge,
  foldCost,
} from './astrometry.js'
import { driveCurve } from './foldspeed.js'
import { courseSpeed, flightDistance as distance } from './course.js'
import { gateDrop, jumpRange } from './fastest.js'
import { icon, gateSymbol } from './icons.js'
import { isolated } from './reach.js'
import { distantStrip } from './deepguide.js'

const name = (id, i) => {
  const a = stars[id],
    exit = gateDest(a, i)
  if (exit != null) return stars[exit].name.replace(/星系$/, '') + '门'
  return placeName(id, i).split(' · ').at(-1)
}
function site(id, way) {
  const a = stars[id],
    exit = gateDest(a, way),
    w = wayAt(a, way)
  const orbit = exit != null ? gateSite(a, way) : bodyCode(w)
  return a.name + (orbit ? ' ' + orbit : '')
}
// Lists are per location and sorted in 3D. Scalar differences of orbital
// radii miss the far side of a system, even for two circular orbits.
const choicesCache = new Map()
export function stripChoices(id, way) {
  const key = id + '/' + way
  let v = choicesCache.get(key)
  if (v) return v
  const a = stars[id]
  const sorted = (list, gate) =>
    list
      .filter((i) => i !== way)
      .map((other) => {
        const { au } = leg(id, way, other)
        return { id, way, other, au, gate }
      })
      .sort((u, v) => u.au - v.au || u.other - v.other)
  const gates = sorted(a.gates, true),
    ports = sorted(portList(id), false)
  const first = (gateDest(a, way) != null && ports.length) || !gates.length ? 'ports' : 'gates'
  v = { key, gates, ports, first }
  if (choicesCache.size >= 12) choicesCache.delete(choicesCache.keys().next().value)
  choicesCache.set(key, v)
  return v
}
export function counterpart(id, way) {
  const all = stripChoices(id, way)
  return all[all.first][0]
}
function local(s) {
  const id = s.scene.sector.id,
    way = orbitOf(s),
    a = stars[id]
  const exit = gateDest(a, way),
    gate = exit != null,
    port = !!wayAt(a, way)[5]
  const kind = gate ? 'gate' : port ? 'station' : 'landmark'
  const hub = s.entities.find((e) => e.kind === kind)
  const all = stripChoices(id, way)
  if (s.self?.action === 'standby' && s.self.target?.startsWith('way-')) {
    const to = Number(s.self.target.slice(4))
    const lane = gateDest(a, to) != null ? 'gates' : 'ports'
    const index = all[lane].findIndex((e) => e.other === to)
    if (wayAt(a, to) && to !== way) {
      const q = s.fleet?.wing
      const booking =
        q &&
        q.system === id &&
        q.from === way &&
        q.to === to &&
        q.members.some((e) => e.pilot === s.id)
          ? q
          : null
      return {
        id,
        way,
        a,
        exit,
        gate,
        port,
        kind,
        hub,
        near: all[lane][index] ?? { other: to, au: leg(id, way, to).au, site: true },
        all,
        lane,
        index,
        booking,
      }
    }
  }
  const pick = s.stripPick?.key === all.key ? s.stripPick : null
  const lane = pick?.lane || all.first,
    list = all[lane]
  const index = pick?.index || 0,
    near = list[index]
  return { id, way, a, exit, gate, port, kind, hub, near, all, lane, index }
}
export function turnStrip(s, op) {
  if (isolated(s.scene?.sector.orbit)) return false
  if (
    !s.scene ||
    !s.me ||
    !s.self ||
    s.route.active() ||
    (s.self.action !== 'idle' && !s.self.docked)
  )
    return false
  const { all, lane, index } = local(s)
  if (op === 'browse' && all[lane].length) {
    s.stripPick = { key: all.key, lane, index }
    return true
  }
  if (['gates', 'ports'].includes(op) && all[op].length) {
    s.stripPick = { key: all.key, lane: op, index: 0 }
    return true
  }
  const n = all[lane].length
  if ((op === 'prev' || op === 'more') && n > 1) {
    s.stripPick = { key: all.key, lane, index: (index + (op === 'more' ? 1 : -1) + n) % n }
    return true
  }
  return false
}
export function stripCommand(s, action, ctx) {
  if(isolated(s.scene?.sector.orbit))return
  const { send, toast, route } = ctx
  if (!s.scene || !s.me || !s.self) return
  const { id, way, exit, gate, near, hub } = local(s)
  if (action.system !== String(id) || action.orbit !== String(way)) return
  if (['prev', 'more', 'ports', 'gates', 'browse'].includes(action.op))
    return turnStrip(s, action.op)
  if (action.op === 'pilotage' && s.self.pilotage) return s.pilotage?.toggle()
  if (action.op === 'brake') {
    if (
      ['spool', 'jump', 'dock'].includes(s.self.action) ||
      (s.self.action === 'standby' && s.self.target === 'way-' + action.other)
    ) {
      route.interrupt()
      return send('stop')
    }
    return
  }
  if ((s.self.action !== 'idle' && !s.self.docked) || route.active()) return
  if (action.op === 'next' && near && action.other === String(near.other))
    return travelTo(s, send, route, toast, near.other)
  if (action.op === 'link' && gate && !near?.gate && hub && action.other === String(exit))
    return route.useGate(exit)
}

function selector(all, lane, index) {
  const bar = document.createElement('div')
  bar.className = 'strip-selector'
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', '按距离浏览航点')
  const { id, way } = all[lane][index]
  const button = (op, iconName, caption, title) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.dataset.system = id
    el.dataset.orbit = way
    el.dataset.strip = op
    el.title = title
    el.setAttribute('aria-label', title)
    el.innerHTML = icon(iconName, 15)
    if (caption) el.append(document.createTextNode(caption))
    bar.append(el)
    return el
  }
  const many = all[lane].length > 1
  const item = all.gates[lane === 'gates' ? index : 0]
  const a = stars[id]
  const mark = item ? gateSymbol(gateType(a, stars[gateDest(a, item.other)])) : 'gate'
  button('prev', 'left', '', '上一个航点 [←]').disabled = !many
  for (const [key, name, sign, hint] of [
    ['gates', '星门', mark, '↑'],
    ['ports', '空间站', 'station', '↓'],
  ]) {
    if (!all[key].length) continue
    const active = key === lane
    const text = name + ' ' + (active ? index + 1 + '/' : '') + all[key].length
    const b = button(key, sign, text, '从最近的' + name + '开始浏览 [' + hint + ']')
    b.setAttribute('aria-pressed', String(active))
  }
  button('more', 'right', '', '下一个航点 [→]').disabled = !many
  return bar
}
export function flightStrip(root) {
  const el = (key) => root.querySelector('[data-label="' + key + '"]')
  const labels = Object.fromEntries(
    [...root.querySelectorAll('[data-label]')].map((n) => [n.dataset.label, n]),
  )
  const write = (key, value) => {
    const node = labels[key]
    if (node.textContent !== value) node.textContent = value
  }
  const left = el('left'),
    right = el('right'),
    buttons = root.querySelector('.strip-actions')
  let last = 0,
    layout = '',
    serial = '',
    collective = null
  const action = (op, other, text, title, tier) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.strip = op
    b.dataset.other = other
    b.title = title || text
    b.innerHTML = icon(op === 'link' ? gateSymbol(tier) : op === 'brake' ? 'stop' : 'send', 16)
    b.append(document.createTextNode(text))
    return b
  }
  function render(s, t, camera) {
    if (
      root.hidden ||
      !document.body.classList.contains('cinema') ||
      !s.scene ||
      !s.me ||
      !s.self
    ) {
      collective = null
      return
    }
    const id = s.scene.sector.id,
      way = orbitOf(s)
    const state = s.self.action
    if (s.stripPick?.key && s.stripPick.key !== id + '/' + way) s.stripPick = null
    const current = [
      id,
      way,
      state,
      s.self.target,
      s.self.docked,
      s.route.active(),
      s.stripPick?.lane,
      s.stripPick?.index,
    ].join('/')
    if (serial === current && t - last < 0.05) return
    last = t
    serial = current
    if (isolated(way)) {
      layout = ''
      collective = null
      return distantStrip(s,write,labels,buttons,root,driveSpeed(s))
    }
    const { a, exit, gate, port, near, hub, all, lane, index, booking } = local(s)
    const target = exit != null ? stars[exit] : null
    const link = target && passages[gateType(a, target)]
    const f = manifest(s)
    const isNear = !!hub && Number.isFinite(hub.distance)
    const station = s.self.docked
    const active = s.route.active()
    const driving = state === 'jump'
    const assist = s.self.pilotage
    // A formation dissolves as soon as the ships leave warp. Keep the
    // original endpoints long enough to read the completed transfer.
    if (f?.group && !assist && !f.aligning)
      collective = { id, from: way, to: f.to, count: f.group, time: t }
    else if (
      collective &&
      (f ||
        assist ||
        station ||
        state !== 'idle' ||
        active ||
        s.stripPick ||
        id !== collective.id ||
        way !== collective.to ||
        t - collective.time > 7)
    )
      collective = null
    const receipt = !f && isNear && collective
    const layoutKey =
      current +
      '/' +
      (receipt ? 'arrival' : '') +
      '/' +
      (assist?.phase || '') +
      (f?.to ?? '-') +
      '/' +
      (booking?.ref || 0)
    if (layout !== layoutKey) {
      layout = layoutKey
      const focus = buttons.contains(document.activeElement)
        ? document.activeElement.dataset.strip
        : null
      buttons.replaceChildren()
      const controls = []
      if (state === 'standby')
        controls.push(
          action(
            'brake',
            s.self.target.slice(4),
            assist ? '取消领航' : booking ? '退出同行' : '取消定向',
          ),
        )
      else if (['spool', 'jump', 'dock'].includes(state))
        controls.push(action('brake', '', state === 'spool' ? '取消校准' : '停止接近'))
      else if (assist && state === 'idle') controls.push(action('pilotage', '', '查看领航'))
      else if ((state === 'idle' || station) && !active) {
        if (receipt && near)
          controls.push(action('browse', '', '查看航点', '浏览本星系的星门与空间站'))
        else if (near && all.ports.length + all.gates.length > 1)
          buttons.append(selector(all, lane, index))
        if (near && !receipt)
          controls.push(
            action(
              'next',
              near.other,
              near.gate ? '只到门前' : '只到站外',
              name(id, near.other) + ' · ' + separation(near.au),
            ),
          )
        if (gate && !near?.gate && hub)
          controls.push(
            action(
              'link',
              exit,
              '过门至' +
                target.name +
                (target.security < 0.5 ? ' · 低安 ' : '  ') +
                target.security.toFixed(1),
              link + '航道 · ' + edgeLength(a, target).toFixed(3) + ' 光年',
              gateType(a, target),
            ),
          )
      }
      for (const b of controls) {
        b.dataset.system = id
        b.dataset.orbit = way
        if (b.dataset.strip === 'link') b.style.setProperty('--accent', gradeTint(target.security))
        buttons.append(b)
      }
      if (focus)
        Array.from(buttons.querySelectorAll('button'))
          .find((b) => b.dataset.strip === focus)
          ?.focus({ preventScroll: true })
    }
    const next = buttons.querySelector('[data-strip="next"]')
    if (next && near) {
      const wait = needsCharge(s, near.other)
      const label = wait
        ? '电容 ' + Math.floor(s.self.energy) + '/' + foldCost(s, near.other)
        : near.gate
          ? '只到门前'
          : '只到站外'
      if (next.lastChild.nodeValue !== label) next.lastChild.nodeValue = label
      if (next.disabled !== wait) {
        next.disabled = wait
        next.title = wait
          ? '请等待电容恢复至 ' + foldCost(s, near.other) + ' 点'
          : name(id, near.other) + ' · ' + separation(near.au)
      }
    }
    write('sky', regions[a.region].name + '　/　' + groups[a.group].name)
    write('star', a.name + '  ·  ' + starKinds[a.star])
    const grade = a.security.toFixed(1)
    if (labels.grade.textContent !== grade) {
      labels.grade.style.color = gradeTint(a.security)
      labels.grade.title = '本星系安全等级 ' + grade
      labels.grade.setAttribute('aria-label', labels.grade.title)
      write('grade', grade)
    }
    if (!f)
      write(
        'status',
        assist?.phase === 'rally'
          ? '领航艇会合'
          : assist?.phase === 'entry'
            ? '已抵达接收门'
            : assist?.phase === 'lead'
              ? assist.ticks
                ? '领航艇进场'
                : '等待确认'
              : booking
                ? booking.countdown
                  ? '编队出发'
                  : '编队就绪'
                : state === 'standby'
                  ? s.self.phase >= 1
                    ? '定向就绪'
                    : '正在定向'
                  : station
                    ? '停靠中'
                    : driving
                      ? '正在接近星门'
                      : state === 'dock'
                        ? '准备停靠'
                        : s.self.speed
                          ? '航行中'
                          : '在轨',
      )
    labels.rightRange.style.removeProperty('color')
    left.dataset.kind = gate ? 'gate' : port ? 'port' : 'site'
    right.dataset.kind = 'gate'
    if (f) {
      const duration = f.time - 2.6,
        measured = camera?.course
      const use = !f.aligning && measured?.fraction != null
      const at = use ? measured.travelled : f.at * KM_AU
      const remain = use ? measured.remaining : f.left * KM_AU
      const elapsed = use ? measured.elapsed : f.phase * duration
      const fraction = use ? measured.fraction : f.at / f.au
      const eta = !f.aligning && use ? duration - elapsed : f.remaining
      const scale = f.inbound ? duration / (f.inbound.rise + f.inbound.coast + f.inbound.fall) : 1
      const ramp = f.inbound ? scale * f.inbound.rise : driveCurve(f.au, duration, f.rate)?.ramp || 0
      write(
        'status',
        f.shiftM
          ? '避让 ' + f.shiftM + ' m'
          : f.group
            ? '编队 ×' + f.group
            : f.aligning
              ? '校准 · 退出倒计时'
              : elapsed < ramp
                ? '离场'
                : duration - elapsed <= (f.inbound ? scale * f.inbound.fall : ramp)
                  ? '进场'
                  : '巡航',
      )
      const landing = f.rangeKm || (gateDest(a, f.to) != null ? gateDrop : 0)
      write('left', name(id, way))
      write('right', f.fix ? f.name : name(id, f.to))
      write('leftSite', site(id, way))
      const berth = f.inbound?.pier?.berth
      const arrival = berth ? String(berth).padStart(2, '0') + ' 号港道' : arrivalPlan(f)
      write('rightSite', f.inbound?.screened ? '免疫牵滞 · 保留原落点' : f.inbound?.intercept ? diverted(f.inbound.intercept) : arrival ? arrival + ' · 外缘 ' + arrivalRange(f) : site(id, f.to))
      write('leftRange', '已飞　' + distance(at))
      write('rightRange', '余程　' + distance(remain))
      write('main', separation(f.au))
      write(
        'sub',
        f.aligning
          ? arrivalPlan(f)
            ? (f.inbound.dock ? '折航并停靠' : arrivalPlan(f))
            : f.fix
            ? '个人航标 · ' + f.fix.name
            : landing
              ? (f.lane ? sideName(f.lane, gateDest(a, f.to) != null) : '') +
                '落距 ' +
                landing +
                ' km'
              : '标准落点'
          : courseSpeed(use ? measured.speed : f.speed),
      )
      write('clock', Math.max(0.1, eta).toFixed(1) + ' s')
      root.style.setProperty('--fraction', Math.min(1, Math.max(0, fraction)))
      root.dataset.phase = f.aligning ? 'ready' : 'travel'
      right.dataset.kind = gateDest(a, f.to) != null ? 'gate' : wayAt(a, f.to)[5] ? 'port' : 'site'
    } else if (receipt) {
      const { from, count } = receipt
      write('status', '编队抵达')
      write('clock', '出发 ' + count + ' 艘')
      write('left', name(id, from))
      write('leftSite', site(id, from))
      write('leftRange', '本段出发地')
      write('right', name(id, way))
      write('rightSite', site(id, way))
      write(
        'rightRange',
        (gate ? '距门' : port ? '距停靠信标' : '距航标') + '　' + distance(hub.distance),
      )
      write('main', separation(leg(id, from, way).au))
      write('sub', '已完成航程')
      root.style.setProperty('--fraction', 1)
      root.dataset.phase = 'travel'
      left.dataset.kind = gateDest(a, from) != null ? 'gate' : wayAt(a, from)[5] ? 'port' : 'site'
      right.dataset.kind = gate ? 'gate' : port ? 'port' : 'site'
    } else if (gate && isNear && (assist?.phase === 'jump' || assist?.phase === 'entry')) {
      // Keep both actual gates on the strip across the change of local grid.
      const entered = assist.phase === 'entry'
      const far = gateWay(exit, id)
      write('left', entered ? name(exit, far) : name(id, way))
      write('leftSite', entered ? site(exit, far) : site(id, way))
      write('leftRange', entered ? '出发门' : '本舰距门　' + distance(hub.distance))
      write('right', entered ? name(id, way) : name(exit, far))
      write('rightSite', entered ? site(id, way) : site(exit, far))
      write('rightRange', entered ? '本舰距门　' + distance(hub.distance) : '接收门')
      write('main', gateSpanLY(id, way, exit, far).toFixed(6) + ' 光年')
      write('sub', '门心间距 · ' + link + '航道')
      write('clock', entered ? driveSpeed(s) : '2.5 km')
      root.style.setProperty('--fraction', entered ? 1 : 0)
      root.dataset.phase = 'link'
      left.dataset.kind = right.dataset.kind = 'gate'
    } else if (
      (assist?.phase === 'lead' || assist?.phase === 'dock') &&
      assist.to === way &&
      assist.from !== way &&
      wayAt(a, assist.from) &&
      isNear
    ) {
      // Hold the completed leg through final approach. Showing
      // the nearest new port here would replace the just-flown AU span.
      const boat = s.entities.find((e) => e.id === assist.boat)
      const label = gate ? '距门' : '距站'
      write('left', name(id, assist.from))
      write('leftSite', site(id, assist.from))
      write('leftRange', '本段出发地')
      write('right', name(id, way))
      write('rightSite', site(id, way))
      write('rightRange', '本舰' + label + '　' + distance(hub.distance))
      write('main', separation(leg(id, assist.from, way).au))
      write('sub', boat ? '领航艇' + label + '　' + distance(range3(hub, boat)) : '本段航程')
      write(
        'clock',
        assist.phase === 'dock'
          ? driveSpeed(s)
          : assist.ticks
            ? (assist.ticks / 5).toFixed(1) + ' s'
            : gate
              ? '2.5 km'
              : '1 km',
      )
      root.style.setProperty('--fraction', 1)
      root.dataset.phase = 'travel'
      left.dataset.kind = gateDest(a, assist.from) != null ? 'gate' : 'port'
      right.dataset.kind = gate ? 'gate' : 'port'
    } else {
      const measuring = driving && target
      write('left', name(id, way))
      write('leftSite', site(id, way))
      write(
        'leftRange',
        station
          ? '已停靠'
          : isNear
            ? (gate ? '距门' : port ? '距停靠信标' : '距航标') + '　' + distance(hub.distance)
            : '本地航区',
      )
      if (measuring) {
        write('right', target.name)
        write('rightSite', link + '航道')
        write('rightRange', '接入半径　' + jumpRange.toFixed(1) + ' km')
        write('main', edgeLength(a, target).toFixed(3) + ' 光年')
        write('sub', '主星间距')
      } else if (near) {
        write('right', name(id, near.other))
        write(
          'rightSite',
          ((state === 'idle' || station) && !active && !assist ? '预览 · ' : '') +
            site(id, near.other),
        )
        const dest = stars[gateDest(a, near.other)]
        const type = dest ? passages[gateType(a, dest)] : null
        const position = index === 0 ? '最近' : ''
        write(
          'rightRange',
          dest
            ? position + '星门 · ' + type + ' · 对侧 ' + dest.security.toFixed(1)
            : near.site
              ? '定向航点'
              : position + '空间站',
        )
        write('main', separation(near.au))
        write(
          'sub',
          near.site
            ? '航标间距'
            : near.gate && gate
              ? samePlanetGates(a, way, near.other)
                ? '同绕 ' + bodyCode(wayAt(a, way)) + ' · 两门间距'
                : '两门间距'
              : !near.gate && port
                ? '两站间距'
                : gate || port
                  ? '站门间距'
                  : '航标间距',
        )
        right.dataset.kind = near.gate ? 'gate' : near.site ? 'site' : 'port'
        if (dest) labels.rightRange.style.color = gradeTint(dest.security)
      } else {
        write('right', target?.name || a.name)
        write('rightSite', target ? link + '航道' : '所在星系')
        write('rightRange', target ? '星门对侧' : '本地')
        write('main', target ? edgeLength(a, target).toFixed(3) + ' 光年' : '—')
        write('sub', target ? '主星间距' : '')
      }
      write(
        'clock',
        assist?.ticks
          ? (assist.ticks / 5).toFixed(1) + ' s'
          : booking
            ? booking.countdown
              ? booking.countdown + ' s'
              : booking.members.filter((q) => q.ready).length +
                ' / ' +
                booking.members.length +
                ' 艘'
            : driveSpeed(s),
      )
      root.style.setProperty('--fraction', 0)
      root.dataset.phase = driving ? 'link' : 'local'
    }
  }
  return { render }
}
function driveSpeed(s) {
  return Math.round(s.self.speed || 0).toLocaleString('en-US') + ' m/s'
}
