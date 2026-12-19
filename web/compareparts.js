// A comparison never purchases, activates or installs anything. Every
// candidate uses the same actual hull, same seat and same pilot.
import { actual, currentFrame, free, idOf, rackSlots, trialSeat, unpack } from './fitdata.js'
import { trial, relation, variant } from './partsdata.js'
import { spend } from './fitphysics.js'
import { books, planLevels, skillState } from './education.js'
import { circlePace } from './governor.js'
import { glide, speedAt } from './propulsion.js'

export const sheets = {
  fit: ['装配', 'rank', 'cpu', 'pg', 'freeCPU', 'freePG', 'room', 'fit'],
  flight: ['航行', 'mass', 'align', 'cruise', 'burnMass', 'pulse', 'coast', 'orbit', 'hotOrbit', 'charge'],
  skills: ['技能', 'skill', 'trained', 'rank', 'state', 'time', 'books', 'fit'],
  supply: ['货源', 'stock', 'fitted', 'volume', 'dealer', 'ask', 'redeem', 'lp', 'ownedLP'],
  hull: ['舰船', 'hold', 'shield', 'armor', 'frame', 'ehp', 'mine', 'scan', 'range', 'resolve', 'signature'],
}
// One definition for formatting, heading help, relative colour, order
// and the sign of any change from the pinned reference row.
export const attributes = {
  rank: ['要求', '级', 0, '该装备启用时的直接技能门槛'],
  trained: ['已学', '级', 0, '当前角色已完成的等级'],
  skill: ['技能名称', '', 0, '所需的直接技能，训练计划会补齐前置'],
  state: ['进度', '', 0, '已满足、已注入、已排队或未注入'],
  time: ['追加', '时间', -1, '排在现有队列后新增的训练时长，包括该项技能的前置。已排队的时间不重复计入'],
  books: ['购书', 'CR', -1, '补训缺书时的远程直购费用。已注入、本港或随船可用的书不再计费'],
  cpu: ['CPU', 'tf', -1, '单件装备按当前技能计算'],
  pg: ['栅格', 'MW', -1, '单件装备按当前技能计算'],
  freeCPU: ['余 CPU', 'tf', 1, '试装后全船剩余 CPU，负数表示超出'],
  freePG: ['余栅格', 'MW', 1, '试装后全船剩余能量栅格，负数表示超出'],
  room: ['校准余量', '点', 1, '试装后全船剩余校准值'],
  fit: ['启用条件', '', 0, '按当前角色和整艘船的装配约束核对。不检查价格和库存'],
  mass: ['总质量', 't', -1, '试装后的全船质量，推进器未激活'],
  align: ['对齐', 's', -1, '从静止达到巡航极速 75%，按服务端步长向上取整'],
  cruise: ['巡航', 'm/s', 1, '常规推进极速'],
  burnMass: ['加力质量', 't', -1, '推进器工作时的全船质量，含临时增重'],
  pulse: ['加力 6 秒', 'm/s', 1, '静止满推 6 秒后的速度。含推进器推力、质量与惯性'],
  coast: ['滑行', 'km', -1, '常规巡航极速收油后，减速至 0.5 m/s 的距离'],
  orbit: ['环绕', 'm/s', 1, '以静止信标为圆心，半径 5 km 的稳态环绕速度'],
  hotOrbit: ['加力环绕', 'm/s', 1, '理论持续加力，半径 5 km 的稳态速度。单次加力可能更短'],
  charge: ['耗电', 'GJ', -1, '当前试装推进器的每次耗电'],
  stock: ['本港', '件', 0, '本站装备机库内的备件，不包括已装件'],
  fitted: ['原装', '件', 0, '比较前舰船或试装方案中的数量，含停用装备'],
  volume: ['包装', 'm³', -1, '单件包装占用的货舱体积'],
  dealer: ['供应处', 'CR', -1, '供应处单件售价，不含制造或忠诚商店'],
  ask: ['玩家卖价', 'CR', -1, '实际停靠站最低有效卖单，排除自己和过期挂单。下单前需重新核对'],
  redeem: ['兑换费', 'CR', -1, '除 LP 外还要支付的星币'],
  lp: ['所需 LP', '点', 0, '仅可使用该型号所属机构的忠诚点'],
  ownedLP: ['已有 LP', '点', 0, '当前角色在对应机构的忠诚点'],
  hold: ['货舱', 'm³', 1, '试装后的货舱容量'],
  shield: ['护盾', 'HP', 1, '护盾上限'],
  hull: ['下层总计', 'HP', 1, '装甲与结构上限之和'],
  armor: ['装甲', 'HP', 1, '装甲上限'],
  frame: ['结构', 'HP', 1, '结构上限'],
  ehp: ['有效耐久', 'EHP', 1, '按护盾、装甲、结构及各层抗性计算'],
  mine: ['采集', '单位', 1, '启用的采矿器每周期合计采集能力'],
  scan: ['扫描', '倍', 1, '舰船扫描系数'],
  range: ['锁定距离', 'km', 1, '最大锁定距离'],
  resolve: ['分辨率', 'mm', 1, '扫描分辨率'],
  signature: ['信号半径', 'm', -1, '舰船的信号半径'],
}
export const seatOf = (s, b) => {
  const ship = (b.pattern && unpack(s, b.pattern)) || actual(s)
  const frame = currentFrame(s, ship.hull)
  const ids = rackSlots(frame, b.group)
  const slot = ids.includes(b.slot) ? b.slot : trialSeat(s, ship, b.focus).where
  return { ship, frame, ids, slot, old: idOf(ship.slots[slot]) }
}
export function newBench(s, id, preferred, pattern) {
  const g = s.catalog.hardware[id]
  const ids = relation(s, id)
  const ship = pattern && unpack(s, pattern)
  const slot = trialSeat(s, ship || actual(s), id, preferred).where
  const motion = ids.some((i) => s.catalog.hardware[i].active === 'boost' || s.catalog.hardware[i].mass > 0)
  return {
    ids,
    slot,
    pattern: ship ? pattern : null,
    group: g.position,
    focus: id,
    base: id,
    tab: motion ? 'flight' : 'fit',
  }
}
export function addBench(s, b, id, all = false) {
  const g = s.catalog.hardware[id]
  if (!id || !g || b.group !== g.position) return false
  const more = all ? relation(s, id) : [id]
  b.ids = [...new Set([...b.ids, ...more])]
  b.focus = id
  return true
}
export function removeBench(b, id) {
  if (b.ids.length < 2 || !b.ids.includes(id)) return
  b.ids = b.ids.filter((item) => item !== id)
  if (b.focus === id) b.focus = b.ids[0]
  if (b.base === id) b.base = b.focus
}
const round = (x, k = 1) => Math.round((x + Number.EPSILON) * k) / k
const none = (k) => k == null || k === ''
const collate = new Intl.Collator('zh-CN', { numeric: true })
export function compareValues(a, b, reverse) {
  if (none(a) || none(b)) return Number(none(a)) - Number(none(b))
  return (typeof a === 'number' && typeof b === 'number' ? a - b : collate.compare(a, b)) * (reverse ? -1 : 1)
}
function measure(s, id, seat, box) {
  const g = s.catalog.hardware[id]
  const career = s.brief.career
  const req = g.requires,
    [skill, rank] = req || []
  const learn = req && planLevels(s, [{ skill, rank }])
  const state = req && skillState(s, skill, rank)
  const ready = !req || state[0] === 'ready'
  // An entry already in the queue has zero *additional* time but
  // cannot be used until its own rank completes. Later jobs don't delay it.
  const queued = !ready && career.study?.find((j) => j.skill === skill && j.rank === rank)
  const fit = trial(s, id, seat.slot, seat.ship)
  const f = fit.after
  const d = f?.drive
  const hasBurn = d && d.peak > d.cruise
  const problem = fit.reason || f?.issues.map((k) => k.text).join('　·　') || ''
  const stats = {
    name: g.name,
    skill: req && s.catalog.skills[skill].name,
    rank,
    state: state?.[1] || '无要求',
    trained: req && career.ranks[skill],
    time: learn?.total || 0,
    books:
      learn?.lacks.reduce((sum, i) => {
        const source = books(s, i)
        return sum + (source.nearby ? 0 : source.direct)
      }, 0) || 0,
    ...spend(g, career.ranks),
    fit: !problem ? '满足' : fit.reason ? '不适配' : ready ? '受限' : '缺技能',
    stock: s.self.docked ? box.stock[id] || 0 : null,
    fitted: seat.ship.slots.filter((k) => idOf(k) === id).length,
    volume: g.volume,
    dealer: free(id) ? 0 : g.corp || !g.cost ? null : g.cost,
    ask: s.self.docked && box.aligned ? box.data?.asks?.[id] || null : null,
    redeem: g.corp ? g.cost : null,
    lp: g.lp || null,
    ownedLP: g.corp ? career.equipment?.loyalty?.[g.corp - 1] || 0 : null,
  }
  if (d)
    Object.assign(stats, {
      freeCPU: round(f.cpu - f.usedCPU, 100),
      freePG: round(f.pg - f.usedPG, 100),
      room: seat.frame.calibration - f.calibration,
      mass: d.mass / 1000,
      cruise: d.cruise,
      align: f.align,
      burnMass: hasBurn ? d.hotMass / 1000 : null,
      charge: hasBurn ? d.cost : null,
      pulse: hasBurn ? round(speedAt(d, 6, 6)) : null,
      coast: round(glide(d).metres / 1000, 1000),
      orbit: round(circlePace(d, d.cruise, 5)),
      hotOrbit: hasBurn ? round(circlePace(d, d.peak, 5, true)) : null,
      hold: f.hold,
      shield: f.shield,
      hull: f.hull,
      armor: f.armor,
      frame: f.frame,
      ehp: f.ehp,
      mine: f.mine,
      scan: f.scan,
      range: f.receiver.range,
      resolve: f.receiver.resolution,
      signature: f.receiver.signature,
    })
  return { id, g, ready, problem, fit, stats, label: variant(g, id), learn, queued }
}
export function measurements(s, b, box) {
  const seat = seatOf(s, b)
  const rows = b.ids.map((id) => measure(s, id, seat, box))
  const selected = rows.find((r) => r.id === b.focus)
  const base = rows.find((r) => r.id === b.base)
  const shown = rows.filter((r) => !b.ready || r.ready)
  const keys = sheets[b.tab].slice(1)
  const columns = keys.filter((k) =>
    b.different ? shown.some((r) => (r.stats[k] ?? null) !== (base.stats[k] ?? null)) : true,
  )
  if (b.by === 'name' || columns.includes(b.by))
    shown.sort((a, z) => compareValues(a.stats[b.by], z.stats[b.by], b.reverse))
  return { seat, base, rows, selected, shown, columns }
}
