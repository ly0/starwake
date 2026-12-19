import {
  comparison,
  comparePanel,
  sharedForeground,
  limbLabel,
  limbView,
  traceLimb,
} from './limbscope.js'
import {
  neighbourField,
  alternative,
  primaryView,
  stellarPair,
  parallaxView,
  lightYears,
  primaryFloor,
} from './neighbours.js'
import { remoteField, remotePose } from './remotelens.js'
import { distantControls, remoteInfo, remoteActions, remoteStatus } from './remotehud.js'
import { companion } from './zoomgrams.js'
import { reticle } from './reticle.js'
import { openHorizon, starInfo, starLink, solarStatus, tracePair, baselineCaption } from './starreader.js'
import { recordedField, landingNote } from './landings.js'
import { platePair, fieldPlates } from './pairplates.js'
import { icon } from './icons.js'
import { inDeep, wayAt, stars, gateDest, bodyCode } from './galaxy.js'
import { orbitOf, bearingName, separation, KM_AU, KM_LY } from './astrometry.js'
import {
  fieldAt,
  illuminated,
  lens,
  framing,
  angle,
  heading,
  radians,
  standardCone,
  minCone,
  maxCone,
  offset,
  angles,
} from './parallax.js'
import { sightKey } from './sightline.js'
import { ringSection } from './ringslice.js'
import { ringScreen } from './ringray.js'
import { dustBands, reach } from './ringlight.js'
import { optics } from './telescope.js'
import { annotations } from './graticule.js'
import { sightline, rackFocus } from './baseline.js'
import { groundCard, surfaceMeter, traceShadow } from './shadowui.js'
import { landPanel, subpoints, groundReadout, traceHome } from './groundui.js'
import { groundPoint, spotLens } from './groundtrack.js'
import { trackShadow, bestSites } from './shadowguide.js'
import { footprints } from './penumbra.js'
import { sunCard, sunSites, sunPrompt } from './daybook.js'
import { lightButton, lightComparison, comparisonPanel } from './shineview.js'
import { lightTime } from './lightclock.js'
import { visibleStation, plateInfo, drawSite, resolvedStatus, contextPlate } from './relaylens.js'

const tabs = {
  all: '全部',
  planet: '行星',
  moon: '卫星',
  port: '空间站',
  gate: '星门',
  stellar: '邻星',
}
const glyph = {
  star: 'siphon',
  planet: 'planet',
  moon: 'orbit',
  port: 'station',
  gate: 'gate',
  stellar: 'siphon',
}
const km = (d) => Math.round(d).toLocaleString('en-US') + ' km'
const range = (d) => (d > 0.01 * KM_LY ? lightYears(d) : separation(d / KM_AU))
const deg = (d) => (d > 0 ? '+' : '') + (d / radians).toFixed(2) + '°'
const btn = (op, mark, title, caption = '') =>
  `<button type="button" data-opt="${op}" title="${title}" aria-label="${title}">${icon(mark, 16)}${caption ? '<span>' + caption + '</span>' : ''}</button>`
const panes = `
<div class="ob-head"><div class="ob-name">${icon('optical', 21)}<strong>天体观测</strong></div>
 <span class="ob-sys"></span>
 <label class="ob-origin"><span>观测点</span><select aria-label="观测点"></select></label>
 ${btn('origin', 'location', '以舰船所在航点的航标观测', '本地')}
 ${btn('ship', 'ship', '切换本舰或航标视点 [P]', '本舰')}
 <i class="ob-is-here"></i>
 <em>航点参考系　·　固定星历</em>
 ${btn('out', 'close', '关闭观测 [Esc]')}
</div>
<div class="ob-left">
 <div class="ob-index"></div>
 <div class="ob-specimens"></div>
 <div class="ob-hint">${icon('info', 15)}<span>距离量至天体中心或导航坐标。切换观测点不会移动舰船。</span></div>
</div>
<div class="ob-view">
 <div class="ob-target"><span>目标</span><select aria-label="选择观测目标"></select>${btn('readout', 'info', '目标详情')}</div>
 <div class="sh-bar" hidden></div>
 <div class="ob-film" tabindex="0" aria-label="观测镜。拖动环视，滚轮变焦，双击对准，按 R 重新取景">
  <canvas class="ob-eyepiece"></canvas>
  <canvas class="ob-hud"></canvas>
  <div class="ob-unavailable" hidden>无 WebGL　·　轮廓显示</div>
  <div class="ob-acquire" hidden><button type="button" data-opt="resolve">${icon('optical', 15)}<span></span></button><div><small></small><b></b></div></div>
  <button type="button" hidden data-opt="resolve" class="ob-context" title="回到放大前的视场"><canvas></canvas><span>原视场 <b></b>${icon('reset', 12)}</span></button>
  <div class="ob-limb" hidden>${btn('limb', 'orbit', '切换前景天体边缘观测 [L]', '观测边缘')}<div></div></div>
  ${platePair}
  ${distantControls}
  <div class="ob-prompt"></div>
  <div class="ob-range"></div>
 </div>
 <div class="ob-tools">
  ${btn('fit', 'focus', '将目标和相关天体一起取景 [R]', '取景')}
  ${btn('aim', 'target', '将选中目标居中', '居中')}
  <div class="ob-zoom">
   ${btn('minus', 'minus', '缩小 [-]')}<input aria-label="镜头倍率" type="range" min="0" max="2000" step="1"/>${btn('plus', 'plus', '放大 [+]')}
  </div>
  <button data-opt="wide" title="还原为 60° 视场">1×</button>
  ${btn('mark', 'beacon', '显示或隐藏标注 [H]', '标注')}
  ${btn('full', 'expand', '切换全屏观测 [F]')}
 </div>
</div>
<div class="ob-right"></div>
`
const clamp = (a, b, n) => Math.min(b, Math.max(a, n))
const zoom = (f) => Math.tan(standardCone / 2) / Math.tan(f / 2)
const zoomMin = Math.log(zoom(maxCone)),
  zoomSpan = (far) => Math.log(zoom(far ? primaryFloor : minCone)) - zoomMin
const times = (n) =>
  (n > 999 ? n.toLocaleString('en-US', { maximumFractionDigits: 0 }) : n.toFixed(n < 10 ? 2 : 1)) +
  '×'
function category(q) {
  if (q.type === 'star') return 'survey'
  if (q.type === 'gate') return 'gates'
  if (q.type === 'port') return 'ports'
  return 'sights'
}
const readings = (rows) =>
  '<dl>' +
  rows
    .map(([label, value, attr = '']) => `<div><dt>${label}</dt><dd ${attr}>${value}</dd></div>`)
    .join('') +
  '</dl>'
