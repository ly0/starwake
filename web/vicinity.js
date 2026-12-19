// The corner always names both endpoints. This is a helm shortcut into
// the linear map, and never invokes the travel or targeting subsystems.
import {
  inDeep,
  wayAt,
  stars,
  gateDest,
  gateSite,
  gateType,
  bodyCode,
  stationName,
  orbitalCode,
  edgeLength,
} from './galaxy.js'
import {
  orbitOf,
  separation,
  leg,
  orbitalAltitude,
  solarRange,
  KM_AU,
  manifest,
} from './astrometry.js'
import { isolated } from './reach.js'
import { helmCard } from './cornercard.js'
import { nearSky } from './nearsky.js'
import { courseFrame } from './course.js'
import { chartLayer, needle } from './transect.js'
import { counterpart } from './flightstrip.js'
import { icon, gateSymbol, escapeHTML as esc } from './icons.js'

const km = (value) => Math.round(value).toLocaleString('en-US') + ' km'
function endpoint(a, way) {
  const w = wayAt(a, way),
    dest = stars[gateDest(a, way)]
  const code = bodyCode(w)
  const gate = !!dest
  const type = inDeep(way) ? 'deep' : gate ? 'gate' : w[5] ? 'port' : way < 5 ? 'survey' : 'body'
  const name = gate
    ? dest.name.replace(/星系$/, '') + '门'
    : w[5]
      ? stationName(a.id, way).split(' · ').at(-1)
      : orbitalCode(a, way)
  const place = gate ? gateSite(a, way) : code || orbitalCode(a, way)
  const glyph = inDeep(way)
    ? 'flag'
    : gate
      ? gateSymbol(gateType(a, dest))
      : w[5]
        ? 'station'
        : way < 5
          ? 'radar'
          : 'planet'
  const label = place === name ? place : place + ' ' + name
  const position = w[2]
    ? '轨道高度 ' + km(orbitalAltitude(a, way).altitude)
    : '距主星 ' + separation(solarRange(a, way))
  return { type, glyph, name, place, label, position, local: code || place }
}
export function vicinityLeg(id, anchor, course = null, through = false) {
  const a = stars[id]
  if(isolated(anchor))return null
  const here = endpoint(a, anchor)
  const jump = through ? stars[gateDest(a, anchor)] : null
  if (jump) {
    const range = edgeLength(a, jump).toFixed(3) + ' 光年'
    return {
      label: '主星间距',
      short: '主星距',
      here,
      name: jump.name,
      glyph: 'orbit',
      kind: 'link',
      range,
      tip: a.name + ' → ' + jump.name + '　·　主星间距 ' + range,
      options: { tab: 'planner', item: jump.id },
    }
  }
  const way = course ?? counterpart(id, anchor)?.other
  if (way == null || !wayAt(a, way) || way === anchor) return null
  const dest = endpoint(a, way),
    distance = leg(id, anchor, way).au
  const range = separation(distance)
  const label = course != null ? '航段全长' : dest.type === 'gate' ? '最近星门' : '最近空间站'
  const short = course != null ? '全程' : dest.type === 'gate' ? '最近门' : '最近站'
  const tip = [
    here.label + '　' + here.position,
    dest.label + '　' + dest.position,
    '航标距离 ' + range + (range.includes('AU') ? '　·　' + km(distance * KM_AU) : ''),
    '在轨道图中量距',
  ].join('\n')
  return {
    label,
    short,
    here,
    name: dest.name,
    kind: dest.type,
    glyph: dest.glyph,
    range,
    tip,
    dest,
    options: {
      tab: 'orbits',
      system: id,
      anchor,
      way,
      sheet: { gate: 'gates', port: 'ports', survey: 'survey', body: 'sights' }[dest.type],
      exit: gateDest(a, way) ?? null,
    },
  }
}
export function vicinity(s, panel) {
  const button = document.getElementById('near-route')
  let previous = '',
    value = null
  const sky = nearSky(s)
  const preview = passagePreview(button, s, () => value)
  function render() {
    if (!s.scene || !s.self) return
    const id = s.scene.sector.id,
      current = orbitOf(s),
      pilot = s.self
    const crossing = pilot.action === 'spool' || pilot.action === 'cross'
    const goal = crossing ? Number(pilot.target?.slice(4)) : null
    const jumping = pilot.action === 'jump'
    const fixName = crossing ? pilot.fix?.name : ''
    const signature = [id, current, goal, jumping, fixName].join('/')
    sky.update(id)
    if (signature === previous) return preview.update()
    preview.hide()
    previous = signature
    value = vicinityLeg(id, current, goal, jumping)
    button.hidden = !value
    if (!value) return
    if (fixName && value.dest) {
      const text = Array.from(fixName)
      value.fixName = value.name = fixName
      value.dest = { ...value.dest, name: fixName, place: fixName, label: fixName,
        local: text.length > 5 ? text.slice(0,4).join('') + '…' : fixName }
    }
    const { here, name, label, short, range, glyph, kind, tip, dest } = value
    button.dataset.type = kind
    button.dataset.mode = jumping && kind === 'link' ? 'jump' : crossing ? 'course' : 'nearest'
    button.dataset.system = id
    button.dataset.anchor = current
    button.dataset.way = value.options.way ?? ''
    button.setAttribute(
      'aria-label',
      here.label + ' · ' + label + ' ' + name + ' ' + range + '，点击查看星图',
    )
    if (!dest) button.title = tip
    else button.removeAttribute('title')
    const start = dest ? here.local : '主星距'
    const target = dest && dest.place !== name ? dest.local : ''
    const compact = dest ? dest.local : ''
    button.innerHTML = `<span class="nr-origin">${esc(start)}${dest ? ' →' : ''}</span>
   ${icon(glyph, 16)}<span class="nr-name">${esc(label)}</span><span class="nr-mini">${esc(short)}</span>
   ${target ? '<span class="nr-to">' + esc(target) + '</span>' : ''}
   <span class="nr-end">${esc(kind === 'gate' ? name.replace(/门$/, '') : name)}</span>
   <span class="nr-tiny">${esc(compact)}</span><b>${esc(range)}</b>${icon('right', 12)}`
  }
  button.addEventListener('click', () => {
    preview.hide()
    if (
      value &&
      s.scene &&
      previous &&
      +button.dataset.system === s.scene.sector.id &&
      +button.dataset.anchor === orbitOf(s)
    )
      panel.open('map', value.options)
  })
  return { render }
}

