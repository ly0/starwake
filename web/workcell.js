// The market shows the uninstalled tool over all regions. The job ticket
// only uses the server's signed production factors for the selected yard.
import { esc, dots, item, num, stars } from './chartkit.js'

const labels = {
  equipment: '舰装与个人设施',
  ammo: '弹药与脚本',
  flight: '无人机与舰载机',
  small: '基础小型舰',
  medium: '基础中型舰',
  large: '基础大型舰',
  advancedSmall: '先进小型舰',
  advancedMedium: '先进中型舰',
  advancedLarge: '先进大型舰',
  capital: '旗舰',
  advancedPart: '先进组件',
  capitalPart: '标准旗舰组件',
  advancedCapitalPart: '先进旗舰组件',
  structure: '建筑、建筑装备与燃料',
  invent: '发明',
  researchMaterial: '材料效率研究',
  researchTime: '时间效率研究',
  copy: '蓝图复制',
  hybrid: '混合反应',
  composite: '复合反应',
  biochemical: '生化反应',
  refine: '矿石提炼',
}
const zoneNames = { law: '高安', rim: '低安', dark: '零安与虫洞' }
const zoneAt = (y) => {
  const a = stars[y.system]?.security ?? -1
  return a >= 0.5 ? 'law' : a > 0 ? 'rim' : 'dark'
}
const sorter = (a) => a?.branch === 'yield' && a.role === 'ore'
const coverage = (a) =>
  ({
    11: '小行星矿与定向粗矿',
    12: '冰矿',
    13: '月矿',
    14: '小行星矿、冰矿、月矿',
    15: '小行星矿、冰矿、月矿',
  })[a.stats.domain]
function sorterFacts(a, y, frame = 0) {
  const d = a.stats,
    zone = y && zoneAt(y)
  return `<section class="wc-info" data-sorter-card="${a.id}"><h4>提炼改装 · ${y ? '安装预估' : '单件数据'}<span>${y ? '校准 ' + y.stats.calibration + ' → ' + (y.stats.calibration + d.cal) + ' / ' + y.stats.budget : num(d.cal) + ' 校准点'}</span></h4>
 <p>${coverage(a)}</p>
 <table><thead><tr><th>航区</th><th>分选率</th><th>航区系数</th><th>${y ? '本站基础' : '区域基础'}</th></tr></thead>
 <tbody>${Object.entries(zoneNames)
   .filter(([k]) => !zone || k === zone)
   .map(
     ([k, name]) =>
       `<tr><th>${name}</th><td>${pct(d.quality * 100)}</td><td>× ${dots(d[k], 2)}</td><td>${pct(d.quality * 100 * d[k] * (1 + frame / 10000))}</td></tr>`,
   )
   .join('')}</tbody></table>
 <small>${y ? '已计入建筑系数。' : '尚未计入建筑系数。'}只增强匹配矿种，炉坯除外。同一领域限装一件，拆除即损毁。</small></section>`
}
const scope = (a) => a.applies.map((k) => labels[k]).join('、')
export function workcellTags(a) {
  if (sorter(a)) return '提炼改装 矿物回收 分选 ' + coverage(a)
  if (a.process) return labels[a.process]
  if (!a.applies) return ''
  const s = a.stats
  return [
    '工业改装',
    a.role === 'react' ? '反应改装' : '工程改装',
    scope(a),
    s.material || s.capitalSaving ? '材料效率 节材 ME' : '',
    s.time ? '时间效率 工时 TE' : '',
    s.cost ? '成本 费用' : '',
    s.capitalSaving ? '低安特制 势力 旗舰组件' : '',
  ].join(' ')
}
const reserved = new Set([
  'time',
  'cost',
  'material',
  'capitalSaving',
  'outsideLaw',
  'law',
  'rim',
  'dark',
  'domain',
])
export function workcellAttribute(a, k) {
  return (
    (a.branch === 'salvageParts' && k === 'shop') ||
    (sorter(a) && (reserved.has(k) || k === 'quality')) ||
    k === 'millFrame' ||
    (!!a.applies && reserved.has(k)) ||
    ['shopCost', 'shopTime', 'shopMaterial', 'reactionTime'].includes(k)
  )
}
const pct = (n) => dots(n, 3) + '%'
const percent = (v) => (Math.abs(v - 1) < 1e-9 ? '—' : pct(100 * (v - 1)))
const spans = (a, z) => {
  const d = a.stats,
    g = d[z]
  if (d.outsideLaw && z === 'law') return '<td colspan="3" class="wc-none">禁止安装</td>'
  const value = (n) => (n ? pct(n * g) : '—')
  let m = value(d.material)
  if (d.capitalSaving) m += (d.material ? '<br>' : '') + '<b>' + value(d.capitalSaving) + '*</b>'
  if (!d.material && d.capitalSaving) m = '<b>' + value(d.capitalSaving) + '*</b>'
  return `<td>${m}</td><td>${value(d.time)}</td><td>${value(d.cost)}</td>`
}
const headings = (name) => `<thead><tr><th>${name}</th><th>用料</th><th>工时</th><th>费用</th></tr></thead>`
const cells = (f) =>
  `<td>${percent(f.material)}</td><td>${percent(f.duration)}</td><td>${percent(f.cost)}</td>`
