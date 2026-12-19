import { escapeHTML as esc, icon } from './icons.js'
import { stars, gateDest, gateSite, bodyCode, inDeep } from './galaxy.js'
import { stripChoices } from './flightstrip.js'
import { angle, fieldAt, lens } from './parallax.js'
import { incidentLight, fluxLabel } from './solarflux.js'
import { solarExposure } from './daylight.js'
import { sunPercent } from './daybook.js'
import { obscuredPath, ringMatte } from './solardisc.js'
import { planetshine } from './planetshine.js'
import { separation, KM_AU } from './astrometry.js'
import { placeName } from './lightyear.js'

const guide =
  '这颗天体的反照光强度，相对于此处无遮挡的恒星直射光。接收面正对各自的光源。按地表材质估算。'
const superscripts = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export function ratioText(flux) {
  if (!flux) return '0%'
  const f = flux * 100
  if (f >= 0.001) return Number(f.toPrecision(3)) + '%'
  const [mantissa, power] = f.toExponential(2).split('e-')
  return Number(mantissa) + '×10⁻' + [...power].map((v) => superscripts[v]).join('') + '%'
}
const sample = (field, body) => {
  const reading = planetshine(field).sources.find((item) => item.body.key === body.key)
  return reading?.flux ?? 0
}
const canRead = (q) => q.type === 'planet' || q.type === 'moon' || q.type === 'star'
export function lightButton(field, body) {
  if (!canRead(body)) return ''
  const dark = field.light.spectral === 5
  const lock = inDeep(field.way)
  if (body.type === 'star') {
    if (lock) return ''
    return `<button class="sh-open" type="button" data-opt="shine" aria-keyshortcuts="C" style="--disc:${body.tint}" title="按同一倍率从两处航标观测主星 [C]">
    <span>${icon('optical', 14)}同一颗主星</span><em>站门对照 ${icon('right', 13)}</em></button>`
  }
  const tag = lock ? 'div' : 'button'
  const n = sample(field, body)
  return `<${tag} class="sh-open" ${lock ? '' : 'type="button" data-opt="shine" aria-keyshortcuts="C"'} style="--disc:${body.tint}" title="${dark ? '黑洞星系无恒星光球。可比较天体大小。' : guide}${lock ? '' : '　[C] 站门对照'}">
   <span>${icon('siphon', 14)}反照光 <b data-reflect="${n}">${dark ? '无光球' : ratioText(n)}</b></span>
   ${lock ? '' : '<em>站门对照 ' + icon('right', 13) + '</em>'}
 </${tag}>`
}

export function lightComparison(field, q) {
  if (!canRead(q) || inDeep(field.way)) return null
  const { id, way } = field
  const options = stripChoices(id, way)
  const alternate = options[options.first][0]
  if (!alternate) return null
  const pair = {
    id,
    origin: way,
    other: alternate.other,
    key: q.key,
    lock: true,
    options,
    sites: new Map(),
  }
  pair.read = (v) => {
    if (pair.sites.has(v)) return pair.sites.get(v)
    const a = stars[id],
      chart = fieldAt(id, v)
    const body = chart.byKey.get(pair.key)
    const name = placeName(id, v),
      gate = gateDest(a, v)
    const title =
      gate != null ? stars[gate].name.replace(/星系$/, '') + '门' : name.split(' · ').at(-1)
    const site = {
      way: v,
      name,
      title,
      body,
      flux: body.type === 'star' ? 0 : sample(chart, body),
      sun: body.type === 'star' ? incidentLight(chart) : null,
      foreground: body.type === 'star' ? solarExposure(chart).list : null,
      gate: gate != null,
      where: gate != null ? gateSite(a, v) : v >= 5 || v === 0 ? bodyCode(a.ways[v]) : '',
      scale: Math.tan(body.half),
      centre: separation(body.distance / KM_AU),
      span: angle(body.half * 2),
    }
    pair.sites.set(v, site)
    return site
  }
  return pair
}

