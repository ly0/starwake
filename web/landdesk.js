import { globeDirectory, openSurface } from './landglobe.js'
import { siteCode } from './fieldnames.js'
import { plantLabel } from './factorymark.js'
import { defenses } from './landring.js'
import { charterTitle, estateHeader, titleHistory, occupancy } from './landtitle.js'
import { monumentList } from './landmonuments.js'
import { workList, bondList, workSlot, hasWorks } from './landworks.js'
import {
  esc,
  num,
  dots,
  cubic,
  grade,
  credit,
  when,
  remaining,
  stamp,
  stat,
  pair,
  meter,
  pct,
  title,
  note,
  pads,
  tab,
  go,
  jump,
  modify,
  chooser,
  quote,
  act,
  learn,
  item,
  names,
  loadOf,
  rowItems,
  pileSize,
  field,
  number,
  qty,
  input,
  option,
  form,
  stars,
  limited,
} from './chartkit.js'
import { badge, plate } from './batchcard.js'
import { realmOf, seaName, outerDigits, reachKind, outerNo } from './reach.js'
import { orbitOf } from './astrometry.js'
import { portList, locateStation, openForWork } from './landports.js'
import { landMap, strongest, drawHeads, density } from './landplot.js'
import { exitPath } from './signalroom.js'
const here = (s) => realmOf(s.scene.sector.id, orbitOf(s))
const homeNo = (s) =>
  reachKind(orbitOf(s)) === 15
    ? outerNo(orbitOf(s))
    : s.scene.sector.orbit >= 5 && s.scene.sector.orbit < 5 + stars[s.scene.sector.id].planets
      ? s.scene.sector.orbit - 4
      : 1
const worldsOf = (s, q) =>
  q.worlds.map(([k, r, n], j) => [
    j + 1,
    q.name + ' ' + outerDigits[j + 1] + ' · ' + (s.products.worlds[k - 1] || '破碎') + '　' + n + ' 颗卫星',
  ])
const zone = (id, n) => esc(id >= 4096 ? seaName(id) : stars[id].name) + ' ' + outerDigits[n]
const pinName = (q, f) => (f ? '#' + f.id + ' ' + q.works[f.kind].name : '—')
const located = (q, f) => q.colony?.pins.find((x) => x.id === f)
const formula = (s, id) => s.products.recipes.find((x) => x.item === id)
const goods = (s, pile) => rowItems(pile).filter(([id]) => item(s, id)?.role === 'product')
const goodsList = (s, o, emptyText = '空仓') =>
  goods(s, o)
    .map(([id, n]) =>
      pair(learn(id, names(s, id), 'text small'), num(n) + '　' + cubic(item(s, id).volume * n)),
    )
    .join('') || note(emptyText)
