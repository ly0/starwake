import { adjustedLeg } from './propulsion.js'
// Personal coordinates are not shared chart objects. The browser can
// choose an entry; only the server's stored measurement can move the ship.
import { button, go } from './controls.js'
import { icon, escapeHTML as esc } from './icons.js'
import { loc } from './ui.js'
import { midRoute, inDeep, stars, orbitalCode, groups, regions } from './galaxy.js'
import { orbitOf, underway, foldCost, bearingName, leg, legAtDistance, KM_AU, KM_LY, separation } from './astrometry.js'
import { liftOf } from './spatial.js'
import { transmitted } from './arrivalview.js'
import { flyby, localPin, pinSeparation } from './pinframe.js'
import { night, isolated, realmOf, reachClass, realmName, reaches, railRoute } from './reach.js'
import { midSpan } from './markcourse.js'
import { renderPin } from './pinplot.js'
import { canSlipTo, markWay, onMark, pinLocation, markTime, markFields, sameFix } from './mooring.js'

const book = (s) => s.brief.career.markers || []
const signed = (z) => (z > 0 ? '+' : '') + z.toFixed(2)
const formatKm = (km) => (km < 0.9995 ? Math.round(km * 1000) + ' m' : km.toFixed(2) + ' km')
const coordinates = (q) =>
  `X ${transmitted(q.x).toFixed(2)}　Y ${transmitted(q.y).toFixed(2)}　Z ${signed(transmitted(liftOf(q)))} km`
