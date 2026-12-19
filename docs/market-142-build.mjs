// Rebuild the offline catalogue from this release. No account data, network or live prices.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cast } from '../web/fitmedia.js'
import { free } from '../web/fitdata.js'
const dir = dirname(fileURLToPath(import.meta.url))
const read = (name) => readFileSync(join(dir, name), 'utf8')
const c = JSON.parse(read('../internal/sim/catalog.json'))
const text = read('market-142.md')
const release = JSON.parse(read('../package.json')).version
const packaging = read('../internal/sim/parcel.go')
const volumes = packaging
  .match(/return \[hullCount\]int\{([\d, ]+)\}\[k\]/)[1]
  .split(',')
  .map(Number)
const categories = Array.from(
  text.matchAll(
    /^\| \[([^\]]+)\]\((https:\/\/everef\.net\/market-groups\/\d+)\) \| ([^|]+) \| ([^|]+) \|$/gm,
  ),
  (m) => m.slice(1),
)
assert.equal(new Set(categories.map((row) => row[1])).size, 19)
const links = new Map()
for (const match of text.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g)) {
  if (!match[2].includes('everef.net/market-groups') && !links.has(match[2])) links.set(match[2], match[1])
}
const records = []
const offer = (id, label, family, tag, asset, origin, cost, criteria, path, more = '') => {
  if (asset.includes('/')) assert.ok(existsSync(join(dir, '../web', asset)), asset)
  records.push({ id, label, family, tag, asset, origin, cost, criteria, path, more })
}
const lot = 'B → 舰船市场 → '
const fitting = 'B → 舰船装备'
const trade = 'B → 玩家订单 → 卖出'
const number = (n) => n.toLocaleString('en-US')
const variations = ['高槽装备', '中槽装备', '低槽装备', '改装件', '无人机']
c.hulls.forEach((h, i) => {
  if (!i) return
  offer(
    2000 + i,
    h.name,
    '舰船',
    h.code + ' · ' + h.family,
    'media/hulls/' + i + '.webp',
    i === 7 ? '制造或玩家转售' : '船厂现货',
    i === 7 ? 0 : h.price,
    '包装船按型号挂单。已装配的船要先换乘、维修并重新包装，保留装配应使用整装合同。',
    lot + '舰船',
    h.role + '，包装后占用 ' + volumes[i] + ' m³。可以在蓝图库选择打包交付。',
  )
})
c.hardware.forEach((g, i) => {
  if (!i || free(i)) return
  const name = variations[g.position]
  const corp = g.corp ? c.workshops[g.corp - 1].name : ''
  const source = corp ? '势力兑换' : g.cost ? '经销商现货' : '制造或玩家转售'
  const line =
    g.position === 3
      ? '只出售未安装的改装件。已安装的改装件在拆除时销毁，可以随整装合同交割。'
      : '本港装备机库中未占用的实物可交易。已装配的实物要先卸回机库。配发和旧授权无法变成可售件。'
  const note = corp
    ? corp + '，兑换还需 ' + number(g.lp) + ' LP。玩家转售时以实际订单为准。'
    : g.cost
      ? '购买和装配分开判断。装配前请核对对应技能与槽位。'
      : '没有 NPC 现货，可在工业蓝图库制造实物。'
  offer(1000 + i, g.name, name, g.category, cast(i).whole, source, g.cost || 0, line, fitting, note)
})
c.skills.forEach((g, i) => {
  offer(
    2010 + i,
    g.name + ' · 技能书',
    '技能书',
    g.group,
    'book',
    '学宫基准价',
    g.price,
    '本港书库和包装仓库中的未注入实物可出售。已注入的技能和等级留在角色身上。',
    lot + '技能书',
    g.starter
      ? '属于起始技能，无需为学习再次购买。'
      : '买入后存入书库，按 K 注入并排入训练。学宫站点可能有价格优惠。',
  )
})
c.pressPlans.forEach((p, i) => {
  if (p?.source !== 'original') return
  const g = c.hardware[i]
  offer(
    2100 + i,
    g.name + ' · 蓝图原件',
    '蓝图原件',
    g.category,
    cast(i).whole,
    '制图所现货',
    p.price,
    '仅限可核验的原封原件。已使用的原件和副本通过蓝图合同转让。',
    lot + '蓝图原件',
    '登记至档案不会破坏原封状态。首次开工、研究或复制后将保留独立使用记录。',
  )
})
c.emitters.forEach((e, i) => {
  if (!e.pack || !e.magazine) return
  offer(
    2040 + i,
    e.name + ' · 补给包',
    '补给包',
    '每包 ' + e.magazine + ' 单位',
    cast(21 + i).whole,
    '补给处现货',
    e.pack,
    '整包挂单。备舱的未装填余量够一整包时可以封装。',
    lot + '补给包',
    '每包占用 2 m³。装入设备的部分不会同时记作可售库存。',
  )
})
c.goods.forEach((g, i) => {
  if (!g.tradable) return
  const group = ['消耗品', '民生'].includes(g.family) ? '贸易货物' : '原料及组件'
  const special = [5, 11, 17].includes(i)
  offer(
    i,
    g.name,
    group,
    g.family,
    'good',
    special ? '星港仅收购' : '随空间站变化',
    0,
    '可以选择随舰货舱或本港仓库作为来源。托管中的数量不能再次挂单。',
    trade,
    '本星域异地买入后须到卖方所在站提货。' +
      (special ? '这类货物需自行取得或向玩家购买。' : '查看本地行情时可比较星港和玩家报价。'),
  )
})
const counts = Object.fromEntries(
  [...new Set(records.map((o) => o.family))].map((k) => [k, records.filter((o) => o.family === k).length]),
)
assert.deepEqual(counts, {
  舰船: 7,
  高槽装备: 23,
  中槽装备: 21,
  低槽装备: 45,
  改装件: 30,
  无人机: 1,
  技能书: 21,
  蓝图原件: 77,
  补给包: 3,
  原料及组件: 13,
  贸易货物: 4,
})
assert.equal(records.length, 245)
assert.equal(new Set(records.map((r) => r.id)).size, 245)
assert.ok(records.every((r) => r.label && r.criteria && r.path && r.origin && Number.isInteger(r.cost)))
const flow = JSON.parse(read('market-142-flow.json'))
assert.equal(Object.keys(flow).length, 15)
for (const step of Object.keys(flow)) {
  assert.match(step, /^[a-z]+$/)
  assert.ok(existsSync(join(dir, 'market-142-' + step + '.jpg')))
}
assert.equal(
  flow.directory.credits + flow.orders.credits,
  flow.received.credits + flow.settled.credits + 2 * records.find((o) => o.id === 2001).cost,
)
assert.equal(flow.settled.proceeds + flow.received.proceeds, 0)
assert.deepEqual(
  [flow.settled.owned, flow.settled.stock, flow.received.owned, flow.received.stock],
  [true, 1, false, 0],
)
const data = JSON.stringify({ release, records, categories, counts, refs: [...links], flow }).replaceAll(
  '<',
  '\\u003c',
)
const page = read('market-142-page.src').replace('__MARKET_DATA__', () => data)
const head = [
  '商品编号',
  '名称',
  '分类',
  '细类',
  '常规来源',
  '参考 CR 或兑换补款',
  '可售条件',
  '上架入口',
  '补充说明',
]
const csv = [
  head,
  ...records.map((o) => [o.id, o.label, o.family, o.tag, o.origin, o.cost || '', o.criteria, o.path, o.more]),
]
  .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
  .join('\r\n')
for (const [name, body] of [
  ['market-142.html', page],
  ['market-142.csv', '\ufeff' + csv + '\r\n'],
]) {
  if (process.argv.includes('--check')) assert.ok(read(name) === body, name + ' needs a rebuild')
  else writeFileSync(join(dir, name), body)
}
console.log(
  'Verified',
  release,
  records.length,
  'distinct products,',
  categories.length,
  'reference categories,',
  links.size,
  'rule sources',
)
