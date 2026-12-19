// A shopping list is local to one pilot in one tab. It never moves goods,
// queues a production job or replays an order after reconnecting.
import { materialsAboard, extractionRoom, good, items } from './ui.js'
import { icon, escapeHTML as esc, num } from './icons.js'
import { readyRecipe, ingredients, batchRoom } from './oreplan.js'

export function stockList(s) {
  let owner
  let list = null
  let baseline = 0
  const key = () => 'swOrePlan.' + s.id
  function read() {
    if (!s.id || !s.catalog) return null
    if (owner !== s.id) {
      owner = s.id
      list = null
      try {
        const saved = JSON.parse(sessionStorage.getItem(key()))
        if (saved && readyRecipe(s.catalog, saved.id, saved.count))
          list = { id: saved.id, count: saved.count }
      } catch {}
      baseline = lastJob()
    }
    return list
  }
  const lastJob = () => Math.max(0, ...(s.brief?.career?.jobs || []).map((j) => j.id))
  function record(id, count) {
    if (!s.id || !readyRecipe(s.catalog, id, count)) return false
    owner = s.id
    list = { id, count }
    baseline = lastJob()
    try {
      sessionStorage.setItem(key(), JSON.stringify(list))
    } catch {}
    return true
  }
  function clear() {
    list = null
    try {
      sessionStorage.removeItem(key())
    } catch {}
  }
  function sync(before, after) {
    const p = read()
    if (!p || !after?.career) return
    // Only an accepted matching job retires the list. Existing jobs
    // and rejected purchases/production orders are not confirmations.
    if (!before?.career) {
      baseline = Math.max(baseline, ...(after.career.jobs || []).map((j) => j.id))
      return
    }
    if ((after.career.jobs || []).some((j) => j.id > baseline && j.recipe === p.id && j.count === p.count))
      clear()
  }
  function held(item) {
    const live = s.self?.mining
    if (live?.item === item && (!live.result || (s.self.rev || 0) > (s.brief?.rev || 0))) return live.held
    return materialsAboard(s, item)
  }
  function summary(plan = read()) {
    if (!plan || !s.brief?.career || !s.self) return
    const { id, count } = plan
    const recipe = s.catalog.recipes[id]
    const needs = ingredients(recipe, count, held)
    const missing = needs.filter((r) => r.missing)
    const first = missing[0]
    const name = s.catalog.goods[recipe.product].name
    return {
      id,
      count,
      recipe,
      needs,
      missing,
      name,
      fits: batchRoom(recipe, Math.max(0, s.self.capacity - items(s.self)), held, s.self.oreBay ? extractionRoom(s.self, 0) : null),
      amount: recipe.units * count,
      label: first
        ? '缺 ' +
          s.catalog.goods[first.item].name +
          ' ' +
          num(first.missing) +
          (missing.length > 1 ? ' 等' : '')
        : '原料已齐',
    }
  }
  function dockLink() {
    if (!s.features?.mining) return ''
    const plan = summary()
    if (!plan) return ''
    return `<button type="button" data-act="oreBlueprint" class="dock-call dock-stock" title="查看已跟踪的制造蓝图">
      ${good(plan.recipe.product)}<span>${esc(plan.name)} × ${num(plan.amount)}</span><small>${esc(plan.label)}</small>${icon('right', 14)}</button>`
  }
  return { read, clear, record, sync, held, summary, dockLink }
}
