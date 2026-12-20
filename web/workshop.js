import { passage } from './portticket.js'
import { returnHull } from './lifepod.js'
import { vehicleSpec, pilotingPod } from './capspec.js'
import { dockGuide } from './dockguide.js'
import { hullShelf, slipFacts, narrowShipList, berthIssue } from './berthlist.js'
import { shipModel, shipKey } from './shipkeys.js'
import { waitingHulls, pickupCard, pickupLabel, reserveCard } from './pickup.js'
import { foundation } from './coredata.js'
export { foundation } from './coredata.js'
import { fitted, unpack } from './fitdata.js'
import { workshopStats } from './fitphysics.js'
import { resolveDrive, drivePreview } from './propulsion.js'
import { driveCard, mobileParts } from './drivecard.js'
import { atelier } from './finish.js'
import { readyRecipe } from './oreplan.js'
import { herePort, portName, role, portList } from './galaxy.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import {
  roman,
  pads,
  price,
  clock,
  bar,
  seconds,
  timer,
  items,
  own,
  has,
  shipImg,
  skillLabel,
  good,
  device,
  cargo,
  available,
  materialsAboard,
  timeBar,
} from './ui.js'
import {
  button,
  go,
  pick,
  cmd,
  tab,
  KV,
  section,
  title,
  inset,
  notice,
  empty,
  amount,
  field,
  actions,
  split,
  cols,
  row,
  listItem,
  funding,
  port,
  product,
  recipeFor,
  busy,
} from './controls.js'

