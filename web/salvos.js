// Damage is taken from the private server receipts. The public effects stream
// is lossy and includes purely visual rays, ricochets and detonations.
export const archiveSize = 480
export const period = 45000
export const effects = {
  pulse: '流光脉环',
  prism: '长虹棱镜',
  tide: '溯潮星核',
  shard: '碎霞晶簇',
  kite: '镜雀机群',
  null: '寂光涟漪',
  nova: '范围伤害',
  link: '维修',
  immune: '免疫',
  miss: '未命中',
  limit: '防护阻断',
}
export const groups = { all: '全部', out: '造成', into: '承受', aid: '维修', denied: '未生效' }
export function amount(row) {
  return row.hp[0] + row.hp[1] + row.hp[2]
}
export function flow(row) {
  return row.effect === 'link' ? 'aid' : !amount(row) ? 'denied' : row.way === 1 ? 'out' : 'into'
}
export function direction(row) {
  if (row.effect === 'link') return row.way === 1 ? '远修' : row.way === -1 ? '受援' : '自修'
  return amount(row) ? (row.way === 1 ? '造成' : '承受') : effects[row.effect] || '未生效'
}
export function channels(group) {
  return Array.from({ length: 9 }, (_, i) => (i === 8 ? '无人机' : 'F' + (i + 1)))
    .filter((v, i) => group & (1 << i))
    .join(' + ')
}
export function ammunition(c, fire) {
  if (!fire) return ''
  if (fire.unit) return c?.articles?.[fire.charge - 5000]?.name || '弹药 #' + fire.charge
  return c?.lenses?.[fire.lens || 0]?.name || ''
}
export function weapon(c, row) {
  if (row.fire?.unit) return c?.articles?.[row.fire.unit - 5000]?.name || '武器 #' + row.fire.unit
  return (
    (row.fire && c?.emitters?.[row.fire.emitter]?.name) ||
    (row.device && row.way !== -1 ? row.device : row.kind === 'drone' ? '无人机' : '') ||
    effects[row.effect] ||
    '其他'
  )
}
export function selectedRows(rows, c, query) {
  const test = query.trim().toLowerCase()
  if (!test) return rows
  return rows.filter((r) =>
    [
      r.name,
      r.device,
      weapon(c, r),
      ammunition(c, r.fire),
      channels(r.fire?.group),
      direction(r),
    ]
      .join(' ')
      .toLowerCase()
      .includes(test),
  )
}
function valid(row) {
  return (
    row &&
    Number.isSafeInteger(row.at) &&
    row.at > 0 &&
    row.at <= 8.64e15 &&
    [row.system, row.orbit, row.meters, row.frame, row.n].every(Number.isSafeInteger) &&
    [-1, 0, 1].includes(row.way) &&
    typeof row.peer === 'string' &&
    typeof row.name === 'string' &&
    typeof row.effect === 'string' &&
    Object.hasOwn(effects, row.effect) &&
    Array.isArray(row.hp) &&
    row.hp.length === 3 &&
    row.hp.every((k) => Number.isSafeInteger(k) && k >= 0)
  )
}
export function blank() {
  return { rows: [], serial: 0, skipped: 0, pruned: 0 }
}
export function append(data, batch) {
  // No global effect ID assumption. Series repeat on migration and restart.
  const prev = data.serial
  for (const item of batch.rows || []) {
    if (!valid(item)) {
      data.skipped++
      continue
    }
    const last = data.rows.at(-1)
    const episode =
      last &&
      item.at >= last.at &&
      item.at - last.at <= period &&
      item.frame >= last.frame &&
      item.orbit === last.orbit &&
      item.system === last.system
        ? last.episode
        : data.serial + 1
    data.rows.push({ ...item, episode, key: ++data.serial })
  }
  if (data.rows.length > archiveSize) data.pruned += data.rows.splice(0, data.rows.length - archiveSize).length
  if (batch.skipped > 0) data.skipped += batch.skipped
  return data.serial - prev
}
export function loadSalvos(source) {
  const data = blank()
  try {
    const cache = JSON.parse(source)
    if (Array.isArray(cache?.rows)) {
      append(data, { rows: cache.rows.slice(-archiveSize), skipped: Number(cache.skipped) || 0 })
      data.pruned = Number(cache.pruned) || 0
    }
  } catch {
    /* A malformed session never blocks the ship controller. */
  }
  return data
}
export function encounters(rows) {
  const set = new Map()
  for (const r of rows) {
    if (!set.has(r.episode)) set.set(r.episode, { first: r, last: r, count: 0 })
    const m = set.get(r.episode)
    m.last = r
    m.count++
  }
  return [...set.values()].reverse()
}
export function summarize(rows, span = 40) {
  const hits = { all: rows.length, out: 0, into: 0, aid: 0, denied: 0 },
    sums = { out: 0, into: 0, aid: 0 }
  const now = rows.at(-1)?.at || 0
  const seconds = Math.max(1, Math.ceil((now - (rows[0]?.at || 0) + 1) / (span * 1000)))
  const bucket = seconds * 1000
  const start = now + 1 - bucket * span
  const bars = Array.from({ length: span }, (_, i) => ({
    begin: start + i * bucket,
    end: start + (i + 1) * bucket - 1,
    out: 0,
    into: 0,
    aid: 0,
    denied: 0,
  }))
  const layers = { out: [0, 0, 0], into: [0, 0, 0], aid: [0, 0, 0] }
  const ten = { out: 0, into: 0, aid: 0 }
  let peak = 1
  for (const r of rows) {
    const k = flow(r),
      hp = amount(r),
      bin = bars[Math.min(span - 1, Math.max(0, Math.floor((r.at - start) / bucket)))]
    hits[k]++
    if (k === 'denied') {
      bin.denied++
      continue
    }
    sums[k] += hp
    for (let i = 0; i < 3; i++) layers[k][i] += r.hp[i]
    if (now - r.at < 10000) ten[k] += hp
    bin[k] += hp
    peak = Math.max(peak, bin.out + bin.aid, bin.into)
  }
  return { hits, sums, layers, ten, bars, seconds, peak }
}
