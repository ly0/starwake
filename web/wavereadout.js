import { vehicleSpec } from './capspec.js'
import { icon, escapeHTML as esc } from './icons.js'
import { gateDest, stars, orbitalCode } from './galaxy.js'
import { separation, KM_AU } from './astrometry.js'
import { limitName, openings, beaconTitle, rangeCeiling } from './beam.js'
import { crewTotal, comparePulse } from './reception.js'
import { craft } from './timetable.js'
import { delta, distance } from './orbitalframe.js'
import { scanRows, passDetail } from './passscan.js'
const modes = ['实测', '航标', '对照', '沿程']
const choose = (key, text, title = '') =>
  `<button type="button" data-wave="${key}" title="${esc(title)}">${text}</button>`
const heading = (tag, n) => `<h5>${tag}<span>${n}</span></h5>`
export const widthName = (angle) => (angle === 3600 ? '全向' : angle / 10 + '°')
export const stamped = (ms) => new Date(ms).toTimeString().slice(0, 8)

export function receiverBody(name, sites, pass) {
  const options = sites
    .slice()
    .sort(
      (a, b) =>
        ({ gate: 1, station: 2, landmark: 3 })[a.kind] -
        { gate: 1, station: 2, landmark: 3 }[b.kind],
    )
  return `<header class="lw-bar">${icon('radar', 20)}<b>长波测向</b><span>${esc(name)}</span><small>Shift D</small>${choose('close', icon('close', 16), '关闭 · Esc')}</header>
 <div class="lw-main">
 <section class="lw-echo">
  <div class="lw-heading">
   <span class="ls-caption"></span>
   <label>指向<select aria-label="测向航标" data-fix><option value="-1">自定方位</option>${options.map((q) => `<option value="${q.i}">${esc(q.title)}　${separation(q.km / KM_AU)}</option>`).join('')}</select></label>
   <div class="lw-pair">${choose('volume', '轨道', '三维等比例测向图')}${choose('axial', '沿轴', '查看不同目标与波束轴的夹角')}</div>
   ${choose('reset', icon('focus', 14), '重置取景 · 双击图面')}
  </div>
  <div class="lw-graph">
   <canvas aria-label="测向图，点航标调整方向，拖动旋转，滚轮缩放" tabindex="0"></canvas>
   <div class="lw-help" hidden></div>
   <div class="lw-zoom">${choose('in', '＋', '放大')}${choose('out', '−', '缩小')}</div>
  </div>
  <div class="lw-tuner">
    <div class="lw-limit"><label>量程<input type="number" inputmode="decimal" aria-label="测向量程" data-span min="0" step="any"></label>
     ${choose('unit', 'AU', '在公里和天文单位间切换')}
     <input type="range" min="0" max="10000" step="1" data-radius aria-label="量程滑杆">
     <div class="lw-pair" aria-label="常用量程 AU">${[1, 6, 12, 24].map((n) => `<button data-distance="${n}" title="${n} AU">${n}</button>`).join('')}</div><small>AU</small>
    </div>
    <div class="lw-angle"><span>张角</span><div>${openings.map((n) => `<button data-width="${n}">${widthName(n)}</button>`).join('')}</div></div>
    <div class="lw-axis" hidden><label>方位 <input data-yaw type="range" min="0" max="3599" step="1" aria-label="方位角"></label><label>仰角 <input data-pitch type="range" min="-900" max="900" step="1" aria-label="仰角"></label></div>
  </div>
  <div class="ls-scrub">
   <div><button data-wave="older" title="上一次取样" aria-label="上一次取样">‹</button>
   <input type="range" min="0" step="1" data-scrub aria-label="沿程测向回放">
   <button data-wave="newer" title="下一次取样" aria-label="下一次取样">›</button>
   <button data-wave="backLive">当前船位</button></div>
   <div><time></time><span></span><b></b></div>
  </div>
 </section>
 <section class="lw-panel">
  <div class="lw-acquire">
   ${choose('fire', icon('scan', 16) + '<span>测向</span>', '读取一次当前航区信号 · 空格')}
   ${choose('cycle', icon('repeat', 15) + ' 连续', '开启后每次复位自动测向，关闭仪器即停止')}
   <div class="lw-stamp" role="status"></div>
  </div>
  <div class="lw-tabs">${modes
    .slice(0, pass ? 4 : 3)
    .map((t, i) => `<button data-type="${i}">${t}<small></small></button>`)
    .join('')}</div>
  <div class="lw-list"></div>
  <section class="lw-card"></section>
 </section>
 </div>
 <footer class="lw-foot"><span></span><small>点航标调向 · 拖动转图 · 滚轮缩放</small></footer>`
}

const deltaName = (n) => (n > 0 ? '+' + n : String(n))
const spot = (entry, q) => (entry === q.i ? 'selected' : '')
function compare(m) {
  const a = m.history[0]
  if (!a || !m.history[1])
    return '<p>测向两次后，可以在这里对比两份回报。试着把量程从 12 AU 缩到 6 AU。</p>'
  const b = m.history[1],
    diff = comparePulse(a, b)
  const summary = (z) =>
    `<div class="lw-summary"><time>${stamped(z.sampled)}</time><span>${z.angle === 3600 ? '全向' : z.aim < 0 ? '自定方位' : esc(beaconTitle(z.system, z.aim))}</span><small>${limitName(z.rangeKm)} · ${widthName(z.angle)}</small></div>`
  const ids = (entries) =>
    entries
      .map((i) => beaconTitle(a.system, i))
      .map(esc)
      .join('、')
  return (
    summary(b) +
    summary(a) +
    (a.ride || b.ride
      ? heading('两次取样的船位相距', separation(distance(delta(a.eye, b.eye)) / KM_AU))
      : '') +
    `<p>${diff.same ? '同一设置。班轮和本舰移动都可能改变回报。' : '两次指向、张角或量程有变化。回报差异可能来自设置。'}</p>` +
    heading('舰船信号', deltaName(diff.diff)) +
    `<p>匿名舰船　${crewTotal(b)} → ${crewTotal(a)}　·　公开班轮　${b.traffic.length} → ${a.traffic.length}${diff.gain.length ? '<br>新收到　' + diff.gain.join('、') : ''}${diff.lost.length ? '<br>未再收到　' + diff.lost.join('、') : ''}</p>` +
    heading('航标变化', deltaName(a.beacons.length - b.beacons.length)) +
    `<p>${diff.entrants.length ? '新收到　' + ids(diff.entrants) + '<br>' : ''}${diff.leaves.length ? '未再收到　' + ids(diff.leaves) : diff.entrants.length ? '' : '航标列表无变化'}</p>`
  )
}