import { yardVelocity } from './fitphysics.js'
import { frameCapacity } from './plating.js'
const specs = [
  ['speed', '巡航速度', 'm/s', 'boost'],
  ['hold', '货舱', 'm³', 'cargo'],
  ['shield', '护盾容量', 'HP', 'shield'],
  ['armor', '装甲容量', 'HP', 'armor'],
  ['frame', '结构容量', 'HP', 'hull'],
  ['damage', '脉冲强度', '', 'attack'],
  ['range', '有效射程', 'km', 'target'],
  ['mine', '每轮开采', 'm³', 'mine'],
  ['scan', '分析倍率', '×', 'scan'],
  ['regen', '电容回充', '/s', 'energy'],
  ['repair', '舰体修复', '', 'repair'],
  ['link', '护盾支援', '', 'link'],
]
// Local previews mirror setStats, and never write gameplay state.
// Baselines always come from the current authoritative data packets.
export function simulate(s, id, slots, fit = s.self.fit, level = s.self.level) {
  const c = s.brief.career,
    r = c.ranks,
    d = level - 1
  const stats = {
    ...s.catalog.hulls[id],
    draw: 0,
    repair: 35,
    regen: 5,
    link: 42 + (id === 6 ? 20 : 0),
    abilities: id === 6 ? 8 : 0,
  }
  function add(modifiers) {
    for (const [k, val] of Object.entries(modifiers)) {
      if (k === 'ability') stats.abilities |= 1 << val
      else stats[k] += (k === 'regen' ? 2 : 1) * val
    }
  }
  add({
    speed: 100 * d + 80 * r[0],
    hold: 20 * d + 18 * r[1],
    shield: 20 * d + 14 * r[2],
    armor: 20 * d + 15 * r[3],
    damage: 4 * d + 2 * r[4],
    range: 0.5 * r[5],
    mine: Math.floor(d / 2) + r[6],
    repair: 4 * r[3],
    link: 5 * r[10],
    power: 7 * r[9],
  })
  add(foundation[fit][3])
  slots.forEach((n) => {
    const part = s.catalog.modules[n]
    stats.draw += part.power
    add(part.effects)
    stats.link += part.effects.repair || 0
  })
  if (stats.receiver) {
    const { resolution, range, signature } = stats.receiver
    const extra = stats.scan - s.catalog.hulls[id].scan
    stats.receiver = {
      resolution: Math.round(resolution * (1 + 0.05 * r[8]) * (1 + 0.15 * extra)),
      range: Math.round(range * (1 + 0.05 * r[5])),
      signature,
    }
  }
  if (stats.drive) {
    stats.drive = resolveDrive(
      stats.drive,
      yardVelocity(s.catalog.hulls[id], stats.speed, r[0]),
      slots,
      s.catalog.modules,
      r,
    )
    stats.speed = stats.drive.cruise
  }
  return stats
}
export function live(s) {
  const { stats: b } = s.brief,
    m = s.self
  return {
    ...b,
    armor: m.maxHull,
    shield: m.maxShield,
    range: m.reach,
    hold: m.capacity,
    speed: m.maxSpeed,
    regen: b.energy,
    power: b.output,
  }
}
function output(s, n, path, id, caption, warning = '') {
  // SW1 kept armour and structure in a single number. Convert only at the
  // display boundary so existing drawings still round-trip unchanged.
  const split=(v,k)=>{
    if (v.frame!=null) return v
    const frame=frameCapacity(s.catalog.hulls[k],s.catalog.frames[k]?.role,v.armor)
    return {...v,armor:v.armor-frame,frame}
  }
  n=split(n,id)
  const b = split(live(s),s.self.class||0)
  const test =
    n.drive && b.drive
      ? `<button type="button" class="db-open" aria-haspopup="dialog"
      data-do="seaTrial" data-caption="${esc(caption)}" data-trial-hull="${id}" data-trial="${esc(JSON.stringify(n.drive))}" data-warning="${esc(warning)}">${icon('boost', 15)} 动力试航 ${icon('right', 13)}</button>`
      : ''
  const sensors =
    n.receiver && b.receiver
      ? [
          ['resolution', '扫描分辨率', 'mm', 'scan'],
          ['range', '锁定距离', 'km', 'target'],
          ['signature', '信号半径', 'm', 'radar'],
        ]
      : []
  const rows = [...specs, ...sensors]
    .map(([k, label, unit, glyph], i) => {
      const receiver = i >= specs.length
      const value = receiver ? n.receiver[k] : n[k]
      const extra = value - (receiver ? b.receiver[k] : b[k])
      const improves = k === 'signature' ? extra < 0 : extra > 0
      const affect = k === 'link' && !(n.abilities & 8)
      return `${[0, 2, 5, 7, 9, 12].includes(i) ? '<div class="statHeader">' + { 0: '航行', 2: '防御', 5: '战术', 7: '作业', 9: '工程', 12: '目标锁定' }[i] + '</div>' : ''}
    <div class="telemetry ${affect ? 'muted' : ''}">${icon(glyph, 15)} <span>${label}</span>
    ${!affect && extra ? `<small class="${improves ? 'gain' : 'loss'}">${extra > 0 ? '+' : ''}${num(extra)}</small>` : ''}
    <b>${affect ? '—' : num(value)} <small>${unit}</small></b></div>`
    })
    .join('')
  return `<aside class="statbox">${section(path, icon('tune', 15))}
  <div class="draw ${n.draw > n.power ? 'over' : ''}"><span>${icon('energy', 16)} 反应堆 <b>${num(n.draw)} / ${num(n.power)} MW</b></span>
   ${bar(n.draw, n.power, n.draw > n.power ? 'danger' : '')}<small>${n.draw > n.power ? '超出供电上限 ' + num(n.draw - n.power) + ' MW' : '剩余功率 ' + num(n.power - n.draw) + ' MW'}</small>
  </div>${drivePreview(n.drive, b.drive)}${test}${rows}</aside>`
}
function blueprint(s, id, fit = s.self.fit, tag = '') {
  const h = s.catalog.hulls[id]
  return `<div class="schematic" style="--paint:${h.palette}">
   <div class="yard-heading"><div><span>${h.code}　/　${h.family}</span><h3>${h.name}</h3></div>
   <span class="yard-state">${tag || h.role}</span></div>
   <div data-persist data-model="${shipModel(id)}" data-fit="${fit}" data-paint="${s.brief.career.paints?.[id] || 0}" class="model-holder" style="--portrait:url('media/hulls/${shipModel(id)}.webp')"></div>
   <div class="dimension">${num(h.length)} m</div>
   <small class="viewportHint">${s.saver ? '节能预览' : '拖动旋转　滚轮缩放'}</small>
 </div>`
}
function slotbar(s, index) {
  const c = s.brief.career,
    slots = c.installed[c.active]
  return `<div class="berths">${slots
    .slice(0, vehicleSpec(s.catalog, c.active).sockets)
    .map((id, i) => {
      const label = s.catalog.modules[id].name
      return `<button data-do="bay" data-slot="${i}" data-installed="${id}" class="bay ${index === i ? 'chosen' : ''}" title="插槽 ${i + 1} · ${label}">${device(id, label)}<small>${pads(i + 1)}</small></button>`
    })
    .join(
      '',
    )}<span class="grow"></span>${tab('core', foundation[s.self.fit][0] + ' ' + icon('right', 13), 'text')}</div>`
}
function fitting(s, v) {
  const { career: c } = s.brief,
    m = s.self,
    id = c.active,
    h = s.catalog.hulls[id],
    catalog = s.catalog.modules
  const installed = c.installed[id],
    slot = Math.min(v.slot, h.sockets - 1),
    mod = v.mod,
    chosen = catalog[mod],
    old = installed[slot]
  const test = installed.slice()
  test[slot] = mod
  const spec = simulate(s, id, test),
    known = has(c, mod),
    same = mod === old,
    duplicate = mod && !same && installed.includes(mod)
  const problem = !m.docked
    ? '停靠后可更换设备'
    : same
      ? '已装配'
      : duplicate
        ? '已在其他槽位安装'
        : spec.draw > spec.power
          ? '反应堆功率不足'
          : spec.hold < items(m)
            ? '请先卸下部分货物'
            : ''
  const list = catalog
    .map((a, i) => {
      if (!i || (v.unlocked && !has(c, i))) return ''
      const label = installed.includes(i) ? '已装配' : has(c, i) ? '已授权' : a.cost ? num(a.cost) : '制造'
      return listItem(
        device(i, a.name),
        a.name,
        a.family + ' · ' + a.power + ' MW',
        mod === i,
        { mod: i },
        `<em class="${has(c, i) ? 'gain' : ''}">${label}</em>`,
      )
    })
    .join('')
  const which = busy(s, 'module', mod)
  const accept = known
    ? cmd(same ? '已装配' : '装入 ' + pads(slot + 1), { op: 'install', item: mod, slot }, 'primary', problem)
    : which
      ? go('industry', '查看生产进度', { tab: 'jobs' })
      : chosen.cost
        ? cmd('授权　' + price(chosen.cost), { op: 'device', item: mod }, 'primary', funding(s, chosen.cost))
        : go('industry', '查看制造蓝图', { item: recipeFor(s, 'module', mod) }, 'primary')
  const value = mod
    ? `<div class="part-preview">${driveCard(mod, chosen.name)}<div><h3>${chosen.name}</h3><small>${chosen.family}　/　${chosen.power} MW　${chosen.effects.ability ? 'F' + (chosen.effects.ability + 6) : ''}</small><p>${chosen.text}</p></div></div>`
    : notice('请选择左侧设备，模拟装入该插槽后的属性变化。')
  const left = `${section('舰载设备', pick(v.unlocked ? '我的设备' : '全部设备', { unlocked: !v.unlocked }, 'text small'))}<div class="shelf-track">${list || empty('尚未授权', '选择全部设备查看可用型号')}</div>`
  const middle = `<div class="workbench">${blueprint(s, id, m.fit, h.role + '　/　核心 ' + roman[m.level])}
   ${slotbar(s, slot)}<div class="fitcard">${value}
   ${split(`<small>插槽 ${pads(slot + 1)}　${catalog[old].name}</small>`, actions(old ? cmd('卸下', { op: 'install', item: 0, slot }, '', funding(s)) : '', accept))}
   ${problem && !same && m.docked ? notice(problem, 'warning') : ''}
   </div>${port(s, '航行中仅可模拟装配')}</div>`
  return cols(
    left,
    middle +
      output(
        s,
        spec,
        !same ? '模拟效果' : '当前参数',
        id,
        same ? '当前配置' : chosen.name,
        duplicate ? '同一设备只能安装一件。' : spec.draw > spec.power ? '此配置超过供电上限。' : '',
      ),
    'yard',
  )
}
function hasShuttle(s,where,id) {
  const key=s.brief.career.quays?.[id]
  return key ? s.brief.citadels?.some(x=>x.port===where && x.id===key && !x.reason) : !!s.self.citadel
}
function fleet(s, v) {
  const a = s.catalog.hulls,
    c = s.brief.career,
    id = a[v.item] ? v.item : pilotingPod(s) ? returnHull(s) : c.active,
    h = a[id],
    m = s.self
  const where = (c.berths?.[id] || 0) - 1
  const away = where >= 0 && (where !== herePort(s) || (c.quays?.[id]||0) !== (m.citadel||0))
  const arrivals = waitingHulls(s)
  const delivery = pickupLabel(arrivals?.[id])
  const right =
    id === c.active
      ? '当前驾驶'
      : own(c, id)
        ? away
          ? esc(portName(where,s,c.quays?.[id]))
          : '机库待命'
        : delivery || (id === 7 ? '限定制造' : (s.features?.shipMarket ? '船厂 ' : '') + price(h.price))
  const reason = berthIssue(s, h)
  const quay = s.brief.citadels?.find(x=>x.port === where && x.id === c.quays?.[id])
  const passenger = m.docked && away && where%4096===s.scene.sector.id && hasShuttle(s,where,id)
  const drawing = unpack(s, fitted(s, id))
  const spec = drawing ? workshopStats(s, drawing) : simulate(s, id, c.installed[id]),
    hasIt = own(c, id),
    order = busy(s, 'ship', id),
    recipe = recipeFor(s, 'ship', id)
  const main = `<div class="workbench">${blueprint(s, id, drawing?.core ?? s.self.fit)}<div class="fitcard">
  ${section(h.role, `<span class="gold">${right}</span>`)}${reserveCard(s, id)}${pickupCard(s, id, hasIt)}${slipFacts(s, id, drawing)}${passenger?`<p class="lore">${m.shuttle?'客运途中 · '+esc(m.shuttle.name)+(m.shuttle.podOnly?' · 仅到站':' · 到站登舰'):'本站客运只载驾驶员。'+esc(h.name)+'是你已停放在目的港的舰船。'}</p>`:h.capital===2&&hasIt&&!away&&m.docked&&!m.citadel?`<p class="lore">本站仅保留首次出港。离港后请停靠有权限的 XL 城塞。${s.brief.citadels?.some(x=>(x.owner||x.affiliated)&&(x.size||4)===4&&!x.reason&&x.port%4096===s.scene.sector.id)?'按 D 可返回本星系获准的自有或军团城塞。':''}</p>`:''}<p class="lore">${h.lore}</p>
  <div class="shipload">${s.features?.equipment && s.catalog.frames[id] ? KV('高 · 中 · 低 · 改装', s.catalog.frames[id].slots.join(' / ')) : KV('设备插槽', skillLabel(h.sockets, 6) + '　' + h.sockets)}${KV('基础功率', h.power + ' MW')}</div>
  ${actions(
    s.features?.shipMarket && id > 0
      ? go('market', hasIt ? '打包与寄售' : '玩家买卖', { tab: 'parcel', parcelKey: shipKey(id) })
      : '',
    go('ship', '停靠指南', {tab:'dockGuide', berthShip:id}),
    id === c.active && !pilotingPod(s) && (h.hangar || h.cargoAux || h.miningHold || h.infrastructure)
      ? go('cargo', '打开专用舱', { tab:'specialCargo' }) : '',
    pilotingPod(s) ? '' : go('ship', '试涂装', { tab: 'paint', item: id }),
    !pilotingPod(s) && s.features?.equipment && id !== c.active ? go('ship', '模拟装配', { tab: 'outfit', item: id }) : '',
    order
      ? go('industry', '在建 · 生产队列', { tab: 'jobs' })
      : h.capital || h.freighter || id===150
        ? go('market','船台建造',{tab:'supply',keel:id})
        : !hasIt && recipe >= 0
        ? go('industry', '工业蓝图', { item: recipe })
        : '',
    id === c.active && m.docked && s.features?.capsule ? button('leaveShip','离舰 · 进入太空舱') : '',
    id === c.active
      ? tab(s.features?.equipment ? 'outfit' : 'fitting', '整备当前舰船', 'primary')
      : passenger
        ? m.shuttle
          ? cmd('取消行程',{op:'shuttle',mode:'cancel'})
          : s.features?.passenger
            ? button('passage','站间客运 · 选择到站方式',{hull:id},'primary',items(m)?'请先清空货舱':'')
            : cmd('到站后登上自有舰 · '+h.name,{op:'shuttle',value:where,origin:herePort(s)+1,item:id,ref:c.quays?.[id]||0},'primary',items(m)?'请先清空货舱':'')
      : away
        ? quay
          ? quay.port%4096===s.scene.sector.id
            ? cmd('停靠'+esc(quay.name),{op:'dock',mode:'citadel',ref:quay.id,origin:s.scene.sector.id+1,item:s.scene.sector.orbit||0},'primary',m.docked?'请先离港':quay.reason)
            : go('map','前往城塞星系',{item:quay.port%4096},'primary')
          : go('map', '规划提船航线', { item: where, berth: true }, 'primary')
        : hasIt
          ? cmd(
              '换乘' + h.name,
              { op: 'board', item: id },
              'primary',
              funding(s, 0, spec.hold < items(m) ? '请先卸货' : ''),
            )
          : order || id === 7 || !!delivery
            ? ''
            : cmd(
                '采购舰船　' + price(h.price),
                { op: 'purchase', item: id },
                'primary',
                funding(s, h.price, reason),
              ),
  )}${!hasIt && !delivery && id !== 7 && reason ? notice(reason, 'warning', 'station') : !hasIt && !delivery && id !== 7 && m.credits < h.price ? notice('可用余额还差 ' + price(h.price - m.credits), 'warning', 'wallet') : ''}
  </div>${port(s)}</div>`
  return cols(
    hullShelf(s, v, arrivals),
    main +
      output(
        s,
        spec,
        id === c.active ? '当前参数' : '换乘后参数',
        id,
        id === c.active ? '当前配置' : '换乘后配置',
      ),
    'yard fleet-yard',
  )
}
function cores(s, v) {
  const m = s.self,
    c = s.brief.career,
    id = c.active,
    fit = v.fit ?? m.fit,
    cost = m.level * 5000,
    limit = m.level === 10
  const list = foundation
    .map(([name, sub, mod], i) => {
      const known = m.blueprints & (1 << i),
        active = i === m.fit,
        op = known ? 'fit' : 'fabricate'
      return `<div class="arrayrow ${active ? 'in-use' : ''}">${pick(row(mod ? device(mod) : shipImg(id), name, sub), { fit: i }, 'text ' + (fit === i ? 'current' : ''))}
    ${cmd(active ? '已装配' : known ? '装配' : '制造', { op, value: i }, '', active ? '已装配' : funding(s, known ? 0 : 3000, !known && available(s, 0) < 60 ? '未挂单星砂矿不足' : ''), { fit: i })}</div>`
    })
    .join('')
  const level = m.level + Number(!!v.showUpgrade && !limit)
  const drawing = unpack(s, fitted(s, id))
  const spec = drawing
    ? workshopStats(s, { ...drawing, core: fit }, level)
    : simulate(s, id, c.installed[id], fit, level)
  return `<div class="dual"><div class="reading corepage">
   <div class="core-intro">${shipImg(id)}<div>${section(s.catalog.hulls[id].name + '　动力核心', roman[m.level])}${skillLabel(m.level, 10)}
   <p>核心等级随舰长转移。启用独立槽位后，每艘舰船各自保存阵列。升级可提高航速、舱容、舰体、护盾与脉冲强度。</p></div></div>
   ${actions(limit ? '' : pick(v.showUpgrade ? '取消预览' : '预览升级效果', { showUpgrade: !v.showUpgrade }), cmd(limit ? '已达最高等级' : '升级到 ' + roman[m.level + 1] + '　' + price(cost), { op: 'upgrade' }, 'primary', limit ? '已满级' : funding(s, cost)))}
   ${section('专用阵列', good(0) + ' 可用星砂 ' + num(available(s, 0)))}
   <p>点选阵列预览效果。每种阵列首次制造消耗 60 单位星砂矿和 3,000 CR，同时只能装备一种。</p>
   <div class="arrays">${list}</div>${port(s)}
 </div>${output(s, spec, fit === m.fit && !v.showUpgrade ? '当前参数' : '模拟效果', id, foundation[fit][0] + (v.showUpgrade && !limit ? ' · 升级' : ''))}</div>`
}
function cover(s) {
  const c = s.brief.career,
    premium = s.brief.facilities?.[1] > s.now() ? 900 : 1800
  return `<div class="paper">${title('星海互助货运险', icon('guard', 42), c.insured ? '<span class="ready">保障中</span>' : '', '星港保险署 · 单次理赔')}
  <p>普通爆船后驾驶员进入太空舱。未投保时，矿石和可交易商品各有一半留在现场，数量向下取整。保单免除这部分损失。获救货物送至医疗母港，超出仓储上限的可交易物品留在残骸中。船体、装配、燃料、机群、保税货箱、无人舰和深渊损失均不在承保范围内。</p>
  ${KV('保障范围', '下一次舰毁，所有可交易货物')}${KV('保障期限', '直至理赔，换船后依然有效')}
  ${KV('当前货物估计损失', num(c.insured ? 0 : s.catalog.goods.reduce((n, g, i) => n + (g.tradable ? Math.floor(cargo(s, i) / 2) : 0), 0)) + ' m³')}
  ${KV(premium === 900 ? '互助基金 · 保费半价' : '保费', price(premium))}
  ${actions(go('cargo', '查看货物'), cmd(c.insured ? '保单已生效' : '投保', { op: 'insurance', price: premium }, 'primary', c.insured ? '保单已生效' : funding(s, premium)))}
  ${port(s)}
 </div>`
}

