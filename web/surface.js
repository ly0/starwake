import { icon, num } from './icons.js'
import {
  $,
  roman,
  pads,
  loc,
  price,
  bar,
  seconds,
  timer,
  items,
  skillLabel,
  good,
  available,
  timeBar,
} from './ui.js'
import {
  button,
  go,
  pick,
  cmd,
  fly,
  KV,
  section,
  title,
  notice,
  empty,
  actions,
  row,
} from './controls.js'

import { environment } from './regions.js'

const bases = (s) => s.brief.career.outposts || []
const sum = (b) => b.bins.reduce((a, n) => a + n, 0)
const location = (v, s) => v.planet ?? s.scene.sector.id
const stamp = (degrees, north, south) => Math.abs(degrees) + '° ' + (degrees < 0 ? south : north)
const details = (s, v) => {
  const port = location(v, s)
  const b = bases(s).find((x) => x.sector === port)
  const world = environment(port)
  const spec = s.catalog.surfaces[world.globe]
  const site = v.site ?? b?.site ?? 5
  return { b, world, spec, site, id: port, here: s.scene.sector.id === port }
}
const jump = (id) => go('map', '规划航线', { tab: 'planner', item: id }, 'small')
const needMaterial = (s, item, n) => {
  const owned = available(s, item)
  return go(
    'market',
    row(
      good(item),
      s.catalog.goods[item].name,
      '随舰物资',
      `<b class="${owned < n ? 'loss' : 'gain'}">${owned} / ${n}</b>`,
    ),
    { item },
    'shelf-item requirement',
  )
}
function pointer(s, v) {
  const { b, spec, world, id, site, here } = details(s, v)
  const selected = s.planet.details[site]
  return `<div class="planetDesk" style="--world: url('media/${world.sky}.webp')">
 <div class="geoHead">
   <div><small>${s.catalog.sectors[id % 16].name}　/　${String(id).padStart(4, '0')}</small><h3>${loc(id)} <em>·</em> ${world.world.name}</h3></div>
   ${here ? '<span class="sensorLED"><i></i>本地</span>' : go('industry', '返回本地', { tab: 'surface' }, 'small')}
 </div>
 <div class="surveySurface" id="surveySurface" data-persist></div>
 <div class="geoLegend">
 <div><span class="muted">勘测点　</span><b>${pads(site + 1)}　${spec.sites[site]}</b></div>
 <span>${stamp(selected.lat, 'N', 'S')}　${stamp(selected.lon, 'E', 'W')}</span>
 </div>
 <div class="siteSelector">${spec.sites.map((_name, i) => pick(pads(i + 1), { site: i }, (i === site ? 'active ' : '') + (b?.site === i ? 'ownedSite' : ''))).join('')}</div>
 </div>`
}

