// Rows under a fold destination header are addresses only. Never use
// address identifiers as local selection, tracking or lock targets.
import { bearingName, orbitOf } from './astrometry.js'
import { icon } from './icons.js'
import { writeReading } from './ui.js'
import { byField } from './watchplan.js'
import { contactOrder } from './contactorder.js'
import { portWorker } from './harborcraft.js'
import { motionColumn } from './relative.js'

export function overviewSections(s, rows, refresh, options = {}) {
  const column = motionColumn(refresh, options)
  const orderLock = contactOrder(s, rows, refresh, options)
  const badge = options.badge || document.querySelector('#count')
  const folded = options.folded || { local: false, port: localStorage.swPortContacts !== 'true', far: localStorage.swHideRemote === 'true' }
  let last = ''
  function reset() {
    orderLock.reset()
    folded.local = false
    rows.scrollTop = 0
  }
  function split(list, destinations, filter = s.filter, plan = s.watchlist?.current(), asc = s.asc) {
    const key = s.scene.sector.id + '-' + orbitOf(s) + '-' + filter + '-' + (plan?.name || '')
    if (last !== key) {
      reset()
      last = key
    }
    const ascending = plan ? plan.sort !== 'distance' || plan.ascending : asc
    const order = (a, b) => (a.distance - b.distance) * (ascending ? 1 : -1) || a.id.localeCompare(b.id)
    list.sort(plan ? byField(plan, s) : order)
    const count = list.length + destinations.length
    const set = (t) => {
      writeReading(badge, t)
    }
    const minerals = filter === 'asteroid'
    const belts = minerals || plan?.destination === 'belts'
    const unit = plan ? '' : column.title(minerals, destinations.length > 0)
    // The compact default keeps the next gate visible. Custom tabs and
    // the ships filter retain their unmodified range and sort order.
    const workers = !plan && filter === 'all' ? list.filter(portWorker) : []
    if (workers.length) list = list.filter(e => !portWorker(e))
    if (!destinations.length && !workers.length) {
      set(String(count))
      badge.removeAttribute('title')
      return orderLock.apply(key, list)
    }
    destinations.sort(order)
    const locals = list.length + workers.length
    set(destinations.length ? locals + ' + ' + destinations.length : String(locals))
    const title = locals + ' 个本地对象，' + destinations.length + ' 个折航航点'
    if (badge.title !== title) badge.title = title
    const gates = destinations.filter((d) => d.kind === 'gate').length
    const ports = destinations.filter((d) => d.kind === 'station').length
    const citadels = destinations.filter((d) => d.remote?.site).length
    const additional = destinations.length - gates - ports - citadels
    const summary = belts
      ? destinations.length + ' 条矿带　用时'
      : ports + ' 站 · ' + gates + ' 门' + (citadels ? ' · ' + citadels + ' 城塞' : '') + (additional ? ' · ' + additional + ' 点' : '') + '　用时'
    const groups = [
      [
        'local',
        '本地 · ' + bearingName(s),
        minerals
          ? list.length
            ? list.length + ' 处 · ' + list.reduce((n, e) => n + (e.hp || 0), 0) + ' 份'
            : '无可采矿脉'
          : plan
            ? list.length + ' 个对象' + (plan.range ? ' · ' + plan.range + ' km' : '')
            : list.length + ' 个对象　' + unit,
        list,
      ],
      ['far', belts ? '折航矿带' : '折航航点', summary, destinations],
    ]
    if (!destinations.length) groups.pop()
    if (workers.length) {
      const inward = workers.filter(e => e.action === 'dock').length
      const outward = workers.filter(e => e.action === 'move').length
      groups.splice(1, 0, ['port', '港务船 · ' + workers.length, '出港 ' + outward + ' · 返航 ' + inward, workers])
    }
    const result = []
    for (const [group, label, summary, items] of groups) {
      const closed = folded[group]
      result.push({ id: 'scope-' + group, group, label, summary, closed })
      if (!closed) result.push(...items)
    }
    return orderLock.apply(key, result)
  }
  function draw(row, e) {
    if (!row.dataset.scope) {
      row.dataset.scope = e.group
      row.className = 'scope-title'
      row.innerHTML = icon('right', 12) + '<span></span><small></small>'
    }
    const open = String(!e.closed)
    if (row.getAttribute('aria-expanded') !== open) row.setAttribute('aria-expanded', open)
    const span = row.querySelector('span')
    const small = row.querySelector('small')
    writeReading(span, e.label)
    writeReading(small, e.summary)
    const title =
      e.label +
      (e.group === 'far'
        ? ' · 距离和预计折航时间，不含靠港或过门'
        : e.group === 'port'
          ? ' · 民用港务船，选中按 V 跟镜，右键查看母港和泊位'
          : ' · 舰船、物体和设施') +
      ' · ' +
      (e.closed ? '展开' : '收起')
    if (row.title !== title) row.title=title
  }
  function toggle(k) {
    if (!Object.hasOwn(folded, k)) return
    orderLock.reset()
    folded[k] = !folded[k]
    if (options.onFold) return options.onFold(folded)
    if (k === 'port') localStorage.swPortContacts = String(!folded.port)
    if (k === 'far') localStorage.swHideRemote = String(folded.far)
  }
  return {
    column,
    clearOrder: orderLock.reset,
    split,
    draw,
    toggle,
    reveal: (e) => {
      folded.local = false
      if (portWorker(e)) folded.port = false
    },
  }
}
