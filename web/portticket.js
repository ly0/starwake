import { herePort, portAt, gridOf, systemOf, portName, portRating, gradeTint } from './galaxy.js'
import { scheduledLeg, separation } from './astrometry.js'
import { icon, escapeHTML as esc } from './icons.js'
import { items, own, shipImg } from './ui.js'
import { capsuleClass, vehicleSpec } from './capspec.js'

// Passenger tickets reference two existing berths. They never call a
// sales, delivery, market or assembly endpoint.
function route(s, hull) {
  const c = s.brief?.career,
    m = s.self
  if (!s.features?.passenger || !m?.docked || m.shuttle || !c || !own(c, hull)) return
  const value = (c.berths?.[hull] || 0) - 1
  const ref = c.quays?.[hull] || 0
  const origin = herePort(s) + 1
  if (value < 0 || value % 4096 !== s.scene.sector.id) return
  const same = value === origin - 1
  if (same && (!m.citadel || !ref || ref===m.citadel)) return
  if (!ref && !m.citadel) return
  if (ref && !s.brief.citadels?.some((x) => x.id === ref && x.port === value && !x.reason)) return
  return { op: 'passenger', item: hull, origin, value, ref, ...(same ? {trade:m.citadel}:{}), slot: (m.class || 0) + 1 }
}

function endpoint(s, id, port, arrival, quay) {
  const h = vehicleSpec(s.catalog, id)
  const security = portRating(port)
  const action = arrival ? '自有舰 · 本港待命' : id === capsuleClass ? '当前载具' : '舰船与装配留港'
  return `<section>
    <span>${arrival ? '到达' : '出发'}</span>
    <div><h3><em style="color:${gradeTint(security)}">${security.toFixed(1)}</em>${esc(portName(port, s, quay))}</h3>
      <p>${esc(h.code)}　${esc(h.name)} · ${esc(h.family || '舰船')}</p><small>${action}</small>
    </div>
    ${shipImg(id)}
  </section>`
}

// Passenger schedules use the public transport drive, regardless of the
// source and destination hulls. Only the server can confirm a departure.
export function passageTime(ticket, s) {
  const from = gridOf(ticket.origin - 1)
  const to = gridOf(ticket.value)
  let km=0
  if(from===to && ticket.trade && ticket.ref && s){
    const pos=(id)=>s.brief?.citadels?.find(x=>x.id===id)?.pad || [0,0,0]
    const a=pos(ticket.trade),b=pos(ticket.ref)
    km=Math.hypot(...a.map((x,i)=>x-b[i]))
  }
  const { time, au } = scheduledLeg(systemOf(ticket.value), from, to, 0, km)
  return { ticks: Math.round(time * 5), distance: separation(au) }
}
const duration = (ticks) => (ticks / 5).toFixed(1) + ' s'

export function passage(s, hull, commit, toast) {
  if (document.getElementById('port-ticket')) return
  const ticket = route(s, hull)
  if (!ticket) return toast('泊位已变化，请在私人机库重新选择自有舰')
  const pilot = s.id
  const source = ticket.slot - 1
  const pod = source === capsuleClass
  const name = s.catalog.hulls[hull].name
  const dest = portName(ticket.value, s, ticket.ref)
  const plan = passageTime(ticket,s)
  const dialog = document.createElement('dialog')
  dialog.id = 'port-ticket'
  dialog.setAttribute('aria-labelledby', 'port-ticket-title')
  dialog.setAttribute('aria-describedby', 'port-ticket-detail')
  dialog.innerHTML = `<header>${icon('convoy', 21)}<b id="port-ticket-title">站间客运</b><span>同星系　·　0 CR</span>
      <button type="button" autofocus data-dismiss aria-label="取消行程">${icon('close', 16)}</button></header>
    <div class="passage-route">
      ${endpoint(s, source, ticket.origin - 1, false)}
      ${endpoint(s, hull, ticket.value, true, ticket.ref)}
    </div>
    <div class="passage-time" data-ticks="${plan.ticks}">
      <span>${icon('convoy', 16)} 客运航程 <b>${plan.distance}</b></span>
      <span>预计到站 <b>${duration(plan.ticks)}</b></span>
    </div>
    <p id="port-ticket-detail">班次仅载驾驶员。两艘舰船各留原港，舰船数量和余额不变。</p>
    <div class="passage-choice">
      <button type="button" data-arrive="pod">${shipImg(capsuleClass)}
        <span><b>仅到站</b><small>${pod ? '保持太空舱状态' : '到站后进入太空舱'}，不登舰</small></span>${icon('right', 16)}</button>
      <button type="button" data-arrive="board">${shipImg(hull)}
        <span><b>到站后登上「${esc(name)}」</b><small>换乘你已停放在目的港的舰船</small></span>${icon('right', 16)}</button>
    </div>`
  if (pod)
    dialog.querySelector('#port-ticket-detail').textContent =
      '班次仅载驾驶员。原有舰船留在各自泊位，舰船数量和余额不变。'
  const dismiss = () => dialog.close()
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  dialog.querySelector('[data-dismiss]').onclick = dismiss
  for (const b of dialog.querySelectorAll('[data-arrive]')) {
    b.onclick = () => {
      if (!dialog.open) return
      dismiss()
      const fresh = route(s, hull)
      if (
        pilot !== s.id ||
        !fresh ||
        Object.keys(ticket).some((k) => ticket[k] !== fresh[k]) ||
        dest !== portName(fresh.value, s, fresh.ref)
      )
        return toast('舰船或泊位已变化，请重新选择行程')
      if (items(s.self)) return toast('客运只载驾驶员，请先清空货舱')
      commit({ ...ticket, mode: b.dataset.arrive })
    }
  }
  document.body.append(dialog)
  dialog.showModal()
}


