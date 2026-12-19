import { dist, icon, escapeHTML as esc } from './icons.js'
import { cargoIcon } from './ui.js'
import { updateDOM } from './controls.js'
import { layerSummary } from './plating.js'

// An attack order can outlast the visual salvo, and area damage can
// arrive without an order on us. Draw the two signals independently.
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
function echo(id, quiet) {
  const key = CSS.escape(id)
  const hosts = document.querySelectorAll(
    ':is(#rows,.aux-rows) .row[data-select="' + key + '"] > i,' +
    '#markers [data-entity="' + key + '"]:not([hidden]) .symbol,' +
    '#locks > [data-contact="' + key + '"] .lockThumb',
  )
  for (const host of hosts) {
    const signal = document.createElement('span')
    signal.className = 'pressure-echo'
    signal.setAttribute('aria-hidden', 'true')
    if (quiet) signal.classList.add('steady')
    host.querySelector('.pressure-echo')?.remove()
    host.append(signal)
    setTimeout(() => signal.remove(), 540)
  }
}

// A short, local view of incoming damage. Rows are stable while contacts
// are moving. Only a matching live entity can ever become a command target.
export function incomingFire(s) {
  const box = document.getElementById('underfire')
  const menu = document.getElementById('mission')
  const chat = document.getElementById('radio')
  const sources = new Map()
  const desktop = matchMedia('(min-width: 1100px) and (min-height: 660px)')
  let zone, limit = 0
  const observing = () => !s.minimal && !s.self?.docked &&
    s.self?.action !== 'cross' && !document.body.classList.contains('cinema') &&
    !!s.scene?.rift?.objective && !s.scene.rift.objective.outcome
  const eligible = () => desktop.matches && observing()
  function place() {
    if (!desktop.matches) return
    const rail = menu.getBoundingClientRect(), comms = chat.getBoundingClientRect()
    const top = rail.bottom + 14
    limit = rail.width ? Math.min(4, Math.floor(((comms.top || innerHeight) - top - 40) / 39)) : 0
    box.style.left = rail.left + 'px'
    box.style.top = top + 'px'
    box.style.width = Math.max(rail.width, 224) + 'px'
  }
  const resize = new ResizeObserver(place)
  resize.observe(menu)
  resize.observe(chat)
  resize.observe(document.getElementById('jurisdiction'))
  window.addEventListener('resize', place)
  const here = () => [s.id, s.scene?.sector?.id, s.scene?.sector?.orbit, s.scene?.rift?.objective?.id].join('/')
  function clear() {
    sources.clear()
    document.querySelectorAll('.pressure-echo').forEach(n => n.remove())
    box.hidden = true
    if (box.firstChild) updateDOM(box, '')
  }
  function receive(rows) {
    if (!observing()) return
    if (here() !== zone) { clear(); zone = here() }
    const at = performance.now()
    const struck = new Set()
    for (const row of rows) {
      if (row.way !== -1 || row.effect === 'link' || !row.hp.some(Boolean) ||
        row.system !== s.scene.sector.id || row.orbit !== (s.scene.sector.orbit || 0) ||
        !row.peer || row.peer === s.id) continue
      struck.add(row.peer)
      if (!desktop.matches) continue
      if (!sources.has(row.peer)) sources.set(row.peer, [])
      sources.get(row.peer).push({ at, hp: row.hp })
    }
    for (const id of struck) echo(id, s.saver || reduced?.matches)
    refresh()
  }
  function refresh() {
    if (!sources.size) return
    if (zone !== here() || !eligible()) return clear()
    const cutoff = performance.now() - 5000
    const visible = []
    let sum = 0
    for (const [id, list] of sources) {
      while (list.length && list[0].at <= cutoff) list.shift()
      const e = s.entities.find(e => e.id === id && !e.docked && e.action !== 'cross')
      if (!list.length || !e) { sources.delete(id); continue }
      const hp = [0, 1, 2].map(i => list.reduce((n, event) => n + event.hp[i], 0))
      const total = hp.reduce((a,b) => a + b,0)
      sum += total
      if (visible.length < limit) visible.push({ id, e, hp, total })
    }
    const rows = []
    for (const { id, e, hp, total } of visible) {
      const t = s.sensorTrack(id)
      const key = t ? (t.left || t.waiting ? '扫描 ' : '通道 ') + t.channel : 'Ctrl 锁定'
      const name = esc(e.name.split(' · ').at(-1))
      const share = (100 * total / sum).toFixed(1) + '%'
      const tip = esc(e.name + ' · 近 5 秒 · ' + layerSummary(hp) + ' · 占伤害 ' + share + ' · 单击选择，Ctrl 点击锁定')
      const source = esc(id)
      rows.push('<button type="button" data-select="' + source + '" data-key="incoming-' + source + '" title="' +
        tip + '" aria-pressed="' + (s.selected === id) + '" style="--share:' + share + '">' +
        '<span class="incoming-portrait">' + cargoIcon(e) + '</span><b>' + name + '</b>' +
        '<small>' + dist(e.distance) + '　' + key + '</small>' +
        '<strong>−' + total + '</strong></button>')
    }
    box.hidden = !rows.length
    updateDOM(box, rows.length ? '<div>' + icon('attack', 13) + '本舰受击<small>近 5 秒 · ' +
      sources.size + ' 个来源</small></div>' + rows.join('') : '')
  }
  function shown(id) {
    return !box.hidden && [...box.children].some(n => n.dataset.select === id)
  }
  return { receive, refresh, shown, recent: id => sources.has(id) && zone === here(), clear }
}
