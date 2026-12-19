// Window assignments use plan names, never positions in the library. Deleting
// one tab must not move a different filter into a live combat window.
import { tabLimit } from './watchplan.js'

export const deskKey = 'swOverview.windows.v1'
export const filters = ['all', 'pirate', 'asteroid', 'base', 'other', 'signal', 'system']
const maximum = tabLimit + filters.length
export function resetPanelPositions(storage) {
  for (const key of ['swPanel.radio', 'swPanel.overview']) storage.removeItem(key)
  for (let i = 1; i <= maximum; i++) storage.removeItem('swPanel.overview-' + i)
}
export const planKey = (plan) => 'p:' + plan.name
export const planFor = (library, key) =>
  typeof key === 'string' && key.startsWith('p:') ? library.plans.find((p) => planKey(p) === key) : null
export const ownerOf = (layout, key) => layout.windows.find((w) => w.tabs.includes(key))
const flags = (v) => ({ compact: v?.compact === true, locked: v?.locked === true })
const makeWindow = (id, tabs, v = {}) => ({
  id,
  tabs,
  active: tabs.includes(v.active) ? v.active : tabs[0],
  ...flags(v),
  collapsed: v.collapsed === true,
  ascending: v.ascending !== false,
  rate: typeof v.rate === 'string' && /^[a-zA-Z]{1,24}$/.test(v.rate) ? v.rate : '',
  directory: Number.isInteger(v.directory) && v.directory >= 0 && v.directory < 4 ? v.directory : 0,
  folded: { local: false, far: v.folded?.far === true, port: v.folded?.port !== false },
})

export function readDesk(text, library) {
  let raw
  try {
    if (typeof text === 'string' && text.length < 32768) raw = JSON.parse(text)
  } catch {}
  const available = new Set([...filters, ...library.plans.map(planKey)])
  const windows = []
  if (Array.isArray(raw?.windows)) {
    for (const v of raw.windows.slice(0, maximum)) {
      const id = v?.id
      if (
        !Number.isInteger(id) ||
        id < 1 ||
        id > maximum ||
        windows.some((w) => w.id === id) ||
        !Array.isArray(v.tabs)
      )
        continue
      const tabs = v.tabs.filter((key) => available.delete(key))
      if (tabs.length) windows.push(makeWindow(id, tabs, v))
    }
  }
  const marker = [
    'normal',
    'focus',
    ...filters.filter((k) => k !== 'system'),
    ...library.plans.map(planKey),
  ].includes(raw?.marker)
    ? raw.marker
    : ''
  return { main: flags(raw?.main), windows, marker }
}

export function reconcileDesk(layout, before, after, edited) {
  const prev = before.length === after.length && before[edited]
  const rename = (key) => (prev && key === planKey(prev) ? planKey(after[edited]) : key)
  const keep = new Set([...filters, ...after.map(planKey)])
  layout.marker = keep.has(rename(layout.marker))
    ? rename(layout.marker)
    : ['normal', 'focus'].includes(layout.marker)
      ? layout.marker
      : ''
  for (const w of layout.windows) {
    w.tabs = w.tabs.map(rename).filter((key) => keep.has(key))
    w.active = rename(w.active)
    if (!w.tabs.includes(w.active)) w.active = w.tabs[0]
  }
  layout.windows = layout.windows.filter((w) => w.tabs.length)
}

// Destination 0 is the primary strip. An omitted destination creates a
// window. Built-in shortcuts stay pinned in the primary navigation strip.
export function moveTab(layout, key, target, before) {
  const src = ownerOf(layout, key)
  let dest = layout.windows.find((w) => w.id === target)
  if (target && !dest) return
  if (src && dest === src && before === key) return src
  if (target == null) {
    let id = 1
    while (layout.windows.some((w) => w.id === id)) id++
    if (id > maximum) return
    dest = makeWindow(id, [])
    layout.windows.push(dest)
  }
  if (src) {
    const idx = src.tabs.indexOf(key)
    src.tabs.splice(idx, 1)
    if (src.active === key) src.active = src.tabs[idx] || src.tabs.at(-1)
    if (!src.tabs.length && src !== dest) layout.windows.splice(layout.windows.indexOf(src), 1)
  }
  if (dest) {
    const idx = dest.tabs.indexOf(before)
    dest.tabs.splice(idx < 0 ? dest.tabs.length : idx, 0, key)
    dest.active = key
    dest.collapsed = false
  }
  return dest
}
