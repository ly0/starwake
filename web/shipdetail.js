import { chartModel } from './shipkeys.js'
// Read-only controls inside the star map. Selecting a service is
// separate from setting a destination or booking a shipment.
import { chartRim } from './installation.js'
import { good } from './ui.js'
import { icon, escapeHTML as esc } from './icons.js'
import { atlasName } from './atlasfocus.js'
import { formatLength } from './lightyear.js'
import { wayAt, stars, gateDest, edgeLength, bodyCode } from './galaxy.js'
import { orbitalAltitude, solarRange, separation } from './astrometry.js'
import { courseSpeed } from './course.js'
import { vesselInfo } from './vessels.js'
import { environment } from './regions.js'
import { atDistance } from './chartships.js'
const buttons = [
  ['auto', '跟随', '离港时拉远，进场时跟随船位收近'],
  ['disc', '星系', '查看星系内的船位'],
  ['leg', '航段', '把出发与抵达两端收入视野'],
  ['orbit', '近轨', '查看所绕行星与近轨设施'],
  ['site', '航区', '显示船位与设施的间距'],
  ['ship', '舰影', '查看船体长度与周围的距离'],
]
const tap = (id, img, text) =>
  `<button class="solar-tap" data-ship-action="${id}" type="button" title="${text}" aria-label="${text}">${icon(img, 16)}</button>`
export const nav =
  () => `<div class="atlas-steps">${buttons.map(([id, word, hint]) => `<button type="button" data-watch-mode="${id}" title="${hint}" aria-pressed="false">${word}</button>`).join('')}</div>
  <div class="ship-readout" aria-label="所选舰船"><strong></strong><span></span></div>
  <div class="atlas-dock">
  <div class="atlas-object">
    ${tap('prev', 'left', '上一艘 · ←')}
    <button type="button" class="solar-name" data-ship-action="list" aria-expanded="false" title="选择本舰、队友或班轮">${icon('ship', 17)}<span><strong></strong><small></small></span>${icon('down', 13)}</button>
    ${tap('next', 'right', '下一艘 · →')}
  </div>
  <div class="atlas-buttons">
  <button type="button" data-ship-action="self">本舰</button>
  <button type="button" data-ship-action="center">居中</button>
  <button type="button" data-ship-action="back" class="solar-plan">退出船位</button>
  </div>
  <i class="ship-meter"></i></div>
  <div class="atlas-choices" hidden><header>${icon('ship', 14)}<span class="ship-heading">船位列表</span>${tap('close', 'close', '收起船位列表')}</header><section></section></div>`
const legName = (r) => {
  const a = stars[r.id]
  return atlasName(a, r.from) + ' → ' + atlasName(a, r.to)
}
// Projection and camera transforms stay centre-based. Match the HUD's
// usable distance for gate labels, including the three different rims.
function siteReading(r) {
  const rim = chartRim(stars[r.id], r.way)
  return rim > 0 ? '距门缘 ' + formatLength(Math.max(0, r.near - rim)) : formatLength(r.near)
}
export const tooltipText = (r) =>
  `<b>${esc(r.name)}　${r.status}</b><small>${stars[r.id].name}　·　${r.origin}</small><small>${r.flow ? legName(r) : atlasName(stars[r.id], r.way) + '　' + (r.source === 'beacon' ? '航区航标' : siteReading(r))}</small>`
export function statusText(r) {
  if (r.crew) {
    if (r.waiting) return '等待编组回报'
    if (r.flow) return '余约 ' + formatLength(atDistance(r, r.to))
    if (r.range) return r.range.label + ' ' + r.range.value
  }
  if (r.ticket && r.docked) return r.stage === 'waiting' ? '寄件港待发' : '收件港可提货'
  if (r.docked) return '已停靠'
  if (r.flow || r.aligning) return '距落点 ' + formatLength(atDistance(r, r.to, r.path?.b))
  if (chartRim(stars[r.id], r.way)) return siteReading(r)
  return (
    (gateDest(stars[r.id], r.way) != null
      ? '距门心 '
      : wayAt(stars[r.id], r.way)[5]
        ? '距停靠点 '
        : '距航标 ') + formatLength(r.near)
  )
}
const seconds = (t) =>
  t < 60 ? t.toFixed(1) + ' s' : Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const speed = (r) => (r.flow ? courseSpeed(r.speedAU) : r.own && !r.docked ? r.speed + ' m/s' : null)
