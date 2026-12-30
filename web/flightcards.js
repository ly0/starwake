import { directory, atBuilding, siteLabel } from './fieldnames.js'
import { gateAt, plotName, monumentState } from './monumentnames.js'
import { plantAt, visibleProcess } from './factorymark.js'
import { district, padCode } from './landingnames.js'
export { district, districts, padCode } from './landingnames.js'
import { coreTarget, fieldSubject } from './specimen.js'
import { hasCloudSea } from './cloudsea.js'
import { windSkies } from './wadi.js'
import { trialSkies } from './rainfield.js'
import { coastMark } from './coastfix.js'
import { icon, escapeHTML as esc } from './icons.js'
import { worlds } from './regions.js'
import { rangeBearing, hasLanding } from './geodesy.js'
export const phases = {
  depart: '脱离母舰',
  coast: '短距航行',
  orbit: '停泊轨道',
  entry: '再入进近',
  air: '低空飞行',
  ground: '地表停驻',
  settle: '垂直着陆',
  lift: '垂直起飞',
  climb: '升轨',
  board: '返舰交接',
}
export const signals = ['晨侧磁尾', '高层粒子带', '星风采样阵', '晨昏交界', '远侧电离谱']
export const species = [
  {
    name: '云帆鳐',
    habitat: '空中',
    scale: '翼展 23 米',
    note: '沿海崖上升气流盘旋。长须扰动海雾，翼背两列荧点随振翅起伏。',
  },
  {
    name: '铜帜梭',
    habitat: '浅海',
    scale: '体长 12 米',
    note: '沿大陆架群游。幼体紧跟领游者，受惊时会收拢尾鳍加速。',
  },
  {
    name: '潮垒鲸',
    habitat: '外海',
    scale: '体长 36 米',
    note: '头顶层叠的背甲能分开浪涌。每次换气后下潜，幼鲸留在亲体尾流里。',
  },
  {
    name: '梳冠麋',
    habitat: '林缘',
    scale: '肩高 4 米',
    note: '留意成麋角尖的青光和幼麋背上的白斑。猎兽逼近时，鹿群会沿林间空隙奔逃。',
  },
  {
    name: '棘背猎兽',
    habitat: '林下',
    scale: '体长 8 米',
    note: '看肩背的铜色棘片和长尾上的浅色环纹。冲刺时会压低耳朵和背棘，借尾巴保持平衡。',
  },
  {
    name: '金翎隼',
    habitat: '林冠上空',
    scale: '翼展 16 米',
    note: '沿升力带滑翔。分节翼尖在阵风中各自偏转，贴近谷口时抬升。',
  },
]
export const wildStates = [
  '觅食',
  '跟随亲体',
  '受惊回避',
  '追猎',
  '休整',
  '下潜',
  '滑翔',
  '浮升',
  '换气',
  '巡游',
]
export const number = (n) => Math.round(n || 0).toLocaleString('en-US')
export const speed = (n) => (Math.abs(n) >= 10000 ? (n / 1000).toFixed(1) + ' km/s' : number(n) + ' m/s')
export const range = (n) =>
  !Number.isFinite(n)
    ? '—'
    : Math.abs(n) >= 1000000
      ? number(n / 1000) + ' km'
      : Math.abs(n) >= 1000
        ? (n / 1000).toFixed(Math.abs(n) < 100000 ? 2 : 1) + ' km'
        : number(n) + ' m'
export const axis = (v, unit, rest, precision = 3) =>
  Math.abs((v * 180) / Math.PI).toFixed(precision) + '°' + (v >= 0 ? unit : rest)
export const position = (p, k = 3) => (p ? axis(p[0], 'N', 'S', k) + '　' + axis(p[1], 'E', 'W', k) : '—')
export const degrees = (r) => ((Math.round((r * 180) / Math.PI) % 360) + 360) % 360
export const heading = (r) => String(degrees(r)).padStart(3, '0') + '°'
export const typeOf = (chart) =>
  chart.broken ? '破碎行星' : worlds[chart.terrain].name.replace('行星', chart.moon ? '卫星' : '行星')
