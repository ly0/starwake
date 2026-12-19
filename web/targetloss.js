import { placeContact, maskedPoint } from './contactlabels.js'
import { layerNames, layerSummary } from './plating.js'
import { amount, flow } from './salvos.js'
import { escapeHTML as esc, num } from './icons.js'

// The operation's public shatter effect names a lost hull. It never
// identifies a pilot as the killer or as the owner of recovered cargo.
export function lostContact(s, e, seq, start) {
  const q = s.scene?.rift?.objective
  if (!q || q.outcome || !['raider', 'pirate', 'warden'].includes(e.kind)) return
  const mark = q.marks?.find((m) => m.id === e.id)
  if (!mark || ['clear', 'cargo', 'ally'].includes(mark.role)) return
  const track = s.sensorTrack?.(e.id)
  const watched = !!track || s.selected === e.id || s.self?.target === e.id
  // These are candidates for joining to our own receipts. A recurring beam
  // from an older snapshot is not evidence of damage on the loss update.
  const shots = s.impacts
    .filter(
      (a) =>
        a.victim === e.id &&
        a.start === start &&
        a.seq < seq &&
        !a.detached &&
        a.amount > 0 &&
        a.effect !== 'link' &&
        a.effect !== 'supply',
    )
    .map((a) => ({ n: a.seq, effect: a.effect }))
  if (!watched && !shots.length) return
  return {
    watched,
    channel: track?.channel || 0,
    name: e.name?.split(' · ').at(-1) || '目标',
    id: q.id,
    pilot: s.id,
    system: s.scene.sector.id,
    orbit: s.scene.sector.orbit || 0,
    shots,
  }
}

export function sameLoss(s, loss) {
  const c = loss.contact
  return (
    !!c &&
    c.pilot === s.id &&
    c.id === s.scene?.rift?.objective?.id &&
    c.system === s.scene?.sector?.id &&
    c.orbit === (s.scene?.sector?.orbit || 0)
  )
}

export function matchesHit(loss, r) {
  const c = loss.contact
  return (
    !!c &&
    r.way === 1 &&
    r.peer === loss.victim &&
    c.system === r.system &&
    c.orbit === r.orbit &&
    flow(r) === 'out' &&
    c.shots.some((a) => a.n === r.n && a.effect === r.effect)
  )
}

export function closingDamage(loss, receipts) {
  let hp,
    total = 0
  const seen = new Set()
  for (const { r } of receipts) {
    if (!matchesHit(loss, r) || seen.has(r.n)) continue
    seen.add(r.n)
    hp ??= [0, 0, 0]
    for (let i = 0; i < 3; i++) hp[i] += r.hp[i]
    total += amount(r)
  }
  return hp && { hp, total }
}

function caption(c, reading) {
  const channel = c.channel ? '<i>' + String(c.channel).padStart(2, '0') + '</i>' : ''
  const line = channel + '<b>' + esc(c.name) + '</b><strong>已毁</strong>'
  if (!reading) return '<div>' + line + '</div>'
  const digits = reading.hp
    .map((hp, i) =>
      hp ? '<span data-layer="' + i + '">' + layerNames[i] + ' <b>' + num(hp) + '</b></span>' : '',
    )
    .join('')
  return '<div>' + line + '</div><small>本舰' + digits + '</small>'
}