const call = (r) => (r.own ? '本舰' : r.crew ? r.name : r.key)
function crewInformation(r) {
  if (r.duo) return '空心菱形是队友所在航区。转动时，图上连线会缩短，两地直距保持不变。'
  if (r.waiting) return '等待编组回报。收到位置确认后才会更新所在航区。'
  if (r.flow) return '虚线圈标出按两座航标估算的进度。个别舰船的进场方向和落点可能不同。'
  if (!r.actual) return '空心菱形表示队友所在航区。参考间距量到最近的设施。只有同一航区能看到舰船坐标。'
  if (r.docked) return '队友已停靠。图上显示所在空间站的停靠点。'
  return '同区可见。两舰间距按本地回报计算。两行参考距离分别量到航标和设施。'
}
function detailHeader(r, catalog) {
  if (r.crew) {
    const hull = Number.isInteger(r.hull) ? vesselInfo(chartModel(r), catalog) : null
    const picture = hull ? `<img alt="" src="media/hulls/${chartModel(r)}.webp">` : icon('fleet', 54)
    return `<header class="watch-crew" style="--sky:url(media/${environment(r.id).sky}.webp)">
      ${picture}
      <small>舰队成员　/　${hull ? hull.name + ' · ' + hull.length + ' m' : '航区回报'}</small>
      <strong>${esc(r.name)}</strong>
      <div data-out="state"></div></header>`
  }
  if (r.ticket) {
    const packet = r.ticket,
      item = catalog.goods[packet.item].name
    return `<header class="cargo-view" style="--sky:url(media/${environment(r.id).sky}.webp)">
       ${good(packet.item, item)}
       <small>运单 ${packet.id}　/　${r.key}</small>
       <strong>${item} × ${packet.units}</strong>
       <div data-out="state"></div></header>`
  }
  const hull = vesselInfo(chartModel(r), catalog)
  return `<header style="--sky:url(media/${environment(r.id).sky}.webp)">
    <img alt="" src="media/hulls/${chartModel(r)}.webp">
    <small>${r.own ? '本舰' : r.remote ? '跨星系班轮' : '站间接驳'}　/　${hull?.length ?? '—'} m</small>
    <strong>${r.own ? hull?.name || '本舰' : r.name}</strong>
    <div data-out="state"></div>
    </header>`
}
function height(r) {
  if (r.flow || r.waiting) return ''
  const a = stars[r.id],
    way = r.way
  const h = orbitalAltitude(a, way)
  if (!h)
    return `<div class="watch-height"><span>深空航标　距主星</span><b>${separation(solarRange(a, way))}</b></div>`
  const w = wayAt(a, way)
  const code = bodyCode(w)
  const tag = gateDest(a, way) != null ? '门心' : w[5] ? '停靠点' : '航标'
  const km = (n) => Math.round(n).toLocaleString('en-US') + ' km'
  const hint = tag + '距 ' + code + ' 中心 ' + km(h.center) + '，半径 ' + km(h.radius) + '。查看近轨。'
  return `<button type="button" class="watch-height" data-ship-action="orbit" title="${hint}"><span>${tag}距 ${code} 表面</span><b>${km(h.altitude)}</b>${icon('right', 12)}</button>`
}
function details(r, catalog) {
  const a = stars[r.id]
  const gate = r.duo
    ? gateDest(a, r.to) != null
      ? r.to
      : null
    : gateDest(a, r.from) != null
      ? r.from
      : gateDest(a, r.to) != null
        ? r.to
        : null
  const peer = gate != null ? stars[gateDest(a, gate)] : null
  const legNode = (i) =>
    `<div class="run-point">${icon(gateDest(a, i) != null ? 'gate' : wayAt(a, i)[5] ? 'station' : 'location', 15)}<span>${atlasName(a, i)}</span><b data-out="w${i}"></b></div>`
  return `${detailHeader(r, catalog)}
    <div class="ship-run">
    ${r.crew ? '<div class="watch-distance"><span data-out="basis"></span><b data-out="measure"></b></div>' : ''}
    ${r.away && !r.waiting ? `<button type="button" class="span-open" data-ship-action="network">${icon('ruler', 14)} 比较直距与星门航程 ${icon('right', 13)}</button>` : ''}
    <div class="run-head"><strong>${a.name}</strong><span>${r.duo ? '两地航标' : (r.reference ? '参考间距' : '航段') + '　' + formatLength(r.km)}</span></div>
    ${legNode(r.from)}<div class="run-thread"><b data-out="progress"></b></div>${legNode(r.to)}
    <div class="run-stat" ${r.duo ? 'hidden' : ''}><span data-out="rate"></span><b data-out="eta"></b></div>
    ${r.crew && (r.duo || r.flow) ? `<button type="button" class="watch-side" data-ship-action="compare" title="切到侧视，让两地航标在图上显示完整直距"><span><span data-out="projectLabel">图上间距</span> <b data-out="projection"></b></span><span>侧视两地 ${icon('right', 13)}</span></button>` : ''}
    ${height(r)}
    ${r.supply ? `<div class="watch-supply">${gate != null ? '离该门最近的港口' : '离该航标最近的星门'}<div><span>${atlasName(a, r.supply.way)}</span><b>${r.supply.distance}</b></div></div>` : ''}
    ${peer ? `<div class="ship-passage">${icon('gate', 14)}<span>${a.name} ⇄ ${peer.name}</span><b>主星 ${edgeLength(a, peer).toFixed(4)} 光年</b></div>` : ''}
    <small data-out="source"></small></div>
    ${r.line ? `<button type="button" data-ship-action="orders" title="进入本地班轮托运，保留这个班次">${icon('cargo', 15)} ${r.ticket ? '查看我的寄件' : '查看班次和托运'} ${icon('right', 14)}</button>` : ''}`
}
function makeRows(list, compact) {
  return list
    .map(
      (
        r,
      ) => `<button type="button" data-ship-code="${esc(r.key)}" aria-pressed="false">${icon(r.own ? 'ship' : r.crew ? 'fleet' : r.remote ? 'gate' : 'station', 15)}
  <span>${esc(call(r))}<small></small></span>
  <b></b>${compact ? '' : icon('right', 12)}</button>`,
    )
    .join('')
}
const set = (n, value) => {
  if (n.textContent !== value) n.textContent = value
}
export function shipControls(bar, pane, catalog) {
  const $ = (k) => bar.querySelector(k)
  const menu = $('.atlas-choices')
  const selected = $('.solar-name')
  const modes = Array.from(bar.querySelectorAll('[data-watch-mode]'))
  const dial = $('.ship-readout')
  const gauge = $('.ship-meter')
  const list = pane.querySelector('.ship-roster')
  const main = pane.querySelector('.ship-main')
  let last = '',
    key = '',
    refs = {},
    sheets = []
  function setRoster(ships) {
    const id = ships.map((r) => (r.crew ? r.key + ':' + r.name : r.key)).join('/')
    if (id === last) return
    last = id
    list.innerHTML = makeRows(ships, false)
    menu.querySelector('section').innerHTML = makeRows(ships, true)
    sheets = [list, menu].map((sheet) =>
      [...sheet.querySelectorAll('[data-ship-code]')].map((button) => ({
        button,
        field: button.querySelector('small'),
        state: button.querySelector('b'),
      })),
    )
    const crew = ships.filter((q) => q.crew).length
    set(pane.querySelector('.ship-heading'), crew ? '船位列表' : '本舰与公开班轮')
    set(
      pane.querySelector('.ship-total'),
      (crew ? crew + ' 名队友 · ' : '') + (ships.length - 1 - crew) + ' 班',
    )
  }
  function paint(row, ships, mode) {
    setRoster(ships)
    const k = [
      row.id,
      row.key,
      row.from,
      row.to,
      row.hull,
      row.reference,
      row.ticket?.id,
      row.source,
      row.duo,
      row.away,
      row.flow,
      row.waiting,
      row.flow ? null : row.way,
      row.name,
    ].join(':')
    if (k !== key) {
      main.innerHTML = details(row, catalog)
      refs = Object.fromEntries([...main.querySelectorAll('[data-out]')].map((n) => [n.dataset.out, n]))
      key = k
    }
    // Readings are updated with the exact frame in shipmap.paint. A new
    // network sample must never advance the range before the ship moves.
    for (const n of modes) {
      n.disabled =
        !!row.crew &&
        !row.actual &&
        (n.dataset.watchMode === 'ship' || (row.flow && ['site', 'orbit'].includes(n.dataset.watchMode)))
      if (n.dataset.watchMode === 'orbit' && !wayAt(stars[row.id], row.way)?.[2]) {
        n.disabled = true
        n.title = '深空航标没有所绕天体'
      } else if (n.dataset.watchMode === 'orbit') n.title = '查看所绕天体与近轨设施'
      if (n.dataset.watchMode === 'leg') {
        set(n, row.duo ? '两地' : '航段')
        n.title = row.duo ? '查看从本舰航区到队友航区的直距' : '把出发与抵达两端收入视野'
      }
      if (n.dataset.watchMode === 'site') {
        const landing = row.path && (row.flow || row.aligning)
        set(n, landing ? '落点' : '航区')
        n.title = landing ? '查看折航退出位置与接收航标' : '显示船位与设施的间距'
      }
      const active = n.dataset.watchMode === mode
      n.classList.toggle('solar-on', active)
      n.setAttribute('aria-pressed', String(active))
    }
    for (const [index, sheet] of sheets.entries()) {
      if (index && menu.hidden) continue
      for (const [i, n] of sheet.entries()) {
        const r = ships[i],
          star = stars[r.id]
        const where = r.flow ? atlasName(star, r.to) : atlasName(star, r.way)
        set(n.field, star.name + ' · ' + where)
        set(n.state, r.status)
        n.button.setAttribute('aria-pressed', String(row.key === r.key))
        n.button.title = r.name + '　' + legName(r) + '　' + r.origin
      }
    }
  }
  function reading(row, preview = false, projection = null, pairShown = true) {
    const state = row.status + '　·　' + row.origin
    const at = stars[row.id]
    const near = row.flow ? legName(row) : atlasName(at, row.way)
    const note = statusText(row)
    const eta =
      row.eta == null
        ? ''
        : (row.crew ? '约 ' : row.own ? '抵达 ' : row.stage === 'waiting' ? '离港 ' : '进港 ') +
          seconds(row.eta)
    set(selected.querySelector('strong'), row.name + '　' + row.status)
    set(selected.querySelector('small'), near)
    set(dial.querySelector('strong'), note)
    set(
      dial.querySelector('span'),
      (preview ? '落点预览 · ' : '') +
        (row.crew
          ? row.flow
            ? (eta ? eta + ' · ' : '') + '公开航段推算'
            : row.origin
          : eta || speed(row) || row.origin),
    )
    set(refs.state, state)
    if (projection && refs.projection) {
      set(refs.projectLabel, pairShown ? '图上间距' : '两地直距')
      set(refs.projection, formatLength(pairShown ? projection.flat : row.km))
      const hint =
        '视线方向相隔 ' +
        formatLength(projection.depth) +
        '，三维直距 ' +
        formatLength(row.km) +
        '。点击侧视两地。'
      if (refs.projection.parentElement.parentElement.title !== hint)
        refs.projection.parentElement.parentElement.title = hint
    }
    if (row.crew) {
      set(refs.basis, row.range?.label || '舰队成员')
      set(refs.measure, row.range?.value || row.status)
    }
    const endpoint = (i) =>
      i === row.way && !row.flow && !row.aligning && chartRim(at, i)
        ? siteReading(row)
        : formatLength(atDistance(row, i))
    set(refs['w' + row.from], row.duo ? '本舰' : row.source === 'beacon' ? '所在航区' : endpoint(row.from))
    set(refs['w' + row.to], row.duo ? '队友' : endpoint(row.to))
    set(refs.rate, row.waiting ? '等待编组回报' : (speed(row) ?? row.status))
    const gateHere = row.source !== 'beacon' && !row.flow && !row.aligning && gateDest(at, row.way) != null
    const gap = gateHere ? Math.max(0, row.near - chartRim(at, row.way) - (row.entity?.rimM || 0) / 1000) : 0
    const margin = gateHere
      ? row.actual && Math.abs(gap - 2.5) <= 0.015
        ? '接近过门边界'
        : gap > 2.5
          ? '距过门范围 ' + formatLength(gap - 2.5)
          : '过门范围内'
      : ''
    set(refs.eta, row.own && gateHere ? margin : eta)
    if (!row.own && gateHere) set(refs.rate, margin)
    set(
      refs.source,
      row.crew
        ? crewInformation(row)
        : row.ticket && row.docked
          ? row.stage === 'waiting'
            ? '货物留在寄件站，到离港时刻才会随船移动。'
            : '货物已入库。停靠收件站，在班轮柜台取件。'
          : row.flow
            ? row.path
              ? '折航落点距' +
                (gateDest(at, row.to) != null ? '门心 ' : '航标 ') +
                formatLength(Math.hypot(...row.path.b)) +
                (chartRim(at, row.to)
                  ? '，距门缘 ' + formatLength(Math.max(0, Math.hypot(...row.path.b) - chartRim(at, row.to)))
                  : '') +
                '。两端读数为航标直距。'
              : '两端读数从船位量到航标。折航中按进度推算。'
            : row.docked
              ? '本舰停靠在站内。距离按停靠点计算。'
              : row.reference
                ? '第二行取最近的' + (gateHere ? '空间站' : '星门') + '作距离参考。'
                : row.actual
                  ? '两端读数从船位量到航标。近场坐标分辨率为 10 米。'
                  : '按服务器公布的班次推算。远方船位仅供查看。',
    )
    const progress = row.progress ?? (row.way === row.from ? 0 : 1)
    refs.progress.style.transform = `scaleX(${progress})`
    gauge.style.transform = `scaleX(${progress})`
    gauge.hidden = !row.flow
    dial.dataset.own = String(row.own)
    dial.dataset.crew = String(!!row.crew)
  }
  return {
    paint,
    reading,
    menu,
    hide() {
      menu.hidden = true
      selected.setAttribute('aria-expanded', 'false')
    },
    show() {
      menu.hidden = false
      selected.setAttribute('aria-expanded', 'true')
    },
    reset() {
      key = ''
      last = ''
    },
  }
}
