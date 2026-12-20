import {
  credit,
  esc,
  grade,
  item,
  jump,
  learn,
  loadOf,
  names,
  note,
  num,
  option,
  pads,
  pair,
  tab,
  title,
} from './chartkit.js'
import { plate } from './batchcard.js'

const services = { alloy: '复合', polymer: '混合', serum: '生化' }
export const reactorName = (k) => (services[k] ? services[k] + '反应炉' : '')
const dose = (v) => v.branch === 'dose' && v.fabrication?.skills?.some(([id]) => id === 297)
export function reactorPath(book, a) {
  const work = a.fabrication
  if (work?.formula) {
    const name = reactorName(work.service)
    const hint = '在高安以外的精炼环厂使用' + name + '。每张工单占用一份配方，随成品退回。'
    return {
      headline: name + ' · ' + (a.reclaim ? '炉坯' : a.role === 'concentrate' ? '增效剂原料' : '工业原料'),
      hint: hint + (a.reclaim ? '炉坯需再用废料精炼回收。' : ''),
      kit: [work.formula, ...Object.keys(work.inputs).map(Number)],
    }
  }
  if (a.branch === 'recipe' && a.stats?.reaction) {
    const target = book.articles[a.stats.reaction - 5000]
    const b = target.fabrication
    const local = a.stats.labGas && book.articles[a.stats.labGas - 5000]
    return {
      headline: local ? '蒸馏厂与镜港 · 探索配方' : '港务采购 · 可复用配方',
      hint:
        (local
          ? `前往产出${local.name}的星域。低安与零安扫描云气，零安也可扫描数据。清除两波警戒，用档案分析仪读取独立封存舱。持有者可在市场出售。`
          : '') +
        reactorName(b.service) +
        ' · ' +
        target.name +
        '。学会复合反应 ' +
        grade[b.skills[0][1]] +
        '，每张工单可做 ' +
        num(target.batch[3]) +
        ' 批。配方不可研究或复制。',
      kit: local ? [7065, 7067, 7069, 7134] : [7134],
      next: [target.id],
    }
  }
  if (dose(a))
    return {
      headline: '制造中心 · 浓缩液制剂',
      hint: (a.dossier?.issuer?'按 Shift+U 在制剂目录兑换副本。':'在蒸馏厂和镜港密档解码取得副本，或购买玩家合同。')+'制造中心每批消耗一次蓝图，并投入浓缩液与矿物。制成后可挂玩家卖单。',
      kit: [8518, ...Object.keys(work.inputs).map(Number)],
    }
  if (a.id >= 8522 && a.id <= 8527) {
    const trail = a.id === 8522 || a.id === 8527
    return {
      headline: trail ? (a.id === 8527 ? '远征与秘库 · 分子器件' : '勘探远征 · 分子器件') : '数据站 · 冷凝匣',
      hint: trail
        ? (a.id === 8527 ? '等级 3 以上的防卫秘库可发现沉积导板。' : '') +
          '主权探测阵列扩展的数据站或遗迹，清空容器后有机会触发私人远征。远征首舱可能封存稀有器件。'
        : '扫描普通数据站并用档案分析仪读取封存节点。新手星系和有驻军守卫的遗址不出产冷凝匣。',
      kit: trail ? [7065, 7067, 7069, 7068, 5080] : [7065, 7067, 7069],
    }
  }
  if (a.role === 'precursor')
    return { headline: '港务采购 · 辅料', hint: '可在常规空间站采购，按反应单用量运往环厂。', kit: [] }
}

export function retortInfo(s, a) {
  const b = a.fabrication
  if (!b?.formula) return ''
  const f = item(s, b.formula)
  return `<div class="rx-formula" data-formula="${f.id}">${plate(f)}
  <div><strong>${esc(f.name)}</strong><small>每张工单需一份 · 交付时退回</small></div>
  ${learn(f.id, '配方行情', 'small text')}</div>`
}
export function bloomLink(s, a) {
  if (!a.reclaim) return ''
  return `<div class="rx-return">${title('炉坯回收', '按整批取整')}
   ${Object.entries(a.reclaim)
     .map(([k, n]) => pair(names(s, +k), num(n) + ' × 回收率'))
     .join('')}
   ${pads(jump('stead', '前往提炼', { product: a.id, yardTab: 'mill' }, 'small'), jump('course', '废料精炼', { course: 279 }, 'small text'))}</div>`
}

