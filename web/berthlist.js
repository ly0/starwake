import { sizeRestriction, harborName } from './berthspec.js'
// The parked ship belongs to its own station even when another ship is
// in flight. A package waiting for collection has no assembled hull yet.
import { herePort, portName, portRating, atShelter, gradeTint, warpSpeed } from './galaxy.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { shipArt } from './shipkeys.js'
import { own } from './ui.js'
import { pick, row, section } from './controls.js'
import { waitingHulls, pickupLabel } from './pickup.js'

const original = ['轻型', '轻型', '工业', '勘探', '驱逐', '工业', '巡洋', '战列']
const yards = ['创始系列', '烛塔王朝', '游弋诸部', '翡港联邦', '衡枢协约']
const groups = ['轻型', '驱逐', '巡洋', '战巡', '战列', '勘探', '支援', '工业', '旗舰', '超级旗舰']
export const hullTypes = [
  ['all', '全部舰型'],
  ...groups.map((x) => [x, x + '系列']),
  ['titans', '泰坦'],
  ['capital', '所有旗舰'],
  ['carrier', '航母家族'],
  ['original', '创始系列'],
]
const locs = [
  ['all', '全部'],
  ['own', '已拥有'],
  ['local', '本站'],
  ['away', '异地'],
  ['pickup', '待提'],
  ['new', '未拥有'],
]
const moor = (s, i) => {
  const c = s.brief.career
  const where = (c.berths?.[i] || 0) - 1
  return where < 0 || i === c.active ? herePort(s) : where
}
const normalized = (v) => v.trim().toLowerCase().normalize('NFKC')
export function matchingHulls(s, v, arrivals) {
  const c = s.brief.career,
    filter = v.hullType || 'all',
    station = herePort(s)
  const query = normalized(v.hullText || '')
    .split(/\s+/)
    .filter(Boolean)
  const rows = []
  s.catalog.hulls.forEach((h, i) => {
    const group = h.group || original[i],
      yard = yards[h.yard || 0],
      here = moor(s, i)
    const is = own(c, i),
      current = c.active === i,
      remote = is && !current && here !== station
    const order = pickupLabel(arrivals?.[i])
    const tags = {
      all: true,
      own: is,
      local: is && !remote && (!current || s.self.docked),
      away: remote,
      pickup: !!order,
      new: !is,
    }
    if (!tags[v.hullLocation || 'all']) return
    if (
      filter !== 'all' &&
      filter !== group &&
      !(filter === 'own' && is) &&
      !(
        (filter === 'titans' && h.family === '泰坦') ||
        (filter === 'capital' && h.capital) ||
        (filter === 'carrier' && /航母|航空母舰/.test(h.family)) ||
        (filter === 'original' && i < 8)
      )
    )
      return
    const status = current ? '当前' : order || (is ? (remote ? '异地' : '本站') : i === 7 ? '制造' : h.code)
    if (query.length) {
      const terms = normalized(
        [
          h.name,
          h.code,
          h.family,
          h.role,
          h.grade,
          group,
          yard,
          status,
          is && '持有 已拥有',
          is && portName(here, s),
          h.capital && '旗舰',
          h.tubes && '舰载机',
          h.family === '航空母舰' && '航母',
        ]
          .filter(Boolean)
          .join(' '),
      )
      if (!query.every((k) => terms.includes(k))) return
    }
    rows.push({ h, i, current, is, remote, status, here })
  })
  return rows
}

