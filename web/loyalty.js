// The corporation owns the currency. A listing can have value to a
// pilot with no LP, and a qualified redeemer can still lack the skill.
import { warehouse, wallet } from './partsdata.js'

export const factionItems = (s, corp = 0) =>
  s.catalog.hardware.flatMap((g, id) => (g?.corp && (!corp || g.corp === corp) ? [id] : []))
export function homeIssuer(s) {
  const cash = s.self.credits
  const ids = factionItems(s)
  const affordable = ids.find((id) => {
    const g = s.catalog.hardware[id]
    return wallet(s, g.corp) >= g.lp && cash >= g.cost
  })
  if (affordable) return affordable
  const balances = s.catalog.workshops.map((_, i) => wallet(s, i + 1))
  const first = 1 + balances.indexOf(Math.max(...balances))
  return ids.find((id) => s.catalog.hardware[id].corp === first) ?? ids[0]
}

export function issuerJob(s, corp) {
  const who = s.catalog.workshops[corp - 1]
  const career = s.brief.career
  const owns = (q) => q?.event && s.catalog.agents[q.agent]?.network === who.name
  const current = owns(career.task)
  const i = (s.brief.offers || []).findIndex(owns)
  const job = current ? career.task : s.brief.offers?.[i]
  const story = s.catalog.campaign[career.chapter || 0]
  const chapter = story && s.catalog.agents[story.agent]?.network === who.name ? story : null
  return {
    job,
    index: i,
    current: !!current,
    other: !!career.task?.event && !current,
    agent: job ? s.catalog.agents[job.agent] : null,
    chapter,
  }
}

// Values concern a single unit in the current port. For personal use,
// compare the lowest local ask against the cash co-pay. For resale use
// only an actual outstanding bid. Null and negative values are distinct.
export function stationPrices(s, box = warehouse(s, {})) {
  if (!s.self.docked || !box.aligned || !s.features?.partCompare) return null
  return box.data?.asks ? box.data : null
}
export function redemption(s, id, prices) {
  const g = s.catalog.hardware[id]
  if (!g?.corp || !(g.lp > 0)) return null
  const balance = wallet(s, g.corp)
  const cash = s.self.credits
  const short = Math.max(0, g.lp - balance)
  const funds = Math.max(0, g.cost - cash)
  const ask = prices?.asks?.[id] || null
  const bid = prices?.bids?.[id] || null
  const saved = ask == null ? null : ask - g.cost
  const spread = bid == null ? null : bid - g.cost
  const trained = !g.requires || s.brief.career.ranks[g.requires[0]] >= g.requires[1]
  const units = Math.min(Math.floor(balance / g.lp), Math.floor(cash / g.cost))
  return {
    g,
    id,
    balance,
    short,
    funds,
    ask,
    bid,
    saved,
    spread,
    value: saved == null ? null : saved / g.lp,
    resale: spread == null ? null : spread / g.lp,
    units,
    trained,
  }
}
const collator = new Intl.Collator('zh-CN', { numeric: true })
function orderBy(a, b, reverse) {
  if (a == null || b == null) return Number(a == null) - Number(b == null)
  const result = typeof a === 'string' ? collator.compare(a, b) : a - b
  return reverse ? -result : result
}
export function accounts(s, v) {
  const box = warehouse(s, v),
    prices = stationPrices(s, box)
  const rows = factionItems(s).map((id) => redemption(s, id, prices))
  const members = s.catalog.workshops.map((corp, k) => {
    const id = k + 1,
      items = rows.filter((row) => row.g.corp === id)
    return { ...corp, id, items, balance: wallet(s, id), ready: items.filter((r) => r.units > 0).length }
  })
  if (v.lpSort === 'name' || v.lpSort === 'balance')
    members.sort((a, b) => orderBy(a[v.lpSort], b[v.lpSort], v.lpRev) || a.id - b.id)
  const org = Number(v.lpOrg) || 0
  const resale = !!v.lpResale
  const compare = (r) => (resale ? r.resale : r.value)
  const quote = (r) => (resale ? r.bid : r.ask)
  const all = rows.filter((row) => !org || row.g.corp === org)
  const visible = all.filter(
    (row) =>
      (!v.lpReady || row.units > 0) && (!v.lpSkilled || row.trained) && (!v.lpQuoted || quote(row) != null),
  )
  const key = {
    name: (r) => r.g.name,
    points: (r) => r.g.lp,
    short: (r) => r.short,
    cost: (r) => r.g.cost,
    quote,
    compare,
  }[v.lpBy]
  if (key) visible.sort((a, b) => orderBy(key(a), key(b), v.lpDesc) || a.id - b.id)
  const preferred = v.lpGear || (!v.lpBy && !org ? homeIssuer(s) : 0)
  const chosen = visible.find((r) => r.id === preferred) || visible[0]
  const selected = chosen && members.find((o) => o.id === chosen.g.corp)
  return { box, prices, rows, members, org, visible, all, chosen, selected, resale, quote, compare }
}