export function lossNotices(s, host) {
  const notes = new Map()
  function clear() {
    for (const { el } of notes.values()) el.remove()
    notes.clear()
  }
  function draw(now, w, h, project, panels, points, reduced) {
    if (
      !s.ruptures?.length ||
      !s.scene?.rift?.objective ||
      s.minimal ||
      s.me?.docked ||
      document.body.matches('.cinema,.moored') ||
      document.hidden
    ) {
      if (notes.size) clear()
      return
    }
    const keep = new Set()
    let blocks
    const bounds = { left: w >= 900 ? 65 : 8, top: w >= 900 ? 8 : 58, right: w - 10, bottom: h - 12 }
    for (const loss of s.ruptures) {
      if (!sameLoss(s, loss)) continue
      const age = now - loss.ignite
      if (age < 0.07 || age > 2.2) continue
      const c = loss.contact
      const reading = s.combatStrip?.damage?.(loss)
      if (!c.watched && !reading) continue
      const [x, z, minusY] = loss.center
      const p = project({ x, z, y: -minusY })
      const depth = p.depth ?? 1
      if (!(depth > 0 && Number.isFinite(depth))) continue
      const anchor = {
        x: Math.round(p.x / depth),
        y: Math.round(p.y / depth),
        selected: true,
        traced: true,
        // Leave room for the breakup cloud, including a close inspection
        // during which the camera can pull back by several kilometres.
        clearance: Math.min(
          146,
          Math.round(h * 0.18),
          39 + Math.round((loss.size * (p.focal || 0) * 0.55) / depth),
        ),
      }
      if (!(anchor.x >= 0 && anchor.x <= w && anchor.y >= 0 && anchor.y <= h)) continue
      if (!blocks) {
        blocks = panels().slice()
        for (const pt of points)
          if (pt.show && !pt.back)
            blocks.push({ left: pt.x - 12, right: pt.x + 12, top: pt.y - 12, bottom: pt.y + 12 })
      }
      let entry = notes.get(loss)
      if (!entry) {
        const el = document.createElement('div')
        el.className = 'lost-contact'
        el.setAttribute('role', 'status')
        el.innerHTML = '<i aria-hidden="true"></i><em aria-hidden="true"></em><div></div>'
        host.append(el)
        entry = { el }
        notes.set(loss, entry)
      }
      const { el } = entry
      el.classList.toggle('steady', !!reduced)
      keep.add(loss)
      if (entry.value !== (reading?.total || 0)) {
        entry.value = reading?.total || 0
        el.lastChild.innerHTML = caption(c, reading)
        el.setAttribute(
          'aria-label',
          c.name + '已毁' + (reading ? '，本舰本轮伤害 ' + layerSummary(reading.hp) : ''),
        )
        entry.viewport = null
      }
      if (entry.viewport !== w) {
        entry.viewport = w
        entry.width = el.lastChild.offsetWidth
        entry.height = el.lastChild.offsetHeight
      }
      const spot = placeContact(anchor, entry.width, entry.height, bounds, blocks, entry.placement)
      el.style.visibility = spot ? 'visible' : 'hidden'
      if (!spot) continue
      entry.placement = spot.id
      blocks.push(spot.rect)
      el.style.transform = 'translate3d(' + anchor.x + 'px,' + anchor.y + 'px,0)'
      el.style.opacity = reduced ? '1' : String(Math.min(1, (age - 0.07) * 7, (2.2 - age) * 2.7))
      el.firstChild.hidden = maskedPoint(anchor.x, anchor.y, blocks, 15)
      const pointer = el.children[1]
      // The newly spawned wreck may occupy the exact origin. Keep its
      // glyph clear and suppress a leader crossing another live contact.
      const from = Math.min(74, Math.max(25, Math.floor(spot.d * 0.46)))
      let cover = spot.d < 42
      for (let k = from; !cover && k < spot.d - 6; k += 6) {
        cover = maskedPoint(
          anchor.x + Math.cos(spot.angle) * k,
          anchor.y + Math.sin(spot.angle) * k,
          blocks,
          3,
        )
      }
      pointer.hidden = cover
      if (!cover) {
        pointer.style.width = Math.round(spot.d - from - 6) + 'px'
        pointer.style.transform = 'rotate(' + spot.angle + 'rad) translateX(' + from + 'px)'
      }
      el.lastChild.style.transform = 'translate(' + spot.ox + 'px,' + spot.oy + 'px)'
    }
    for (const [loss, n] of notes)
      if (!keep.has(loss)) {
        n.el.remove()
        notes.delete(loss)
      }
  }
  return { clear, draw }
}