const option = (key, title) => `<option value="${key}">${title}</option>`
function observerName(s, id, i) {
  const name = bearingName(s, i, id)
  const w = wayAt(stars[id], i)
  return w[2] && i >= 5 && !w[5] && gateDest(stars[id], i) == null ? name + ' 巡天台' : name
}
function description(q, field, anchor, body, compare, rings, sunOrder, ground, globalView) {
  const shadow = q.shadow
  const parent = field.byKey.get(q.parent)
  const blocked = shadow?.full
  const hostDistance = parent ? Math.hypot(...parent.xyz.map((v, k) => v - q.xyz[k])) : null
  const text =
    body && body.dark && !blocked
      ? '信标可见 · 结构完全遮挡'
      : body && blocked && !body.dark
        ? '信标遮挡 · 结构可观测'
        : body && body.masks.length && !body.dark
          ? '视线掠过天体边缘'
          : !shadow
            ? '视线通畅'
            : blocked
              ? '完全遮挡'
              : shadow.center
                ? '中心受遮挡'
                : '部分遮挡'
  const link = (item) =>
    `<button data-object="${item.key}">${item.name} ${icon('right', 11)}</button>`
  const height = q.distance - q.radius
  return `<div class="ob-id" style="--lit:${q.tint}">
   ${dustBands(q, true) ? `<button type="button" class="ob-rings" data-opt="rings" aria-pressed="${rings}" title="查看星环、环面剖面与观测点。星环过滤部分光线，不计入行星直径">${icon('orbit', 14)}星环</button>` : ''}
   <span>${icon(glyph[q.type], 16)}${q.kind}</span>
   <h2>${q.name}</h2>
   <div class="ob-status ${shadow ? 'eclipse' : ''}">${text}</div>
   <h3>${range(q.distance)}</h3>
   <p>${body ? '坐标距离' : '中心距'}　·　${q.distance > 0.01 * KM_AU ? km(q.distance) : (q.distance / KM_AU).toPrecision(4) + ' AU'}</p>
  </div>
  ${rings ? ringSection(field, q) : ''}
  ${openHorizon(q)}
  ${lightButton(field, q)}
  ${landPanel(field, q, ground, globalView)}
  ${q.type === 'star' ? sunCard(field) : groundCard(field, q)}
  ${q.type === 'gate' ? starLink(field.suns.get(gateDest(stars[field.id], q.way)), true) : ''}
  ${comparePanel(compare)}
  ${readings([
    ['方位角', heading(q.yaw)],
    ['仰角', deg(q.pitch)],
    [
      '真空光行时',
      lightTime(q.distance),
      'data-light title="按导航坐标或天体中心的直距计算，仅作距离对照"',
    ],
    ...(q.radius
      ? [
          ['视直径', angle(2 * q.half), 'data-apparent'],
          [q.spectral === 5 ? '阴影半径' : q.type === 'star' ? '模型半径' : '半径', km(q.radius)],
          ...(q.spectral === 5
            ? []
            : [[q.terrain === 1 || q.terrain === 6 ? '距云顶' : '距表面', range(height)]]),
        ]
      : []),
    ...(q.phase != null
      ? [
          [
            footprints(field.id, q.way).length ? '几何昼面' : '受光比例',
            (illuminated(q.half, q.phase) * 100).toFixed(1) + ' %',
          ],
        ]
      : []),
  ])}
  ${shadow ? `<div class="ob-occlusion">前景　${link(shadow.disc)}<p>${blocked ? (body && !body.dark ? '导航信标被挡住。可放大查看天体边缘外的部分。' : '从这里看不到目标。虚线标出星表位置。') : '目标与前景天体的轮廓重叠。'}</p></div>` : ''}
  ${
    parent && parent !== anchor
      ? `<div class="ob-neighbor"><span>相对　${link(parent)}</span>
  ${readings([
    ['中心夹角', angle(offset(parent.n, q.n))],
    ['两地相距', range(hostDistance)],
  ])}</div>`
      : ''
  }
  ${q.type === 'star' ? sunSites(field, sunOrder) : ''}
  ${q.type === 'star' ? `<p class="ob-extra">${q.spectral === 5 ? '以 50 km 为临界阴影半径，吸积盘沿弯曲光线重建。' : q.spectral === 4 ? '双星在此以一个等效发光体表示。' : '主星半径采用本星系的类型设定。'}</p>` : ''}`
}