// In the centered image r = tan(view angle)/tan(angular radius).
// Let l=sqrt(1-r^2), s=sin(angular radius). A point's surface normal
// towards us is (l+s)/(1+s*l), towards image right x*sqrt(1-s^2)/(1+s*l).
// Solve the zero of N dot light per scanline, then rotate in the same
// tangent basis as the telescope at the site's own bearing.
export function outline(body) {
  const c = body.phase,
    s = body.radius / body.distance,
    side = Math.sqrt(1 - c * c)
  const horizontal = side * Math.sqrt(1 - s * s)
  const lit = (x, y) => c * (Math.sqrt(Math.max(0, 1 - x * x - y * y)) + s) + horizontal * x > 0
  const limb = [],
    edge = []
  for (let i = 0; i <= 120; i++) {
    const y = Math.sin(Math.PI * (i / 120 - 0.5))
    const right = Math.sqrt(1 - y * y)
    if (!lit(right, y)) continue
    let a = -right,
      b = right
    if (!lit(a, y)) {
      for (let j = 0; j < 13; j++) {
        const m = (a + b) / 2
        if (lit(m, y)) b = m
        else a = m
      }
    }
    limb.push(right.toFixed(4) + ',' + y.toFixed(4))
    edge.push(a.toFixed(4) + ',' + y.toFixed(4))
  }
  return limb.length ? 'M' + limb.concat(edge.reverse()).join('L') + 'Z' : ''
}
function discs(first, second, dark) {
  const max = Math.max(first.scale, second.scale)
  const draw = (v, i) => {
    const x = i ? 176 : 56,
      r = (35 * v.scale) / max
    const tone = i ? '#eebc73' : '#75deda'
    const star = v.body.type === 'star'
    const path = dark || r < 0.6 || v.body.shadow?.full || star ? '' : outline(v.body)
    const [east, north] = star
      ? [0, 1]
      : lens(v.body.yaw, v.body.pitch, 1, 1, 1).local(v.body.light)
    const spot =
      !star || r < 0.6 || !v.sun?.fraction
        ? ''
        : `<circle r="${r}" fill="url(#sh-solar)"/>${ringMatte(v, r)}<path transform="scale(${r})" d="${obscuredPath(v)}" fill="#07111d"/>`
    const bearing = (Math.atan2(-north, east) * 180) / Math.PI
    return `<g transform="translate(${x},47)" data-sh-radius="${r}">
      <path d="M-49,0h98M0,-42v84" stroke="#b7dcf81f" fill="none"/>
      <path d="M-44,-2v4M44,-2v4M-2,-40h4M-2,40h4" stroke="${tone}" opacity=".66"/>
      ${
        r < 0.6
          ? `<path d="M-4,0h8M0,-4v8" stroke="${tone}" fill="none"/>`
          : `
      <circle r="${r}" stroke="${tone}" stroke-opacity=".6" fill="#07111d" stroke-width=".8"/>${spot}
      ${path ? `<path d="${path}" transform="rotate(${bearing}) scale(${r})" fill="url(#sh-day)"/>` : ''}`
      }
      <text y="59" text-anchor="middle" fill="${tone}">${v.span}</text>
    </g>`
  }
  return `<svg class="sh-discs" viewBox="0 0 232 114" role="img" aria-label="相同倍率下的视直径 ${first.span} 和 ${second.span}">
   <defs><radialGradient id="sh-solar"><stop stop-color="#fff7df"/><stop offset=".81" stop-color="${first.body.tint}"/><stop offset="1" stop-color="#d49350"/></radialGradient>
   <radialGradient id="sh-day" gradientUnits="userSpaceOnUse" r="1.5" cx=".76" cy="-.16">
     <stop stop-color="#e7f7ff"/><stop offset=".55" stop-color="${first.body.tint}"/><stop offset="1" stop-color="#153354"/>
   </radialGradient></defs>
   ${draw(first, 0)}${draw(second, 1)}
 </svg>`
}

