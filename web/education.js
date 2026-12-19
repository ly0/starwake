import { role, herePort } from './galaxy.js'
import { roman } from './ui.js'

export const queuedRanks = (s) => {
  const levels = s.brief.career.ranks.slice()
  for (const j of s.brief.career.study || []) levels[j.skill]++
  return levels
}
export function injected(s, i) {
  const c = s.brief.career
  return !!(
    s.catalog.skills[i]?.starter ||
    c.ranks[i] > 0 ||
    (c.books?.known || 0) & (1 << i) ||
    c.study?.some((q) => q.skill === i && q.cost > 0)
  )
}
export function books(s, i) {
  const b = s.brief.career.books || {}
  const price = s.catalog.skills[i].price
  const local = s.self.docked ? herePort(s) : -1
  const station = local >= 0 ? b.depots?.[local]?.[i] || 0 : 0
  const cargo = b.hold?.[i] || 0
  const nearby = station + cargo
  const sale = !!(s.self.docked && role(s)?.id === 6)
  const fee = sale ? Math.floor((price * 85) / 100) : price
  return {
    price,
    direct: Math.ceil((price * 130) / 100),
    sale,
    fee,
    station,
    cargo,
    nearby,
    local,
    known: injected(s, i),
    ports: Object.entries(b.depots || {})
      .filter(([id, counts]) => counts[i] && +id !== local)
      .map(([id, row]) => ({ id: +id, count: row[i] })),
  }
}
export function bookCommand(s, i, mode) {
  const a = books(s, i)
  return {
    op: 'book',
    mode,
    item: i,
    ref: (s.brief.career.books?.order || 0) + 1,
    origin: s.scene.sector.id + 1,
    slot: s.scene.sector.orbit || 0,
    price: mode === 'buy' ? a.fee : ['direct', 'enroll'].includes(mode) ? a.direct : 0,
  }
}
export function studyCommand(s, mode, item = 0, value = 0, slot = 0) {
  return {
    op: mode === 'next' || mode === 'path' || mode === 'level' ? 'train' : 'study',
    mode,
    item,
    value,
    slot,
    ref: (s.brief.career.books?.order || 0) + 1,
  }
}
export function curriculum(s, i, target, addBook = false) {
  return planLevels(s, [{ skill: i, rank: Math.min(5, target || queuedRanks(s)[i] + 1) }], addBook ? i : -1)
}
export function planLevels(s, goals, granted = -1) {
  const c = s.brief.career,
    rank = queuedRanks(s),
    jobs = [],
    lacks = []
  let total = 0
  function append(index, end) {
    if (rank[index] >= end) return
    const g = s.catalog.skills[index]
    for (const [next, r] of g.prerequisites || []) append(next, r)
    if (!injected(s, index) && index !== granted) lacks.push(index)
    while (rank[index] < end) {
      const n = ++rank[index],
        duration = g.seconds * n * n - (n === c.ranks[index] + 1 ? c.books?.progress?.[index] || 0 : 0)
      jobs.push({ i: index, name: g.name, rank: n, duration })
      total += duration
    }
  }
  for (const g of goals) append(g.skill, g.rank)
  return { jobs, lacks, total }
}
export function skillState(s, i, required = 1) {
  if (s.brief.career.ranks[i] >= required) return ['ready', '已满足']
  if (!injected(s, i)) return ['book', '未注入']
  return queuedRanks(s)[i] >= required ? ['queued', '已排队'] : ['known', '已注入']
}
export function nextRequirement(s, i) {
  const ranks = queuedRanks(s)
  const req = s.catalog.skills[i].prerequisites?.find(([x, n]) => ranks[x] < n)
  return req ? '需要 ' + s.catalog.skills[req[0]].name + ' ' + roman[req[1]] : ''
}

// Keep the rank display consistent between the skill queue, market and simulator.
export function pips(s, i, req = 0, rank = queuedRanks(s)[i]) {
  const c = s.brief.career,
    a = c.ranks[i],
    hot = c.study?.[0],
    known = injected(s, i)
  return `<span class="ed-pips ${known ? '' : 'virgin'}" role="img" aria-label="已训练 ${a} 级，已排至 ${rank} 级${req ? '，需要 ' + req + ' 级' : ''}">${Array.from(
    { length: 5 },
    (_, k) => {
      const n = k + 1,
        phase =
          n <= a
            ? 'done'
            : n <= rank
              ? hot?.skill === i && hot.rank === n
                ? 'now'
                : 'later'
              : n <= req
                ? 'want'
                : ''
      return `<i class="${phase}" title="${roman[n]} · ${n <= a ? '已训练' : n <= rank ? '队列中' : n <= req ? '需要' : '未训练'}"></i>`
    },
  ).join('')}</span>`
}
