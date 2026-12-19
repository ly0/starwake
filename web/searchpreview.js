import {
  stars,
  regions,
  groups,
  gradeTint,
  starKinds,
  starNumber,
  portList,
  gateType,
  wayAt,
  offices,
  ribbon,
  edgeLength,
} from './galaxy.js'
import { route, courseReport } from './graph.js'
import { orbitOf, leg, separation, solarRange, orbitalAltitude } from './astrometry.js'
import { installation } from './installation.js'
import { portDesign } from './dockplans.js'
import { environment, worlds } from './regions.js'
import { bodyIndex } from './orbitaddress.js'
import { fieldMark } from './minerals.js'
import { icon, escapeHTML as esc, num } from './icons.js'
import { modelImage, shipImg, portrait, device, good } from './ui.js'
import { medal } from './honors.js'
import { kinds } from './starseek.js'
import { cast } from './fitmedia.js'
import { routeTarget } from './docksearch.js'

const km = (n) => num(Math.round(n)) + ' km'
const field = ([name, value]) => `<div><span>${esc(name)}</span><b>${esc(value)}</b></div>`
const safeClass = (n) => (/^#[a-fA-F0-9]{6}$/.test(n) ? n : '#8fdbff')
export function figure(s, r, small = false) {
  if (!r.image) return icon(r.icon, small ? 19 : 64)
  const [kind, n] = r.image
  switch (kind) {
    case 'ship':
      return r.kind === 'npc' ? modelImage(n) : shipImg(n)
    case 'portrait':
      return portrait(n, r.name)
    case 'good':
      return good(n, r.name)
    case 'hardware':
      return `<img class="pict" src="${cast(n).whole}" alt="" draggable="false">`
    case 'mod':
      return device(n, r.name)
    case 'paint': {
      const h = s.catalog.paints[n]
      if (small)
        return `<i class="pan-paint" style="--base:${safeClass(h.base)};--band:${safeClass(h.band)};--jet:${safeClass(h.jet)}"></i>`
      return `<div class="pan-paints">${['base', 'band', 'light', 'jet'].map((role, i) => `<div><i style="background:${safeClass(h[role])}"></i><small>${['舰身', '饰带', '舷灯', '尾焰'][i]}</small></div>`).join('')}</div>`
    }
    case 'medal':
      return medal(n)
  }
  return ''
}

function constellation(row) {
  const a = stars[row.id],
    g = groups[a.group],
    r = regions[a.region]
  const ids = row.kind === 'region' ? r.groups.flatMap((i) => groups[i].members) : g.members
  // Oblique orthographic projection of the actual star coordinates. Keep
  // the aspect ratio on both axes, with the same scale for every member.
  const chart = new Map(
    ids.map((i) => {
      const { x, y, z } = stars[i]
      return [i, [0.94 * x - 0.342 * y, -0.28 * x - 0.77 * y + 0.574 * z]]
    }),
  )
  const xs = [...chart.values()].map((p) => p[0]),
    ys = [...chart.values()].map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = Math.min(280 / Math.max(1e-9, x1 - x0), 110 / Math.max(1e-9, y1 - y0))
  const fixed = (n) => n.toFixed(1)
  for (const p of chart.values()) {
    p[0] = fixed(170 + (p[0] - (x0 + x1) / 2) * scale)
    p[1] = fixed(76 + (p[1] - (y0 + y1) / 2) * scale)
  }
  const lines = [],
    dots = []
  for (const [i, [x, y]] of chart) {
    const st = stars[i]
    for (const n of st.links)
      if (i < n && chart.has(n)) {
        const [u, v] = chart.get(n)
        lines.push(
          `<path d="M${x} ${y}L${u} ${v}" stroke="${[n, i].includes(row.id) ? '#9deeff' : '#81bde087'}"/>`,
        )
      }
    dots.push(
      `<circle cx="${x}" cy="${y}" r="${ids.length > 30 ? 1.3 : 2.65}" fill="${gradeTint(st.security)}"/>`,
    )
  }
  const [x, y] = chart.get(row.id)
  return `<svg viewBox="0 0 340 152" role="img" aria-label="${esc(row.kind === 'region' ? r.name : g.name)}星门网络，${ids.length} 个星系"><g stroke-width="${ids.length > 30 ? 0.7 : 1}">${lines.join('')}</g>${dots.join('')}
 <g transform="translate(${x} ${y})"><circle r="14" fill="#91dbff15" stroke="#94e5ff88"/><circle r="8" fill="none" stroke="#c8faff"/><circle r="3" fill="white"/>
 <path d="M-20 0h8 M12 0h8 M0 -20v8 M0 12v8" stroke="#95deff"/></g></svg>`
}
function context(s, row) {
  const { id, kind, way } = row
  if (!['sky', 'site'].includes(row.section))
    return { image: figure(s, row), fields: row.fields || [], text: row.text, tag: row.meta || row.sub }
  const a = stars[id],
    g = groups[a.group],
    r = regions[a.region]
  let fields = [],
    image = '',
    text = '',
    tag = ''
  if (kind === 'group' || kind === 'region') {
    const area = kind === 'region'
    const members = area ? r.groups.flatMap((i) => groups[i].members) : g.members
    fields = [
      ['星系', members.length],
      [
        '内部星门对',
        members.reduce(
          (n, i) => n + stars[i].links.filter((other) => other < i && members.includes(other)).length,
          0,
        ),
      ],
      ['空间站', members.reduce((n, i) => n + portList(i).length, 0)],
      [area ? '首府' : '定位星系', a.name],
    ]
    image = constellation(row)
    text = area ? r.history : members.map((i) => stars[i].name).join(' · ')
    tag = area ? r.industry : r.name
  } else if (kind === 'star') {
    fields = [
      ['主星', starKinds[a.star]],
      ['安等', a.security.toFixed(1)],
      ['星门', a.links.length + ' 座'],
      ['空间站', portList(id).length + ' 座'],
      ['行星', a.planets + ' 颗'],
      ['卫星', a.bodies.length - a.planets + ' 颗'],
    ]
    image = constellation(row)
    tag = r.name + ' / ' + g.name
  } else {
    const w = wayAt(a, way),
      height = orbitalAltitude(a, way),
      ports = portList(id),
      body = kind === 'planet' || kind === 'moon'
    if (body) {
      const world = worlds[w[4]]
      image = `<div class="pan-planet" style="--face:url(media/${world.map}.webp);--phase:${(id * 351 + way * 249) % 100}%"></div>`
      fields.push(
        [
          '类型',
          row.sub.includes('巡天')
            ? world.name
            : kind === 'moon'
              ? world.name.replace('行星', '卫星')
              : world.name,
        ],
        ['半径', km(a.bodies[bodyIndex(a, way)][3])],
      )
      text =
        fieldMark(a, way)?.name || (w[5] ? '设有' + offices[w[5]].name + '，可分别查看天体和空间站。' : '')
    } else {
      const device = installation(a, way, s.catalog)
      const file =
        kind === 'gate'
          ? 'gate' + gateType(a, stars[row.exit])
          : kind === 'port'
            ? 'port' + portDesign(a, way, device.variant)
            : 'site' + device.variant
      image = `<img class="pan-port" src="media/plan/${file}.webp" alt=""/>`
      if (kind === 'port') {
        fields.push(
          ['设施', offices[w[5]].name],
          ['最近星门', separation(Math.min(...a.gates.map((i) => leg(id, way, i).au)))],
        )
        text = offices[w[5]].benefit
      }
      if (kind === 'gate') {
        const b = stars[row.exit]
        fields.push(
          ['最近空间站', separation(Math.min(...ports.map((i) => leg(id, way, i).au)))],
          ['对端安等', b.security.toFixed(1)],
        )
        text = '对端为' + b.name + '。下方航线终点是' + a.name + '一侧的门架。'
      }
      if (kind === 'landmark') text = fieldMark(a, way)?.name || row.sub
    }
    fields.push(
      ['距主星', separation(solarRange(a, way))],
      height ? ['轨道高度', km(height.altitude)] : ['位置', '深空'],
    )
    tag = ribbon(id)
  }
  const info = kind === 'region' ? '星域范围' : kind === 'group' ? '星座范围' : '# ' + starNumber(id)
  return { fields, image, text, tag, info, background: environment(id).sky }
}
function itinerary(s, row) {
  if (
    row.id == null ||
    row.kind === 'group' ||
    row.kind === 'region' ||
    (row.section === 'private' && row.kind !== 'stock')
  )
    return ''
  const from = s.scene.sector.id,
    way = orbitOf(s),
    prefs = s.route?.rules(),
    avoid = prefs?.avoid(),
    safe = !!prefs?.safe
  const path = route(from, row.id, safe, avoid)
  if (!path)
    return `<div class="pan-journey pan-alert">${icon('info', 14)}按当前避让和安等设置没有可行航线</div>`
  const r = courseReport(from, way, path, s.self.class || 0, routeTarget(row))
  if (!r) return ''
  const ids = [from, ...path]
  const dots = ids
    .map(
      (id) =>
        `<i title="${esc(stars[id].name)} · ${stars[id].security.toFixed(1)}" style="--star:${gradeTint(stars[id].security)}"></i>`,
    )
    .join('')
  const nearby = path.length === 0
  const security = Math.min(...ids.map((i) => stars[i].security))
  const note = nearby
    ? r.warps
      ? '航区间距 ' + separation(r.au)
      : row.way == null
        ? '当前星系'
        : '当前航区'
    : path.length + ' 跳 · 途经最低安等 ' + security.toFixed(1)
  const end = nearby
    ? r.warps
      ? '折航 ' + r.delay.toFixed(1) + ' s'
      : ''
    : row.id !== from
      ? '直距 ' + edgeLength(stars[from], stars[row.id]).toFixed(2) + ' 光年'
      : ''
  return `<div class="pan-journey"><div><b>${esc(note)}</b><span>${esc(end)}</span></div>
 ${!nearby ? `<div class="pan-chain" title="按现有安等及避让偏好计算，未含途经点">${dots}</div>` : ''}</div>`
}
export function preview(s, row) {
  const { fields, image, text, tag, info, background } = context(s, row)
  return `<div class="pan-art" style="--field:url(media/${background || environment(s.scene.sector.id).sky}.webp)">
   <div class="pan-artwork">${image}</div><span>${esc(kinds[row.kind])}</span><em>${esc(info || row.shortcut || '')}</em></div>
  <div class="pan-copy"><small>${esc(tag || row.sub || '')}</small><h3>${esc(row.name)}</h3>
   ${fields.length ? `<div class="pan-fields">${fields.map(field).join('')}</div>` : ''}
   ${text ? `<p>${esc(text)}</p>` : ''}
   ${itinerary(s, row)}
  </div>`
}