// The last in-transit owner sample identifies the reserved seat. Confirm
// both the physical berth and the expected hull before showing an arrival.
// A cancellation, reconnect or unrelated change of ship is never evidence.
export function receivePassage(s, before, ship, line) {
  const last = s.passengerRecord
  const seat = before?.shuttle
  if (!last && !seat) return
  const z = s.scene?.sector
  const address = z && portAt(z.id, z.orbit || 0)
  const id = ship.class || 0
  const site = ship.citadel || 0
  if (
    !s.ownerReady ||
    !before?.docked ||
    !ship.docked ||
    before.id !== ship.id ||
    ship.shuttle ||
    ship.dockEntry ||
    !z
  ) {
    s.passengerRecord = null
    return
  }
  if (last && (last.port !== address || last.id !== id || last.site !== site))
    s.passengerRecord = null
  if (
    !seat ||
    (seat.from === seat.port && (!seat.originQuay || !seat.quay || seat.quay===seat.originQuay || seat.originQuay!==before.citadel)) ||
    address !== seat.port ||
    site !== (seat.quay || 0) ||
    id !== (seat.podOnly ? capsuleClass : seat.hull) ||
    !Number.isSafeInteger(seat.total) ||
    seat.total < 1
  ) return

  const old = before.class || 0
  const origin = before.dockName || portName(seat.from, s)
  const parked = old === capsuleClass
    ? '出发港 · ' + origin
    : '「' + (vehicleSpec(s.catalog, old)?.name || '原舰') + '」留在' + origin
  const active = seat.podOnly
    ? '仅到站 · 当前为太空舱'
    : '已登上自有舰「' + (vehicleSpec(s.catalog, id)?.name || '本港舰船') + '」'
  const time = duration(seat.total)
  s.passengerRecord = { id, port: address, site, time, parked, active }
  line('log', '客运', (ship.dockName || seat.name) + ' · ' + time + ' · ' + active + ' · ' + parked)
}

export function passengerPanel(s) {
  if (!s.self?.docked) return ''
  const trip = s.self.shuttle
  if (trip) {
    const done = Math.max(0, Math.min(1, 1 - trip.ticks / trip.total))
    const arrival = trip.podOnly ? '仅到站' : '到站登舰'
    return `<button class="dock-call passenger-inflight" data-act="cancelShuttle"
      title="取消后仍在出发港，舰船和装配留港" style="--progress:${(done * 100).toFixed(2)}%">
      ${icon('convoy',16)}<span>站间客运 · ${arrival}<small>${esc(trip.name)}</small></span>
      <small>余 ${duration(trip.ticks)} · 取消</small>${icon('close',14)}</button>`
  }
  const note = s.passengerRecord
  if (!note || note.id !== (s.self.class || 0) || note.port !== herePort(s) || note.site !== (s.self.citadel || 0)) return ''
  return `<section class="passenger-receipt" aria-label="客运到站记录">
    <header>${icon('convoy', 16)} 客运到站 ${s.features?.portbook ? '<button type="button" class="portbook-link" data-act="port-book">记录 ›</button>' : ''}<b>${note.time}</b></header>
    <span>${esc(note.active)}</span><small>${esc(note.parked)}</small>
  </section>`
}
