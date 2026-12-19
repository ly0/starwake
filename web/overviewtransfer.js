// Replacing a desk is an explicit, reversible local action. Geometry only
// travels between this browser's own settings and its one-step backup.
import { holdKey, tabLimit, readLibrary, getPlan } from './watchplan.js'
import { deskKey, readDesk } from './watchlayout.js'
import { backupKey } from './overviewlink.js'

const positionKey = (id) => 'swPanel.overview-' + id
function position(data) {
  if (
    !data ||
    ![data.x, data.y, data.w].every(Number.isFinite) ||
    !(data.h === null || Number.isFinite(data.h))
  )
    return
  return { x: data.x, y: data.y, w: data.w, h: data.h }
}
export function snapshotDesk(library, layout, storage) {
  const positions = {}
  for (const w of layout.windows) {
    try {
      const box = position(JSON.parse(storage.getItem(positionKey(w.id))))
      if (box) positions[w.id] = box
    } catch {}
  }
  return { library, layout, positions }
}
export function previousDesk(storage) {
  try {
    const raw = storage.getItem(backupKey)
    if (!raw || raw.length > 65536) return
    const pkg = JSON.parse(raw)
    if (!Array.isArray(pkg.library?.plans) || !Array.isArray(pkg.layout?.windows)) return
    const library = readLibrary(JSON.stringify(pkg.library))
    const layout = readDesk(JSON.stringify(pkg.layout), library)
    if (
      library.plans.length !== pkg.library.plans.length ||
      layout.windows.length !== pkg.layout.windows.length
    )
      return
    const positions = {}
    for (const w of layout.windows) {
      const box = position(pkg.positions?.[w.id])
      if (box) positions[w.id] = box
    }
    return { library, layout, positions }
  } catch {}
}
// Write the backup first. On storage failure, leave the old live desk
// intact and restore only the keys successfully changed in this attempt.
export function writeDesk(storage, prior, next) {
  const items = new Map([
    [backupKey, JSON.stringify(prior)],
    [holdKey, JSON.stringify(next.library)],
    [deskKey, JSON.stringify(next.layout)],
  ])
  for (const w of [...prior.layout.windows, ...next.layout.windows])
    items.set(positionKey(w.id), JSON.stringify(position(next.positions?.[w.id])))
  const before = []
  function write(key, value) {
    if (value == null) storage.removeItem(key)
    else storage.setItem(key, value)
  }
  try {
    for (const [key, value] of items) {
      const old = storage.getItem(key)
      if (old === value) continue
      write(key, value)
      before.push([key, old])
    }
    return true
  } catch {
    for (const [key, value] of before.reverse()) {
      try {
        write(key, value)
      } catch {}
    }
    return false
  }
}
export function appendPlans(prior, incoming) {
  if (!incoming.length || prior.library.plans.length + incoming.length > tabLimit) return
  const plans = prior.library.plans.slice()
  const taken = new Set(plans.map((p) => p.name))
  for (const plan of incoming) {
    const copy = getPlan(plan)
    if (!copy) return
    const base = [...copy.name].slice(0, 8).join('')
    let suffix = 1
    while (taken.has(copy.name)) copy.name = base + ++suffix
    plans.push(copy)
    taken.add(copy.name)
  }
  return { ...prior, library: { plans, active: prior.library.active } }
}
