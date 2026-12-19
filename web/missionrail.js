// Keep one set of controls: the overview, shortcuts, wheel and combat
// orders all refer to the same live elements in either arrangement.
import { icon } from './icons.js'
import { isResultNotice, represented, resultFor } from './debrief.js'
const setting = 'swOperationLayout'
export const sectorCaution = (sec) =>
  sec <= 0 ? '零安星系 · 没有联防保护' : sec < 0.5 ? '低安星系 · 擅自交战会触发嫌疑标记' : ''

export function operationLayout(s, redraw) {
  const wide = matchMedia('(min-width:1100px) and (min-height:680px)')
  const reportRoom = matchMedia('(min-width:900px) and (min-height:640px)')
  const tray = document.getElementById('mission')
  const panel = document.getElementById('incident')
  const guide = document.getElementById('deep-card')
  const air = document.getElementById('air-live')
  const race = document.getElementById('raceReadout')
  const chat = document.getElementById('radio')
  const toasts = document.getElementById('toasts')
  const caution = document.createElement('div')
  caution.setAttribute('role', 'status')
  caution.className = 'op-caution'
  const placeholder = document.createComment('combat strip')
  panel.before(placeholder)
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'op-dock'
  toggle.setAttribute('aria-controls', 'incident')
  let side = localStorage.getItem(setting) !== 'bottom'
  let docked = false,
    rows = 4,
    dirty = true,
    frame = 0
  // The chat and law strips can change height without a window resize.
  // Measure after those changes, not during every simulation update.
  function invalidate() {
    dirty = true
    if (!frame && (docked || s.scene?.rift?.objective))
      frame = requestAnimationFrame(() => {
        frame = 0
        if (dirty) redraw()
      })
  }
  const observer = new ResizeObserver(invalidate)
  observer.observe(chat)
  observer.observe(document.getElementById('jurisdiction'))
  window.addEventListener('resize', invalidate)
  function sync() {
    const q = s.scene?.rift?.objective
    if (!docked && !q && !toggle.isConnected) return
    const live = !!q && !s.self?.docked && !s.self?.inbound
    const active =
      !!live &&
      (wide.matches || (q.outcome && reportRoom.matches)) &&
      !tray.classList.contains('collapsed') &&
      !race.textContent &&
      !air.textContent &&
      !document.body.classList.contains('in-clinic')
    const next = !!(active && side)
    if (docked !== next) {
      dirty = true
      docked = next
      if (docked) tray.insertBefore(panel, guide)
      else {
        placeholder.after(panel)
        tray.style.removeProperty('--op-room')
      }
      tray.toggleAttribute('data-combat', next)
      panel.toggleAttribute('data-rail', next)
    }
    if (!active) {
      if (toggle.isConnected) toggle.remove()
    } else {
      if (!toggle.isConnected) tray.insertBefore(toggle, air)
      const text = docked ? '将战斗操作移到下方' : '将战斗操作并入任务追踪'
      if (toggle.title !== text) {
        toggle.title = text
        toggle.setAttribute('aria-label', text)
        toggle.setAttribute('aria-pressed', String(docked))
        toggle.innerHTML = icon(docked ? 'panelBelow' : 'panelLeft', 17)
      }
    }
    const law = docked ? sectorCaution(s.scene.sector.security) : ''
    if (law) {
      if (!caution.isConnected) panel.after(caution)
      if (caution.textContent !== law) caution.innerHTML = icon('shield', 13) + law
    } else if (caution.isConnected) caution.remove()
    if (!docked) rows = 4
    if (docked && dirty) {
      const room = (chat.getBoundingClientRect().top || innerHeight) - tray.getBoundingClientRect().top
      const space = Math.max(210, Math.floor(room - 12)) + 'px'
      if (tray.style.getPropertyValue('--op-room') !== space) tray.style.setProperty('--op-room', space)
      rows = room >= 692 ? 8 : room >= 606 ? 6 : room >= 522 ? 5 : 4
    }
    dirty = false
  }
  // Announcements can arrive a snapshot ahead of the personal receipt.
  // Log immediately, and drop only the transient copy covered by a visible
  // field report. An unconfirmed amount, hazard or unrelated notice survives.
  function notice(text, fallback) {
    const q = s.scene?.rift?.objective
    if (!q || !isResultNotice(text) || document.querySelector('dialog[open]')) return false
    const pilot = s.id
    const covered = () => {
      const field = s.scene?.rift?.objective
      if (field?.id !== q.id || !field.outcome || document.querySelector('dialog[open]')) return false
      const target = represented(field, resultFor(s, field), text)
      const row =
        target && panel.querySelector('.complete[data-key="result-' + field.id + '"] ' + target)
      if (!row || !row.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false
      const rect = row.getBoundingClientRect()
      const room = docked ? tray.getBoundingClientRect() : { top: 0, bottom: innerHeight }
      return (
        rect.height > 0 &&
        rect.top >= Math.max(0, room.top) - 1 &&
        rect.bottom <= Math.min(innerHeight, room.bottom) + 1 &&
        rect.left >= 0 &&
        rect.right <= innerWidth
      )
    }
    if (!covered())
      setTimeout(() => {
        if (pilot === s.id && !covered()) fallback()
      }, 680)
    return true
  }
  // The notice and the hit report can arrive in either order. Remove
  // only duplicate NPC alerts, never player or off-grid warnings.
  function coalesce() {
    if (
      !docked ||
      !toasts.childElementCount ||
      !tray.clientWidth ||
      document.body.classList.contains('cinema')
    )
      return
    const marked = s.scene.rift.objective.marks || []
    for (const node of toasts.querySelectorAll('[data-combat-notice]')) {
      const text = node.textContent
      if (caution.isConnected && text === caution.textContent) {
        const warning = caution.getBoundingClientRect(),
          rail = tray.getBoundingClientRect()
        if (warning.height && warning.top >= rail.top && warning.bottom <= rail.bottom + 1) node.remove()
        continue
      }
      if (!text.endsWith(' 正在攻击你的舰船')) continue
      const matches = s.entities.filter((e) => e.name + ' 正在攻击你的舰船' === text)
      if (matches.length !== 1) continue
      const id = matches[0].id
      if (marked.some((m) => m.id === id) && s.incoming?.shown(id)) node.remove()
    }
  }
  toggle.addEventListener('click', () => {
    side = !side
    localStorage.setItem(setting, side ? 'side' : 'bottom')
    redraw()
  })
  return { sync, coalesce, notice, invalidate, side: () => docked, limit: () => rows }
}