export const vesselName = '矶鹬 26'
export const available = (plan, k) =>
  k < 3
    ? !!(plan.available & 32)
    : k < 19
      ? !!(plan.available & (1 << (k - 3)))
      : k === 19
        ? !!plan.log?.fieldSet
        : false
export const logged = (log, k) =>
  k < 3 ? !!(log?.ports & (1 << k)) : k < 19 ? !!(log?.seen & (1 << (k - 3))) : false
export const count = (value = 0) => {
  let n = 0
  for (; value; value &= value - 1) n++
  return n
}
export function label(plan, k, mark) {
  if (k === 20) {
    const gate = gateAt(plan.chart,mark)
    if (gate) return gate.name + "入口"
    const site=atBuilding(plan.chart,mark)
    if (site) return siteLabel(site)
    const fixed = coastMark(plan.chart, mark)
    if (fixed) return fixed.label || '近岸水域'
  }
  if (k < 3) return district(plan.chart, k) || '无着陆区'
  if (k < 8) return signals[k - 3]
  if (k < 13) return (plan.supplies[k - 8]?.name || '岩芯') + ' · ' + String(k - 7).padStart(2, '0')
  if (k < 19) return species[k - 13].name
  return k === 19 ? '上次野外着陆' : '自选坐标'
}
export const badge = (k) =>
  k < 3
    ? padCode(k)
    : k < 8
      ? 'OR 0' + (k - 2)
      : k < 13
        ? 'GE 0' + (k - 7)
        : k < 19
          ? 'BIO 0' + (k - 12)
          : k === 19
            ? 'F 01'
            : 'FIX'
export function approachName(plan, k) {
  const c = plan.chart
  if (k >= 3 || !c.ports) return kindOf(k)
  if (!hasLanding(c, k)) return '野外勘察'
  return c.ports.open & (1 << k) ? '军团登陆站' : '限行港'
}
export const kindOf = (k) =>
  k < 3
    ? '着陆区'
    : k < 8
      ? '轨道信号'
      : k < 13
        ? '地质采样'
        : k < 19
          ? '生物信号'
          : k === 19
            ? '野外着陆点'
            : '自定航点'
export const glyph = (k) =>
  k < 3 ? 'lift' : k < 8 ? 'signalNode' : k < 13 ? 'quarry' : k < 19 ? 'scan' : 'location'
export function closestSpecies(c, state, k) {
  let best = Infinity,
    q
  for (const t of state.life || []) {
    if (k !== undefined && t.kind !== k) continue
    const d = Math.hypot(rangeBearing(state.at, t.at, c.radius).range, t.height - state.height)
    if (d < best) {
      best = d
      q = t
    }
  }
  return q
}
// Use a stable local sequence so that two individuals overtaking
// each other cannot move the controls under the pilot's finger.
// A current subject may be inside the 250 m return margin.
export function observationGroup(chart, state, subject) {
  if (!subject || subject.id <= 0) return []
  return (state.life || [])
    .filter(
      (q) =>
        q.kind === subject.kind &&
        (q.id === subject.id ||
          Math.hypot(rangeBearing(state.at, q.at, chart.radius).range, state.height - q.height) <= 2500),
    )
    .sort((a, b) => a.id - b.id)
}