const climateTitle = (s, q) => s.products.worlds[q.climate - 1] || '破碎'
const rights = (s, q) => (q.here !== q.sector ? '需要前往殖民地所在星系' : '')
function defaultView(s, v, q) {
  let landTab = v.landTab || 'control'
  if ((landTab === 'monuments' && !q.district?.survey) || (landTab === 'ring' && !q.district?.title.owner) || (['ports','title'].includes(landTab) && !q.district) || (landTab === 'works' && !hasWorks(q,v.board)) ||
      (landTab === 'bond' && !q.district?.bond)) landTab = q.district ? 'ports' : 'control'
  const mill = landTab === 'works' ? q.district.works[workSlot(q,v)] : null
  const pin = mill || ['title','ring'].includes(landTab) ? null : located(q, v.pin) || q.colony?.pins[0]
  const pos = landTab === 'title' ? [5000,5000] : mill ? (mill.line?.site || mill.point) : v.place || pin?.point || [5000,5000]
  if (mill && !v.mapAnchor && !v.mapZoom) locateStation(v, q, workSlot(q,v))
  if (landTab === 'ports' && !v.mapAnchor && !v.mapZoom) locateStation(v, q, v.districtSlot || 0)
  const cnt = pin ? number(v, 'heads' + pin.id, pin.heads?.length || 2, 1, 10) : 0
  const heads =
    pin?.kind === 'ecu' && landTab === 'control'
      ? v.drawn?.length === cnt
        ? v.drawn
        : pin.heads?.length === cnt
          ? pin.heads
          : drawHeads(pin, cnt)
      : null
  return { pos, selected: pin, heads, tab: landTab }
}
export function source(s, v) {
  const prior = v.board?.pages?.planet
  if (v.currentHost !== here(s)) {
    if (v.currentHost != null) {
      v.solar = null
      v.estateRef = 0
      v.body = null
      v.stratum = null
      v.fields = {}
      v.pin = 0
      v.place = null
      v.mapAnchor = null
    }
    v.currentHost = here(s)
  }
  const chosen = item(s, v.product)
  const first = chosen?.branch === 'raw' ? chosen.id : 0
  const layer = v.stratum || first
  const mine = v.landTab === 'works' && v.minePoint
    ? { aim: 'mine', x: v.minePoint[0], y: v.minePoint[1] } : {}
  return { sector: v.solar ?? here(s), planet: v.body || homeNo(s), profile: v.estateRef || 0, z: layer, item: layer || prior?.raw || 0, ...mine }
}
function banner(s, v, b, q) {
  const current = zone(q.sector, q.planet)
  const owned = q.lands || []
  const select = option(v, 'chooseBody', worldsOf(s, q), q.planet, '选择行星')
  const system = q.sector < 4096 ? stars[q.sector] : null
  const sec = system ? Number(system.security).toFixed(1) : '虫洞'
  const families = [
    ['local', '本地星系'],
    ...owned.map((c) => [
      c.sector + '-' + c.planet,
      zone(c.sector, c.planet) + ' · ' + (c.level ? grade[c.level] : '基础'),
    ]),
  ]
  return `<div class="ct-top ct-landbar">
  <canvas class="ct-bodydisc" data-key="land-disc" aria-hidden="true"></canvas>
  <div><strong>${current}</strong><small>${climateTitle(s, q)}　·　半径 ${num(q.radius)} km　·　${sec}</small></div>
  ${select}
  ${owned.length ? option(v, 'chooseHolding', families, q.sector + '-' + q.planet, '名下殖民地') : ''}
  ${modify('殖民地 ' + owned.length + '/' + q.capacity, { landTab: 'sites' }, v.landTab === 'sites' ? 'selected' : '')}
  ${tab('refresh', '刷新', {}, 'small')}
 </div>`
}
function arc(s, v, q) {
  if (q.sector !== q.here)
    return q.sector < 4096
      ? go('map', '规划航线', { item: q.sector }, 'small')
      : jump('survey', '寻找通道', {}, 'small')
  const local = q.way === orbitOf(s)
  return q.sector >= 4096
    ? act(local ? '已在主轨道' : '跃迁至行星', 'planet', { value: q.planet }, 'small', local ? '已抵达' : '')
    : tab(
        'planetCourse',
        local ? '已在主轨道' : '前往主轨道',
        { way: q.way, realm: q.sector },
        'small',
        local ? '已抵达' : '',
      )
}
function renderMap(s, v, b, q, m) {
  const f = m.selected,
    u = q.usage,
    ring = m.tab === 'ring',
    globe = ring || v.globe === 'on' || q.climate === 9
  if (!globe && m.tab === 'monuments')
    return `<div class="ct-landplot">
    <div class="ct-panelrow"><strong>巨构选址　/　近地测绘</strong>${chooser('off', { off: '地表', on: '轨道' }, 'globe')}</div>
    <canvas data-key="land-deeds-${q.sector}-${q.planet}" class="ct-terrain" tabindex="0"
     aria-label="巨构地块，正北在上，点击编号或用方向键选择"></canvas>
    ${pads(modify('登陆站', { landTab: 'ports' }, 'small'), arc(s, v, q))}
    ${note('点选圆点查看用地。虚线环间隔 5 km，橙色标记遗迹或施工地，绿色标记已交付工程。')}
   </div>`
  const chart = globe && !ring && globeDirectory(q, v, m)
  const control = ring ? pads(...Array.from('ABC', (ch,i) =>
    modify(ch+' 轨位', { ringSlot:i }, i === (v.ringSlot||0) ? 'small selected' : 'small'))) : globe
    ? pads(
        modify('向西转', { spin: (v.spin || 0) - (chart ? -0.4 : 0.4) }, 'small'),
        modify('向东转', { spin: (v.spin || 0) + (chart ? -0.4 : 0.4) }, 'small'),
        modify(chart ? '居中' : '正面', { spin: 0, globePitch: 0 }, 'small'),
        chart ? tab('globeOpen', '查看地表', { key: chart.selected.key }, 'small') : '',
        arc(s, v, q),
      )
    : pads(
        tab('landZoom', '－', { factor: 0.67 }, 'small'),
        tab('landZoom', '＋', { factor: 1.5 }, 'small'),
        tab('landZoom', '全区', { factor: 0 }, 'small'),
        tab('landZoom', f ? '定位设施' : '最富点', { factor: -1 }, 'small'),
        f && q.district && openForWork(q,b) ?
          tab('landVisit','前往设施',{pin:f.id},'small',!q.district.overhead || b.docked?'请先到该行星临空轨道':'') : '',
        modify(
          v.heat === 'off' ? '显示热图' : '隐藏热图',
          { heat: v.heat === 'off' ? 'on' : 'off' },
          'small',
        ),
        arc(s, v, q),
      )
  return `<div class="ct-landplot">
  <div class="ct-panelrow">${
    chart ? option({}, 'globeTarget', chart.rows.map(r => [r.key, r.name]), chart.selected.key, '定位地表设施') : globe
      ? `<strong>${zone(q.sector, q.planet)}</strong>`
      : option(
          v,
          'resource',
          q.resources.filter(Boolean).map((id) => [id, item(s, id).name]),
          q.raw,
          '资源分布',
        )
  }
  ${ring ? '<small>临空轨道 · 示意图</small>' : q.climate === 9 ? '' : chooser(globe ? 'on' : 'off', { off: '地表', on: '轨道' }, 'globe')}</div>
  <canvas data-key="land-plot-${globe ? 'sphere' : 'ground'}-${q.sector}-${q.planet}" class="ct-terrain" tabindex="0" aria-label="${ring ? '防御台示意图，可用下方按钮选择轨位' : chart ? '地表设施分布，拖动旋转，点厂名打开地表' : globe ? '行星外观，拖动旋转' : '选取地面位置，方向键微调，拖动平移，滚轮缩放'}"></canvas>
  ${!globe && q.field.length ? '<div class="ct-gradient"><small>贫瘠</small><i></i><small>富集</small></div>' : ''}
  ${control}
  ${globe && !ring && q.district?.works?.some(a => a.built) ? pads(
    ...q.district.works.map((a,slot) => a.built ? tab('millSite',
      esc(plantLabel(q.district.pads[slot],a.status)) + (slot >= 3 ? ' · 分站 #' + q.district.stations[slot].id : ''),
      {slot},'small') : '')) : ''}
  ${
    q.colony && !ring && m.tab !== 'title'
      ? `<div class="ct-rails">${[
          ['CPU', u.cpu, u.maxCPU, 'tf'],
          ['能量栅格', u.mw, u.maxMW, 'MW'],
        ]
          .map(
            ([t, a, max, n]) =>
              `<div><small>${t}</small><b>${num(a)} <em>/ ${num(max)} ${n}</em></b>${meter(pct(a, max), a > 0.9 * max ? 'ct-gold' : '')}</div>`,
          )
          .join('')}</div>`
      : ''
  }
  ${ring ? note('点选轨位查看防御台。橙色代表已下达交战指令。') : chart ? note('上方选择设施，点球面标记查看地表。拖动旋转，居中找回目标。') : globe ? note('拖动行星改变观察方向。') : note(q.field.length ? (m.tab === 'title' ? '点选港区查看登陆站。菱形标记为指挥中心。' : m.tab === 'works' ? '选资源，点热图比较运距和丰度。已有产线的矿区固定。' : '点地表选址，点击圆形设施可管理。拖动平移，滚轮缩放。') : '测绘超出距离，无法确定地表资源。')}
 </div>`
}
function sites(s, v, b, q) {
  const term = field(v, 'sky', '').trim().toLowerCase()
  const found = term
    ? stars.filter((a) => a.name.toLowerCase().includes(term) || String(a.id) === term).slice(0, 15)
    : []
  return `<div class="ct-card">
 ${title('名下殖民地', (q.lands || []).length + ' / ' + q.capacity)}
 ${(q.lands || []).map((l) => pair(tab('landPick', zone(l.sector, l.planet), { i: l.sector, j: l.planet }, 'small text'), l.pins.length - 1 + ' 座设施 · ' + l.pins.filter((x) => x.next && !l.suspended).length + (l.suspended ? ' 运行 · 停产' : ' 运行'))).join('') || note('尚未部署指挥中心。')}
 ${pads(tab('landPick', '本地星系', { i: q.here, j: homeNo(s) }), jump('course', '跨行星统筹', { course: 55 }), jump('course', '遥感', { course: 58 }))}
 </div>${titleHistory(q, zone)}<div class="ct-card">
 ${q.bonds?.length ? title('私人海关寄存','不占地面名额') +
   q.bonds.map(([i,j])=>pair(tab('bondPick',zone(i,j),{i,j},'small text'),'查看海关仓')).join('') +
   '</div><div class="ct-card">' : ''}
 ${title('远程测绘', '已知空间')}
 ${form('星系名称或编号', input(v, 'sky', '', '输入星系名或编号', 'maxlength="36"'))}
 ${found.map((k) => pair(tab('landPick', esc(k.name), { i: k.id, j: 1 }, 'text small'), k.planets + ' 颗行星 · ' + k.security.toFixed(1))).join('') || note('遥感等级决定可测绘范围。常规星系和虫洞空间之间不能跨区测绘。')}
 </div>`
}
function distribution(s, v, q) {
  const band = q.flux
  const moon = q.worlds[q.planet - 1][2]

  return `<div class="ct-card">
 ${title('行星概况', climateTitle(s, q) + ' · ' + moon + ' 颗卫星')}
 ${occupancy(q)}
 ${
   q.climate === 9
     ? note('地表已碎裂。没有可安置的指挥中心。', 'caution')
     : q.resources
         .filter(Boolean)
         .map(
           (k) =>
             `<div class="ct-panelrow ct-orebar">${plate(item(s, k))}${tab('landLayer', names(s, k), { id: k }, q.raw === k ? 'selected' : '')}${learn(k, '市场', 'small text')}</div>`,
         )
         .join('')
 }
 ${band?.output ? pair('轨道产出', names(s, band.material) + ' · ' + num(band.output) + ' / 小时') : band?.power ? pair('轨道供能', num(band.power)) : band?.people ? pair('轨道人力', num(band.people)) : ''}
 ${band?.output || band?.power || band?.people ? pads(jump('stead', '轨道吊港', { product: 6833, planetRef: q.planet })) : ''}
 ${q.broken ? note('破碎星系不接受永久性建筑锚定。', 'caution') : ''}
 ${
   q.sector >= 4096 && moon && q.here === q.sector
     ? pads(
         option(
           v,
           'seaMoon',
           Array.from({ length: moon }, (_, i) => [i + 1, '卫星 ' + (i + 1)]),
           1,
           '目标卫星',
         ),
         act('跃迁至卫星', 'planet', { value: q.planet, slot: number(v, 'seaMoon', 1, 1, moon) }),
       )
     : ''
 }
 ${pads(jump('course', '行星学', { course: 56 }), jump('course', '高级行星学', { course: 57 }), arc(s, v, q))}
 </div>`
}
function inspectCenter(q) {
  if (!Number.isInteger(q.center) || q.center < 6825 || q.center > 6832) return ''
  return '<a class="btn small ct-fieldbook" href="fieldbook.html#' + q.center + '" target="_blank" rel="noopener noreferrer">指挥中心外观 ↗</a>'
}
function establish(s, v, b, q, m) {
  const cc = item(s, q.center)
  if (!cc) return distribution(s, v, q)
  const n = loadOf(b.stock, q.center),
    cargo = loadOf(b.cargo, q.center),
    rack = loadOf(q.rack, q.center)
  const current = q.here === q.sector
  const school = s.schools?.systems?.includes(q.sector)
  const cap = (q.lands || []).length >= q.capacity
  const reason = !openForWork(q, b)
    ? '需先启用军团登陆站'
    : q.district && !q.district.title.buildOK
      ? '行星所有军团未向你开放新建站许可'
    : !current
    ? '请到目标星系'
    : school
      ? '学区禁止设立殖民地'
      : cap
        ? '殖民地已满'
        : b.docked
          ? n
            ? ''
            : '请先购买对应的指挥中心'
          : q.way !== orbitOf(s) && !q.district?.overhead
            ? '请先抵达行星轨道'
            : !(cargo || (s.self.class === 5 && rack))
              ? '请携带对应指挥中心'
              : ''
  const path = current && school ? exitPath(s) : null
  const [x, y] = m.pos
  return `<div class="ct-card">
  ${title('建立殖民地', q.survey ? '可测绘' : '无测绘信号')}
  ${occupancy(q)}
  ${q.district ? note('申领或易主时，地表设施和库存随行星转交。私人海关仓与舰船保留。','caution') : ''}
  <div class="ct-panelrow">${badge(s, cc)}${inspectCenter(q)}</div>
  ${note(esc(reason), reason ? 'caution' : '')}
  ${path ? pads(tab('outSchool', '前往 ' + esc(stars[path.at(-1)].name) + ' · ' + (path.length - 1) + ' 跳', { path }, 'primary')) : ''}
  <div class="ct-stats">${stat('本站', b.docked ? n : '—')}${stat('随舰', cargo + (s.self.class === 5 ? rack : 0))}${stat('地表坐标', x + ' / ' + y)}${q.survey ? stat('本地丰度', dots(density(q, x, y), 0) + '%') : ''}</div>
  ${pads(learn(q.center, '查看市场'), b.docked && current && !school ? quote('购买指挥中心', 'dealer', { count: 1, price: cc.price }, cc.id, n ? '' : 'primary') : '', quote('部署指挥中心', 'piStart', { x, y }, cc.id, 'primary', reason))}
  ${note('停靠本星系空间站时可委托驳船送达，运费 250 CR。也可携带指挥中心前往行星主轨道自行部署。')}
  ${rights(s, q) ? arc(s, v, q) : ''}
 </div><div class="ct-card">${title('测区资源', '共 5 类')}
 ${pads(...q.resources.map((k) => tab('landLayer', names(s, k), { id: k }, 'small ' + (q.raw === k ? 'selected' : ''))))}
 ${pads(tab('landZoom', '定位最富点', { factor: -1 }, 'small'), jump('course', '行星技能', { course: 54 }, 'small'), jump('cargo', '物资库存', { product: q.center }, 'small'))}
 </div>`
}