// A hover magnifier uses the same 3D chord projection as the instruments.
// The chart is built on demand. Do not allocate a canvas on every ship tick.
function passagePreview(button, s, record) {
  let layer = null
  const { box, hide, active } = helmCard(
    s,
    'near-passage',
    [button],
    show,
    332,
    () => !!record()?.dest,
  )
  function update() {
    if (!active()) return
    if (layer && button.dataset.mode === 'course') {
      const f = manifest(s)
      if (f && f.to === record().options.way)
        needle(
          box.querySelector('canvas').getContext('2d'),
          layer,
          Math.max(0, Math.min(1, f.at / f.au)),
        )
    }
  }
  function draw() {
    const v = record()
    if (!active()) return
    const { system, anchor, way } = v.options
    const c = courseFrame(stars[system], anchor, way)
    if (!c) return hide()
    c.destinationName = v.fixName
    layer = chartLayer(
      c,
      330,
      164,
      2,
      false,
      () => {
        if (v === record() && !box.hidden) draw()
      },
      true,
    )
    // needle clears its destination before copying the base chart.
    // Never mount the immutable layer itself as that destination.
    const output = box.querySelector('canvas')
    output.width = layer.chart.width
    output.height = layer.chart.height
    output.getContext('2d').drawImage(layer.chart, 0, 0)
    update()
  }
  function show() {
    const { here, dest, options } = record()
    const flying = button.dataset.mode === 'course' && s.self.inbound
    const plan = leg(options.system, options.anchor, options.way, s.self.class, flying, s.brief?.stats?.drive)
    const time = flying ? (flying.ticks / 5).toFixed(1) + ' 秒' : plan.tooClose ? '不足 150 km' : plan.time.toFixed(1) + ' 秒'
    const row = (p) =>
      `<div>${icon(p.glyph, 15)}<span>${esc(p.label)}</span><small>${esc(p.position)}</small></div>`
    box.innerHTML = `${row(here)}${row(dest)}<canvas></canvas>
   <footer><span>${esc(km(plan.au * KM_AU))}</span><b>${flying ? '折航用时' : '折航'} ${time}</b><span>点击量距 ${icon('right', 12)}</span></footer>`
    draw()
  }
  return { hide, update }
}