export function workcellFacts(a) {
  const d = a.stats || {}
  if (sorter(a)) return sorterFacts(a)
  if (d.shopTime || d.reactionTime)
    return `<section class="wc-info"><h4>${d.reactionTime ? '反应服务' : '造船坞'} · 固有加成</h4>
 <table>${headings('作业')}<tbody>${
   d.reactionTime
     ? `<tr><th>三类反应</th><td>—</td><td>${percent(d.reactionTime)}</td><td>—</td></tr>`
     : `<tr><th>制造</th>${cells({ material: d.shopMaterial, duration: d.shopTime, cost: d.shopCost })}</tr>
 <tr><th>研究</th><td>—</td><td>${percent(d.shopTime)}</td><td>${percent(d.shopCost)}</td></tr>`
 }</tbody></table>${d.millFrame ? `<small>矿石与冰矿回收率 +${pct(d.millFrame / 100)}。无改装时基础 ${pct(50 + d.millFrame / 200)}，炉坯除外。</small>` : ''}</section>`
  if (a.process) return `<div class="ct-note">生产类别 · ${labels[a.process]}</div>`
  if (!a.applies) return ''
  return `<section class="wc-info" data-workcell="${a.id}">
 <h4>适用工序 <span>${num(d.cal)} 校准点</span></h4><p>${scope(a)}</p>
 <table>${headings('航区')}<tbody>
 ${Object.entries(zoneNames)
   .map(([key, k]) => `<tr><th>${k}</th>${spans(a, key)}</tr>`)
   .join('')}
 </tbody></table>
 ${d.capitalSaving ? '<small>* 仅旗舰组件使用带星号的数值。每种原料只减免一次。</small>' : ''}
 <small>${d.outsideLaw ? '只在高安以外的精炼环厂安装。' : ''}同系列限装一件，拆除即损毁。表中为该件单独工作时的修正。</small>
 </section>`
}

export function workcellIssue(s, y, a) {
  if (!a?.applies && !sorter(a)) return ''
  if (sorter(a) && item(s, y.current.item)?.stats?.size !== a.stats.size) return '改装件规格与建筑不兼容'
  if (a.stats.outsideLaw && (zoneAt(y) === 'law' || item(s, y.current.item)?.branch !== 'foundry'))
    return '反应改装需要高安以外的精炼环厂'
  const other = y.settings.parts?.find((p) => {
    const b = item(s, p.item)
    return b?.branch === a.branch && b.role === a.role && b.stats.domain === a.stats.domain
  })
  if (other) return '已安装 ' + item(s, other.item).name
  const u = y.stats
  if (u.used[5] >= u.slots[5]) return '改装槽位已满'
  const need = u.calibration + a.stats.cal - u.budget
  return need > 0 ? '还缺 ' + num(need) + ' 校准点' : ''
}

export function workcellPreview(y, a, s) {
  if (sorter(a)) return sorterFacts(a, y, item(s, y.current.item)?.stats?.millFrame || 0)
  if (!a?.applies) return ''
  const z = zoneAt(y),
    u = y.stats,
    after = u.calibration + a.stats.cal
  return `<section class="wc-info wc-return" data-die="${a.id}">
 <h4>${zoneNames[z]} · 本港装配 <span class="${after > u.budget ? 'ct-gold' : ''}">校准 ${u.calibration} → ${after} / ${u.budget}</span></h4>
 <p>${scope(a)}</p>
 <table>${headings('适用范围')}<tbody><tr><th>单件修正</th>${spans(a, z)}</tr></tbody></table>
 <small>${a.stats.capitalSaving ? '* 仅适用于旗舰组件。' : ''}装配后只影响新开的工单。拆除即损毁。</small></section>`
}

export function productionPanel(s, r, compact = false) {
  if (!r) return ''
  const detail = compact
    ? ''
    : (r.sources || [])
        .map((part) => {
          const a = item(s, part.item)
          const why = { offline: '未上线', category: '工序不匹配', law: '航区禁用' }[part.exception]
          return `<tr class="${why ? 'wc-skip' : ''}" data-from="${part.item}"><th>${esc(a?.name || part.item)}${part.weight ? `<small>航区 ×${dots(part.weight, 2)}</small>` : ''}</th>${why ? `<td colspan="3">${why}</td>` : cells(part)}</tr>`
        })
        .join('')
  return `<section class="wc-info wc-job" data-job="${esc(r.job)}">
 <h4>生产加成 <span>${zoneNames[r.zone]}</span></h4>
 <p>${labels[r.job]}</p>
 <table>${headings(detail ? '加成来源' : '建筑')}<tbody>${detail}
 <tr class="wc-total"><th>合计</th>${cells(r)}</tr></tbody></table>
 <small>${compact ? '按开工时的配置结算。' : '建筑与改装逐项相乘，技能、植入体与运费另计。用料按整单取整。'}</small></section>`
}