function stationPicker(v, q, f, label = '选择设施') {
  return form(
    label,
    option(
      v,
      'facility',
      q.colony.pins.map((x) => [x.id, pinName(q, x)]),
      f.id,
      label,
    ),
  )
}
function destination(v, q, f) {
  const others = q.colony.pins.filter((x) => x.id !== f.id)
  return others.find((x) => x.id === +field(v, 'next' + f.id)) || others[0]
}
function routeEnd(v, q, f) {
  const end = destination(v, q, f)
  if (!end) return note('请先建造其他设施。')
  return form(
    '运往',
    option(
      v,
      'next' + f.id,
      q.colony.pins.filter((x) => x.id !== f.id).map((x) => [x.id, pinName(q, x)]),
      end.id,
      '目的设施',
    ),
  )
}
function planStart(s, v, q, f) {
  const output = s.products.recipes.find((r) => item(s, r.item).stats.level === 1 && r.need[0][0] === q.raw)
  const n = number(v, 'quickHours', 24, 1, 336)
  return `<div class="ct-card">
 ${title('快速铺设', '2 设施 · 2 采集头')}
 ${pair('地表开采', names(s, q.raw))}${pair('初级加工', names(s, output.item))}
 ${pads(form('运行时长 / 小时', qty(v, 'quickHours', 24, 336, 1, '快速铺设时长')), quote('铺设生产线', 'piPreset', { count: n }, q.raw, 'primary', q.survey ? '' : '遥感距离不足'))}
 ${note('按当前资源分布建立生产线，产物送入指挥中心。也可以在建造页逐座铺设。')}
 </div>`
}
function ecu(s, v, q, m) {
  const f = m.selected,
    n = f.id,
    heads = m.heads
  const hours = number(v, 'hours' + n, 24, 1, 336)
  const manual = v.attach === 'head'
  const cycle = 900 * 2 ** [25, 50, 100, 200].filter((n) => hours >= n).length
  const target = limited(v.headEdit || 0, 0, heads.length - 1)
  return `<div class="ct-card">
 ${title('开采程序', names(s, q.raw))}
 <div class="ct-stats">${stat('采集头', heads.length + ' / 10')}${stat('开采周期', remaining(cycle))}${stat('采集头耗能', num(heads.length * 550) + ' MW')}</div>
 ${pads(form('采集头数量', qty(v, 'heads' + n, heads.length, 10, 1, '采集头数量')), form('开采时长 / 小时', qty(v, 'hours' + n, 24, 336, 1, '开采时长')), modify('自动布局', { drawn: drawHeads(f, heads.length), attach: '', headEdit: 0 }, 'small'), modify(manual ? '结束定位' : '手动放置', { attach: manual ? '' : 'head', headEdit: target, globe: 'off' }, manual ? 'selected' : 'small'))}
 ${manual ? note('在地表点击放置第 ' + (target + 1) + ' 号采集头。重叠会降低产量。') + pads(...heads.map((p, i) => modify('#' + (i + 1) + ' · ' + dots(density(q, ...p), 0) + '%', { headEdit: i }, 'small ' + (i === target ? 'selected' : '')))) : ''}
 ${pads(quote(f.next ? '重启程序' : '安装程序', 'piExtract', { node: n, slot: heads.length, path: heads.flat(), count: hours }, q.raw, 'primary', q.survey ? '' : '超出遥感范围'), modify('查看路线', { landTab: 'lines', attach: '' }))}
 ${note('关闭面板后仍会生产。未设置路线或终点无法接收时，溢出的产物会丢失。')}
 </div>`
}
function recipe(s, v, q, f) {
  const allowed = { basic: [1], advanced: [2, 3], tech: [4] }[f.kind]
  const recipes = s.products.recipes.filter((r) => allowed.includes(item(s, r.item).stats.level))
  const id = 'scheme' + f.id
  const r = recipes.find((r) => r.item === +field(v, id, f.item)) || recipes[0]
  return `<div class="ct-card">${title('生产工艺', remaining(r.seconds) + ' / 批')}
 ${option(
   v,
   id,
   recipes.map((r) => [r.item, 'P' + item(s, r.item).stats.level + '　' + item(s, r.item).name]),
   r.item,
   '更换工艺',
 )}
 ${r.need.map(([k, count]) => pair(learn(k, names(s, k), 'small text'), num(loadOf(f.store, k)) + ' / ' + num(count))).join('')}
 ${pair('每批产出', names(s, r.item) + ' × ' + r.units, 'ct-good')}
 ${pads(quote(f.item === r.item ? '当前工艺' : '安装工艺', 'piRecipe', { node: f.id }, r.item, 'primary', f.item === r.item ? '已采用该工艺' : ''), modify('接入物流', { landTab: 'lines' }))}
 </div>`
}
function manage(s, v, b, q, m) {
  const c = q.colony,
    f = m.selected,
    k = q.works[f.kind]
  const rank = grade[c.level] === '—' ? '基础' : grade[c.level]
  const later =
    f.next > 0 ? when(s, f.next, '结算中') : f.item ? (f.kind === 'ecu' ? '已结束' : '等待原料') : '—'
  const stock = pileSize(s, f.store)
  const out = f.item ? names(s, f.item) : '尚未设定'
  return `<div class="ct-card">
 ${title('设施管理', '指挥中心 ' + rank)}
 ${stationPicker(v, q, f)}
 ${f.kind === 'center' ? pads(inspectCenter(q), quote(q.next ? '升级 ' + grade[c.level + 1] + ' · ' + credit(q.next) : '已满级', 'piUpgrade', {}, 0, '', !q.next ? '达到等级上限' : b.ranks[54] <= c.level ? '需要更高技能' : ''), jump('course', '扩容技能', { course: 54 }, 'small'), modify('建造', { landTab: 'build' }, 'primary')) : `<div class="ct-stats">${stat('占用 CPU', num(k.cpu + 110 * (f.heads?.length || 0)) + ' tf')}${stat('能量栅格', num(k.mw + 550 * (f.heads?.length || 0)) + ' MW')}${stat('下一周期', later)}</div>`}
 ${f.item ? pair('正在生产', out) + pair('累计交付 / 丢失', num(f.moved || 0) + ' / ' + num(f.lost || 0), f.lost ? 'ct-gold' : '') : ''}
 ${f.kind === 'ecu' && f.item ? pair('程序结束', stamp(f.end)) + pair('起始产量 / 周期', num(f.rate) + ' / ' + remaining(f.step)) : ''}
 ${k.space ? pair('库存', cubic(stock) + ' / ' + num(k.space) + ' m³') + meter(pct(stock, k.space * 1000)) + goodsList(s, f.store) : ''}
 ${pads(k.space ? modify('运输', { landTab: 'lines' }, 'small') : '', ['center', 'pad'].includes(f.kind) ? modify('进出口', { landTab: 'customs' }, 'small') : '', f.kind === 'center' ? q.estate ? '' : quote('放弃殖民地', 'piRemove', {}, 0, 'small text ct-bad') : quote('拆除此设施', 'piRecycle', { node: f.id }, 0, 'small text ct-bad'))}
 </div>
 ${f.kind === 'center' && c.pins.length === 1 ? planStart(s, v, q, f) : f.kind === 'ecu' ? ecu(s, v, q, m) : !k.space ? recipe(s, v, q, f) : summary(s, v, q)}`
}
function summary(s, v, q) {
  return `<div class="ct-card">${title('生产状态', q.colony.pins.length + ' 座设施')}
 ${
   q.colony.pins
     .filter((x) => x.kind !== 'center')
     .map((f) =>
       pair(
         tab('landNode', pinName(q, f), { id: f.id }, 'small text'),
         f.next
           ? when(s, f.next, '结算中')
           : f.item
             ? f.kind === 'ecu'
               ? '已结束'
               : '等待原料'
             : q.works[f.kind].space
               ? cubic(pileSize(s, f.store))
               : '未配置',
       ),
     )
     .join('') || note('可在建造页选择设施。')
 }
 </div>`
}
function build(s, v, q, m) {
  const f = m.selected,
    what = field(v, 'kind', 'storage')
  const k = q.works[what],
    [x, y] = m.pos
  const edge = +field(v, 'splice', f.id)
  const overlap = q.colony.pins.some((a) => Math.hypot(x - a.point[0], y - a.point[1]) < 66)
  const need = overlap ? '请在地表点选空地' : what === 'tech' && q.climate > 2 ? '需要温带或荒原' : ''
  return `<div class="ct-card">
 ${title('展开设施', x + ' / ' + y)}
 ${form(
   '建造类型',
   option(
     v,
     'kind',
     Object.entries(q.works)
       .filter(([tag]) => tag !== 'center')
       .map(([tag, a]) => [tag, a.name + ' · ' + credit(a.price)]),
     what,
     '建造类型',
   ),
 )}
 <div class="ct-stats">${stat('CPU', num(k.cpu) + ' tf')}${stat('能量栅格', num(k.mw) + ' MW')}${stat('储量', k.space ? num(k.space) + ' m³' : '—')}</div>
 ${form('自动连接至', option(v, 'splice', [[0, '稍后连线'], ...q.colony.pins.map((a) => [a.id, pinName(q, a)])], f.id, '自动连接'))}
 ${pads(form('X', qty(v, 'placeX', x, 10000, 0, '地表横坐标')), form('Y', qty(v, 'placeY', y, 10000, 0, '地表纵坐标')), quote('确认建造', 'piBuild', { node: edge, mode: what, x, y }, 0, 'primary', need))}
 ${note(need || '坐标范围 0–10,000。地表点击空白处选址，跨越距离越远，链路消耗越高。', need ? 'caution' : '')}
 </div>${summary(s, v, q)}`
}

