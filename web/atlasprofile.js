// The preview can follow the reciprocal gate without selecting a
// destination, changing the pilot's route, or taking a flight action.
import {
  inDeep,
  wayAt,
  stars,
  gateDest,
  gateType,
  gateWay,
  edgeLength,
  portList,
  gateSite,
  passages,
  bodyCode,
} from './galaxy.js'
import { leg, separation, solarRange, orbitalAltitude } from './astrometry.js'
import { atlasName } from './atlasfocus.js'
import { installation } from './installation.js'
import { portDesign } from './dockplans.js'
import { icon } from './icons.js'
import { environment } from './regions.js'

const range = (a, i, j) => separation(leg(a.id, i, j).au)
export function nearestSite(a, i, candidates) {
  let site = null,
    min = Infinity
  for (const j of candidates) {
    const au = leg(a.id, i, j).au
    if (i !== j && au < min) {
      site = j
      min = au
    }
  }
  return site
}
export function receivingEnd(a, way) {
  const id = gateDest(a, way)
  if (id == null) return null
  const peer = stars[id],
    back = gateWay(id, a.id)
  const port = nearestSite(peer, back, portList(id))
  return { id, back, port }
}
const tile = (op, text, iconName = 'right') =>
  `<button type="button" data-atlas-action="${op}">${text}${icon(iconName, 13)}</button>`
const mark = (n) => Math.round(n).toLocaleString('en-US') + ' km'
export function atlasProfile(a, way, base, { catalog, pinned, returning, preview }) {
  const peer = receivingEnd(a, way),
    port = !!wayAt(a, way)[5]
  const device = installation(a, way, catalog)
  const target = peer && stars[peer.id]
  const tier = peer ? gateType(a, target) : null
  const location = inDeep(way) ? '航路中段' : peer ? gateSite(a, way) : bodyCode(wayAt(a, way))
  const role = inDeep(way)
    ? '个人位置'
    : peer
      ? passages[tier] + '星门'
      : port
        ? '空间站'
        : way < 5
          ? '作业点'
          : '巡天台'
  const file = peer
    ? 'gate' + tier
    : port
      ? 'port' + portDesign(a, way, device.variant)
      : 'site' + device.variant
  const d = orbitalAltitude(a, way)
  const closest = nearestSite(a, way, peer ? portList(a.id) : a.gates)
  const title = atlasName(a, way)
  const info = `<div class="atlas-plate" style="--astro:url('media/${environment(a.id).sky}.webp')">
  ${inDeep(way) ? '' : `<img src="media/plan/${file}.webp" alt="">`}
  <small>${a.name}　/　${location}　${role}</small>
  <b>${title}</b>
  <span>${d ? '距地表 ' + mark(d.altitude) : '深空航标'}　·　距主星 ${separation(solarRange(a, way))}</span></div>`
  const nearby = tile(
    'near',
    `<span>${a.name}　${atlasName(a, closest)}</span><b>${range(a, way, closest)}</b>`,
  )
  const beyond = peer
    ? tile(
        'peer',
        `<span>查看对侧　${target.name} ${gateSite(target, peer.back)}</span><b>${edgeLength(a, target).toFixed(3)} 光年</b>`,
      ) +
      `<small>从接收门到最近空间站</small><div class="atlas-landing">${target.name}　${atlasName(target, peer.port)}<b>${range(target, peer.back, peer.port)}</b></div>`
    : ''
  const reset = returning
    ? tile(
        'return',
        '回到 ' + stars[returning.id].name + ' · ' + atlasName(stars[returning.id], returning.way),
        'left',
      )
    : ''
  const fixed = pinned == null ? '从这里量起' : pinned === way ? '取消固定' : '更换起点'
  return `<section data-atlas-site="${a.id}/${way}">
  ${preview ? `<div class="atlas-preview"><strong>预览　${a.name}</strong><span>航线未变</span></div>` : ''}
  ${info}
  <div class="atlas-reference">${tile('pin', fixed, 'ruler')}
   ${pinned != null ? tile('reset', '已固定　' + atlasName(a, base), 'close') : `<span>从 ${atlasName(a, base)} 量起</span>`}</div>
  <div class="atlas-nearby"><small>距最近${peer ? '空间站' : '星门'}</small>${nearby}${beyond}${reset}</div></section>`
}