function shipList(m, catalog) {
  const s = m.history[0]
  const count = crewTotal(s)
  return (
    heading('匿名舰船', count) +
    (s.crews.length
      ? s.crews
          .map(
            (v) =>
              `<div class="lw-crew">${icon('ship', 16)}<b>${esc(vehicleSpec(catalog, v.class).name)}</b><span>航区内 ${v.anchored}</span><span>折航中 ${v.crossing}</span></div>`,
          )
          .join('')
      : '<p>未收到其他驾驶员的信号。</p>') +
    (m.traffic.length
      ? heading('公开班轮', m.traffic.length) +
        m.traffic
          .map(
            (q) =>
              `<button class="lw-row ${m.code === q.line.code ? 'selected' : ''}" data-line-code="${q.line.code}">${icon('trader', 15)}<b>${craft(q.line)}</b><small>${q.trace.status}</small><em>${separation(m.beam.measure(q.point).km / KM_AU)}</em></button>`,
          )
          .join('')
      : '')
  )
}
function beaconRows(m, all) {
  const parts = []
  const shown = m.sites.filter((q) => all || m.shown.has(q.i))
  for (const [type, name] of [
    ['gate', '星门'],
    ['station', '空间站'],
    ['landmark', '巡天台与轨道设施'],
  ]) {
    const list = shown.filter((q) => q.kind === type)
    if (!list.length) continue
    parts.push(heading(name, list.length))
    for (const q of list) {
      const n = q.i
      const status = !q.inside
        ? '超量程'
        : !q.onAxis
          ? '偏轴'
          : m.live && m.shown.has(n)
            ? '命中'
            : '范围内'
      parts.push(`<button class="lw-row ${m.code ? '' : spot(m.focus, q)}" data-site="${n}" data-state="${status}" title="${esc(q.title)} · ${status} · 偏轴 ${q.bearing.toFixed(3)}°">
    ${icon(q.kind, 15)}<b>${esc(q.title)}</b><small>${all ? status : orbitalCode(stars[m.id], n)}</small><em>${separation(q.km / KM_AU)}</em></button>`)
    }
  }
  return (
    parts.join('') ||
    '<p>当前指向与量程没有收到远处的航标。可以在「航标」中换一个目标，或选择全向。</p>'
  )
}
export function listing(m, catalog) {
  if (m.tab === 3 && m.pass) return scanRows(m)
  if (m.tab === 2) return compare(m)
  if (m.tab === 1) return beaconRows(m, true)
  if (!m.live) return '<p>设置已更改。点击「测向」读取新回报，或开启连续接收。</p>'
  return shipList(m, catalog) + beaconRows(m, false)
}
export function counts(m) {
  const d = m.history[0]
  return [
    m.live ? d.traffic.length + d.beacons.length + crewTotal(d) : '—',
    m.sites.length,
    m.history.length ? Math.min(2, m.history.length) : '',
    ...(m.pass ? [m.pass.rows.length] : []),
  ]
}
export function selectedCard(m) {
  if (m.tab === 3 && m.pass) return passDetail(m)
  const t = m.traffic.find((q) => q.line.code === m.code)
  if (t) {
    const q = t.trace
    return `<h4>${icon('trader', 16)}${craft(t.line)}<small>${q.status}</small></h4>
   <p>${esc(q.nodes[0].name)} → ${esc(q.nodes.at(-1).name)}</p>
   <div>${choose('schedule', '查看时刻表')}</div>`
  }
  const q = m.sites.find((t) => t.i === m.focus)
  if (!q) return '<p>图中点选航标，或以自定方位调整波束。回报不含其他驾驶员的姓名与坐标。</p>'
  const host = stars[m.id]
  const dest = gateDest(host, q.i)
  const within = q.inside
    ? q.onAxis
      ? '在波束内'
      : '偏离波束'
    : q.km > rangeCeiling
      ? '超过 24 AU'
      : '超出量程'
  const verb = dest != null ? '只到门前' : q.kind === 'station' ? '只到站外' : '折航'
  return `<h4>${icon(q.kind, 16)}<b>${esc(q.title)}</b><small>${separation(q.km / KM_AU)}</small></h4>
 <p>${orbitalCode(host, q.i)}　·　${within}　·　偏轴 ${q.bearing.toFixed(2)}°</p>
 <div>${choose('point', '指向测量', '将波束对准此航标并申请一次测量')}
 ${q.km <= rangeCeiling ? choose('fit', '适配', '按选中航标的直距调整量程并对准') : ''}
 ${!m.flying && q.kind !== 'landmark' ? choose('plan', '落点', '选择进入本地航区的方向和距离') : ''}
 ${m.flying ? '' : choose('travel', verb, '折航到此航标，抵达后停船')}</div>`
}