function logistics(s, v, q, m) {
  const f = m.selected,
    c = q.colony,
    to = destination(v, q, f)
  const link =
    to && (c.links || []).findIndex((l) => (l.a === f.id && l.b === to.id) || (l.b === f.id && l.a === to.id))
  const existing = link >= 0 && c.links?.[link],
    cost = q.usage.links?.[link]
  const storage = q.works[f.kind].space
  const goodsFor = f.item
    ? [f.item]
    : [
        ...new Set([
          ...(formula(s, to?.item)?.need || []).map((x) => x[0]),
          ...goods(s, f.store).map((x) => x[0]),
        ]),
      ]
  const choose = goodsFor.find((x) => x === +field(v, 'flow' + f.id)) || goodsFor[0]
  const cnt =
    f.kind === 'ecu'
      ? f.rate
      : formula(s, f.item)?.units || formula(s, to?.item)?.need.find((a) => a[0] === choose)?.[1] || 1
  const tag = 'count' + f.id + 'i' + choose + 'to' + to?.id
  const n = number(v, tag, cnt),
    line = { node: f.id, link: to?.id }
  const via = String(field(v, 'steps', '')).trim()
  const path = via
    ? [
        line.node,
        ...via
          .split(/[^0-9]+/)
          .filter(Boolean)
          .map((k) => number(v, '__' + k, +k, 1, 1e9)),
        line.link,
      ]
    : []
  const run = to
    ? `
  ${cost ? pair('直连 · ' + num(cost.km) + ' km', cubic(cost.used) + ' / ' + cubic(cost.max) + ' 每小时') + meter(pct(cost.used, cost.max)) : note('尚未直连。物流可以自动寻找 6 段以内的路径。')}
  ${pads(existing ? quote('升级链路', 'piWiden', line, 0, 'small', existing.level === 10 ? '带宽已到上限' : '') + quote('拆除链路', 'piUnlink', line, 0, 'small') : quote('铺设链路', 'piLink', line, 0, 'small'))}
  ${
    choose
      ? `
  ${pads(
    form(
      '物资',
      option(
        v,
        'flow' + f.id,
        goodsFor.map((k) => [k, item(s, k).name]),
        choose,
        '物流物资',
      ),
    ),
    form('单位', qty(v, tag, cnt, 99999999, 1, '每批数量')),
  )}
  ${form('中继设施编号 · 可选', input(v, 'steps', '', '留空自动寻路，多个编号以空格分隔', 'maxlength="36"'))}
  ${pads(
    quote(
      '新建路线',
      'piRoute',
      { ...line, path, count: n },
      choose,
      'primary',
      path.length > 7 ? '最多 6 段' : '',
    ),
    storage
      ? quote(
          '加急转运',
          'piMove',
          { ...line, count: n },
          choose,
          '',
          n > loadOf(f.store, choose) ? '存量不足' : c.express > s.now() ? '加急转运冷却中' : '',
        )
      : '',
  )}
  ${c.express > s.now() ? pair('加急冷却', when(s, c.express)) : ''}`
      : note('来源需有产物或库存，仓储设施也可向已设定工艺的工厂送料。')
  }
 `
    : ''
  return `<div class="ct-card">
  ${title('链路与物流', '自动路线最长 6 段')}
  <div class="ct-two">${stationPicker(v, q, f, '从') + routeEnd(v, q, f)}</div>${run}
 </div><div class="ct-card">${title('物资路线', (c.links?.length || 0) + ' 条链路')}
 ${(c.routes || []).map((r, i) => `<div class="ct-foe">${plate(item(s, r.item))}<span>${names(s, r.item)} × ${num(r.units)}<small>${r.path.map((x) => '#' + x).join(' → ')}</small></span>${quote('移除', 'piEndRoute', { node: i }, 0, 'small')}</div>`).join('') || note('尚无自动运输路线。')}</div>`
}
function duty(s, v, b, q, m) {
  const c = q.colony,
    f = m.selected,
    cc = f.kind === 'center',
    pad = f.kind === 'pad'
  const at = b.docked && q.sector === q.here,
    office = q.office
  const tier = office.fee + office.npc
  const transit = rights(s, q) || (!at && orbitOf(s) !== q.way ? '请先到达行星主轨道' : '')
  const pickup = q.district?.overhead ? '' : transit
  const out = at ? b.stock : b.cargo
  const list = [...new Set([f.store, c.office, out].flatMap((o) => goods(s, o).map((a) => a[0])))]
  const k = +field(v, 'export' + f.id)
  const id = list.includes(k) ? k : list[0]
  const n = number(v, 'batch', 1)
  const dispatch = (name, act, from, why = '') =>
    quote(
      name,
      act,
      { node: f.id, count: n },
      id,
      'small',
      (!openForWork(q, b) && act !== 'piCollect' ? '登陆站尚未通航' : why) || rights(s, q) ||
        (loadOf(from, id) < n ? '库存不足' : ''),
    )
  const body = id
    ? `<div class="ct-card">${title('调拨', cubic(item(s, id).volume * n))}
 ${pads(
   form(
     '产品',
     option(
       v,
       'export' + f.id,
       list.map((i) => [i, item(s, i).name]),
       id,
       '调拨产品',
     ),
   ),
   form('数量', qty(v, 'batch', 1, 9999999)),
 )}
 <div class="ct-stats">${stat('地表', num(loadOf(f.store, id)))}${stat('海关', num(loadOf(c.office, id)))}${stat(at ? '本站' : '货舱', num(loadOf(out, id)))}</div>
 ${pads(cc ? dispatch('发射至主轨道', 'piLaunch', f.store, c.dispatch > s.now() ? '发射冷却中' : '') : '', pad ? dispatch('出口至海关', 'piExport', f.store, office.open ? '' : '无通行权') + dispatch('进口至发射台', 'piImport', c.office, office.open ? '' : '无通行权') : '', dispatch('送入海关', 'piConsign', out, transit), dispatch('海关提货', 'piCollect', c.office, pickup))}
 </div>`
    : note('还没有可调拨的行星物资。')
  const boxes = (c.launches || [])
    .map(
      (
        l,
      ) => `<div class="ct-foe"><span>${names(s, l.item)} × ${num(l.count)}<small>剩余 ${when(s, l.until, '已衰变')}</small></span>
 ${quote('取回整箱', 'piReceive', { node: l.id, count: l.count }, l.item, 'small', at || transit ? '请亲自到主轨道取回' : '')}
 ${quote('取回 ' + num(n), 'piReceive', { node: l.id, count: n }, l.item, 'small', at || transit || l.count < n ? '需在主轨道选择合适数量' : '')}</div>`,
    )
    .join('')
  return `<div class="ct-card">
 ${title(esc(office.owner || '轨道海关'), office.open ? '可使用' : '无访问权')}
 ${stationPicker(v, q, f)}
 ${pair('海关仓储', cubic(pileSize(s, c.office)) + ' / 35,000 m³')}
 ${pair('出口 / 进口', tier + '% / ' + dots(tier / 2) + '%')}
 ${note('基础税 ' + office.npc + '%　·　运营方 ' + office.fee + '%。指挥中心每次可发射 500 m³，发射箱保留 5 天。')}
 ${!cc && !pad ? note('请选中发射台或指挥中心。', 'caution') : ''}
 ${pads(arc(s, v, q), jump('stead', '轨道设施', { product: q.sector < 4096 && stars[q.sector].security === 0 ? 6833 : 6834, planetRef: q.planet }, 'small'), jump('course', '海关技能', { course: 59 }, 'small'))}
 </div>${body}
 ${boxes ? `<div class="ct-card">${title('发射箱')}${boxes}</div>` : ''}
 <div class="ct-card">${title('海关库存')}${goodsList(s, c.office)}</div>`
}
export function render(s, v, b) {
  const q = b.pages.planet
  if (v.estateRef && !q.estate && b.request?.profile === v.estateRef) {
    Object.assign(v,{estateRef:0,landTab:'title',pin:0,fields:{},attach:''})
  }
  const m = defaultView(s, v, q)
  const scenes = {
    geo: '资源',
    ...(q.district ? { ports: '登陆站', title: '所有权' } : {}),
    ...(q.district?.title.owner ? { ring:'近轨防御' } : {}),
    ...(hasWorks(q,b) ? { works: '军团产线' } : {}),
    ...(q.district?.survey ? {monuments:'巨构'} : {}),
    ...(q.district?.bond ? { bond: '海关仓' } : {}),
    control: q.colony ? '设施' : '部署',
    ...(q.colony ? { build: '建造', lines: '物流', customs: '进出口' } : {}),
  }
  // A body change can insert a tab while a click is in flight. Never turn
  // the previous body's focused button into a different command in place.
  const landTabs = `tabs-${q.sector}-${q.planet}-${Object.keys(scenes).join('-')}`
  const show =
    m.tab === 'title' ? charterTitle(s,v,b,q)
      : m.tab === 'ring' ? defenses(s,v,b,q)
      : m.tab === 'works'
      ? workList(s,v,b,q)
      : m.tab === 'monuments' ? monumentList(v,b,q)
      : m.tab === 'bond'
        ? bondList(s,v,b,q)
        : m.tab === 'ports'
      ? portList(s, v, b, q)
      : m.tab === 'sites'
      ? sites(s, v, b, q)
      : m.tab === 'geo'
        ? distribution(s, v, q)
        : !q.colony
          ? establish(s, v, b, q, m)
          : m.tab === 'lines'
            ? logistics(s, v, q, m)
            : m.tab === 'build'
              ? build(s, v, q, m)
              : m.tab === 'customs'
                ? duty(s, v, b, q, m)
                : manage(s, v, b, q, m)
  return (
    banner(s, v, b, q) +
    `<div class="ct-planet-split${['title','ring'].includes(m.tab)?' ct-title-mode':''}">
  ${renderMap(s, v, b, q, m)}
  <div class="ct-rightland"><div class="ct-segments" data-key="${landTabs}">${Object.entries(scenes)
    .map(([k, label]) => tab('landTab', label, { k }, m.tab === k ? 'selected' : ''))
    .join('')}</div>
   <div data-key="pane-${m.tab}-${q.planet}-${q.sector}-${q.estate||0}" class="ct-landscroll">${estateHeader(q)}${!openForWork(q, b) && !['ports','sites','title','ring','bond','monuments'].includes(m.tab)
      ? `<section class="ct-ground-hold">${tab('landTab', '查看登陆站', { k: 'ports' }, 'small')}<b>未通航</b><span>${q.colony ? '原有产线暂停，地表库存仍在' : '可勘察和野外着陆'}</span></section>`
      : ''}${show}</div>
  </div></div>`
  )
}
function pick(c, i, j, page = 'control') {
  const { v } = c
  Object.assign(v, {
    solar: i,
    body: j,
    estateRef: 0,
    stratum: null,
    place: null,
    pin: 0,
    fields: {},
    product: null,
    landTab: page,
    districtSlot: 0,
    minePoint: null,
    attach: '',
    drawn: null,
    mapAnchor: null,
    mapZoom: null,
    spin: 0,
    globePitch: 0,
    globeLot: '',
    headEdit: 0,
  })
  c.need()
}
function focus(c, id) {
  const { v } = c,
    q = v.board.pages.planet
  const f = located(q, id)
  Object.assign(v, { pin: id, globeLot: '', spin: 0, globePitch: 0, drawn: null, attach: '', headEdit: 0, mapAnchor: f?.point })
  if (v.fields) delete v.fields.facility
  c.refresh()
}
function layer(c, id) {
  c.v.stratum = id
  c.v.globe = 'off'
  c.v.heat = 'on'
  c.need()
}
export function action(cmd, x, c) {
  const { s, v, route, refresh } = c
  const q = v.board.pages.planet
  if (cmd === 'globeOpen') {
    const catalog = globeDirectory(q, v, defaultView(s, v, q))
    return openSurface(c, q, catalog?.rows.find(r => r.key === x.key))
  }
  if (cmd === 'estatePick') {
    Object.assign(v,{ estateRef:x.ref, landTab:'control', pin:0, fields:{}, place:null, drawn:null,
      attach:'', mapAnchor:null, mapZoom:null,headEdit:0, globe:'off' })
    return c.need()
  }
  if (cmd === 'landPick') return pick(c, x.i, x.j)
  if (cmd === 'bondPick') return pick(c,x.i,x.j,'bond')
  if (cmd === 'landNode') return focus(c, x.id)
  if (cmd === 'landLayer') return layer(c, x.id)
  if (cmd === 'landDistrict' && q.district?.areas[x.slot]) {
    locateStation(v, q, x.slot)
    return refresh()
  }
  if (cmd === 'landVisit' || cmd === 'millMine') {
    const d=q.district
    if(!d?.overhead||v.board.docked||!s.descent) return
    let field
    if (cmd==='landVisit') {
      if(!located(q,x.pin))return
      field=siteCode({pin:x.pin,estate:q.estate})
    } else {
      const w=d.works[x.slot]
      if(!w?.built||!w.line?.levels?.[0]) return
      field=siteCode({mine:x.slot+1})
    }
    c.close()
    return s.descent.open({field})
  }
  if (cmd === 'visitMonument') {
    if (!q.district?.overhead || v.board.docked || !s.descent) return
    c.close()
    return s.descent.open({ vista: x.index })
  }
  if (cmd === 'monumentPlot') {
    v.monumentSlot = x.node
    return refresh()
  }
  if (cmd === 'monumentArea' || (cmd === 'landTab' && x.k === 'monuments')) {
    const d = q.district
    if (!d?.survey) return
    const slot = x.slot ?? workSlot(q, v)
    const area = d.pads[slot]
    locateStation(v, q, slot)
    v.districtSlot = slot
    v.monumentSlot = Math.max(
      0,
      d.survey.plots.slice(3 * area, 3 * area + 3).findIndex((p) => p.ruin || p.job),
    )
    v.landTab = 'monuments'
    return refresh()
  }
  if (cmd === 'millVisit' || cmd === 'millFind') {
    const d = q.district
    if (!d?.works[x.slot]?.built) return
    if (cmd === 'millVisit') {
      if (!d.overhead || v.board.docked || !s.descent) return
      c.close()
      return s.descent.open({ factory: d.pads[x.slot] })
    }
    locateStation(v,q,x.slot)
    v.landTab = 'works'
    v.mapZoom = 10
    return refresh()
  }
  if (cmd === 'millSite' || cmd === 'millHome' || (cmd === 'landTab' && x.k === 'works')) {
    const i = x.slot ?? workSlot(q,v)
    if (!q.district?.stations[i]) return
    locateStation(v,q,i)
    const w = q.district.works[i]
    Object.assign(v,{ landTab: 'works', minePoint: null, attach: '', heat: 'on' })
    if (w.built && w.line) v.stratum = w.line.raw
    c.need()
    return refresh()
  }
  if (cmd === 'landTab') {
    if (x.k === 'title') Object.assign(v,{globe:'off',mapAnchor:[5000,5000],mapZoom:1})
    if (x.k === 'ports' && q.district)
      locateStation(v, q, q.district.pads[v.districtSlot] || 0)
    v.landTab = x.k
    if (x.k === 'title' || x.k === 'ring') requestAnimationFrame(()=>{
      const area=document.querySelector('.ct-title-mode .ct-rightland')
      if (area?.getBoundingClientRect().top < 0 || area?.getBoundingClientRect().top > innerHeight*.55)
        area.scrollIntoView({block:'start'})
    })
    v.attach = ''
    if (x.k === 'build') {
      v.globe = 'off'
      clearXY(v)
    }
    if (x.k === 'customs' && !['center', 'pad'].includes(located(q, v.pin)?.kind))
      return focus(c, q.colony.pins.find((x) => x.kind === 'pad')?.id || 1)
    return refresh()
  }
  if (cmd === 'outSchool' && x.path[0] === s.scene.sector.id) {
    c.close()
    return route.start(x.path.slice(1), true, null)
  }
  if (cmd === 'planetCourse' && x.realm === here(s) && x.realm < 4096 && x.way === q.way) {
    c.close()
    return route.start([], true, x.way)
  }
  if (cmd === 'landZoom') {
    const m = defaultView(s, v, q)
    v.globe = 'off'
    if (x.factor === 0) {
      v.mapZoom = 1
      v.mapAnchor = [5000, 5000]
    } else if (x.factor < 0) {
      v.mapAnchor = m.selected?.point || strongest(q)
      if (v.landTab === 'works') {
        v.minePoint = v.mapAnchor
        c.need()
      } else v.place = v.mapAnchor
      clearXY(v)
      v.mapZoom = m.selected ? 5 : 1.7
    } else {
      v.mapAnchor = m.pos
      v.mapZoom = limited((v.mapZoom || (q.colony ? 4 : 1)) * x.factor, 1, 24)
    }
    refresh()
  }
}
function clearXY(v) {
  if (!v.fields) return
  delete v.fields.placeX
  delete v.fields.placeY
}
export function change(k, el, c) {
  const { s, v } = c,
    q = v.board.pages.planet
  if (k === 'globeTarget') {
    delete v.fields[k]
    Object.assign(v, { globeLot: el.value, spin: 0, globePitch: 0 })
    c.refresh()
    return true
  }
  const val = +el.value
  if (k === 'resource' || k === 'chooseBody' || k === 'chooseHolding' || k === 'facility') {
    delete v.fields[k]
    if (k === 'resource') layer(c, val)
    if (k === 'chooseBody') pick(c, q.sector, val)
    if (k === 'chooseHolding')
      el.value === 'local' ? pick(c, here(s), homeNo(s)) : pick(c, ...el.value.split('-').map(Number))
    if (k === 'facility') focus(c, val)
    return true
  }
  if (k.startsWith('heads')) {
    v.drawn = null
    v.headEdit = 0
  }
  if (k === 'placeX' || k === 'placeY') {
    const point = defaultView(s, v, q).pos.slice()
    point[k === 'placeX' ? 0 : 1] = Math.floor(limited(val, 0, 10000))
    v.place = point
  }
}
export function signed(c, m) {
  const v = c.v,
    q = m.pages.planet
  if (m.done === 'planetClaim') Object.assign(v,{landTab:'title',estateRef:0,pin:0,fields:{},drawn:null,attach:''})
  if (m.done === 'buildLanding' && m.request?.mode === 'annex') {
    v.districtSlot = q.district.stations.length-1
    v.landTab = 'works'
  }
  if (m.done === 'piRemove') pick(c, q.sector, q.planet)
  if (['piStart', 'piPreset', 'piBuild'].includes(m.done)) {
    const f = m.done === 'piBuild' ? q.colony.pins.at(-1) : q.colony.pins[0]
    Object.assign(v, {
      landTab: 'control',
      pin: f.id,
      mapAnchor: q.colony.pins[0].point,
      mapZoom: 5,
      place: null,
      globe: 'off',
      fields: {},
      drawn: null,
      attach: '',
    })
  }
  if (m.done === 'piRecycle') focus(c, 1)
  if (m.done === 'piExtract') Object.assign(v, { attach: '', drawn: null })
}
export function after(c) {
  const el = document.querySelector('.ct-terrain'),
    { v, s } = c
  if (!el || !v.board?.pages.planet) return
  const q = v.board.pages.planet
  landMap(el, c, q, defaultView(s, v, q))
}