// At five position samples per second replacing the measurements wholesale
// would steal focus from links and buttons. Keep matching nodes, including
// live pixel readings that the renderer owns.
function patchData(box, html) {
  const next = document.createElement('div')
  next.innerHTML = html
  const apply = (node, to) => {
    const n = Math.min(node.childNodes.length, to.childNodes.length)
    for (let i = 0; i < n; i++) {
      const a = node.childNodes[i],
        b = to.childNodes[i]
      if (a.nodeName !== b.nodeName) {
        a.replaceWith(b.cloneNode(true))
        continue
      }
      if (a.nodeType === 3) {
        if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue
        continue
      }
      if (a.nodeType !== 1) continue
      for (const attr of Array.from(a.attributes))
        if (!b.hasAttribute(attr.name)) a.removeAttribute(attr.name)
      for (const { name, value } of b.attributes)
        if (a.getAttribute(name) !== value) a.setAttribute(name, value)
      if (!a.matches('[data-res-now],[data-res-base],[data-opt=resolve]')) apply(a, b)
    }
    while (node.childNodes.length > to.childNodes.length) node.lastChild.remove()
    for (let i = n; i < to.childNodes.length; i++) node.append(to.childNodes[i].cloneNode(true))
  }
  apply(box, next)
}
export function observatory(s, panel) {
  const dialog = document.querySelector('#observatory')
  const el = (selector) => dialog.querySelector(selector)
  const active = () => dialog.open
  let sunOrder = 'au'
  let ground = null,
    globalView = false
  let field, object, tab, anchor, labels, frame, pose, camera, scheduled, renderer, resize
  let cursor, pointers, drag, pending, origin, positive, fallback, canvas
  let site,
    alternate,
    flight,
    before,
    inset,
    remember,
    rings = false
  let far, baseline, extra, starPair, records, subject, plates, remote
  function clearRemote() {
    if (!remote) return
    remote = null
    delete dialog.dataset.farView
    delete dialog.dataset.farTarget
    delete canvas.dataset.companions
    el('.ob-far-tools').hidden = true
  }
  function takeRemote(mode = 'pair', key, refresh = true) {
    const chart = remote?.chart ?? remoteField(field, object)
    if (!chart) return
    let q = chart.byKey.get(key || remote?.key) || chart.gate
    if (mode === 'pair') q = chart.gate
    if (mode === 'local' && (q === chart.gate || q === chart.sun)) q = chart.ports[0]
    if (mode === 'host' && q === chart.sun) mode = 'disc'
    if (mode === 'disc' && !q.radius) {
      if (!q.parent) return
      q = chart.byKey.get(q.parent)
    }
    remote = { chart, key: q.key, mode, from: remote?.from }
    flight = before = skim = cursor = null
    remember = false
    inset.clear()
    pose = remotePose(chart, q.key, mode)
    dialog.classList.remove('ob-read')
    info(refresh)
    el('.ob-film').focus({ preventScroll: true })
    invalidate()
  }
  function toggleRemote() {
    if (!remote && object.type === 'gate') {
      const local = object
      const star = field.suns.get(gateDest(stars[field.id], local.way))
      if (!star?.direct) return
      choose(star.key)
      takeRemote('pair', null, false)
      if (remote) remote.from = local.key
      return
    }
    if (!far || !object.direct) return
    if (!remote) return takeRemote('pair', null, false)
    const back = remote.from
    clearRemote()
    if (back && field.byKey.has(back)) {
      choose(back)
      dialog.classList.remove('ob-read')
      el('.ob-film').focus({ preventScroll: true })
      return
    }
    fit()
    info()
    dialog.classList.remove('ob-read')
    el('.ob-film').focus({ preventScroll: true })
  }
  function includeStars(f) {
    if (f.far) return f
    if (!records.has(f)) records.set(f, neighbourField(f, extra))
    return records.get(f)
  }
  const initialPose = () => {
    if (remote) return remotePose(remote.chart, remote.key, remote.mode)
    if (far) return primaryView(field, object, anchor)
    const pose = framing(field, object, anchor)
    if (!rings || anchor || object.shadow?.full) return pose
    const half = reach(object, true)
    const cone =
      half >= Math.PI / 2 ? maxCone : Math.min(maxCone, 2 * Math.atan(Math.tan(half) / 0.82))
    return { ...pose, cone }
  }
  function compareFrom(i) {
    baseline = i < 0 ? null : fieldAt(field.id, i)
    if (far) {
      starPair = stellarPair(field, object, baseline)
      skim = true
      before = flight = null
      pose = parallaxView(object, starPair)
      info(true)
      invalidate()
    }
  }
  let record, arrival, shine, finderOrigin, windowMark
  function windowContact() {
    return windowMark &&
      !moving &&
      !ground &&
      (!windowMark.hit.ring || rings) &&
      windowMark.id === field.id &&
      windowMark.way === field.way &&
      windowMark.hit.q.key === object.key
      ? windowMark
      : null
  }
  let moving = false,
    fix,
    compare,
    edge,
    skim,
    survey = false
  function observed(id, way) {
    if (record?.id === id && record.to === way) return arrival
    if (['jump', 'cross', 'slip', 'spool'].includes(s.self?.action)) return null
    return s.skySensor?.sample(id, way)
  }
  function track(id, way, selected, fromShip = false) {
    windowMark = null
    if (finderOrigin && (finderOrigin.home !== id || finderOrigin.grid !== way)) finderOrigin = null
    if (record && (record.id !== id || record.to !== way)) record = arrival = null
    fix = observed(id, way)
    moving = !!(fromShip && fix)
    survey = moving
    field = includeStars((moving ? fix.eye : fix?.reference) || fieldAt(id, way))
    if (baseline?.id !== id) baseline = null
    const star = stars[id]
    origin = el('.ob-origin select')
    const positions = new Set(star.ways.keys())
    if (s.scene?.sector.id === id && inDeep(orbitOf(s))) positions.add(orbitOf(s))
    for (const pin of s.brief?.career?.markers || [])
      if (pin.id === id && inDeep(pin.orbit)) positions.add(pin.orbit)
    if (inDeep(way)) positions.add(way)
    origin.innerHTML = [...positions]
      .map((i) => {
        const n = inDeep(i)
          ? s.brief?.career?.markers?.findIndex((q) => q.id === id && q.orbit === i)
          : -1
        return option(i, observerName(s, id, i) + (n >= 0 ? ' · ' + (n + 1) : ''))
      })
      .join('')
    origin.value = String(way)
    el('.ob-sys').textContent = star.name
    el('.ob-target select').innerHTML = field.all
      .map((q) =>
        option(q.key, q.name + (q.shadow?.full ? (q.radius ? '　遮挡' : '　信标遮挡') : '')),
      )
      .join('')
    anchor = field.byKey.get(anchor?.key)
    updateStatus()
    choose(selected || field.home)
  }
  function updateStatus() {
    if (!active() || !s.scene) return
    const local = s.scene.sector.id === field.id && orbitOf(s) === field.way
    const flying = ['slip', 'cross', 'spool', 'jump'].includes(s.self?.action)
    const here = el('.ob-is-here')
    const ship = el('[data-opt=ship]')
    ship.hidden = !record && (flying || !local || !fix)
    const mode = record ? record.label || '抵达' : '本舰'
    ship.querySelector('span').textContent = mode
    ship.title = '切换' + mode + '或航标视点 [P]'
    ship.setAttribute('aria-label', ship.title)
    ship.setAttribute('aria-pressed', String(moving))
    dialog.dataset.observer = moving ? (record ? record.mode || 'arrival' : 'ship') : 'beacon'
    el('.ob-head em').textContent = moving ? '本舰坐标　·　固定星历' : '航点参考系　·　固定星历'
    here.textContent = moving
      ? '本舰视点'
      : flying
        ? '航行中 · 固定视点'
        : local
          ? '当前航点'
          : '预览'
    if (record) {
      here.textContent = moving ? record.label || '抵达实测' : '航标视点'
      el('.ob-head em').textContent = (record.caption || '落点记录') + ' · ' + record.km + ' km'
    }
    here.classList.toggle('preview', !!record || flying || !local)
    const follow = el('[data-opt=pilot]')
    if (follow) follow.hidden = !!record || !local || flying || s.tactical
  }
  function choose(key, fit = true) {
    const prev = object
    ground = null
    if (remote) clearRemote()
    object = field.byKey.get(key) || field.byKey.get(field.home)
    if (windowMark?.hit.q.key !== object.key) windowMark = null
    if (finderOrigin && finderOrigin.key !== object.key) finderOrigin = null
    if (prev?.key !== object.key || !dustBands(object, true)) rings = false
    flight = null
    before = null
    inset?.clear()
    remember = false
    skim = null
    measureTarget()
    if (!tabs[tab] || (tab !== 'all' && tab !== object.type))
      tab = tabs[object.type] ? object.type : 'all'
    if (fit) pose = initialPose()
    dialog.dataset.object = object.key
    dialog.dataset.way = field.way
    dialog.dataset.system = field.id
    el('.ob-target select').value = object.key
    list()
    info()
    if (prev !== object) el('.ob-data').scrollTop = 0
    invalidate()
  }
  function values(q) {
    const sub = q.shadow?.full
      ? q.radius
        ? '被遮挡'
        : '信标遮挡'
      : q.radius
        ? angle(2 * q.half)
        : '坐标'
    return `${range(q.distance)} <em class="${q.shadow?.full ? 'dimmed' : ''}">${sub}</em>`
  }
  function list() {
    el('.ob-index').innerHTML = Object.entries(tabs)
      .map(
        ([id, title]) =>
          `<button data-family="${id}" aria-pressed="${tab === id}">${title}</button>`,
      )
      .join('')
    let last = ''
    const container = el('.ob-specimens')
    const a = stars[field.id]
    const rows = field.all
      .filter((q) => tab === 'all' || q.type === tab)
      .map((q) => {
        const title =
          last !== q.type
            ? `<small>${tabs[q.type] || '中心天体'}<span>${field.all.filter((k) => k.type === q.type).length}</span></small>`
            : ''
        last = q.type
        const tag =
          q.type === 'planet' || q.type === 'moon'
            ? bodyCode(wayAt(a, q.way)) + '　' + q.kind
            : q.name
        return (
          title +
          `<button data-object="${q.key}" aria-pressed="${q === object}" style="--lit:${q.tint}">
     ${icon(glyph[q.type], 16)}<span>${tag}</span><span class="ob-values">${values(q)}</span>
      </button>`
        )
      })
      .join('')
    container.innerHTML = rows || '<p>本观测点以外没有同类目标</p>'
    container.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
  }
  function info(refresh = false) {
    const bar = el('.sh-bar')
    if (
      shine &&
      (moving ||
        remote ||
        anchor ||
        object.key !== shine.key ||
        field.id !== shine.id ||
        (field.way !== shine.origin && field.way !== shine.other))
    ) {
      shine = null
      refresh = false
    }
    bar.hidden = !shine
    if (shine) {
      if (!refresh || !el('.sh-section')) {
        const precise = el('.sh-precise')?.open
        const { bar: buttons, details, foot } = comparisonPanel(shine, field)
        el('.ob-right').innerHTML = `<div class="ob-data">${details}</div>${foot}`
        if (precise) el('.sh-precise').open = true
        bar.innerHTML = buttons
      }
      updateStatus()
      return
    }
    if (bar.firstChild) bar.replaceChildren()
    if (remote) {
      const details = remoteInfo(remote, s.self.class || 0)
      if (refresh && el('.ob-far-id')) patchData(el('.ob-data'), details)
      else el('.ob-right').innerHTML = `<div class="ob-data">${details}</div>${remoteActions}`
      const select = el('.ob-far-select')
      if (select.value !== remote.key) select.value = remote.key
      select.onchange = () => {
        const q = remote.chart.byKey.get(select.value)
        takeRemote(
          q.type === 'port' ? 'local' : q === remote.chart.gate ? 'pair' : 'host',
          select.value,
        )
      }
      updateStatus()
      return
    }
    const pinned = anchor && anchor !== object
    const mark = pinned
      ? readings([
          ['两目标夹角', angle(offset(anchor.n, object.n)), 'data-gap'],
          ['两地相距', range(Math.hypot(...anchor.xyz.map((v, k) => v - object.xyz[k])))],
          [
            '真空光行时',
            lightTime(Math.hypot(...anchor.xyz.map((v, k) => v - object.xyz[k]))),
            'data-pairlight',
          ],
        ])
      : ''
    const reference = anchor
      ? `<div class="ob-reference"><span>参考　<button data-object="${anchor.key}">${anchor.name}</button></span>
     ${mark || '<p>选择另一个目标以测量夹角</p>'}</div>`
      : ''
    const actions = far
      ? `<div class="ob-actions">
    ${btn('pin', 'ruler', '固定或取消测角参照', anchor ? '取消测角' : '测夹角')}
    ${object.gate ? btn('visit', 'gate', '从本地星门航标看向这颗主星', '从门址观测') : ''}
    ${btn('pilot', 'focus', '在寻星镜中查看', '寻星镜')}${btn('chart', 'map', '星图查看目标星系', '星图定位')}</div>`
      : `<div class="ob-actions">${btn('pin', 'ruler', '固定或取消测角参照', anchor ? '取消测角' : '测夹角')}
    ${object.way === field.way ? '' : btn('visit', 'optical', '将观测点切换到此处的航标', '从此观测')}
    ${btn('pilot', 'focus', '让驾驶舱镜头对准此目标', '驾驶舱对准')}${btn('chart', 'planet', '在轨道图定位相应航点', '轨道图定位')}</div>`
    const other = baseline?.way ?? -1
    const choices = far
      ? stars[field.id].ways
          .map(
            (_, i) =>
              `<option value="${i}" ${i === other ? 'selected' : ''}>${observerName(s, field.id, i)}</option>`,
          )
          .join('')
      : ''
    const bodyText = far
      ? starInfo(object, field, starPair, other, choices) + reference
      : description(object, field, anchor, site, compare, rings, sunOrder, ground, globalView) +
        reference +
        plateInfo(site, alternate == null ? '' : observerName(s, field.id, alternate))
    const contact = windowContact()
    const markRange = contact
      ? readings([
          [
            '舷窗交点 · ' + contact.tag,
            contact.range,
            'data-port-hit title="从泊位沿舷窗准线量到第一次相交的位置"',
          ],
          ['偏离中心', angle(offset(object.n, contact.ray)), 'data-port-angle'],
        ])
      : ''
    const details = landingNote(record, object.key) + markRange + bodyText
    if (refresh) patchData(el('.ob-data'), details)
    else el('.ob-right').innerHTML = `<div class="ob-data">${details}</div>${actions}`
    if (far) {
      const select = el('.ob-pair select')
      if (select.value !== String(other)) select.value = String(other)
      select.onchange = () => compareFrom(+select.value)
    }
    updateStatus()
  }
  function measureTarget() {
    far = object.remote != null
    starPair = far ? stellarPair(field, object, baseline) : null
    site = sightline(field, object, s.catalog)
    subject = far ? object : site
    alternate = far
      ? object.dark
        ? alternative(field, object.remote)
        : null
      : site?.dark
        ? visibleStation(field, object, s.catalog)
        : null
    edge = site && sharedForeground(field, object, survey ? fix : null, skim?.key)
    if (!far && !edge) skim = null
    compare = survey && fix ? comparison(fix, object.key, edge, moving) : null
    if (compare && record) compare.observer = record.label || '抵达'
  }
  function sync(force = false) {
    if (!active() || !field) return
    const next = observed(field.id, field.way)
    if (!force && next === fix) return
    const previous = field
    const was = subject
    const hadReadout = survey
    const reference = fix?.reference || previous
    fix = next
    if (!fix) moving = survey = false
    field = includeStars(moving ? fix.eye : fix?.reference || reference)
    if (previous === field && !force && !hadReadout) {
      updateStatus()
      return
    }
    anchor = field.byKey.get(anchor?.key)
    object = field.byKey.get(object.key) || field.byKey.get(field.home)
    measureTarget()
    if (remote) {
      const chart = remoteField(field, object)
      if (chart) {
        const { mode, key } = remote
        const a = remotePose(remote.chart, key, mode)
        const b = remotePose(chart, key, mode)
        if (!drag) {
          pose.yaw += Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
          pose.pitch = clamp(-Math.PI / 2, Math.PI / 2, pose.pitch + b.pitch - a.pitch)
        }
        remote.chart = chart
      } else clearRemote()
    } else if (ground) {
      const a = spotLens(ground)
      ground = groundPoint(field, object, ground.site)
      const b = spotLens(ground)
      if (a && b && !drag && !globalView) {
        if (flight) flight.to = b
        else {
          pose.yaw += Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
          pose.pitch = clamp(-Math.PI / 2, Math.PI / 2, pose.pitch + b.pitch - a.pitch)
        }
      }
    } else if (before && subject && was) {
      // A few kilometres of motion can move a remote gate by many
      // apparent widths. During the long zoom follow its installed centre.
      const dy = subject.fit.yaw - was.fit.yaw,
        dp = subject.fit.pitch - was.fit.pitch
      if (flight) flight.to = { ...subject.fit }
      else if (!drag) {
        pose.yaw += Math.atan2(Math.sin(dy), Math.cos(dy))
        pose.pitch = clamp(-Math.PI / 2, Math.PI / 2, pose.pitch + dp)
      }
      remember = true
    } else if (skim && far && !drag && !flight) {
      const p = parallaxView(object, starPair)
      pose.yaw = p.yaw
      pose.pitch = p.pitch
    } else if (skim && !drag) {
      pose.yaw = object.yaw
      pose.pitch = object.pitch
    }
    if (previous !== field) {
      const rows = el('.ob-specimens')
      const options = el('.ob-target select').options
      for (const [idx, q] of field.all.entries()) {
        const prev = previous.byKey.get(q.key)
        const v = values(q)
        if (!prev || values(prev) !== v) {
          const item = rows.querySelector('[data-object="' + q.key + '"] .ob-values')
          if (item) item.innerHTML = v
        }
        if (!prev || !!prev.shadow?.full !== !!q.shadow?.full)
          options[idx].textContent =
            q.name + (q.shadow?.full ? (q.radius ? '　遮挡' : '　信标遮挡') : '')
      }
    }
    info(true)
    invalidate()
  }
  function toggleLimb() {
    if (far) {
      if (skim && !before) fit()
      else compareFrom(baseline?.way ?? -1)
      dialog.classList.remove('ob-read')
      el('.ob-film').focus({ preventScroll: true })
      return
    }
    if (!edge) return
    if (skim) {
      fit()
      measureTarget()
      info(true)
      return
    }
    before = flight = null
    inset.clear()
    remember = false
    survey = !!fix
    skim = { key: edge.disc.key }
    measureTarget()
    pose = limbView(object, edge, compare?.alternate)
    el('.ob-film').focus({ preventScroll: true })
    info(true)
    invalidate()
  }
  function focusSite() {
    if (!subject || (subject.dark && !before)) return
    const to = before || { ...subject.fit }
    remember = !before
    before = before ? null : { ...pose }
    slew(to)
  }
  function slew(to, limit = 3350) {
    const power = Math.abs(Math.log10(zoom(to.cone) / zoom(pose.cone)))
    // A long uninterrupted zoom holds the target in view. Panning,
    // changing targets or grabbing the zoom slider interrupts it.
    const duration = Math.min(limit, 550 + power * 365)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || power < 0.06) {
      flight = null
      pose = to
    } else flight = { from: { ...pose }, to, duration, start: performance.now() }
    cursor = null
    dialog.classList.remove('ob-read')
    el('.ob-film').focus({ preventScroll: true })
    invalidate()
  }
  function pointAtGround(way, wide = false) {
    const sites = subpoints(field, object)
    const p = sites.find((v) => v.site.way === way)
    if (!p || remote || shine || far) return
    before = skim = anchor = flight = null
    rings = false
    ground = p
    globalView = wide || !p.visible
    measureTarget()
    info()
    if (!p.visible) {
      pose = initialPose()
      dialog.classList.remove('ob-full')
      dialog.classList.add('ob-read')
      el('[data-from-subpoint]')?.focus({ preventScroll: true })
      invalidate()
    } else slew(wide ? initialPose() : spotLens(p))
  }
  function fit() {
    if (ground) {
      ground = null
      info()
      dialog.classList.remove('ob-read')
      el('.ob-film').focus({ preventScroll: true })
    }
    flight = null
    before = null
    skim = null
    pose = initialPose()
    invalidate()
  }
  function draw() {
    scheduled = 0
    if (!active() || s.lensDesk?.active()) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    if (flight) {
      const t = (performance.now() - flight.start) / flight.duration
      pose = rackFocus(flight.from, flight.to, t)
      if (t >= 1) flight = null
      else invalidate()
    }
    dialog.toggleAttribute('data-focusing', !!flight)
    const dpr = s.saver ? 1 : Math.min(devicePixelRatio, 2)
    camera = lens(pose.yaw, pose.pitch, pose.cone, w, h)
    if (!renderer && !fallback) {
      try {
        renderer = optics(el('.ob-eyepiece'), invalidate)
      } catch (e) {
        console.warn('天体观测', e)
        fallback = true
        el('.ob-unavailable').hidden = false
      }
    }
    if (remote) {
      el('.ob-acquire').hidden = el('.ob-limb').hidden = true
      plates(false)
      const windows = companion(remote, camera, labels, fallback)
      renderer?.draw(remote.chart.field, camera, dpr, 1, windows)
      canvas.dataset.companions = remote.insets.length
      frame = reticle(canvas, camera, remote, labels, cursor, dpr, fallback)
      remoteStatus(dialog, remote, labels)
      finishDraw()
      return
    }
    if (remember && before && subject && renderer) {
      const initial = lens(before.yaw, before.pitch, before.cone, w, h)
      renderer.draw(field, initial, dpr)
      inset.capture(subject, initial, el('.ob-eyepiece'))
      remember = false
    }
    inset.update(subject, camera, labels, !!before || !!flight)
    const dual = far && skim && labels && baseline && !before && !flight && renderer
    const previews = plates(
      dual,
      camera,
      field,
      object,
      dual && includeStars(baseline),
      dual &&
        (moving ? (record ? (record.label || '抵达') + ' · ' : '本舰 · ') : '') +
          observerName(s, field.id, field.way),
      dual && observerName(s, field.id, baseline.way),
    )
    // Looking toward the primary includes every intervening translucent
    // band. Looking at a planet allows toggling its individual sheet.
    const foreground = object.type === 'star' && ringScreen(field)
    renderer?.draw(field, camera, dpr, 1, previews, foreground ? true : rings ? object.key : null)
    let status = 'none'
    frame = annotations(
      canvas,
      camera,
      field,
      object,
      far ? (skim || before || flight ? null : anchor || object.gate) : anchor,
      labels,
      cursor,
      dpr,
      fallback,
      (ctx) => {
        status = drawSite(ctx, site, camera, s.catalog, dpr, labels, fallback, invalidate)
        if (labels && !flight && !before && !far) {
          if (ground) traceHome(ctx, field, object, camera, ground, globalView)
          else if (!fallback) traceShadow(ctx, field, object, camera)
        }
        if (labels && skim && far && !before && !flight) tracePair(ctx, camera, object, starPair)
        if (labels && skim && edge && !before && !flight) traceLimb(ctx, camera, edge, compare)
        return status === 'model' || status === 'hull'
      },
      flight || before ? null : windowContact(),
    )
    if (far)
      solarStatus(dialog, object, camera, labels, !!before, !!flight, alternate, skim, fallback)
    else
      resolvedStatus(
        dialog,
        site,
        camera,
        labels,
        before != null,
        !!flight,
        status,
        alternate != null,
      )
    const overlay = el('.ob-limb')
    overlay.hidden = (!far && !edge) || !labels || !!before || !!flight
    if (!overlay.hidden) {
      const button = overlay.querySelector('button')
      button.setAttribute('aria-pressed', String(!!skim))
      button.querySelector('span').textContent = skim ? '原取景' : far ? '对比视线' : '观测边缘'
      const label = overlay.querySelector('div')
      button.title = far ? '比较两个观测点的主星方向 [L]' : '切换前景天体边缘观测 [L]'
      button.setAttribute('aria-label', button.title)
      const html = skim
        ? far
          ? baselineCaption(
              starPair,
              baseline
                ? observerName(s, field.id, baseline.way)
                : stars[field.id].name + '主星中心',
            )
          : limbLabel(edge, compare)
        : ''
      if (label.innerHTML !== html) label.innerHTML = html
    }
    finishDraw()
  }
  function finishDraw() {
    const ratio = zoom(camera.cone)
    el('.ob-zoom input').value = String(
      Math.round(((Math.log(ratio) - zoomMin) * 2000) / zoomSpan(far)),
    )
    el('.ob-range').innerHTML =
      `<strong>${times(ratio)}</strong><span>视场 ${angle(pose.cone)}</span>`
    if (!remote)
      el('.ob-prompt').innerHTML =
        `<strong>${object.name}</strong>　${range(object.distance)}${object.shadow?.full ? (site && !site.dark ? '　<i>信标遮挡</i>' : '　<i>遮挡</i>') : ''}${object.type === 'star' ? sunPrompt(field) : ground ? groundReadout(field, object, camera, labels ? cursor : null, ground) : surfaceMeter(field, object, camera, labels ? cursor : null)}`
    el('[data-opt=mark]').setAttribute('aria-pressed', String(labels))
    el('[data-opt=full]').setAttribute('aria-pressed', String(dialog.classList.contains('ob-full')))
  }
  function invalidate() {
    if (!scheduled && active()) scheduled = requestAnimationFrame(draw)
  }
  function changeZoom(ratio, x, y) {
    flight = null
    const next = clamp(
      far ? primaryFloor : minCone,
      maxCone,
      2 * Math.atan(Math.tan(standardCone / 2) / ratio),
    )
    if (camera && Number.isFinite(x) && Number.isFinite(y)) {
      const target = angles(camera.unproject(x, y))
      const after = lens(pose.yaw, pose.pitch, next, camera.width, camera.height)
      const now = angles(after.unproject(x, y))
      pose.yaw += target.yaw - now.yaw
      pose.pitch = clamp(-Math.PI * 0.5, Math.PI * 0.5, pose.pitch + target.pitch - now.pitch)
    }
    pose.cone = next
    invalidate()
  }
  function compareLight(way, lock) {
    const cone = pose.cone
    cursor = anchor = record = arrival = null
    track(shine.id, way, shine.key)
    if (lock) pose = { yaw: object.yaw, pitch: object.pitch, cone }
    dialog.classList.remove('ob-read')
    el('.ob-film').focus({ preventScroll: true })
    el('.ob-data').scrollTop = 0
    invalidate()
  }
  document.querySelector('#lens-desk').addEventListener('close', invalidate)
  function operate(op) {
    if (op === 'horizon' && object.spectral === 5)
      return s.lensDesk.open(object.remote ?? field.id, field)
    if (op === 'out') return exitLens()
    if (op === 'subpoint' && !remote && !shine) {
      const choices = subpoints(field, object)
      if (choices.length) {
        const idx = choices.findIndex((p) => p.site === ground?.site)
        const first =
          choices.find((p) => p.site.way === field.way) ||
          choices.find((p) => p.visible) ||
          choices[0]
        return pointAtGround((idx < 0 ? first : choices[(idx + 1) % choices.length]).site.way)
      }
      return
    }
    if (ground && op === 'pin') ground = null
    if (op === 'far') return toggleRemote()
    if (op === 'shine' || op === 'shine-off') {
      if (shine) {
        shine = null
        info()
        el('.ob-film').focus({ preventScroll: true })
      } else if (!remote && op === 'shine') {
        shine = lightComparison(field, object)
        if (shine) compareLight(shine.origin, true)
      }
      return
    }
    if (shine && op === 'shine-lock') {
      shine.lock = !shine.lock
      if (!shine.lock) fit()
      info()
      el('[data-opt=shine-lock]').focus({ preventScroll: true })
      return
    }
    if (shine && op === 'shine-fit') {
      dialog.classList.remove('ob-read')
      el('.ob-film').focus({ preventScroll: true })
      return fit()
    }
    if (shine && op === 'shine-route') {
      const exit = gateDest(stars[shine.id], shine.other)
      const opts = {
        tab: 'orbits',
        system: shine.id,
        anchor: shine.origin,
        way: shine.other,
        exit,
        sheet: exit == null ? 'ports' : 'gates',
      }
      close()
      return panel.open('map', opts, true)
    }
    if (remote) {
      if (op === 'receive') {
        const { chart: c, key } = remote,
          q = c.byKey.get(key)
        const target = q === c.gate || q === c.sun ? c.ports[0] : q
        const opts = {
          tab: 'orbits',
          system: c.id,
          way: target.way,
          anchor: c.back,
          sheet: category(target),
          exit: gateDest(c.star, target.way),
        }
        close()
        return panel.open('map', opts, true)
      }
      if (op === 'resolve') return takeRemote(remote.mode === 'disc' ? 'host' : 'disc')
      if (op === 'limb') return takeRemote('local', remote.chart.ports[0].key)
      if (op === 'aim') {
        const q = remote.chart.byKey.get(remote.key)
        pose.yaw = q.yaw
        pose.pitch = q.pitch
        return invalidate()
      }
      if (op === 'wide') return takeRemote('region')
    }
    if (op === 'rings' && dustBands(object, true)) {
      ground = null
      rings = !rings
      anchor = null
      before = null
      skim = null
      info()
      return slew(initialPose())
    }
    if (op === 'fit') return fit()
    if (op === 'here' || op === 'there') {
      if (!far || !baseline) return
      if (op === 'there') {
        const other = baseline.way
        baseline = fieldAt(field.id, field.way)
        track(field.id, other, object.key)
      } else fit()
      el('.ob-film').focus({ preventScroll: true })
      return
    }
    if (op === 'ship') {
      if (!observed(field.id, field.way)) return
      moving = !moving
      survey = true
      sync(true)
      return
    }
    if (op === 'limb') return toggleLimb()
    if (op === 'resolve') return focusSite()
    if (op === 'elsewhere' && alternate != null) {
      dialog.classList.remove('ob-read')
      anchor = null
      const q = object.key
      track(field.id, alternate, q)
      el('.ob-film').focus({ preventScroll: true })
      return
    }
    if (op === 'aim') {
      if (ground) return pointAtGround(ground.site.way)
      flight = null
      before = null
      pose.yaw = object.yaw
      pose.pitch = object.pitch
    }
    if (op === 'mark') labels = !labels
    if (op === 'full') dialog.classList.toggle('ob-full')
    if (op === 'readout') {
      const restore = dialog.classList.contains('ob-full')
      dialog.classList.remove('ob-full')
      dialog.classList.toggle('ob-read', restore || !dialog.classList.contains('ob-read'))
    }
    if (op === 'wide') {
      skim = null
      before = null
      return changeZoom(1)
    }
    if (op === 'plus' || op === 'minus')
      return changeZoom(zoom(pose.cone) * (op === 'plus' ? 2 : 0.5))
    if (op === 'origin') {
      record = arrival = null
      anchor = null
      tab = 'all'
      return track(s.scene.sector.id, orbitOf(s))
    }
    if (op === 'visit') {
      if (far) {
        if (object.gate) track(field.id, object.way, object.key)
        return
      }
      // When switching to a station or gate, look back to the point we left.
      const here = field.way
      return track(
        field.id,
        object.way,
        field.byKey.has('w' + object.way) &&
          (wayAt(stars[field.id], here)[5] || gateDest(stars[field.id], here) != null)
          ? 'w' + here
          : object.radius
            ? object.key
            : null,
      )
    }
    if (op === 'pin') {
      anchor = anchor ? null : object
      if (!anchor) fit()
      info()
      dialog.classList.remove('ob-read')
    }
    if (op === 'pilot') {
      if (record) return
      if (
        !s.scene ||
        s.scene.sector.id !== field.id ||
        orbitOf(s) !== field.way ||
        ['jump', 'cross', 'slip', 'spool'].includes(s.self.action)
      )
        return
      if (far) {
        const id = object.remote
        s.watch.useAnchor(!moving)
        close()
        panel.close()
        s.finder.look(id)
        return
      }
      const key = object.key
      s.watch.useAnchor(!moving)
      close()
      panel.close()
      s.watch.look(key)
      return
    }
    if (op === 'observerOrbit') {
      const opts = {
        tab: 'orbits',
        system: field.id,
        way: field.way,
        exit: gateDest(stars[field.id], field.way),
      }
      close()
      return panel.open('map', opts, true)
    }
    if (op === 'chart') {
      if (far) {
        const item = object.remote
        close()
        return panel.open('map', { tab: 'planner', item }, true)
      }
      const opts = {
        tab: 'orbits',
        system: field.id,
        way: object.way,
        sheet: category(object),
        exit: gateDest(stars[field.id], object.way),
      }
      if (field.way !== object.way) opts.anchor = field.way
      close()
      return panel.open('map', opts, true)
    }
    invalidate()
  }
  // A direct inspection from the finder can return to its original
  // direction. Moving to another grid or explicitly choosing a new
  // object discards this path. Programmatic close never reopens a view.
  function exitLens() {
    const from = finderOrigin
    const resume =
      from &&
      active() &&
      !record &&
      !s.tactical &&
      object?.key === from.key &&
      s.scene?.sector?.id === from.home &&
      orbitOf(s) === from.grid &&
      s.self &&
      !['slip', 'spool', 'cross', 'jump'].includes(s.self.action)
    close()
    if (resume) s.finder.look(from.target, from.near)
  }
  function close() {
    if (!active()) return
    finderOrigin = null
    windowMark = null
    clearRemote()
    shine = null
    dialog.close()
    clearInterval(positive)
    resize.disconnect()
    if (scheduled) cancelAnimationFrame(scheduled)
    renderer?.close()
    renderer = null
    scheduled = 0
    fallback = false
    camera = null
    frame = null
    anchor = null
    object = null
    field = null
    canvas = null
    cursor = null
    origin = null
    pointers = null
    drag = null
    moving = survey = false
    record = arrival = null
    starPair = extra = baseline = subject = records = plates = null
    far = false
    fix = compare = edge = skim = null
    flight = before = site = alternate = inset = null
    dialog.replaceChildren()
    dialog.classList.remove('ob-full', 'ob-read')
  }

  function listen() {
    const pos = (e) => {
      const box = canvas.getBoundingClientRect()
      return { x: e.clientX - box.left, y: e.clientY - box.top }
    }
    const distance = () => {
      const [a, b] = pointers.values()
      return Math.max(2, Math.hypot(a.x - b.x, a.y - b.y))
    }
    canvas.onpointerdown = (ev) => {
      if (ev.button !== 0 || !camera) return
      const p = pos(ev)
      flight = null
      canvas.setPointerCapture(ev.pointerId)
      pointers.set(ev.pointerId, p)
      if (pointers.size === 1) drag = { ...p, pose: { ...pose }, moved: false, camera }
      else if (pointers.size === 2) drag = { spread: distance(), moved: true, pose: { ...pose } }
      cursor = null
    }
    canvas.onpointermove = (ev) => {
      if (!camera) return
      const p = pos(ev)
      if (!pointers.has(ev.pointerId) || !drag) {
        cursor = p
        if (labels) invalidate()
        return
      }
      pointers.set(ev.pointerId, p)
      if (pointers.size >= 2) {
        changeZoom(zoom(drag.pose.cone) * (distance() / drag.spread))
        return
      }
      if (!drag.camera) return
      const dx = drag.x - p.x,
        dy = p.y - drag.y
      drag.moved ||= Math.hypot(dx, dy) > 3
      if (!drag.moved) return
      skim = null
      const radius = drag.camera.focal
      pose.yaw = drag.pose.yaw + Math.atan(dx / radius) / Math.max(0.06, Math.cos(drag.pose.pitch))
      pose.pitch = clamp(-Math.PI / 2, Math.PI / 2, drag.pose.pitch + Math.atan(dy / radius))
      invalidate()
    }
    canvas.onpointerleave = () => {
      cursor = null
      invalidate()
    }
    canvas.onpointercancel = canvas.onpointerup = (e) => {
      const tap = drag && !drag.moved && e.type === 'pointerup' && pointers.has(e.pointerId)
      pointers.delete(e.pointerId)
      if (!pointers.size) drag = null
      if (!tap || !frame) return
      const p = pos(e)
      const target = frame.pick(p.x, p.y)
      if (target && remote) {
        if (target === remote.chart.gate && remote.mode === 'pair' && !target.parent)
          return takeRemote('local')
        return takeRemote(
          target.type === 'port' ? 'host' : target.radius ? 'disc' : 'host',
          target.key,
        )
      }
      if (target && ground && target.key === object.key) return
      if (target) return choose(target.key, false)
      if (e.timeStamp - pending < 325) {
        const center = angles(camera.unproject(p.x, p.y))
        Object.assign(pose, center)
        invalidate()
        pending = -1000
      } else pending = e.timeStamp
    }
    canvas.ondblclick = (ev) => {
      if (remote) return
      const p = pos(ev)
      if (frame?.pick(p.x, p.y)) fit()
    }
    canvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault()
        const p = pos(ev)
        const scroll = ev.deltaY * (ev.deltaMode ? 16 : 1)
        changeZoom(zoom(pose.cone) * Math.exp(-clamp(-320, 320, scroll) * 0.0026), p.x, p.y)
      },
      { passive: false },
    )
    el('.ob-origin select').onchange = (e) => {
      const active = remote
      const way = +e.target.value
      if (shine && (way === shine.origin || way === shine.other))
        return compareLight(way, shine.lock)
      track(field.id, way, object.key)
      if (!active || !far || !object.direct) return
      takeRemote(active.mode, active.key, false)
      if (remote) remote.from = active.from
    }
    el('.ob-target select').onchange = (e) => choose(e.target.value)
    el('.ob-zoom input').oninput = (e) =>
      changeZoom(Math.exp(zoomMin + (zoomSpan(far) * Number(e.target.value)) / 2000))
  }
  function show(
    id = s.scene?.sector.id,
    way = orbitOf(s),
    focus = -1,
    filter = '',
    override = null,
    fromShip = false,
    dest = null,
    saved = null,
  ) {
    if (!s.self || !s.scene || active() || !wayAt(stars[id], way)) return
    extra = dest
    record = saved
    arrival = record ? recordedField(record) : null
    records = new WeakMap()
    baseline = null
    const key = override || sightKey(id, way, focus, filter)
    const originSight = s.finder?.sight?.()
    finderOrigin = originSight?.key === key ? originSight : null
    s.finder?.close()
    cursor = null
    pending = -1000
    pointers = new Map()
    labels = true
    rings = false
    tab = dest != null ? 'stellar' : 'all'
    dialog.innerHTML = panes
    canvas = el('.ob-hud')
    inset = contextPlate(el('.ob-context'))
    plates = fieldPlates(el('.ob-plates'))
    dialog.showModal()
    listen()
    track(id, way, key, fromShip)
    if (record) {
      const last = record.expect.stage
      if (last === 'rim' && edge) toggleLimb()
      if (last === 'detail' && subject && !subject.dark) focusSite()
    }
    positive = setInterval(updateStatus, 550)
    resize = new ResizeObserver(invalidate)
    resize.observe(canvas)
    el('.ob-film').focus({ preventScroll: true })
    invalidate()
  }
  document.querySelector('#dialog').addEventListener('click', (e) => {
    const event = e.target.closest('[data-shadow-id]')
    if (event) {
      const id = +event.dataset.shadowId,
        way = +event.dataset.sphere
      const shade = footprints(id, way)[0]
      if (shade) return show(id, bestSites(shade)[0]?.way ?? 0, way, 'survey', 'b' + way)
    }
    const star = e.target.closest('[data-sunview]')
    if (star) return show(+star.dataset.sunview, +star.dataset.station, 4, 'survey', 'sun')
    const b = e.target.closest('[data-observe]')
    if (b) show(+b.dataset.observe, +b.dataset.station, +b.dataset.focus, b.dataset.sheet)
  })
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    exitLens()
  })
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b || !active()) return
    if (b.dataset.filterBody || b.dataset.ringSite != null) {
      if (remote || shine || far) return
      const way = Number(b.dataset.ringSite)
      const key = b.dataset.filterBody || object.key
      if (!field.byKey.has(key)) return
      anchor = null
      dialog.classList.remove('ob-read')
      el('.ob-film').focus({ preventScroll: true })
      if (Number.isInteger(way) && stars[field.id].ways[way]) track(field.id, way, key)
      else choose(key)
      if (dustBands(object, true) && !rings) operate('rings')
      el('.ob-data').scrollTop = 0
      return
    }
    if (b.dataset.subpoint != null) return pointAtGround(+b.dataset.subpoint)
    if (ground && b.dataset.subWide != null) return pointAtGround(ground.site.way, !globalView)
    if (ground && b.dataset.fromSubpoint != null) {
      const way = ground.site.way
      if (+b.dataset.fromSubpoint !== way) return
      track(field.id, way, object.key)
      return pointAtGround(way)
    }
    if (b.dataset.fromShadow != null || b.hasAttribute('data-aim-shadow')) {
      ground = null
      const from = +b.dataset.fromShadow
      anchor = null
      if (Number.isInteger(from) && wayAt(stars[field.id], from)) track(field.id, from, object.key)
      else {
        const next = trackShadow(field, object)
        if (!next) return
        skim = null
        before = null
        info()
        return slew(next)
      }
      cursor = null
      dialog.classList.remove('ob-read')
      el('.ob-film').focus({ preventScroll: true })
      return
    }
    if (shine && (b.dataset.shWay != null || b.dataset.shPick != null)) {
      const way = Number(b.dataset.shPick ?? b.dataset.shWay)
      if (b.dataset.shPick != null) {
        if (!['ports', 'gates'].some((k) => shine.options[k].some((row) => row.other === way)))
          return
        shine.other = way
      } else if (way !== shine.origin && way !== shine.other) return
      return compareLight(way, shine.lock)
    }
    if (b.dataset.sunOrder && object.type === 'star') {
      const order = b.dataset.sunOrder
      if (!['au', 'range', 'direct'].includes(order)) return
      sunOrder = order
      const list = el('.sun-sites')
      list.outerHTML = sunSites(field, order)
      el(`[data-sun-order="${order}"]`)?.focus({ preventScroll: true })
      return
    }
    if (b.dataset.switchSun != null) {
      const way = +b.dataset.switchSun
      if (!wayAt(stars[field.id], way) || object.type !== 'star') return
      anchor = null
      dialog.classList.remove('ob-read')
      track(field.id, way, 'sun')
      el('.ob-film').focus({ preventScroll: true })
      el('.ob-data').scrollTop = 0
      return
    }
    if (remote && b.dataset.farMode) return takeRemote(b.dataset.farMode)
    if (remote && b.dataset.farPick) return takeRemote(b.dataset.fit, b.dataset.farPick)
    const { opt, family, object: key } = b.dataset
    if (opt) return operate(opt)
    if (family) {
      tab = family
      el('.ob-specimens').scrollTop = 0
      list()
      return
    }
    if (key) {
      if (b.closest('.ob-link')) {
        dialog.classList.remove('ob-read')
        el('.ob-film').focus({ preventScroll: true })
      }
      return choose(key)
    }
  })
  // Changing observers or the pinned reference replaces the focused row.
  // Keep shortcuts scoped to the open dialog even when focus falls to body.
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!active() || s.lensDesk?.active()) return
      ev.stopPropagation()
      const key = ev.key.toLowerCase()
      if (key === 'escape' || key === '/') {
        ev.preventDefault()
        return exitLens()
      }
      if (
        ev.target.matches('input,select') ||
        ev.isComposing ||
        ev.metaKey ||
        ev.altKey ||
        ev.ctrlKey
      )
        return
      const op = {
        n: 'subpoint',
        c: 'shine',
        g: 'far',
        r: 'fit',
        b: 'resolve',
        p: 'ship',
        l: 'limb',
        f: 'full',
        h: 'mark',
        '+': 'plus',
        '=': 'plus',
        '-': 'minus',
        1: 'wide',
      }[key]
      if (op) {
        ev.preventDefault()
        return operate(op)
      }
      if (key.startsWith('arrow')) {
        ev.preventDefault()
        const candidates = field.all.filter((q) => tab === 'all' || q.type === tab)
        if (!candidates.length) return
        const delta = ['arrowup', 'arrowleft'].includes(key) ? -1 : 1
        choose(
          candidates[(candidates.indexOf(object) + delta + candidates.length) % candidates.length]
            .key,
        )
      }
    },
    true,
  )
  function windowTarget(reading) {
    if (active()) return
    const { id, way, hit } = reading
    show(id, way, hit.q.way, '', hit.q.key)
    if (!active() || object.key !== hit.q.key) return
    windowMark = reading
    if (hit.ring && !rings) operate('rings')
    else info()
    invalidate()
  }
  function star(id, way, target, live) {
    if (target !== id && stars[target]) show(id, way, -1, '', 'r' + target, live, target)
  }
  function receipt(sample) {
    const key = sample.expect.key
    show(
      sample.id,
      sample.to,
      -1,
      '',
      key,
      true,
      key.startsWith('r') ? Number(key.slice(1)) : null,
      sample,
    )
  }
  function receiver(id, way, target) {
    if (active() || gateDest(stars[id], way) !== target) return
    star(id, way, target, false)
    if (active()) toggleRemote()
  }
  // Keep the origin of the flight view. Approach the body and its
  // reticle together, or the foreground disc if it covers the beacon.
  // A free-space gate can have no nearby disc to set the angular scale.
  function beacon(id, from, way, ship) {
    if (active()) return
    const key = 'w' + way
    show(id, from, way, '', key, ship)
    if (!active() || object.key !== key || !site) return
    if (!site.dark && !object.shadow && pose.cone === standardCone) {
      before = { ...pose }
      remember = true
      slew({ ...site.fit }, 1450)
    } else if (pose.cone < standardCone) {
      const to = { ...pose }
      pose = { yaw: object.yaw, pitch: object.pitch, cone: standardCone }
      slew(to, 1100)
    }
  }
  function subpoint() {
    if (active() || !s.scene || !s.self) return
    const id = s.scene.sector.id,
      way = orbitOf(s)
    const reading = observed(id, way)
    if (!reading) return
    const key = reading.reference.home
    const q = reading.reference.byKey.get(key)
    if (!q || !subpoints(reading.reference, q).some((p) => p.site.way === way)) return
    show(id, way, -1, 'sights', key, true)
    if (active()) pointAtGround(way)
  }
  return { show, active, close, sync, star, receipt, receiver, beacon, subpoint, windowTarget }
}