const channel = (s, code, row, k, n) =>
  tab(
    'postTab',
    services[code] + ' · ' + n,
    { k: 'workshop', product: row.id },
    'small' + (code === k ? ' selected' : ''),
  )
const linkSkill = (s, b, k) =>
  jump(
    'course',
    esc(s.products.courses[k].name) + ' ' + (grade[b.ranks[k]] || '0'),
    { course: k },
    'small text',
  )
export function refineryPanel(s, v, b, y, a, m) {
  const w = y.console
  if (!w) return ''
  const key = a.fabrication?.formula ? a.fabrication.service : ''
  const occupied = Array.from(
    { length: w.slots },
    (_, i) => `<i class="${i < w.busy ? 'filled' : ''}"></i>`,
  ).join('')
  const here = w.remote ? (w.jumps < 0 ? '航线超限' : '远程 ' + w.jumps + ' 跳') : '本地'
  const byKey = {}
  for (const k of Object.keys(services)) byKey[k] = []
  for (const row of s.products.articles) {
    const f = row.fabrication
    if (f?.formula) byKey[f.service].push(row)
  }
  const group = byKey[key]
  const service = group
    ? option(
        v,
        'reactor:select',
        group.map((q) => {
          const id = q.fabrication.formula
          const stored = loadOf(y.private, id),
            station = !w.remote && loadOf(b.stock, id)
          return [
            q.id,
            q.name +
              '　' +
              grade[q.fabrication.skills[0][1]] +
              (stored ? ' · 仓内有配方' : station ? ' · 本站有配方' : ''),
          ]
        }),
        a.id,
        '反应产物',
      )
    : ''
  return `<section class="ct-card rx-board" data-service="${key}">
 <header><b>反应线　${w.busy} / ${w.slots}</b><span>${here}　·　最远 ${w.limit} 跳</span></header>
 <div class="rx-capacity">${occupied}</div>
 ${pads(...Object.entries(byKey).map(([c, g]) => channel(s, c, g.find((a) => loadOf(y.private, a.fabrication.formula)) || g[0], key, g.length)))}
 ${service}
 ${m?.reactor ? retortInfo(s, a) : note('按反应炉选择产品。并行名额跨设施合计，和制造任务分开。')}
 ${pads(...[116, 294, 295, 296].map((k) => linkSkill(s, b, k)))}
 </section>`
}

export function reactionFees(m) {
  const q = m?.reactor
  if (!q) return ''
  return `<div class="rx-cost">
 ${title('本次试算', '星系指数 ' + (q.index / 100).toFixed(2) + '%')}
 <div class="ct-facts">${pair('原料基准值', credit(q.estimate))}${pair('基础费', credit(q.base))}${pair('工时费', credit(q.industry))}${pair('设施费', credit(q.tariff))}</div>
 ${note('复合反应技能缩短 ' + q.skill * 4 + '% 工时。指数按近 28 个结算日的反应工时计算，已签订单不再改价。')}
 </div>`
}

export function chooseReactor(s, y, a) {
  const b = a.fabrication
  if (!b?.formula) return ''
  const list = (y.list || []).filter((x) => x.item === 5344 || x.item === 5345)
  return `<div class="ct-card rx-choose">${title(reactorName(b.service), '需要低安、零安或渊海精炼环厂')}
 ${retortInfo(s, a)}
 ${list.length ? pads(...list.map((x) => tab('ntSelect', esc(x.title), { site: x.id, page: 'workshop' }, 'small'))) : note('当前清单中没有环厂。将原料存入有反应权限的环厂后，可在个人远程范围内签单。')}
 ${pads(tab('postTab', '部署精炼环厂', { k: 'deploy', product: 5344 }, 'small'), learn({ alloy: 5400, polymer: 5412, serum: 5414 }[b.service], '反应炉行情', 'small text'))}</div>`
}