function landing(s, v) {
  const { b, spec, id, site, here } = details(s, v)
  const info = s.planet.details[site]
  const config = s.catalog.outpost
  const room = bases(s).length < s.planet.slots
  const missing = available(s, 6) < config.glass
  const priceOk = s.self.credits >= config.price
  const why = !here
    ? '请前往目标星系'
    : !s.self.docked
      ? '请先停靠星港'
      : !room
        ? '需要更多开发许可'
        : missing
          ? '请将折光玻璃装入货舱'
          : !priceOk
            ? '可用余额不足'
            : ''
  const build = () => {
    if (b)
      return (
        notice('每个星系只能持有一处设施。') +
        actions(pick('返回 ' + spec.sites[b.site], { site: b.site }, 'primary'))
      )
    return (
      section('设施建设', '开发许可　' + bases(s).length + ' / ' + s.planet.slots) +
      needMaterial(s, 6, config.glass) +
      KV('一次性建设费', price(config.price), 'gold') +
      (why ? notice(why, 'warning', 'info') : '') +
      actions(
        !here
          ? jump(id)
          : !s.self.docked
            ? fly('dock', '前往星港')
            : missing
              ? go('industry', '制造玻璃', { item: 0 })
              : !room
                ? go('tasks', '获取声望')
                : go('industry', '殖民地', { tab: 'holdings' }, 'text'),
        button('buildPost', '建立设施', { site, id }, 'primary', why),
      )
    )
  }
  return `<div class="surveyTitle">${icon('planet', 29)}<div><small>勘测点　${pads(site + 1)}　/　${spec.sites[site]}</small><h3>${spec.building}</h3></div></div>
 <p class="geoFlavor">${spec.lore}</p>
 ${section('资源预测', '产出　/　周期')}
 <div class="forecast">${spec.resource
   .map(
     (n, i) =>
       `<div>${good(n)}<span>${s.catalog.goods[n].name}<small>${i === 2 ? '加工产物' : spec.labels[i]}</small></span><strong>× ${info.yield[i]}</strong><em>${info.seconds[i]} s</em></div>`,
   )
   .join('')}</div>
 ${build()}`
}
function manage(s, v) {
  const { b, spec, id, site, here } = details(s, v)
  const config = s.catalog.outpost,
    chosen = s.planet.details[site],
    q = b.schedule,
    locked = !!q.left
  const position = !here ? '需前往目标星系' : !s.self.docked ? '需停靠当地星港' : ''
  const elevator =
    here &&
    s.scene.sector.orbit === 1 &&
    !['cross', 'slip'].includes(s.self.action) &&
    s.entities.some((e) => e.kind === 'landmark' && e.distance <= 4)
  const depot = elevator ? '' : position
  const sectionName = v.surfaceTab || 'operate'
  const cap = config.capacity * b.level[1],
    stock = sum(b)
  const packet = (mode, item = 0, slot = 0) => ({
    op: 'outpost',
    mode,
    item,
    slot,
    value: id,
    ref: b.ref,
  })
  const route = !here ? jump(id) : !s.self.docked ? fly('dock', '返回星港', null, 'small') : ''
  const head = `<div class="surveyTitle">${icon('industry', 27)}<div><small>${spec.sites[b.site]}　·　${locked ? '作业中' : '待机'}</small><h3>${spec.building}</h3></div>${route}</div>
 <div class="surfaceMeters">
 <div>${KV('储能', b.fuel + ' / ' + config.maxFuel)}${bar(b.fuel, config.maxFuel)}</div>
 <div>${KV('库存', stock + ' / ' + cap)}${bar(stock, cap)}</div></div>
 <div class="surfaceModes">${[
   ['operate', '生产线'],
   ['stock', '仓库与能源'],
   ['upgrade', '设施管理'],
 ]
   .map(([k, n]) => pick(n, { surfaceTab: k }, sectionName === k ? 'now' : ''))
   .join('')}</div>`
  if (sectionName === 'stock') {
    const n = available(s, 14),
      max = Math.floor((config.maxFuel - b.fuel - Math.max(0, q.left - 1)) / config.charge)
    const why = depot || (n < 1 ? '货舱缺少晶格电池' : max <= 0 ? '储能充足' : '')
    return (
      head +
      section('轨道仓库', num(b.total) + ' 累计产出') +
      spec.resource
        .map((n, i) =>
          go(
            'market',
            row(good(n), s.catalog.goods[n].name, '星港行情', `<b>× ${b.bins[i]}</b>`),
            { item: n },
            'shelf-item',
          ),
        )
        .join('') +
      actions(
        go('cargo', '检查货舱', {}, 'text small'),
        cmd(
          '提取至货舱',
          packet('collect'),
          'primary',
          depot || (!stock ? '仓库为空' : items(s.self) >= s.self.capacity ? '货舱已满' : ''),
        ),
      ) +
      section('电网补给', '1 枚电池　+ ' + config.charge + ' 周期') +
      actions(
        go('market', '晶格电池 · ' + n, { item: 14 }, 'text small'),
        cmd('充能', packet('charge', 0, 1), '', why),
      ) +
      (elevator
        ? notice('天梯已连接，可直接提货和充能。扩建需要停靠星港。')
        : depot
          ? notice('可停靠当地星港，或进入晨昏线天梯 4 km 范围提货及充能。')
          : '')
    )
  }
  if (sectionName === 'upgrade') {
    return (
      head +
      config.columns
        .map((a, i) => {
          const level = b.level[i],
            cost = a.price * level,
            n = a.amount * level
          const why =
            position ||
            (level >= 3
              ? '已满级'
              : locked
                ? '作业进行中'
                : s.self.credits < cost
                  ? '余额不足'
                  : available(s, a.parts) < n
                    ? '材料不足'
                    : '')
          return `<div class="buildings">${section(a.name + '　' + roman[level], skillLabel(level, 3))}<small>${a.text}</small>
    ${level < 3 ? actions(go('market', s.catalog.goods[a.parts].name + ' × ' + n, { item: a.parts }, 'text small'), cmd('扩建　' + price(cost), packet('expand', i), 'small', why)) : ''}</div>`
        })
        .join('') +
      actions(
        button(
          'retirePost',
          '拆除设施',
          { id, ref: b.ref },
          'text loss small',
          position || (locked || stock ? '请先停机和提货' : ''),
        ),
      )
    )
  }
  const i = locked ? q.program : v.program || 0
  const count = locked ? q.left : Math.max(1, v.count || 1)
  const forecast = locked ? q.units : chosen.yield[i]
  const consumption = i === 2 ? spec.feed[0] + spec.feed[1] : 0
  const short = i === 2 && spec.feed.some((n, j) => n * count > b.bins[j])
  const overflow = stock + (forecast - consumption) * count > cap
  const why =
    b.fuel < count
      ? '储能不足，请到「仓库与能源」充能。'
      : short
        ? '行星仓库缺少原料，请先运行采集。'
        : overflow
          ? '仓储空间不足，请提货或扩建。'
          : ''
  const rows = spec.resource
    .map((n, k) =>
      pick(
        row(
          good(n),
          spec.labels[k],
          s.catalog.goods[n].name + '　× ' + chosen.yield[k],
          `<b>${chosen.seconds[k]} s</b>`,
        ),
        { program: k, count: 1 },
        'shelf-item ' + (i === k ? 'chosen' : ''),
        locked && k !== i ? '作业进行中' : '',
      ),
    )
    .join('')
  const recipe =
    i === 2
      ? `<div class="inputFlow">${spec.feed.map((n, j) => s.catalog.goods[spec.resource[j]].name + ' × ' + n).join('　+　')}　/　周期</div>`
      : ''
  if (locked) {
    const end = q.next + q.seconds * (q.left - 1)
    return (
      head +
      rows +
      recipe +
      `<div class="geoRun">${KV('下一周期', timer(q.next, '正在入库'))}${timeBar(q.next - q.seconds, q.next)}
    ${KV('剩余 ' + count + ' 周期　·　共 ' + forecast * count + ' 件', timer(end, '结算中'))}</div>` +
      actions(
        button('stopPost', '中止作业', { id, ref: b.ref }, 'text small'),
        pick('前往仓库', { surfaceTab: 'stock' }, 'primary'),
      )
    )
  }
  return (
    head +
    rows +
    recipe +
    `<div class="geoCount">周期<span class="grow"></span>${[1, 3, 6, 12, 24, 36].map((n) => pick(n, { count: n }, count === n ? 'chosen' : '')).join('')}</div>` +
    KV(
      '预计 ' + seconds(count * chosen.seconds[i]),
      s.catalog.goods[spec.resource[i]].name + '　× ' + forecast * count,
    ) +
    (why ? notice(why, 'warning') : '') +
    actions(
      pick('查看库存', { surfaceTab: 'stock' }, 'text small'),
      cmd('启动作业', packet('run', i, count), 'primary', why),
    )
  )
}
function overview(s) {
  const c = s.brief.career,
    limit = Math.min(4, 1 + Math.floor(c.standing / 80)),
    id = s.scene.sector.id
  return `<div class="colonyLedger">
 ${title('行星资产', icon('planet', 27), go('industry', '勘测本地', { tab: 'surface' }, 'primary'), '已用许可 ' + bases(s).length + ' / ' + limit + '　·　声望 ' + c.standing)}
 <div class="myBases">${bases(s)
   .map((b) => {
     const w = environment(b.sector)
     const a = s.catalog.surfaces[w.globe],
       q = b.schedule
     return `<div class="colonyAsset">
   <div class="colonyDisc" style="background-image:url('media/${w.world.map}.webp')"></div>
   <div><small>${loc(b.sector)}　/　${a.sites[b.site]}</small><h3>${a.building}</h3>
    ${q.left ? '<span class="cyan">' + a.labels[q.program] + '　' + timer(q.next + q.seconds * (q.left - 1)) + '</span>' : '<small>生产线待机</small>'}</div>
   <div>${KV('储能', b.fuel + ' / ' + s.catalog.outpost.maxFuel)}${KV('库存', sum(b) + ' / ' + s.catalog.outpost.capacity * b.level[1])}</div>
   ${actions(b.sector === id ? '<small>本地</small>' : jump(b.sector), go('industry', '管理', { tab: 'surface', planet: b.sector }, 'primary small'))}
  </div>`
   })
   .join('')}</div>
 ${section('开发指南', '每 80 声望增加 1 项许可，最多 4 项')}
 <p>勘测行星表面，选中资源丰富的区域。将 5 份折光玻璃带入当地星港并支付 6,400 CR 即可建设。每个星系只可建设一处设施。</p>
 <p>你可以在任何星系远程启动或停止作业。两条采集线为加工中枢提供原料，储能限制了连续工作的时长。离线期间作业持续，产出留在当地仓库。飞回对应星港提货或使用晶格电池充能。</p>
 <div class="biomes">${s.catalog.surfaces
   .map((a, i) => {
     const target = [0, 1, 5, 2][i]
     const w = environment(target)
     return go(
       'industry',
       `<i class="planetIcon" style="background-image:url('media/${w.world.map}.webp')"></i><b>${w.world.name}</b><small>${s.catalog.goods[a.resource[2]].name}</small>`,
       { tab: 'surface', planet: target },
       'text',
     )
   })
   .join('')}</div>
 </div>`
}
export function render(s, v) {
  if (v.tab === 'holdings') return overview(s)
  const { b, id, site } = details(s, v)
  if (s.planet?.sector !== id) return empty('正在接收行星测绘资料', '', '', 'planet')
  return `<div class="surveyPlate">${pointer(s, v)}<div class="surfaceReadout" data-key="${id}-${b?.site === site ? 'base' : 'surface'}-${v.surfaceTab || ''}">${b?.site === site ? manage(s, v) : landing(s, v)}</div></div>`
}
export function attach(globe, { s, v, view }) {
  const node = $('#surveySurface')
  if (!node || s.planet?.sector !== location(v, s)) return globe.release()
  const { b, spec, site } = details(s, v)
  globe.attach(node, {
    survey: s.planet,
    names: spec.sites,
    site,
    base: b?.site,
    saver: s.saver,
    available: view.available,
    motion: v.recenter || 0,
  })
}
export function action(op, d, { s, v, commit, confirm }) {
  const post = (mode) =>
    commit({ op: 'outpost', mode, value: +d.id, item: +d.site || 0, ref: +d.ref || 0 })
  if (op === 'buildPost') {
    const { spec, site } = details(s, v)
    const specCost = s.catalog.outpost
    confirm(
      '建设' + spec.building,
      '在' +
        spec.sites[site] +
        '消耗 ' +
        specCost.glass +
        ' 份折光玻璃和 ' +
        num(specCost.price) +
        ' CR。设施将获得 ' +
        specCost.charge +
        ' 个周期的初始储能。',
      () => post('deploy'),
      '建设',
    )
  }
  if (op === 'retirePost')
    confirm(
      '拆除行星设施',
      '将收回许可。建设投入、剩余储能和已扩建项目无法返还。',
      () => post('dismantle'),
      '确认拆除',
    )
  if (op === 'stopPost')
    confirm(
      '停止当前作业',
      '当前周期的储能和原料将损失，尚未开始的周期会全额退回。',
      () => post('stop'),
      '停机',
    )
}