// Paired readings always use fixed catalogue anchors. The observing
// ship, including an ongoing trip, need not be at either of them.
export function comparisonPanel(pair, field) {
  const a = pair.read(pair.origin),
    b = pair.read(pair.other)
  const dark = field.light.spectral === 5
  const selected = field.way
  const list = pair.options
  const order = list.first === 'ports' ? ['ports', 'gates'] : ['gates', 'ports']
  const rows = order.flatMap((k) => list[k])
  const au = rows.find((q) => q.other === b.way).au
  const length = separation(au)
  const distance = (name, km) =>
    `<div><span>${name}</span><b data-sh-km="${km}">${Math.round(km).toLocaleString('en-US')} km</b></div>`
  const exact = `<details class="sh-precise">
    <summary>以公里核对三段距离</summary>
    ${distance('A 至球心', a.body.distance)}
    ${distance('B 至球心', b.body.distance)}
    ${distance('A 至 B', au * KM_AU)}
   </details>`
  const tag = (
    item,
    i,
  ) => `<button data-sh-way="${item.way}" type="button" title="${esc(item.name)} · ${esc(item.where)}" aria-pressed="${item.way === selected}">
  <i>${i}</i><b>${esc(item.title)}</b></button>`
  const active = a.way === selected ? a : b
  const controls = `<div class="sh-sites">${tag(a, 'A')}${tag(b, 'B')}</div>`
  const solar = pair.key === 'sun'
  const lightText = (v) => (v.sun ? fluxLabel(v.sun.direct) + ' 倍' : '无光球')
  const through = (v) => (v.sun?.screen ? esc(sunPercent(v.sun.screen.factor)) : '—')
  const visible = (v) => (v.sun ? esc(sunPercent(v.sun.fraction)) : '—')
  const hint = dark ? '轮廓示意' : solar ? '日面与前景遮挡' : '对准天体时的亮面'
  let note = dark
    ? '这里没有恒星光球。'
    : solar
      ? '直射光按日面和星环透光率计算，以距主星 1 AU 的全照值为 1。'
      : '反照光以本地无遮挡的直射光为 100%。'
  if (solar && a.sun?.direct && b.sun?.direct) {
    const x = a.sun.direct / b.sun.direct
    note += `${x >= 1 ? 'A' : 'B'} 的直射光是 ${x >= 1 ? 'B' : 'A'} 的 ${fluxLabel(Math.max(x, 1 / x))} 倍。`
  }
  const label = (v) => (dark ? '无光球' : v.body.shadow?.full ? '全遮' : ratioText(v.flux))
  const numeric = (text, x, y, attr = '') =>
    `<div ${attr}><dt>${text}</dt><dd>${x}</dd><dd>${y}</dd></div>`
  const target = (v) => (v.gate || (v.way === 0 && v.where) ? '　·　' + v.where : '')
  const locked = `<button type="button" data-opt="shine-lock" title="切换航标时保持当前视场" aria-pressed="${pair.lock}">${icon('optical', 14)}固定倍率</button>`
  const more = `<button type="button" data-opt="readout" title="选择对照航标">${icon('settings', 16)}<span>航标</span></button>`
  const filtered = `<div class="sh-choices">
 ${order
   .map((k) =>
     list[k].length
       ? `<section><h4>${k === 'ports' ? '空间站' : '星门'}<small>距 A 点</small></h4>
 ${list[k]
   .map(({ other, au }) => {
     const v = pair.read(other)
     return `<button type="button" data-sh-pick="${other}" title="从${esc(v.name)}观测，距 A 点 ${separation(au)}" aria-pressed="${other === b.way}">
     <i>${icon(v.gate ? 'gate' : 'station', 15)}</i><b>${esc(v.title)}</b><em>${separation(au)}</em>
   </button>`
   })
   .join('')}</section>`
       : '',
   )
   .join('')}</div>`
  const tiny = Math.min(a.scale, b.scale) / Math.max(a.scale, b.scale) < 0.6 / 35
  return {
    bar: `${controls}${more}`,
    details: `<div class="sh-section">
    <div class="sh-label"><span>站门对照　·　航标视点</span><button type="button" data-opt="shine-off" aria-label="结束站门对照" title="结束站门对照 [C]">${icon('close', 15)}</button></div>
    <h2>${esc(a.body.name)}</h2>
    <p class="sh-side">${esc(active.name)}${esc(target(active))}</p>
    ${controls}
    ${discs(a, b, dark)}
    <p class="sh-hint">同一倍率　·　${tiny ? '十字标出微小目标' : hint}</p>
    <dl class="sh-values">
       ${numeric('中心距', a.centre, b.centre, 'title="航标至天体中心的三维距离"')}
       ${solar ? numeric('直射光', lightText(a), lightText(b), 'data-solar-read') + (dark ? '' : numeric('日面可见', visible(a), visible(b), 'data-solar-open')) : numeric('反照光', label(a), label(b), 'title="' + guide + '"')}
       ${a.sun?.screen || b.sun?.screen ? numeric('星环透过', through(a), through(b), 'data-solar-filter') : ''}
    </dl>
    ${exact}
    <div class="sh-options">${locked}<button type="button" data-opt="shine-fit" title="用合适的倍率看清此处的目标">${icon('focus', 14)}取景</button></div>
    <p class="sh-legend">${note}切换航标不会移动舰船。</p>
    ${filtered}
   </div>`,
    foot: `<div class="sh-foot"><button type="button" data-opt="shine-route" title="在轨道图量 A 与 B 两处航标的直距">${icon('map', 15)}<span>航标间距</span><b>${length}</b>${icon('right', 13)}</button></div>`,
  }
}