// The O key and the idle terrain worker must agree on the individual,
// including the nearest fallback after a species leaves radio range.
export function observationTarget(chart, state, nearest = true) {
  const k = state.target
  if (coreTarget(k)) return fieldSubject(chart, state, -k)
  const selected = k >= 13 && k < 19
  if (!selected && !nearest) return
  const animal = (selected && closestSpecies(chart, state, k - 13)) || closestSpecies(chart, state)
  if (
    animal &&
    Math.hypot(rangeBearing(state.at, animal.at, chart.radius).range, state.height - animal.height) <= 2500
  )
    return animal
}
export function fieldLocation(plan, s, k) {
  const c = plan.chart
  if (k < 3) return c.sites[k]?.at
  if (k < 8) return c.signals[k - 3]?.at
  if (k < 13) return c.samples[k - 8]?.at
  if (k < 19) return closestSpecies(c, s, k - 13)?.at || (s.target === k ? s.focus?.at : null)
  if (k === 19) return s.log?.field
  return s.mark
}
export function action(key, text, glyph, hot = '', design = '') {
  return `<button type="button" data-air="${key}" class="${design}" aria-label="${text}" title="${text}${hot ? '　' + hot : ''}">${icon(glyph, 17)}<span>${text}</span>${hot ? '<kbd>' + hot + '</kbd>' : ''}</button>`
}
export const pair = (name, value) => `<div><dt>${name}</dt><dd>${value}</dd></div>`
export function boardList(plan, s, filter = 'map') {
  const bits = s.log || plan.log
  return Array.from({ length: 21 }, (_, k) => {
    if (k === 20 ? !s.mark || s.target !== 20 : k === 19 ? !bits.fieldSet : !available(plan, k)) return ''
    if ((filter === 'ports' && k > 2) || (filter === 'signals' && (k < 3 || k > 7))) return ''
    const pos = fieldLocation(plan, s, k)
    const fixed = k < 3 && filter === 'ports',
      done = logged(bits, k)
    const d = pos && rangeBearing(s.at, pos, plan.chart.radius).range
    const station = k < 3 && plan.chart.ports
    const factory = station && plantAt(plan.chart,k)
    const works = factory ? '厂区 · ' + visibleProcess(factory) + '　' : ''
    const note = station
      ? esc(approachName(plan, k) + (station.operators[k] ? ' · ' + station.operators[k] : ''))
      : fixed ? position(pos, 2) : k >= 13 && k < 19 && !pos ? '待追踪' : range(d)
    return `<button data-fix="${k}" class="da-way" aria-current="${s.target === k}" title="${approachName(plan, k)}　${position(pos)}">
    ${icon(glyph(k), 19)}<span><b>${esc(label(plan, k, s.mark))}</b><small>${badge(k)}　${works}${note}</small></span>${done ? icon('check', 16) : fixed ? '<em>' + range(plan.chart.sites[k].h) + '</em>' : icon('right', 12)}</button>`
  }).join('')
}
export function embark(plan, k, vista = 0) {
  const c = plan.chart
  const solid = available(plan, 0)
  const sites = c.monuments || []
  const selected = sites.find((m) => m.index === vista)
  const cluster = selected ? sites.filter((m) => Math.floor((m.index - 1) / 3) === k).length : 0
  const series = cluster > 1 ? action('series', '连飞 ' + cluster + ' 座', 'route') : ''
  const pads = k < 3 && solid && !selected
  const visits = selected && sites.map(m =>
    `<button type="button" data-air="site-${m.index}" class="da-way" aria-current="${m === selected}">
      ${icon('lift',19)}<span><b>${esc(m.name)}</b><small>${plotName(m)}　${monumentState(m)}</small></span>
      <em>${position(m.at,2)}</em></button>`).join('')
  const lots=directory(c)
  const fields=k>=20 && k<20+lots.length
  const entries=fields && lots.map((a,i)=>
    `<button type="button" data-fix="${20+i}" class="da-way" aria-current="${k===20+i}">
      ${icon('location',19)}<span><b>${esc(siteLabel(a))}</b>
      <small>${a.afloat?'水上平台':'野外设施'}　${position(a.at,3)}</small></span>
      <em>${range(a.h)}</em></button>`).join('')
  const title = solid ? '本地登陆舰' : '轨道勘测舰'
  const hover = { log: plan.log, target: k, at: c.home }
  return `<section class="da-docket${selected ? ' da-tour' : ''}"><div class="da-deckid"><small>${title}　/　S P – 2 6</small><h2>${vesselName}</h2><span>聚变矢量推进　·　32 m　·　不携带舰载武器</span></div>
 <dl class="da-spec">${pair('天体半径', range(c.radius))}${pair('停泊轨道', '240 km')}${pair('重力', (c.gravity / 9.81).toFixed(2) + ' g')}${pair('大气密度', c.air ? c.air.toFixed(2) + ' 倍标准' : '真空')}</dl>
 <div class="da-tabs${lots.length || sites.length ? ' da-has-lots' : ''}">${solid ? `<button data-air="ports" aria-current="${pads}">${c.ports ? '勘察区' : '着陆区'}　03</button>` : ''}
 <button data-air="signals" aria-current="${!pads && !fields && !selected}">轨道信号　05</button>
 ${sites.length ? `<button data-air="monuments" aria-current="${!!selected}">巨构　${sites.length}</button>` : ''}
 ${lots.length ? '<button data-air="facilities" aria-current="'+fields+'">设施　'+lots.length+'</button>':''}</div>
 ${!solid ? '<p class="da-info">没有连续固体地表。选信号后点「前往信号」，停稳按 C 扫描。' + (hasCloudSea(plan.chart) ? '按 B 打开镜头，F3 寻找风眼。' : '') + '返舰时交接遥测。</p>' : ''}
 <div class="da-ports${fields || selected?' da-lots':''}">${selected?visits:fields?entries:boardList(plan, hover, pads ? 'ports' : 'signals')}</div>
 ${selected ? '<p class="da-approach-note"><b>低空穿越</b> '+(series?'单座往返，或连飞本区多座。':'绕行并穿回，返回勘察区。')+'<kbd>0</kbd> 驾驶席　<kbd>8</kbd> 暂停　<kbd>X</kbd> 接管</p>' : ''}
 ${fields ? '<p class="da-approach-note"><b>设施上空</b> 引导至上空悬停后按 <kbd>7</kbd> 观察。野外着陆请另选空地。</p>':''}
 ${pads ? '<p class="da-approach-note">' + (
    !hasLanding(c, k) ? '<b>野外勘察</b> 无地勤服务。找平地悬停，按 <kbd>F</kbd> 着陆。'
    : c.ports && !(c.ports.open & (1 << k)) ? '<b>限行港</b> 可进入野外，请避开港区。'
    : k === 0 && c.terminal && (c.ports?.built & 1) ? '<b>引导进近</b> 悬停后按 <kbd>F</kbd> 着陆，再按 <kbd>5</kbd> 看塔冠。'
    : '<b>引导进近</b> 至平台上方悬停，净空确认后按 <kbd>F</kbd> 着陆。'
  ) + '</p>' : ''}
 <div class="da-caution${c.ports?.risky ? ' da-risk' : ''}">${icon('shield', 17)}<div><b>${c.ports?.risky
    ? '近轨防御台可向你的母舰开火'
    : c.ports?.guns ? '近轨防御台已布防 · 母舰留在太空' : '母舰将留在太空，仍可能遭受攻击'}</b><p>${c.ports?.risky
      ? '野外勘察无需许可。母舰仍在射程内，锁定时请接管母舰并跃迁离场。'
      : '受击时自动切回母舰。本地遥控舰免费借用，返舰即归还，不会加入机库。'}</p></div></div>
 ${plan.held ? `<div class="da-warning">${esc(plan.held)}</div>` : ''}
 <div class="da-pair${series ? ' da-series' : ''}">${action('manual', '自由飞行', 'orbit')}${series}${action('launch', selected ? '穿越巨构' : fields ? '飞往设施' : pads ? '引导进近' : '前往信号', 'send', '', 'da-accent')}</div>
 </section>`
}