export function narrowShipList(el, { s, v, update }, event) {
  const k = el.dataset.hullFilter
  if (!k || !['fleet', 'paint'].includes(v.tab) || !['hullLocation', 'hullType', 'hullText'].includes(k))
    return
  if ((k === 'hullText' ? event !== 'input' : event !== 'change') || el.value === v[k]) return
  const changes = { [k]: el.value },
    rows = matchingHulls(s, { ...v, ...changes }, v.tab === 'fleet' ? waitingHulls(s) : undefined)
  if (rows.length && !rows.some((r) => r.i === v.item)) changes.item = rows[0].i
  update(changes)
}
export function hullShelf(s, v, arrivals) {
  const rows = matchingHulls(s, v, arrivals),
    c = s.brief.career
  const acquired = s.catalog.hulls.reduce((n, _, i) => n + Number(own(c, i)), 0)
  const select = (key, label, opts) =>
    `<select data-ct data-hull-filter="${key}" aria-label="${label}">${opts.map(([n, text]) => `<option value="${n}" ${n === (v[key] || 'all') ? 'selected' : ''}>${text}</option>`).join('')}</select>`
  const list = rows
    .map(({ h, i, is, remote, status, current }) => {
      const key = JSON.stringify({ item: i }),
        pos = !is ? '' : current ? '当前驾驶' : portName(moor(s, i), s)
      return `<button type="button" data-key="berth-${i}" class="btn shelf-item${v.item === i ? ' chosen' : ''}" data-do="pick" data-changes="${esc(key)}" data-berth="${i}" aria-pressed="${i === v.item}" title="${esc([h.name, h.family, num(h.length) + ' m', pos].filter(Boolean).join(' · '))}">${row(
        `<img alt="" loading="lazy" decoding="async" src="${shipArt(i)}" class="vessel">`,
        esc(h.name),
        esc(h.family),
        `<em class="${remote ? 'berth-away' : is ? 'gain' : ''}">${status}</em>`,
      )}</button>`
    })
    .join('')
  const cancel = pick('清除筛选', { hullText: '', hullType: 'all', hullLocation: 'all' }, 'text small')
  return (
    section('星港船厂', `<small>持有 ${acquired} / ${s.catalog.hulls.length} 型</small>`) +
    `<div class="ship-filters"><label>${icon('search', 14)}<input type="search" data-ct maxlength="64" placeholder="舰名、编号、船厂或空间站" data-hull-filter="hullText" value="${esc(v.hullText || '')}" aria-label="搜索舰船"><span>${rows.length}</span></label>
  <div>${select('hullType', '舰船类别', hullTypes)}${select('hullLocation', '机库位置', locs)}</div></div>
  <div class="shelf-track berth-track" data-key="${esc(JSON.stringify([v.hullText, v.hullLocation, v.hullType]))}">${list || `<div class="berth-empty">没有符合条件的舰船${cancel}</div>`}</div>`
  )
}
export function berthIssue(s, h) {
  const site = s.brief?.citadels?.find((x) => x.id === s.self.citadel)
  if (s.self.citadel && !site?.supply)
    return harborName(site) + '交易服务离线'
  if (!h.capital) return ''
  const port = herePort(s)
  if (atShelter(port)) return '该站没有旗舰泊位'
  if (portRating(port) >= 0.5) return '请前往低安或零安星系采购旗舰'
  return sizeRestriction(site, h)
}
export function slipFacts(s, i, drawing) {
  const h = s.catalog.hulls[i],
    c = s.brief.career,
    frame = s.catalog.frames?.[i]
  if (!frame) return ''
  const stationed = own(c, i) && i !== c.active,
    where = moor(s, i)
  const distance = stationed && where !== herePort(s)
  const rating = portRating(where)
  const slots = frame.slots.reduce((n, k) => n + k, 0)
  const count = drawing?.slots.slice(0, 27).filter((x) => x && x < 128).length || 0
  const progress = drawing
    ? `<span class="berth-power">在线 ${count} / ${slots}${drawing.slots[27] ? ' · 无人机' : ''}</span>`
    : ''
  const point = distance
    ? `<div class="berth-destination">${icon('station', 15)} <span>停泊于 ${esc(portName(where, s))}</span><em style="color:${gradeTint(rating)}">${rating.toFixed(1)}</em></div>`
    : ''
  const berth = h.capital
    ? `<div class="berth-class">${icon('dock', 14)}<span>${h.capital === 2 ? '超级旗舰 · 仅限获准的 XL 城塞' : h.line==='CI' ? '工业旗舰 · 低安或零安常规站、L / XL 城塞、XL 工程坞、L 精炼厂' : '旗舰 · 低安或零安常规站、L / XL 城塞、XL 工程坞'}</span></div>`
    : ''
  return `${point}${berth}<div class="berth-features"><span>${yards[h.yard || 0]} · ${h.grade || h.code}</span>${progress}</div>
 <div class="berth-ordnance">${[['炮台', frame.turrets], ['发射器', frame.launchers], ['无人机舱', num(frame.bay) + ' m³'], ...(h.tubes ? [['弹射管', h.tubes]] : []), ['跃迁', (warpSpeed[i] || h.warp || '—') + ' AU/s']].map(([title, n]) => `<span>${title} <b>${n}</b></span>`).join('')}</div>`
}