const viewName = (s, q) => bearingName(s, markWay(q), q.id)
const identify = (q) => JSON.stringify([q.id, markWay(q), q.x, q.y, liftOf(q), q.name])
function selectPin(s, v) {
  const marks = book(s)
  const index = v.pin === -1 || !marks.length ? -1 : marks[v.pin] ? v.pin : marks.length - 1
  const current = {
    id: s.scene.sector.id,
    orbit: orbitOf(s),
    x: s.me.x,
    y: s.me.y,
    z: liftOf(s.me),
    name: '本舰位置',
  }
  return { marks, index, current, fix: index === -1 ? current : marks[index] }
}
function reading(s, q, there, here) {
  const local = realmOf(q.id,there.way) === realmOf(here.id,here.way)
  if(!local&&(isolated(there.way)||isolated(here.way))) return {local,same:false,viaRift:true,label:'需经虫洞',detail:'扫描并穿过通往该星系的虫洞'}
  const same = local && markWay(q) === here.way
  if (underway(s)) return { label: '航行中', detail: '抵达后更新', same, local }
  const km = pinSeparation(here, there)
  if (same)
    return {
      same,
      local,
      label: formatKm(km),
      detail:
        onMark(q, s.me) && !s.self.docked
          ? '已在航标处'
          : s.self.docked
            ? '离港后前往'
            : '常规推进 · 约 ' + markTime(km, s.self.maxSpeed, s.brief?.stats?.drive).toFixed(1) + ' s',
    }
  if (!local)
    return { same, local, label: (km / KM_LY).toFixed(3) + ' 光年', detail: '星际直距 · 需经星门' }
  const drive = s.brief?.stats?.drive
  const near = (inDeep(here.way) || inDeep(there.way)) && km < 2048
  const trip = adjustedLeg(
    near ? legAtDistance(km / KM_AU, s.self.class, drive) : leg(q.id, here.way, there.way, s.self.class),
    drive,
  )
  if (trip.tooClose) {
    return {
      same, local, tooClose: true,
      label: km > 149.99 ? (Math.floor(km * 1000) / 1000).toFixed(3) + ' km' : formatKm(km),
      detail: '距离不足 150 km，无法折航',
    }
  }
  return {
    same,
    local,
    label: separation(km / KM_AU),
    detail:
      '折航 · ' +
      trip.time.toFixed(1) +
      ' s' +
      (there.way ? ' · ' + foldCost(s, there.way) + ' 电容' : ''),
  }
}
function pinList(s, ref) {
  const { index, marks } = ref
  const list = marks
    .map((q, i) => {
      const place = localPin(q, s.catalog)
      const r = reading(s, q, place, ref.origin)
      return { i, q, place, r }
    })
    .reverse()
  return (
    list
      .map(
        ({
          i,
          q,
          place,
          r,
        }) => `<button data-key="pin-${i}" class="markerrow" data-index="${i}" data-do="chooseMark" aria-pressed="${i === index}" title="${esc(q.name)}　${coordinates(q)}">
    <i>${icon(place.gate ? 'gate' : place.port ? 'station' : 'landmark', 17)}</i>
    <span><b>${esc(q.name)}</b><small>${esc(viewName(s, q))}</small></span>
    <span><em>${r.label}</em><small>${r.same ? '本航区' : r.local ? '本星系' : night(place.way)?esc(realmName(stars[q.id],place.way)):loc(q.id)}</small></span>
 </button>`,
      )
      .join('') ||
    `<div class="pin-empty">${icon('flag', 25)}<b>保存第一次测量</b><p>在门上方、港口外或天体旁停下，给当前位置起个名字。稍后可以从另一个航区返回这里。</p></div>`
  )
}
export function pinGraphic() {
  return `<section class="pin-graphic">
   <div class="pin-lens" data-persist>
     <canvas tabindex="0" aria-label="航标空间位置，拖动旋转，滚轮缩放"></canvas>
     <div class="pin-lenses" role="group" aria-label="航标视角">
       <button data-pin-mode="leg" hidden>航段</button><button data-pin-mode="globe">立体</button><button data-pin-mode="top">俯视</button><button data-pin-mode="section">侧视</button>
     </div>
     <div class="pin-zoom"><button data-pin-scale="1.3" title="放大">＋</button><button data-pin-scale="0.76923" title="缩小">−</button></div>
   </div>
 </section>`
}
function detail(s, v, ref) {
  const { index, fix: q, origin } = ref
  const site = localPin(q, s.catalog),
    { id, way, n } = site,
    a = stars[id]
  const deep = midRoute(a, way),
    spanInfo = deep ? midSpan(site) : null
  const ship = index === -1
  const address = esc(viewName(s, q))
  const r = reading(s, q, site, origin)
  const where = night(way)?`虫洞空间　/　C${reachClass(id,way)}　/　${esc(realmName(a,way))}`:`${regions[a.region].name}　/　${groups[a.group].name}　/　${loc(id)}`
  const current = s.self.docked
    ? '已停靠'
    : underway(s)
      ? '航行中'
      : s.self.action === 'idle'
        ? '已停船'
        : '机动中'
  const target = deep||reaches(way) ? '航区原点' : site.gate ? '门心' : site.port ? '停靠信标' : '设施信标'
  const attribute = { index, check: identify(q) }
  const data = (tag, val, sub) =>
    `<div><small>${tag}</small><strong>${val}</strong><span>${sub}</span></div>`
  const bearing = !site.km ? '同位' : site.bearing == null ? '垂直轴' : site.bearing.toFixed(1) + '°'
  const pitch = site.km ? (site.pitch > 0 ? '+' : '') + site.pitch.toFixed(1) + '°' : '—'
  const exact = Math.hypot(q.x - site.hub.x, q.y - site.hub.y, liftOf(q) - liftOf(site.hub))
  const span = site.halo
    ? exact <= site.halo
      ? site.gate
        ? '在通行范围内'
        : '在停靠范围内'
      : '距边界 ' + formatKm(exact - site.halo)
    : deep||reaches(way)
      ? '深空参考系'
      : '固定设施'
  const fixed = ship ? '飞行状态' : r.same ? '距本舰' : r.local ? '本星系直距' : '跨星系直距'
  const rail = r.local ? railRoute(orbitOf(s),way) : ''
  const disabled = r.tooClose
    ? '不足 150 km'
    : rail === 'rail'
      ? '需经加速轨道'
      : r.viaRift
        ? '需先穿越虫洞'
        : underway(s)
          ? '航行中'
          : r.same && onMark(q, s.me) && !s.self.docked
            ? '已在航标处'
            : ''
  const verb =
    disabled ||
    (r.same
      ? s.self.docked
        ? '离港后前往'
        : '前往坐标'
      : r.local
        ? s.self.docked
          ? '离港后折航'
          : rail==='entrance'?'跃迁至入口':'折航到航标'
        : '规划至航标')
  const jump = !ship && canSlipTo(s, q)
  const short = s.self.energy < 35
  const pass = jump ? flyby(site.vector(s.me), site.n, s) : null
  const warning =
    pass && site.halo && pass.u > 0 && pass.u < 1 && pass.km <= site.halo
      ? site.gate
        ? '飞越门区，不会过门'
        : '飞越站区，不会停靠'
      : ''
  const row = ship
    ? ''
    : `<div class="pin-actions${jump ? ' pin-direct' : ''}">
   ${jump ? button('slipMark', icon('send', 15) + (short ? '需 35 能量' : '定点滑跃 · ' + (s.self.speed || s.self.boost ? '校准后约 ' + pass.duration.toFixed(1) + ' s' : '约 ' + pass.total.toFixed(1) + ' s')), { ...attribute, title: short ? undefined : '直达个人航标，至少 150 km，消耗 35 能量。校准时按空格取消。' }, 'primary pin-go', short ? '能量不足' : '') : ''}
   ${button('moveMark', jump ? '常规推进' : icon(r.local ? 'send' : 'map', 16) + verb, attribute, jump ? 'small' : 'primary pin-go', disabled)}
   ${r.local&&!isolated(way) ? button('chartMark', '航线', attribute, 'small') : ''}
   ${s.fleet?.code&&!r.viaRift ? go('fleet', icon('fleet', 14) + ' 会合', { tab: 'meeting', pin: index }, 'small') : ''}
   ${button('changeMark', '改名', attribute, 'small')}
   ${button('removeMark', '删除', attribute, 'small text')}
 </div>`
  const rename = !ship && v.editing === identify(q)
  const actions = rename
    ? `<form data-key="rename${index}" class="pin-edit" data-form="pinName"><input aria-label="航标新名称" id="pinTitle" autocomplete="off" maxlength="24" required value="${esc(q.name)}"><button type="submit" class="btn primary small">保存名称</button>${button('chooseMark', '取消', { index }, 'small text')}</form>`
    : row
  return `<header class="pin-title">
   <span>${icon(ship ? 'location' : 'flag', 23)}</span><div><small>${where}</small><h3>${ship ? '本舰位置' : esc(q.name)}</h3></div>
   <div><b>${address}</b><small>${orbitalCode(a, way)}　·　${site.gate ? '星门' : site.port ? '空间站' : deep ? '途中位置' : reaches(way)?'信号坐标':'轨道设施'}</small></div>
 </header>
 ${pinGraphic()}
 <section class="pin-stats">
 ${data(fixed, ship ? current : r.label, ship ? '空间坐标 · km' : r.detail)}
 ${deep ? spanInfo.km.map((x, i) => data('距' + spanInfo.names[i], separation(x / KM_AU), i ? '航段右端' : '航段左端')).join('') + data('距主星', separation(spanInfo.solar / KM_AU), '航线偏移 ' + formatKm(spanInfo.pos.offset)) : data('距' + target, formatKm(site.km), span) + data('离面高度', signed(n[2]) + ' km', '平距 ' + formatKm(site.run)) + (warning ? data('预计 ' + pass.t.toFixed(1) + ' s · 距' + target, formatKm(pass.km), warning) : data('相对' + target, bearing, site.km ? '仰角 ' + pitch : '与信标重合'))}
 </section>
 <footer class="pin-info">
 <div><strong>${ship ? '当前' : '保存'}坐标</strong><span>${coordinates(q)}</span>${jump ? '<small class="pin-cost">≥ 150 km　消耗 35 能量</small>' : ''}</div>
 ${actions || '<small>点「保存航标」记录当前坐标。</small>'}
 </footer>`
}
export function pinBoard(s, v) {
  const ref = selectPin(s, v)
  ref.origin = localPin(ref.current, s.catalog)
  const { marks, index, current } = ref
  const invalid = underway(s) || marks.length >= 32
  const flag = index < 0
  const mode = underway(s)
    ? '折航途中可在驾驶舱按 Shift+B'
    : marks.length >= 32
      ? '已达 32 个航标上限'
      : '命名当前坐标'
  const form = `<form class="pin-entry" data-form="marker">
  <input id="markName" maxlength="24" required autocomplete="off" placeholder="${mode}" aria-label="航标名称" ${invalid ? 'disabled' : ''}>
  <button type="submit" class="btn primary" ${invalid ? 'disabled' : ''}>${icon('plus', 16)}保存航标</button></form>`
  return `<div class="pinboard">
 <section class="pin-desk">
   <button class="pin-current" data-do="chooseMark" data-index="-1" aria-pressed="${flag}">
    <span>${icon('location', 18)}<b>本舰位置</b><small>Shift B</small></span>
    <strong>${esc(viewName(s, current).startsWith(loc(current.id)) ? viewName(s, current) : loc(current.id) + ' · ' + viewName(s, current))}</strong>
    <small>${underway(s) ? '抵达目标航区后刷新' : coordinates(current)}</small>
   </button>
   ${form}
   <div class="pin-bank"><b>${icon('flag', 14)}快捷航标</b><small>${marks.length} / 32</small>${s.features?.workshop?go('map','航标库',{tab:'locations',...(index>=0?{bookPane:'new',importIndex:index}:{})},'small text'):''}</div>
   <div class="pin-list">${pinList(s, ref)}</div>
 </section>
 <section class="pin-detail">${flag && underway(s) ? '<div class="pin-empty">抵达后可读取本舰坐标。折航途中可在驾驶舱按 Shift+B 记录深空航标。</div>' : detail(s, v, ref)}</section>
 </div>`
}
export function mountPin({ s, v, update }) {
  const canvas = document.querySelector('#content .pin-lens canvas')
  if (!canvas) return
  const { fix, index, marks, current } = selectPin(s, v)
  const site = localPin(fix, s.catalog)
  const here = !underway(s) && site.id === current.id && site.way === current.orbit
  const peers = marks.flatMap((p, i) =>
    i !== index && p.id === site.id && markWay(p) === site.way
      ? [{ name: p.name, index: i, v: site.vector(p) }]
      : [],
  )
  const me = here ? site.vector(s.me) : null
  const pass = me && canSlipTo(s, fix) ? flyby(me, site.n, s) : null
  const model = {
    site,
    peers,
    here,
    me,
    pass,
    present: here && onMark(fix, s.me),
    saved: index !== -1,
  }
  renderPin(canvas, model, s, (i) => update({ pin: i, editing: null }))
}
export function actPin(op, d, { s, open, route, close, update, confirm, commit, toast }) {
  const marks = book(s),
    i = +d.index,
    q = marks[i]
  if (op === 'chooseMark') return update({ pin: i, editing: null })
  if (!q || d.check !== identify(q)) return toast('航标列表已更新，请重新选择')
  const fields = markFields(q, i, i)
  if (op === 'removeMark')
    return confirm(
      '删除个人航标',
      '确认删除「' + q.name + '」？',
      () => {
        commit({ op: 'bookmark', mode: 'remove', ...fields })
        update({ pin: Math.max(-1, i - 1), editing: null })
      },
      '删除',
    )
  if (op === 'changeMark') {
    update({ editing: d.check })
    document.querySelector('#pinTitle')?.select()
    return
  }
  if (op === 'slipMark') {
    if (!canSlipTo(s, q)) return toast('定点滑跃需要同航区内至少 150 km 外的个人航标')
    if (s.self.energy < 35) return toast('定点滑跃需要 35 点能量')
    if (route.active()) route.cancel()
    s.pinSlip = { ...q }
    close()
    return commit({ op, ...markFields(q, i, markWay(q)) })
  }
  if((isolated(markWay(q))||isolated(orbitOf(s)))&&realmOf(q.id,markWay(q))!==realmOf(s.scene.sector.id,orbitOf(s)))return toast('需先穿越虫洞')
  if(op==='moveMark' && q.id===s.scene.sector.id && railRoute(orbitOf(s),markWay(q))==='rail') return toast('无法跃迁至同一死亡空间的其他房间')
  const finish = pinLocation(s, i)
  if (!finish) return toast('请重新选择航标')
  if (op === 'chartMark' || q.id !== s.scene.sector.id)
    return open('map', { tab: 'planner', item: q.id, arrival: finish })
  if (op === 'moveMark') {
    if (underway(s)) return toast('抵达后才能开始航行')
    close()
    route.start([], true, finish)
  }
}
export function savePin(form, { s, v, commit, update, toast }) {
  const { fix, index } = selectPin(s, v)
  if (form === 'pinName') {
    const name = document.querySelector('#pinTitle').value.trim()
    if (!name || v.editing !== identify(fix) || !sameFix(book(s)[index], fix))
      return toast('请输入新的航标名称')
    commit({ op: 'bookmark', mode: 'rename', ...markFields(fix, index, index), target: name })
    update({ editing: null })
  } else if (form === 'marker') {
    const input = document.querySelector('#markName')
    const note = input.value.trim()
    if (!note || underway(s) || book(s).length >= 32) return toast('请在抵达后保存有效位置，最多 32 处')
    commit({ op: 'bookmark', mode: 'add', note })
    input.value = ''
    update({ pin: null, editing: null })
    const list = document.querySelector('.pin-list')
    if (list) list.scrollTop = 0
  }
}