// Academy cockpits use a disposable origin. Only the parent workshop
// keeps the preference across seats, never the temporary game origin.
export function preloadStorage() {
  return window.parent !== window && sessionStorage.swGuest ? sessionStorage : localStorage
}

function preloadMode(mode) {
  if (mode === 'max') return 'max'
  return mode === true || mode === 'wide' ? 'wide' : 'auto'
}

const preloadNotes = {
  auto: '悬停时通常保留 768 米，加速或转弯时会提前加载。',
  wide: '慢飞和悬停时也保留 1,024 米，高速飞行时继续扩展。',
  max: '低空始终预载 1,408 米的地形和更多植被，占用更多内存。',
}

export function getPreload() {
  return preloadMode(preloadStorage().swLandPreload)
}

export function preloadControl(value) {
  const mode = preloadMode(value)
  return `<select data-land-preload aria-label="地表预载"><option value="auto"${mode === 'auto' ? ' selected' : ''}>随航速</option><option value="wide"${mode === 'wide' ? ' selected' : ''}>全程扩展</option><option value="max"${mode === 'max' ? ' selected' : ''}>最大预载</option></select>`
}

export function setPreload(s, el) {
  s.landPreload = preloadMode(el.value)
  preloadStorage().swLandPreload = s.landPreload
  // The flight manual can be open over the pilot preferences.
  for (const other of el.ownerDocument.querySelectorAll('select[data-land-preload]'))
    if (other !== el) other.value = s.landPreload
  for (const note of el.ownerDocument.querySelectorAll('[data-preload-note]'))
    note.textContent = preloadNotes[s.landPreload]
}

