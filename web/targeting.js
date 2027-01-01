import { ruinNumber } from './berthspec.js'
import { canRecruit } from './muster.js'
import { stationIssue, stationReadout, canMeasurePort } from './stationpass.js'
import { portSignal, portWorker } from './harborcraft.js'
import { pilotingPod } from './capspec.js'
import { setBands, layerTitle } from './plating.js'
import { shelter } from './tether.js'
import { npcHull } from './shipkeys.js'
import { ticketOf, canObserve } from './deepguide.js'
import { targetTag } from './sortietags.js'
import { citadel, dockIssue, dockLabel } from './citadel.js'
import { attentionText, warrant } from './mandate.js'
import { ruinOrder, slipBlock } from './flightbounds.js'
import { activity } from './astrometry.js'
import { stars } from './galaxy.js'
import { vesselID } from './vessels.js'
import { slipAnchor, hasTarget } from './ui.js'
import { instrument, readInstrument, reportHit, positionControls } from './lockscope.js'
import { dialOrder } from './lockorder.js'
import { scanClock, scanFraction as progress } from './scanclock.js'
import { priorityMark, sceneMarks } from './operationflight.js'
import { icon, kinds, color, dist, escapeHTML as esc } from './icons.js'

export function targeting(s, { act, select, send, cue, toast, groupsFor, stopGroup, focusFree }) {
  const box = document.querySelector('#locks'),
    menu = document.querySelector('#context')
  const entity = (id) => s.entities.find((e) => e.id === id && e.action !== 'cross')
  const contacts = new Map()
  const clock = scanClock()
  let firstBox = null
  const order = dialOrder(s, box, toast, ev=>!!held || blocked(ev))
  positionControls(box, order.reset)
  function hit(id, volley) {
    const plate = [...box.children].find(n => n.dataset.contact === id)
    if (plate?.hasAttribute('data-locked')) reportHit(plate, volley, s.saver)
  }
  // Reusing an empty sensor channel must never renumber the other keys.
  function recall(number) {
    for (const [id, track] of contacts) {
      if (track.channel !== number || !entity(id)) continue
      select(id)
      const item = [...box.children].find((n) => n.dataset.contact === id)
      if (item) reveal(item)
      return
    }
    if (s.self && !s.self.docked) toast('通道 ' + number + ' 空闲', false)
  }
  function cycle(step) {
    const bank=order.order().filter(id=>contacts.has(id) && entity(id))
    const from = s.fireControl?.directed() || s.selected
    const current=bank.indexOf(from)
    if (!bank.length) {
      if(s.self&&!s.self.docked)toast('尚未锁定目标', false)
      return
    }
    const next=current<0?(step===1?0:bank.length-1):(current+step+bank.length)%bank.length
    recall(contacts.get(bank[next]).channel)
  }
  function reveal(item) {
    const a = item.getBoundingClientRect(),
      b = box.getBoundingClientRect()
    if (a.left < b.left) box.scrollLeft += a.left - b.left
    else if (a.right > b.right) box.scrollLeft += a.right - b.right
  }
  function duty(id, track) {
    const owner = s.self
    if (track.waiting) return '等待靠近'
    if (owner?.sensors?.link === id) return '支援待命'
    if (owner?.sensors?.runs?.includes(id)) return track.left ? '待发' : '交战'
    if (owner?.sensors?.fire === id) return '待发'
    if (owner?.fire === id) return '交战'
    if (owner?.target === id && owner.action === 'mine')
      return owner.sensors?.extracting ? '采集中' : '采集待命'
    return ''
  }
  const pending = (track) => !!(track?.left || track?.waiting)
  const has = (id) => contacts.has(id) && !pending(contacts.get(id))
  const acquiring = (id) => pending(contacts.get(id))
  const label = (id) => (has(id) ? '解除锁定' : acquiring(id) ? '取消锁定' : '锁定目标')
  const countdown = (track) =>
    track.waiting ? '等待进入射程' : '锁定中 ' + (track.left / 5).toFixed(1) + ' s'
  const hint = (id) => {
    const w=s.self?.waves
    const r = w?{resolution:w.resolution,range:w.range/1000}:s.brief?.stats?.receiver
    const t = contacts.get(id)
    const cover = shelter(s,id)
    if (cover && !t) return cover + ' · 目标不可锁定'
    return (
      label(id) +
      (!t && s.self?.portClock?.guard ? ' · 开始锁定将解除离港保护' : '') +
      (!t && s.self?.tether?.active ? ' · 开始锁定将解除本舰系留保护' : '') +
      (r ? ' · 扫描分辨率 ' + r.resolution + ' mm · 锁定距离 ' + r.range + ' km' : '') +
      (t ? ' · 目标信号半径 ' + t.signature + ' m · 需 ' + (t.total / 5).toFixed(1) + ' s' : '')
    )
  }
  // The owner snapshot is the only authority on membership, elapsed
  // time and completed locks. A click sends intent, never a local pin.
  function sync(m) {
    const tracks = m.docked
      ? []
      : m.sensors?.tracks?.flatMap((c, i) => (c?.id ? [{ ...c, channel: i + 1 }] : [])) || []
    clock.read(tracks, s.saver)
    let changed = tracks.length !== contacts.size
    const added = []
    const tones = new Set()
    for (const t of tracks) {
      const old = contacts.get(t.id)
      if (!old) added.push(t.id)
      if (!old || old.channel !== t.channel || pending(old) !== pending(t) ||
          !!old?.waiting !== !!t.waiting) changed = true
      if (pending(old) && !pending(t)) tones.add('lock')
      else if (!t.waiting && t.left && (!old || old.waiting)) tones.add('sweepStart')
      else if (!t.waiting && t.left > 0 && t.left <= 3 && old?.left > 3) tones.add('sweepClose')
    }
    for (const name of tones) cue(name)
    contacts.clear()
    for (const t of tracks) contacts.set(t.id, t)
    s.commandRose?.sample?.()
    s.fireControl?.acquired(added)
    // Only focus a live mission contact from this batch once the server
    // has assigned a channel. Never replace a pilot's existing selection.
    if (firstBox) {
      const q = s.scene?.rift?.objective
      if (m.docked || q?.outcome || q?.id !== firstBox.site || !focusFree() ||
          firstBox.hull !== (m.class || 0) || performance.now() > firstBox.until) firstBox = null
      else {
        const rows = sceneMarks(s,q).filter(n=>firstBox.ids.includes(n.id) && contacts.has(n.id))
        const pick = priorityMark(s,rows)
        if (pick) {
          firstBox = null
          select(pick.id, true)
        }
      }
    }
    if (!changed) refresh()
    return changed
  }
  function refresh(reset = false) {
    if (reset) {
      clock.reset()
      contacts.clear()
      firstBox = null
      s.fireControl?.reset()
    } else if (firstBox && !focusFree()) firstBox = null
    const directed = s.fireControl?.track()
    document.body.classList.toggle('tracking', contacts.size > 0)
    if (!menu.hidden && (reset || (!menu.dataset.remote && !entity(menu.dataset.id)))) menu.hidden = true
    if (!menu.hidden && !menu.dataset.remote && !s.fieldMenu?.refresh()) {
      const id = menu.dataset.id
      const slot = menu.querySelector('[data-context="lock"]')
      if (slot) {
        // The other pilot may start or end protection while the menu is open.
        const cover = shelter(s, id)
        const next = cover || label(id)
        if (slot.disabled !== !!cover) slot.disabled = !!cover
        if (slot.lastChild?.nodeValue !== next) slot.lastChild.nodeValue = next
        const why = hint(id)
        if (slot.title !== why) slot.title = why
      }
    }
    for (const n of [...box.children])
      if (!contacts.has(n.dataset.contact) || !entity(n.dataset.contact)) n.remove()
    for (const [id, track] of contacts) {
      const e = entity(id)
      if (!e) continue
      let n = [...box.children].find((node) => node.dataset.contact === id)
      if (!n) {
        n = document.createElement('div')
        n.dataset.contact = id
        n.style.setProperty('--t', color[e.kind])
        n.innerHTML = instrument(e)
        const next = [...box.children].find((item) => Number(item.dataset.channelSlot) > track.channel)
        box.insertBefore(n, next || null)
      }
      const legal = warrant(s, e)
      if ((n.dataset.pressure || '') !== (legal?.pressure || '')) {
        if (legal?.pressure) n.dataset.pressure = legal.pressure
        else delete n.dataset.pressure
      }
      n.style.setProperty('--t', legal?.tone || color[e.kind])
      if (pending(track) !== !!n.dataset.acquiring || !n.dataset.locked && !n.dataset.acquiring) {
        delete n.dataset[pending(track) ? 'locked' : 'acquiring']
        n.dataset[pending(track) ? 'acquiring' : 'locked'] = id
      }
      const freshChoice = s.selected === id && !n.classList.contains('chosen')
      n.classList.toggle('chosen', s.selected === id)
      n.toggleAttribute('data-directed', directed === id)
      const job = duty(id, track)
      n.dataset.channelSlot = track.channel
      n.dataset.job = job
      const subject = n.querySelector('.subject')
      if (directed === id) subject.setAttribute('aria-current', 'true')
      else subject.removeAttribute('aria-current')
      subject.dataset.job = job
      subject.setAttribute('aria-pressed', String(s.selected === id))
      const shortcut=track.channel<=10?'Shift+'+(track.channel%10):''
      subject.setAttribute('aria-keyshortcuts', (shortcut?shortcut+' ':'')+'Shift+[ Shift+] Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown')
      if (freshChoice) reveal(n)
      const b = n.querySelector('b'),
        small = n.querySelector('small'),
        close = n.querySelector('[data-unlock]')
      close.title = label(id)
      close.setAttribute('aria-label', label(id) + ' · ' + e.name)
      const detail = layerTitle(track.layers)
      const groups = groupsFor(e)
      readInstrument(n, track, progress(track), groups)
      const bars = n.querySelector('.contact-bands')
      setBands(bars,track.layers)
      n.querySelector('i').hidden = !bars.hidden
      subject.title = [
        directed === id && '火控目标 · 新启动的高槽武器将指向这里',
        '通道 ' + track.channel + (shortcut?' ['+shortcut+']':'')+' · Shift+[ / ] 循环选择',
        e.name,
        dist(e.distance),
        detail,
        job,
        groups.map(g => g.key).join(' / '),
        hint(id),
        contacts.size > 1 && innerWidth >= 900 && order.hint(),
        legal?.note,
      ]
        .filter(Boolean)
        .join(' · ')
      const short = targetTag(e) ? e.name.split(' · ').at(-1) : e.name
      if (b.textContent !== short) b.textContent = short
      const d = pending(track)
        ? countdown(track)
        : dist(e.distance) + (e.silo ? ' · 护盾 ' + Math.floor(e.silo.shield/3)/100 + '%' : e.kind === 'signalNode' ? ' · ' + (e.chain?.status || '指挥节点') : detail ? '' : e.kind === 'asteroid' ? ' · ' + e.hp : e.maxHp ? ' · ' + e.hp + ' HP' : '')
      if (small.textContent !== d) small.textContent = d
      small.dataset.brief = pending(track)
        ? track.waiting
          ? '等待靠近'
          : (track.left / 5).toFixed(1) + ' s'
        : dist(e.distance)
      subject.setAttribute(
        'aria-label',
        ['通道 ' + track.channel, directed === id && '火控目标', e.name, d, detail,
          attentionText[legal?.pressure], job].filter(Boolean).join(' · '),
      )
      n.querySelector('i').style.width =
        (pending(track) ? 100 * progress(track) : e.maxHp ? (100 * e.hp) / e.maxHp : 100) + '%'
    }
    order.sync()
    clock.align()
  }
  function pin(id, toggle = false) {
    const e = entity(id)
    if (!e || id === s.id || !s.self) return
    if (pilotingPod(s)) return toast('太空舱无法锁定目标')
    if (!s.features?.targeting) return toast('当前服务暂不支持目标锁定')
    if (s.self.docked || e.docked) return toast('离港后方可锁定在航目标')
    if (contacts.has(id) && !toggle) return
    if (!contacts.has(id) && shelter(s,id)) return toast(shelter(s,id) + ' · 目标不可锁定')
    const sent = send(contacts.has(id) ? 'unlock' : 'lock', {
      target: id,
      origin: s.scene.sector.id + 1,
      item: s.scene.sector.orbit || 0,
    })
    if (sent && !contacts.has(id)) s.fireControl?.requested([id])
  }
  function release(id) {
    if (contacts.has(id)) pin(id, true)
  }
  function submitBox(ids, drop) {
    if(!ids.length || !s.features?.lockBox || !s.scene || !s.self || s.self.docked) return
    const {sector,frame,rift}=s.scene
    const sent = send(drop?'unlock':'lock',{
      origin:sector.id+1, item:sector.orbit||0,
      ref:frame, value:(s.self.class||0)+1, targets:ids,
    })
    const q = rift?.objective
    if (sent && !drop) s.fireControl?.requested(ids)
    firstBox = sent && !drop && !contacts.size && q && !q.outcome && focusFree()
      ? { ids, site:q.id, hull:s.self.class||0, until:performance.now()+3000 }
      : null
  }
  // Release a tapped key to act on the selection. A pointer press while
  // holding it consumes the gesture, even if keyup happens before mouseup.
  const movement = { q: 'approach', w: 'orbit', s: 'slip', e: 'hold' }
  const blocked = (ev) =>
    !s.self ||
    document.querySelector('#dialog').open ||
    s.scope?.active() ||
    s.lightDesk?.active() ||
    s.panSearch?.active() ||
    ev.target.closest?.('input,textarea,select,[contenteditable]') ||
    ev.isComposing
  const modified = (ev) => ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey
  const auxiliary = (ev) => !!ev?.target?.closest?.('.aux-rows,#local-scope,#contact-stack') ||
    (!!ev?.target?.closest?.('#markers') && !!s.overviewDesk?.independent())
  const entityID = (ev) => {
    const b = ev.target.closest('button')
    if (!b || b.disabled) return
    if (b.matches('#receivers .ew-row[data-source]'))
      return s.self?.waves?.in?.find(x => x.id === b.dataset.source)?.id
    return b.dataset.select || b.dataset.entity ||
      (b.matches('.op-pins .op-act:not(.op-cycle),.op-who[data-op-action=select]') && b.dataset.opTarget)
  }
  // A single modifier gesture can be a tap, a mouse order or a shortcut.
  // In particular, releasing Ctrl before mouseup must not also lock the selection.
  let sensorKey = null, sensorPress = null
  const clearSensor = () => { sensorKey = null }
  const canTap = (ev) => !blocked(ev) && !!s.scene?.sector && !s.self.docked && menu.hidden && !ev.altKey &&
    !ev.metaKey && !held && s.selected && s.selected !== s.id
  document.addEventListener('keydown', (ev) => {
    if (ev.repeat && ev.key === 'Control') return
    if (ev.key === 'Shift' && sensorKey) {
      sensorKey.release = true
      return
    }
    clearSensor()
    if (ev.key === 'Control' && canTap(ev)) {
      sensorKey = { id: s.selected, release: ev.shiftKey, grid: s.scene.sector.orbit,
        sector: s.scene.sector.id, at: ev.timeStamp }
    }
  }, true)
  window.addEventListener('keyup', (ev) => {
    if (ev.key !== 'Control' || !sensorKey) return
    const press = sensorKey
    clearSensor()
    if (!canTap(ev) || press.id !== s.selected || press.grid !== s.scene.sector.orbit ||
        press.sector !== s.scene.sector.id || ev.timeStamp - press.at > 600) return
    if (press.release) release(press.id)
    else pin(press.id)
  }, true)
  for (const type of ['pointerdown', 'wheel', 'contextmenu', 'dragstart', 'compositionstart'])
    document.addEventListener(type, clearSensor, { capture: true, passive: true })
  let held = null
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      sensorPress = null
      if (s.pointHelm?.cancel() || !menu.hidden) {
        ev.preventDefault()
        ev.stopPropagation()
      }
      menu.hidden = true
      held = null
      return
    }
    const key = ev.key.toLowerCase()
    if (!movement[key] || blocked(ev) || modified(ev)) return
    ev.preventDefault()
    if (!ev.repeat) {
      held = { key, consumed: false, start: s.selected }
      if (key === 'q') {
        // Keep ownership of the entire gesture, including a key release
        // after the squad lands or the pilot changes the selection.
        held.squad = !!s.flights?.selected()
        held.ruler = s.pointHelm?.arm()
      } else s.pointHelm?.cancel()
    }
  })
  window.addEventListener('keyup', (ev) => {
    if (!held || ev.key.toLowerCase() !== held.key) return
    const command = held
    held = null
    if (command.key === 'q') {
      const released = s.pointHelm?.release()
      if (command.squad || (!released && command.ruler)) return
    }
    if (!command.consumed && command.start === s.selected && !blocked(ev) && !modified(ev)) {
      ev.preventDefault()
      act(movement[command.key])
      cue('click')
    }
  })
  const cancelHeld = () => {
    clearSensor()
    sensorPress = null
    held = null
  }
  window.addEventListener('blur', cancelHeld)
  window.addEventListener('pointercancel', () => { sensorPress = null })
  document.addEventListener('visibilitychange', cancelHeld)
  document.addEventListener('focusin', (ev) => {
    if (ev.target.closest?.('dialog, input, textarea, select, [contenteditable], #light-desk')) cancelHeld()
  })
  document.addEventListener(
    'pointerdown',
    (ev) => {
      // Some pilots lift Ctrl a frame before releasing the mouse. Bind
      // the chord to the actual contact under the original press.
      sensorPress = null
      if (ev.button === 0 && (ev.ctrlKey || ev.metaKey) && !blocked(ev)) {
        const id = entityID(ev)
        if (id) sensorPress = { id, pointer: ev.pointerId, release: ev.shiftKey }
      }
      if (!menu.contains(ev.target)) menu.hidden = true
      const picked = s.pointHelm?.press(ev,entityID(ev))
      if (picked) {
        if (held) held.consumed = true
        if (typeof picked === 'string') {
          select(picked, auxiliary(ev))
          act('approach')
        }
        return
      }
      if (!held || held.squad || held.consumed || ev.button !== 0) return
      held.consumed = true
      const id = entityID(ev)
      if (!id || modified(ev) || blocked(ev) || !entity(id) || id === s.id) return
      select(id, auxiliary(ev))
      act(movement[held.key])
    },
    true,
  )
  document.addEventListener(
    'dblclick',
    (ev) => {
      const id = entityID(ev)
      if (id && s.fireControl?.consumeDouble(id)) {
        ev.preventDefault()
        ev.stopImmediatePropagation()
        return
      }
      if (
        held ||
        !id ||
        modified(ev) ||
        blocked(ev) ||
        s.self.docked ||
        id === s.id ||
        !entity(id) ||
        entity(id).docked
      )
        return
      ev.preventDefault()
      ev.stopPropagation()
      if (s.selected !== id) select(id, auxiliary(ev))
      act('approach')
    },
    true,
  )
  window.addEventListener('resize', () => (menu.hidden = true))
  document.addEventListener(
    'click',
    (ev) => {
      const b = ev.target.closest('button')
      if (!b) return
      const id = entityID(ev)
      const press = sensorPress
      sensorPress = null
      const chord = id && press?.id === id && ev.pointerId === press.pointer
      if (b.dataset.stopGroup != null && box.contains(b)) {
        ev.preventDefault()
        ev.stopPropagation()
        const contact = b.closest('[data-contact]')?.dataset.contact
        if (contacts.has(contact)) stopGroup(Number(b.dataset.stopGroup), contact, Number(b.dataset.serial))
        return
      }
      if (b.dataset.unlock) {
        release(b.dataset.unlock)
        return
      }
      if (id && (chord || ev.ctrlKey || ev.metaKey || ev.shiftKey)) {
        ev.preventDefault()
        ev.stopPropagation()
        // On macOS the contextmenu can precede mouseup. Releasing Ctrl
        // between them also generates a click for that same press.
        if (chord && press.handled) return
        if (chord || ev.ctrlKey || ev.metaKey) {
          if (chord ? press.release : ev.shiftKey) release(id)
          else pin(id)
        } else pin(id, true)
        return
      }
      if (id && !held && !modified(ev) && !blocked(ev) && s.fireControl?.assign(id,ev)) {
        ev.preventDefault()
        ev.stopImmediatePropagation()
        return
      }
      if (!b.dataset.context) return
      if (s.fieldMenu?.intercept(b)) {
        ev.preventDefault()
        ev.stopImmediatePropagation()
        return
      }
      const op = b.dataset.context
      menu.hidden = true
      const contact = entity(menu.dataset.id)
      if (!contact) return
      if (op === 'crewInvite') return act(op, menu.dataset.id)
      select(menu.dataset.id, menu.dataset.preserve === 'true')
      if (op === 'postIntel' || op === 'citadelDock' || op === 'citadelVisit' || op === 'citadelRename') {
        const ref = ticketOf(contact)
        if (ref) act(op, ref)
        return
      }
      if (op === 'battle' && contact.chain?.war) return act('campaign', contact.chain.war.site)
      if ((op === 'siloLink' || op === 'siloGuide') && contact.silo) return act(op, contact.id)
      if (op === 'tap' && contact.chain) return act('claimCourse', contact.id)
      if (op === 'commandHub' && contact.variant === 5129 && contact.chain?.war) return act('citadelVisit', contact.chain.war.site)
      if (op === 'takeShip') return act(op, menu.dataset.id)
      if (op === 'aidWatch') return s.aidWatch.open(menu.dataset.id)
      if (op === 'broadcast') s.calls.post(menu.dataset.id)
      else if (op === 'lock') pin(menu.dataset.id, true)
      else act(op)
    },
    true,
  )
  // Chrome on macOS opens a native Ctrl menu during mousedown. On a
  // moving plot, wait for release so dragging away remains a cancellation.
  document.addEventListener('pointerup', (ev) => {
    const press = sensorPress
    if (!press?.menu || press.pointer !== ev.pointerId || press.handled) return
    press.handled = true
    if (ev.defaultPrevented || blocked(ev) || !press.menu.isConnected ||
        press.menu !== ev.target.closest('button') || press.id !== entityID(ev)) return
    if (press.release) release(press.id)
    else pin(press.id)
  }, true)
  document.addEventListener('contextmenu', (ev) => {
    if (s.features?.capsule && s.self && ev.target.closest('button.speed')) {
      ev.preventDefault()
      return popup(s.id, ev)
    }
    const id = entityID(ev)
    if (!id || !s.self) return
    ev.preventDefault()
    const e = entity(id)
    if (!e) return
    // macOS can translate Control-click to a contextmenu without a click.
    if (ev.ctrlKey || ev.metaKey) {
      if (sensorPress?.id === id && ev.pointerId === sensorPress.pointer) {
        if (sensorPress.handled) return
        if (ev.button === 0 && ev.buttons === 1 && ev.target.closest('#local-scope,#contact-stack')) {
          sensorPress.menu = ev.target.closest('button')
          return
        }
        sensorPress.handled = true
      }
      if (ev.shiftKey) release(id)
      else pin(id)
      return
    }
    popup(id, ev)
  })
  function popup(id, ev, preserve = auxiliary(ev)) {
    const e = entity(id)
    if (!e || !s.self) return
    select(id, preserve)
    menu.dataset.preserve = String(preserve)
    const legal = warrant(s, e)
    const opts = [
      ['lock', shelter(s,id) || label(id), 'target', !!shelter(s,id)],
      ['focusTarget', '查看目标 · V', 'focus'],
    ]
    if (!s.self.docked && e.kind === 'beacon' && e.variant === 9182)
      opts.push(['bayLookout', '近看值班栈桥', 'focus'])
    if (e.silo) {
      if (!s.self.docked) opts.push(['siloLink', s.self.reagent?.port === e.silo.port ? '断开接入…' : '接入余量仓…', 'silo'])
      opts.push(['siloGuide', '试剂库存与排期', 'habitat'])
    }
    if(e.chain){
      if(e.chain.war)opts.push(['battle','星座战役','signalNode'])
      if(!['battle','hardened','secure','closed'].includes(e.chain.war?.phase))opts.push(['tap','接管链控制','tune'])
      if(e.variant===5129&&e.chain.war)opts.push(['commandHub','查看辖区中枢','habitat'])
    }
    if (!s.self.docked && ticketOf(e) && canObserve(e.variant)) opts.push(['postIntel','建筑侦察','scan'])
    if(ticketOf(e)&&e.variant===5349)opts.push(['citadelVisit','查看中继跃桥','habitat'])
    if (ticketOf(e) && (e.variant === 6833 || e.variant === 5034 || e.variant === 5035)) {
      opts.push(['citadelVisit', e.variant === 6833 ? '查看轨道吊港' : '查看边卫栖舱', 'habitat'])
    }
    const site = e.kind === 'habitat' && citadel(s, ticketOf(e))
    if (site) {
      const issue = dockIssue(s, site)
      const commands = []
      if (!s.self.docked) commands.push(['citadelDock', dockLabel(s, site, e) + ' · D', 'dock', !!issue])
      commands.push(['citadelVisit', '查看设施', 'habitat'])
      if (canMeasurePort(s, e)) commands.push(['portScale', '本舰与设施同尺对照', 'ruler'])
      if (site.owner) commands.push(['citadelRename', '城塞改名', 'tune'])
      opts.unshift(...commands)
    }
    if (!s.self.docked && !e.docked) {
      const objective=s.scene.rift?.objective
      if(objective&&(targetTag(e)||objective.marks?.some(m=>m.id===e.id)))
        opts.unshift(['opWatch','现场行动 · '+s.scene.rift.name,'battle'])
      if (s.rangeDial?.available()) {
        const label = s.rangeDial.active() ? '关闭航迹盘' : '航迹盘'
        opts.push(['rangeDial', label + ' · Shift + G', 'rangeDisc'])
      }
      const follow = document.querySelector('#sight-follow')
      if (!s.tactical && follow && !follow.hidden) {
        const label = follow.getAttribute('aria-pressed') === 'true' ? '停止跟镜' : '跟随视线'
        opts.push(['followSight', label + ' · Shift + C', 'chase'])
      }
      if (
        (e.kind === 'gate' || e.kind === 'station' || vesselID(e) >= 0) &&
        s.entities.some((a) => a.kind === 'gate' || a.kind === 'station')
      )
        opts.push(['quay', '航区全景 · Alt + V', 'fleet'])
      opts.push(
        ['approach', '接近至 1 km · Q'],
        ['orbit', '环绕 ' + (s.orbit || 5) + ' km · W'],
        ['hold', '保持 ' + (s.hold || 8) + ' km · E'],
        ['distance', s.features?.rangeSlip ? '设置机动距离与默认落距' : '设置环绕与保持距离', 'tune'],
      )
      if (slipAnchor(e)) {
        const why = slipBlock(e, s.self.energy, s.scene?.sector?.orbit)
        opts.push([
          'slip',
          why || '滑跃至 ' + ((s.features?.rangeSlip && s.slipRange) || 2) + ' km · S',
          'slip',
          !!why,
        ])
      }
      if (hasTarget(s, e) || legal?.protection) {
        const prefix = legal?.risk ? (legal.risk === 'criminal' ? '刑事' : '嫌疑') + '风险 · ' : ''
        opts.push(['attack', prefix + '自动交战 · 1', 'attack', !!legal?.protection],
          ['cycle', prefix + '保持航向交战', 'target', !!legal?.protection])
        if (e.kind === 'player' && legal && !legal.open && !s.me?.flag)
          opts.push(['offerDuel', '邀请限时演练', 'fleet'])
      }
      if (s.self.fire || s.self.sensors?.fire) opts.push(['cease', '停止开火', 'stop'])
      if (e.kind === 'ferry') opts.push(['returnHome', '返回星港锚地', 'dock'])
      if (e.kind === 'landmark' && e.variant === 1) opts.push(['sample', '校准天梯 · A'])
      if (e.kind === 'siphon') opts.push(['sample', activity(s, 4).task + ' · A'])
      if (e.kind === 'landmark') opts.push(['orbits', '查看航图 · .', 'planet'])
      if (!s.self.docked && s.features?.playerWrecks && (e.kind === 'flotsam' || (e.kind === 'wreck' && e.livery & 4)))
        opts.push(['markWreck',e.kind === 'flotsam' ? '保存货柜位置' : '保存残骸位置','flag'])
      if (e.kind === 'flotsam') opts.push(['salvage', '打开货柜'])
      if (ruinNumber(e)) {
        const order = ruinOrder(s.self, e)
        opts.push(['salvage', order.op === 'open' ? '拾取废墟物资' : order.detail || order.why, 'cargo', !!order.why])
      } else if (e.kind === 'wreck') opts.push(['salvage', e.livery & 4 ? '回收残骸' : '打捞残骸'])
      if (e.kind === 'echo') opts.push(['recover', '解码遗迹', 'echo'])
      if (e.kind === 'breach') opts.push(['scan', '查看裂隙难度', 'breach'])
      if (e.kind === 'relay') opts.push(['guild', '领地状态'])
      if (e.kind === 'asteroid') {
        opts.push(['mine', '持续采矿'])
        if (s.features?.mining) opts.push(['assay', '测矿仪 · Shift + M', 'scan'])
      }
      if (e.kind === 'station') {
        const issue = stationIssue(s)
        const commands = [['dock', issue ? '本站不可停靠' : '停靠空间站', 'dock', !!issue]]
        if (issue && s.catalog?.hulls?.[s.self.class]?.capital === 2)
          commands.push(['returnXL', '返回获准的 XL 城塞 · 5', 'dock'])
        if (canMeasurePort(s, e)) commands.push(
          ['armLookout', '近看系泊臂', 'focus'],
          ['portScale', '本舰与空间站同尺对照', 'ruler'],
          ['compareSites', '空间站同尺并排', 'station'],
        )
        opts.unshift(...commands)
      }
      if (e.kind === 'gate')
        opts.push(
          ['gateWatch', '星门动态 · Alt + G', 'radar'],
          ['useGate', '过门 · ' + (stars[e.variant - 1]?.name || '目的地'), 'gate'],
          ['map', '查看航线'],
        )
    }
    if (e.id === s.scene.convoy?.id && !s.self.docked)
      opts.push(['escort', '加入护航编队', 'orbit'], ['shieldConvoy', '传输护盾 · C', 'shield'])
    if (!s.self.docked && !e.docked && vesselID(e) >= 0) opts.push(['parallel', '并航仪 · Alt + R', 'ruler'])
    if (e.kind === 'player') opts.push(['inspect', '飞行员档案', 'player'])
    if (e.kind === 'player' && canRecruit(s, id))
      opts.push(['crewInvite', s.fleet.code ? '邀请加入舰队' : '组队邀请', 'fleet'])
    if (npcHull(vesselID(e))) opts.push(['inspect', '舰影档案 · P', 'ship'])
    if (s.self.docked) opts.push(['market', '星港市场'], ['undock', '离港'])
    if (s.features?.fleetAid && e.kind === 'player' && id !== s.id && s.fleet.members?.some(q => q.id === id))
      opts.push(['aidWatch', '置顶监看这名队友', 'rescue'])
    if (s.fleet.code && !s.clinic) opts.push(['broadcast', s.features?.fleetCalls ? '舰队报靶 · Shift + Z' : '广播至舰队', 'fleet', !!(s.self.docked || e.docked)])
    if(s.features?.capsule) {
      if(id===s.id){
        opts.splice(0,opts.length,['podHangar','私人机库','ship'],['podWard','医疗母港','skills'])
        if(!pilotingPod(s)) opts.unshift(s.self.docked?['leaveShip','离舰 · 进入太空舱','ship']:['eject','站外弹射…','undock'])
        else if (!s.self.docked) opts.push(s.self.podDeadline?['cancelDestruct','取消太空舱自毁','stop']:['podDestruct','太空舱自毁…','alert'])
      } else if(pilotingPod(s)) {
        for(let i=opts.length-1;i>=0;i--) {
          if (opts[i][0] === 'salvage' && (e.kind === 'flotsam' || (e.kind === 'wreck' && e.livery & 4))) continue
          if(['lock','attack','assist','mine','salvage','shieldConvoy','escort','repair','scanPulse'].includes(opts[i][0])) opts.splice(i,1)
        }
        if(e.kind==='vacant'&&!s.self.docked) opts.unshift(['takeShip','登舰 · 6,500 m 内','ship'])
      }
    }
    if(s.features?.workshop&&(id===s.id||e.kind==='player')){
      opts.push(['shipSystems',pilotingPod(s)?'维护与克隆':'舰载系统 · Shift + F','tune'])
      if(!pilotingPod(s)&&s.fleet?.code)opts.push(['fleetBoard','跳桥与集群','convoy'])
    }
    const bands = layerTitle(contacts.get(id)?.layers)
    const atStation = e.kind === 'station' && !s.self.docked
    const dimensions = atStation ? stationReadout(s) : ''
    const info = site
      ? esc([site.banner, site.status, dockIssue(s, site), bands].filter(Boolean).join(' · '))
      : e.chain ? esc(e.chain.status + (e.chain.war?.score ? ' · 守方控制 ' + e.chain.war.score + '%' : ''))
      : bands || (e.kind === 'asteroid'
        ? '矿脉余量 ' + e.hp
        : e.maxHp
          ? '护盾 ' + (e.shield || 0) + '　舰体 ' + e.hp
          : kinds[e.kind])
    delete menu.dataset.remote
    menu.dataset.id = id
    if (!s.fieldMenu?.open(e, opts)) menu.innerHTML =
      (atStation ? '<div class="st-card">' : '<div>') +
      '<b style="color:' +
      (legal?.tone || color[e.kind]) +
      '">' +
      esc(e.name) +
      (atStation ? '</b><br>' + info + ' · 距引航标 ' + dist(e.distance) + dimensions :
        '</b> · ' + dist(e.distance) + '<br>' + info) +
      (portWorker(e) ? '<br>' + esc(portSignal(e, s.entities)) : '') +
      (legal?.note ? (dimensions ? '' : '<br>') + esc(legal.note) : '') +
      '</div>' +
      opts
        .map(
          ([op, label, glyph, disabled]) =>
            '<button data-context="' +
            op +
            '"' +
            (disabled ? ' disabled' : '') +
            '>' +
            icon(glyph || op, 16) +
            label +
            '</button>',
        )
        .join('')
    menu.hidden = false
    menu.scrollTop = 0
    if (s.fieldMenu?.place(ev)) return
    menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 8, ev.clientX)) + 'px'
    menu.style.top = Math.max(6, Math.min(innerHeight - menu.offsetHeight - 8, ev.clientY)) + 'px'
  }
  return {
    popup,
    movingKey: () => !!held,
    pin,
    submitBox,
    release,
    hit,
    sync,
    refresh,
    has,
    acquiring,
    label,
    hint,
    countdown,
    alignScans: clock.align,
    recall,
    cycle,
    track: (id) => contacts.get(id),
  }
}