function studies(s, v) {
  const c = s.brief.career,
    queue = c.study || [],
    data = s.catalog.skills,
    i = v.item,
    a = data[i]
  const list = data
    .map((skill, n) =>
      listItem(
        icon(skill.icon, 19),
        skill.name,
        skillLabel(c.ranks[n]),
        i === n,
        { item: n },
        `<em>${skill.group}</em>`,
      ),
    )
    .join('')
  const level = (n) => c.ranks[n] + queue.filter((j) => j.skill === n).length + 1
  const rank = level(i),
    tuition = (l) => Math.floor((a.price * l * l * (s.self.docked && role(s).id === 6 ? 85 : 100)) / 100),
    cost = tuition(rank)
  const plan = queue
    .map(
      (j, k) => `<div class="job">
  <span class="jobID">${pads(k + 1)}</span><div class="jobinfo">
  <b>${data[j.skill].name}　${roman[j.rank]}</b><small>${k ? '等待 · ' + seconds(j.end - j.start) : '研习中'}</small>
  ${timeBar(j.start, j.end)}</div><span>${k ? '完成于 ' + clock(j.end) : timer(j.end)}</span>
  ${k === queue.length - 1 ? button('untrain', icon('close', 14), { end: j.end }, 'square') : ''}</div>`,
    )
    .join('')
  const grades = Array.from({ length: 5 }, (_, j) => {
    const l = j + 1
    return `<tr><td>${roman[l]}</td><td>${price(tuition(l))}</td><td>${seconds(a.seconds * l * l)}</td><td>${c.ranks[i] >= l ? '<span class="ready">已掌握</span>' : rank > l ? '已排队' : rank === l ? '可研习' : '待解锁'}</td></tr>`
  }).join('')
  const full = rank > 5,
    why = full ? '已排至满级' : queue.length >= 6 ? '研习队列已满' : s.self.credits < cost ? '余额不足' : ''
  return cols(
    section(
      '训练学科',
      `<small>${c.ranks.reduce((a, b) => a + b, 0)} / ${s.catalog.skills.length * 5} 级</small>`,
    ) + `<div class="shelf-track">${list}</div>`,
    inset(
      title(a.name, icon(a.icon, 33), skillLabel(c.ranks[i]), a.effect) +
        `<table class="dataTable"><thead><tr><th>等级</th><th>研习费用</th><th>用时</th><th>状态</th></tr></thead><tbody>${grades}</tbody></table>` +
        actions(
          cmd(why || '研习 ' + roman[rank] + '　' + price(cost), { op: 'train', item: i }, 'primary', why),
        ) +
        section(
          '研习队列　' + queue.length + ' / 6',
          queue.length ? '总剩余 ' + timer(queue.at(-1).end) : '空闲',
        ) +
        (plan || notice('选择一项学科，加入研习队列。下线后队列会继续推进。', '', 'study')) +
        (plan ? '<p>顺次完成，支持离线研习。可以取消最后一项，已消耗的研习时间按比例扣费。</p>' : ''),
    ),
    'training',
  )
}
function ranks(s) {
  const c = s.brief.career
  return inset(
    section('舰长专长', '最高等级 V') +
      `<div class="rankwall">${s.catalog.skills.map((a, i) => go('skills', row(icon(a.icon, 22), a.name, a.effect, skillLabel(c.ranks[i])), { item: i }, 'shelf-item')).join('')}</div>`,
  )
}
function jobs(s, compact = false) {
  const c = s.brief.career,
    running = c.jobs || [],
    production = s.brief.production || [],
    used = running.length + production.filter((j) => j.mode === 'make').length,
    names = { make: '装备制造', te: '时间效率', me: '材料效率', copy: '复制', adapt: '改良', invent: '发明' }
  return (
    section('生产线', `<small>${used} / 3　并行</small>`) +
    production
      .map(
        (j) =>
          `<div class="job">${icon('industry', 25)}<div class="jobinfo"><b>${s.catalog.hardware[j.item].name} · ${names[j.mode]}</b><small>${portName(j.port)}　${timer(j.end, '已完成')}</small>${timeBar(j.start, j.end)}</div>${go('industry', j.ready ? '交付作业' : '查看作业', { tab: 'press', part: j.item, sheet: j.plate, job: j.id }, 'small')}</div>`,
      )
      .join('') +
    (running.length
      ? running
          .map((j) => {
            const { meta, image, r } = product(s, j.recipe)
            const qty = j.count * r.units,
              local = j.dock === herePort(s)
            const why = !j.ready
              ? '生产中'
              : !s.self.docked
                ? '请先停靠'
                : r.kind === 'good' && qty > s.self.capacity - items(s.self)
                  ? '货舱不足'
                  : ''
            return `<div class="job">${image}<div class="jobinfo"><b>${meta.name} × ${num(qty)}${j.physical && r.kind === 'ship' ? ' · 打包' : ''}</b><small>${portName(j.dock)}　${timer(j.end, '已完成')}</small>${timeBar(j.start, j.end)}</div>
   ${!local ? go('map', '规划返程', { item: j.dock, berth: true }) : cmd(why || '取货', { op: 'collect', ref: j.id }, 'primary', why)}</div>`
          })
          .join('')
      : production.length
        ? ''
        : compact
          ? notice('生产线空闲。备好舰内原料，停靠后即可开始。', '', 'industry')
          : empty(
              '暂无生产任务',
              '每个空间站都可以制造，产出需在下单的港口交付。',
              tab('design', '选择蓝图', 'primary'),
              'industry',
            ))
  )
}
function industry(s, v) {
  const i = v.item,
    c = s.brief.career,
    m = s.self
  const list = s.catalog.recipes
    .map((_, n) => {
      const { r, meta, image } = product(s, n)
      return listItem(image, meta.name, meta.family, i === n, { item: n, count: 1 }, `<em>× ${r.units}</em>`)
    })
    .join('')
  const { r, n, meta, image, kind } = product(s, i)
  if (kind==='ship' && (meta.capital || meta.freighter || n===150)) {
    const where = !meta.capital ? '普通空间站或具备制造服务的设施' : meta.capital === 2 ? '拥有主权重工网的零安 XL 工程坞' : '低安或零安的 L / XL 工程坞'
    return cols(section('制造蓝图', `<small>${s.catalog.recipes.length} 份</small>`)+`<div class="shelf-track">${list}</div>`,
      inset(title(esc(meta.name),image,go('ship','舰型详情',{item:n,tab:'fleet'},'small'),esc(meta.lore||meta.role)) +
      section('船台建造',esc(meta.family))+
      notice('建造地点　'+where)+notice('每艘消耗一份船台图匣。安装前可查看完整材料、技能与实际报价。')+
      actions(go('market','核对材料与技能',{tab:'supply',keel:n},'primary'),go('industry','生产队列',{tab:'jobs'}))))
  }
  const packed = kind === 'ship' && s.features?.shipMarket && (v.packed ?? own(c, n))
  const physical =
    packed || (kind === 'module' && s.features?.equipmentMarket && !!c.equipment?.ships?.[c.active])
  const count = physical || kind === 'good' ? v.count : 1
  const tracked = s.assay?.stock.read()
  const same = tracked && tracked.id === i && tracked.count === count
  const mine = s.features?.mining && readyRecipe(s.catalog, i, count)
  const have = (!physical && kind === 'module' && has(c, n)) || (!physical && kind === 'ship' && own(c, n))
  const task = !physical && kind !== 'good' && busy(s, kind, n)
  const inputs = Object.entries(r.inputs).map(([id, need]) => [+id, need * count, materialsAboard(s, +id)])
  const cost = r.cost * count,
    speedup = s.brief.facilities?.[2] > s.now(),
    special = role(s).id === 2 && kind === 'good' ? 80 : role(s).id === 3 && kind !== 'good' ? 75 : 100,
    duration = Math.ceil(
      (r.seconds * count * (100 - 7 * c.ranks[7]) * (speedup ? 80 : 100) * special) / 1000000,
    )
  const why = have
    ? '已拥有'
    : task
      ? '正在生产'
      : (c.jobs?.length || 0) + (s.brief.production || []).filter((j) => j.mode === 'make').length >= 3
        ? '生产线已满'
        : inputs.some(([, need, qty]) => qty < need)
          ? '缺少原料'
          : m.credits < cost
            ? '余额不足'
            : ''
  const mats = inputs
    .map(([id, need, qty]) => {
      const next = recipeFor(s, 'good', id)
      return `<div class="material">${good(id)}<span>${s.catalog.goods[id].name}</span>
    <b class="${qty >= need ? 'gain' : 'loss'}">${num(qty)} / ${num(need)}</b>
    ${next >= 0 ? pick('蓝图', { item: next, count: 1 }, 'text small') : ''}
    ${s.catalog.goods[id].tradable ? go('market', '行情 ↗', { item: id }, 'text small') : go('scan', '裂隙 ↗', { tab: 'rift' }, 'text small')}</div>`
    })
    .join('')
  return cols(
    section('制造蓝图', `<small>${s.catalog.recipes.length} 份</small>`) +
      `<div class="shelf-track">${list}</div>`,
    inset(
      title(
        meta.name + ' × ' + num(r.units * count),
        image,
        kind === 'good'
          ? go('cargo', '货舱', { item: n }, 'small')
          : kind === 'ship'
            ? go('ship', '查看舰型', { item: n, tab: 'fleet' }, 'small')
            : physical
              ? go('market', '装备市场', { tab: 'parts', item: n }, 'small')
              : go('ship', '模拟装配', { mod: n }, 'small'),
        packed
          ? '以包装舰船交付至本港标准品仓库。可批量生产、转运或挂单出售。'
          : physical
            ? '按件交付到本港装备机库，可装配、转运或挂单出售。'
            : meta.description || meta.text || meta.lore,
      ) +
        (kind === 'ship' && s.features?.shipMarket
          ? actions(
              pick(
                '自用 · 直接入机库',
                { packed: false, count: 1 },
                !packed ? 'primary' : '',
                own(c, n) ? '已有同型舰船' : '',
              ),
              pick('打包交付', { packed: true, count: 1 }, packed ? 'primary' : ''),
              go('market', '舰船行情 ↗', { tab: 'parcel', parcelKey: shipKey(n) }, 'text small'),
            )
          : '') +
        section('所需材料', '随舰可用 / 需求量') +
        mats +
        `<div class="batch">${physical || kind === 'good' ? field('批次', amount('batch', count, 25, '批次')) : ''}<span>${special < 100 ? '本站 −' + (100 - special) + '%' + (speedup ? ' · 图谱 −20%' : '') : speedup ? '图谱 −20%' : '用时'}　<b>${seconds(duration)}</b></span><span>加工费　<b>${price(cost)}</b></span></div>` +
        actions(
          mine ? button('trackMaterials', same ? '取消备料' : '跟踪备料', { recipe: i, count }) : '',
          s.features?.stores && m.docked
            ? button('loadRecipe', '按蓝图备料', { recipe: i, count })
            : go('cargo', '调入物资', { tab: 'vault' }),
          cmd(
            why || '开始制造',
            { op: 'produce', item: i, value: count, slot: duration, ...(packed ? { mode: 'packed' } : {}) },
            'primary',
            why || funding(s),
          ),
        ) +
        port(s) +
        jobs(s, true),
    ),
    'production',
  )
}
export function render(s, v) {
  switch (v.tab) {
    case 'paint':
      return atelier(s, v)
    case 'fitting':
      return fitting(s, v)
    case 'dockGuide':
      return dockGuide(s, v)
    case 'fleet':
      return fleet(s, v)
    case 'cover':
      return cover(s)
    case 'core':
      return cores(s, v)
    case 'ranks':
      return ranks(s)
    case 'queue':
      return studies(s, v)
    case 'design':
      return industry(s, v)
    case 'jobs':
      return inset(jobs(s) + port(s), 'paper')
  }
}
export function input(el, ctx, which) {
  if (el.hasAttribute('data-dockship')) return ctx.update({berthShip:+el.value})
  if (el.dataset.hullFilter) return narrowShipList(el, ctx, which)
  const { update } = ctx
  if (el.id === 'batch') {
    if (which === 'input' && !el.value) return
    const count = Math.max(1, Math.min(25, Math.floor(+el.value) || 1))
    if (+el.value !== count) el.value = count
    update({ count })
  }
}
export function action(op, d, { s, v, update, confirm, commit, inspectPart, toast, refresh, act }) {
  if (op === 'comparePort' && v.tab === 'dockGuide') {
    const element = document.querySelector('.dg-compare')
    return import('./portscale.js').then(({ comparePort }) => {
      if (!element?.isConnected || !element.closest('dialog[open]')) return
      const way = s.scene.sector.orbit || 0
      const stations = portList(s.scene.sector.id)
      const port = +d.port ? 'y' + d.port : 'p' + (stations.includes(way) ? way : stations[0])
      comparePort(s, +d.hull, port)
    }).catch(() => toast('无法打开同尺对照，请检查三维显示'))
  }
  if (op === 'passage') return passage(s, Number(d.hull), commit, toast)
  if (op === 'leaveShip') return act(op)
  if (op === 'loadRecipe' && v.item === +d.recipe && v.count === +d.count)
    return s.stow.recipe(v.item, v.count)
  if (op === 'trackMaterials') {
    if (v.item !== +d.recipe || v.count !== +d.count || !readyRecipe(s.catalog, v.item, v.count)) return
    const stock = s.assay.stock
    if (stock.read()?.id === v.item && stock.read().count === v.count) {
      stock.clear()
      toast('已取消蓝图跟踪，正在进行的作业不受影响', false)
    } else {
      stock.record(v.item, v.count)
      toast('已跟踪备料 · 港外按 Shift+M 选矿', false)
    }
    s.assay.refresh()
    return refresh()
  }
  if (op === 'inspectDrive' && mobileParts.includes(+d.drive)) {
    const { active: hull, installed } = s.brief.career
    const slot = Math.min(v.slot, s.catalog.hulls[hull].sockets - 1)
    return inspectPart({
      hull,
      core: s.self.fit,
      slots: [...installed[hull]],
      id: +d.drive,
      slot,
      use: (mod, target) => update({ mod, slot: target }),
    })
  }
  if (op === 'seaTrial') return s.trialDesk.show(d)
  if (op === 'bay') update({ slot: +d.slot, mod: +d.installed || v.mod })
  if (op === 'untrain') {
    const last = s.brief.career.study?.at(-1)
    if (last?.end !== +d.end) return
    confirm(
      '取消研习',
      '确认撤回队尾的「' +
        s.catalog.skills[last.skill].name +
        ' ' +
        roman[last.rank] +
        '」？已研习部分会按时间扣费。',
      () => {
        if (last.end === s.brief.career.study?.at(-1)?.end) commit({ op: 'untrain', ref: last.end })
      },
      '撤回',
    )
  }
}