const lightNotes = {
  auto: '优先使用 WebGPU，单独降低光照分辨率。大窗口会限制总像素。',
  high: '保留更多地表像素，细化近景阴影与体积光。转向变慢时先关闭超采样。',
  compat: '使用 WebGL 绘制地形、植被和水面，关闭额外光照。',
}
function lightMode(value) {
  return value === 'high' || value === 'compat' ? value : 'auto'
}
export function getLandLight() {
  return lightMode(preloadStorage().swLandLight)
}
export function lightControl(value) {
  const mode = lightMode(value)
  return `<select data-land-light aria-label="星球画质"><option value="auto"${mode === 'auto' ? ' selected' : ''}>自动</option><option value="high"${mode === 'high' ? ' selected' : ''}>精细</option><option value="compat"${mode === 'compat' ? ' selected' : ''}>兼容</option></select>`
}
export function setLandLight(s, el) {
  s.landLight = lightMode(el.value)
  preloadStorage().swLandLight = s.landLight
  for (const other of el.ownerDocument.querySelectorAll('select[data-land-light]'))
    if (other !== el) other.value = s.landLight
  for (const note of el.ownerDocument.querySelectorAll('[data-light-note]'))
    note.textContent = lightNotes[s.landLight]
}

function rainControl(weather) {
  if (!weather) return ''
  const picker = weather.training
    ? `<select data-land-sky aria-label="演习天气">${Object.entries(weather.sand ? windSkies : trialSkies)
        .map(
          ([key, name]) =>
            `<option value="${key}"${key === weather.preset ? ' selected' : ''}>${name}</option>`,
        )
        .join('')}</select>`
    : ''
  const note = weather.sand
    ? weather.training
      ? '选「浓沙幕」看谷底的沙流。「随行星」恢复实况。'
      : '山口和谷底有扬沙，近地留意雷达净空。'
    : weather.training
      ? '选「风雪」在谷底看雪，选「随行星」恢复实况。'
      : '气温随高度变化。穿过雪线时，雨会转成雪。'
  return `<label class="da-preload da-rain"><span>${weather.training ? '演习天气' : '当地天气'}<span class="da-span" data-air-forecast></span><small>${note}</small></span>${picker}</label>`
}
export function helpCard(preload = 'auto', light = 'auto', weather) {
  const list = [
    ['W / S', '手动调速和倒车。停驻时按 W 起飞。自动航段结束后重新按键接管。'],
    ['A / D', '向左或向右转向'],
    ['单击', '手动飞行时，点地表菱标或名称选择着陆场和样本。按 R 才开始引导。'],
    ['航迹', '罗盘金标指向目标，青圈是移动方向。偏出刻度的目标会在边缘显示箭头。'],
    ['预判', '白虚线按当前速度估计机腹轨迹，青线表示地形，金色表示障碍物。着陆前看 F 上方的回执。'],
    ['Q / E', '水平侧移'],
    ['I / K', '垂直爬升或下降'],
    ['↑ / ↓', '抬头或压低机头'],
    [', / .', '横滚，拖动视野可环看，滚轮缩放'],
    ['6', '按 6 或点右屏、下排 [6] 看同伴。LOW 下方、AFT 后方、NEAR 过近时看表。拖动解除，Home 回正。'],
    ['0', '第一人称驾驶。拖动转头，滚轮或双指缩放。再按 0 回到机外。触屏隐藏界面后，轻点窗外恢复。'],
    ['仪表', '点屏幕上的读数放大，再点一次、按 Home 或双击回正。点副驾驶侧的仪表会看向左座的同一块表。'],
    [
      'B',
      '低空或着陆后打开机腹镜头。巨行星停泊后打开轨道镜头。拖动环视，滚轮变焦 1–16 倍。B 或 Home 回到机外。',
    ],
    ['F2', 'WebGPU 光照下，站台和生态跟拍切换眼部追焦，看花时切换景深。机腹镜头依次切换中心追焦、锁焦、关闭景深。锁焦后拖动可以重新取景。跟拍动物时，拉近到安全距离后继续滚轮变焦，就能观察眼睛。'],
    ['Z', '在起降台停稳后，依次看接驳车、货运车和本舰。拖动环视，滚轮拉近，Home 返回。'],
    [
      'F3',
      '在机腹镜头中寻星。气态行星停稳后，按 B 打开轨道镜头，按 F3 选择风眼或天体。用方向键和回车对准，滚轮放大，拖动解除跟踪。航点保持不变。',
    ],
    ['F4', '在海洋和森林行星上打开机腹镜头。按 F4 依次切换透水、映光和原光。透水减弱水面反光，映光突出倒影。'],
    ['T / G', '机腹镜头下，T 跟随所选目标，拖动解除。G 把十字中心的地形或水面设为航点，R 接通引导。'],
    ['Shift', '推进加力。过热后需先降温。'],
    ['X', '手动制动。轨道转场时留轨。进近或升轨时，海拔高于 8.1 km 回轨，否则悬停。母舰交接时不可中止。'],
    [
      'L / P',
      '星球地图，选点后按 R 启动引导。雾杉谷可选择湖上望瀑、瀑下仰望或俯瞰石潭。抵达后按 B 开镜，按 T 对准景物。',
    ],
    ['← / →', '切换上一个或下一个航点，也可按 N 前进。'],
    ['H', '从停泊轨道沿星下点直接下降，在低空按 H 升轨。'],
    ['R', '开始或解除引导，进入低空后手动着陆'],
    ['5', '在吊港 A-01 落地后，点「塔冠」或按 5。用 1–4 选跟车、环廊、风机、全景，6 跟随升降车。按 - 或 = 跟着巡检艇低飞或高飞，再按同一键看领航艇正面。拖动环视，5 暂停或继续，9 回舰。按 U 隐藏界面，触屏上可点隐藏按钮，再轻触画面恢复。'],
    ['8', '军团 A-01 已启用吊港时，在坪上或进近悬停后绕港巡航。再按 8 暂停或继续，X 制动，W A S D可直接接管。'],
    ['F', '放下起落架或起飞。「复核」会重新检查着陆条件，未通过时保持飞行。'],
    ['C', '扫描 2.6 秒。轨道 12 km、岩芯 1 km、生态 2.5 km。'],
    [
      'Y / O',
      'Y 追踪物种。选岩芯后在 1 km 内按 O 环绕，物种可在 2.5 km 内观察。拖动旋转，滚轮缩放，再按 O 返回。',
    ],
    ['J', '考察日志和待交接货物'],
    ['V', '从地面、低空或进近中升轨。要交接样本，请点右上角「返舰」。'],
    ['U / M', '隐藏或恢复界面、开关屏幕驾驶按键。'],
    ['Esc', '收起面板或查看操作。联网飞行不会暂停。'],
  ]
  return `<div class="da-sheet da-manual"><div class="da-sheet-head"><h2>飞行手册</h2>${action('hide', '收起', 'close', 'Esc')}</div>
 <label class="da-preload"><span>地表预载<span class="da-span" data-ground-span hidden></span><small data-preload-note>${preloadNotes[preloadMode(preload)]}</small></span>${preloadControl(preload)}</label>
 <label class="da-preload da-light"><span>星球画质<span class="da-span" role="status" data-light-status></span><small data-light-note>${lightNotes[lightMode(light)]}</small></span>${lightControl(light)}</label>
 <label class="da-preload da-resolution"><span>绘制尺寸<span class="da-span" role="status" data-ground-pixels></span><small>超采样同时用于太空和地面，开启后退出节能模式。</small></span><span class="da-sampling"><input type="checkbox" data-land-crisp aria-label="超采样">超采样</span></label>
 ${rainControl(weather)}
 <ol>${list.map(([a, b]) => `<li><kbd>${a}</kbd><span>${b}</span></li>`).join('')}</ol>
 <p>可在合适的野外地形降落。保持离地高度低于 180 米、水平速度不超过 150 m/s、垂直速度不超过 22 m/s。避开水面、熔岩、林冠、建筑和过陡坡面。驻地平台需给机翼留出净空。</p>
 </div>`
}
export function journal(plan, s, directory) {
  const bits = s.log || plan.log
  const title = esc(plan.chart.name)
  const cards = []
  for (let k = 3; k < 19; k++) {
    if (!available(plan, k)) continue
    const done = logged(bits, k),
      paid = bits.handed & (1 << (k - 3))
    const bio = k >= 13 ? species[k - 13] : null
    const meta = k >= 8 && k <= 12 ? plan.supplies[k - 8] : null
    const where = fieldLocation(plan, s, k)
    const earned = meta ? number(meta.units) + ' 单位' : number(plan.grants[k - 3]) + ' CR'
    const desc = bio ? (done ? bio.note : bio.habitat + ' · ' + bio.scale) : position(where)
    cards.push(`<button data-fix="${k}" class="da-record ${done ? 'done' : ''}">
      ${icon(glyph(k), 18)}<span><b>${esc(label(plan, k))}</b><small>${desc}</small></span>
      <span>${earned}<small>${done ? (paid ? '已交接' : '待返舰') : '未收录'}</small></span></button>`)
  }
  const sum = count(bits.seen),
    pending = count((bits.seen || 0) & ~(bits.handed || 0))
  const list = directory?.rows || []
  const pages = Math.ceil((directory?.count || 1) / 15)
  const page = directory?.page || 0
  return `<div class="da-sheet da-book"><div class="da-sheet-head"><h2>考察日志</h2>${action('hide', '收起', 'close', 'J')}</div>
 <div class="da-chapters"><section><h3>${title}　<span>${sum} / ${count(plan.available)}</span></h3>
 <p>安全着陆 ${bits.visits || 0} 次　·　记录 ${sum} 项　·　待交接 ${pending} 项</p>
 ${bits.fieldSet ? `<button data-fix="19" class="da-camp">野外着陆点　${position(bits.field, 5)}　${icon('location', 14)}</button>` : ''}
 ${cards.join('')}</section>
 <section><h3>驾驶员足迹</h3><p>${directory?.count || 0} 颗天体　·　${directory?.total || 0} 条记录</p>
 ${list.map((v) => `<div class="da-entry"><strong>${esc(v.name)}</strong><span>着陆 ${v.visits || 0} 次　·　收录 ${count(v.seen)} / ${v.total}</span></div>`).join('')}
 ${pages > 1 ? `<div>${page > 0 ? action('prior', '上一页', 'up') : ''}${page + 1 < pages ? action('more', '下一页', 'down') : ''}</div>` : ''}
 <p>点选记录可切换导航目标。首次收录的成果在返舰时一次性交接。货舱不足时样品留在当地。</p></section></div></div>`
}
