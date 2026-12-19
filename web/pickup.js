// Delivery states are informational. A shortcut prepares a regular signed
// market quote. The pilot still checks and confirms the specific unit.
import { shipKey } from './shipkeys.js'
import { go } from './controls.js'
import { escapeHTML as esc, num } from './icons.js'
import { herePort, portName } from './galaxy.js'
import { own } from './ui.js'

export function waitingHulls(s) {
  return s.self?.docked && s.features?.shipMarket && s.brief?.partsPort === herePort(s) + 1
    ? s.brief.deliveries
    : null
}
export function firstPickup(s) {
  const pending = waitingHulls(s)
  if (!pending) return null
  const ids = Object.keys(pending)
    .map(Number)
    .filter((i) => !own(s.brief.career, i))
  const local = ids.filter((i) => pending[i].here || pending[i].fitted || pending[i].hold)
  if (!ids.length) return null
  return { id: local[0] || ids[0], name: local.length ? local.length + ' 型待提' : '异地待提' }
}
export function pickupLabel(row) {
  return !row ? '' : row.here ? '待组装' : row.fitted ? '整装寄存' : row.hold ? '随舰包装' : '异地待提'
}
// Sealed sister ships have independent assemblies and physical berths.
// A local exchange must be explicitly quoted by the owner.
export function reserveCard(s, id) {
  const c = s.brief.career,
    held = (c.lockers || []).filter((x) => (x.hull || 0) === id)
  if (!held.length) return ''
  const k = held.find((x) => x.port === herePort(s)) || held[0]
  const local = s.self?.docked && k.port === herePort(s)
  const route = go('map', '定位保管站', { item: k.port, berth: true }, 'small')
  const inspect = go(
    'skills',
    '管理封存舰',
    { tab: 'clinic', clinicTab: 'ward', locker: k.serial },
    local ? 'primary' : 'small',
  )
  return `<div class="hull-pickup" data-reserve="${id}"><div><b>同型封存 × ${num(held.length)}　·　${local ? '本站' : esc(portName(k.port))}</b><small>独立保留原有装配和机库。${local ? '可在本站办理取回或交换。' : '请停靠保管站办理。'}</small></div>${local ? '' : route}${inspect}</div>`
}
export function pickupCard(s, id, has) {
  const row = waitingHulls(s)?.[id]
  if (!row) return ''
  const { here = 0, hold = 0, fitted = 0, away = 0, first, contract } = row
  const facts = []
  if (here) facts.push('本港包装 × ' + num(here))
  if (fitted) facts.push('整装寄存 × ' + num(fitted))
  if (hold) facts.push('随舰 × ' + num(hold))
  if (away) facts.push('异地 × ' + num(away) + '　' + esc(portName(first)))
  const menu = { tab: 'parcel', section: 'assets', parcelKey: shipKey(id), small: 'book' }
  const offer = (label, operation, ticket = 0) =>
    go(
      'cargo',
      label,
      {
        ...menu,
        small: 'trade',
        pickup: true,
        operation,
        ticket,
        quantity: 1,
        due: 3,
        targetPort: herePort(s),
        chosenPort: herePort(s),
        pilot: s.id,
      },
      'primary pickup-open',
    )
  const buttons = []
  if (!has) {
    if (here) buttons.push(offer('组装入机库', 'use'))
    if (fitted === 1) buttons.push(offer('整装入机库', 'launch', contract))
    if (!here && !fitted && hold) buttons.push(offer('卸至本港', 'store'))
    if (away && !here && !hold && !fitted)
      buttons.push(go('map', '规划提船航线', { item: first, berth: true }, 'primary pickup-route'))
  }
  buttons.push(
    go('cargo', fitted > 1 ? '选择整装舰船' : '查看交付明细', menu, fitted > 1 ? 'primary' : 'small'),
  )
  const message = has
    ? '已有同型组装船，其他船可保留在仓库。'
    : here || fitted
      ? '确认入库后再换乘，现有舰船保留在本站。'
      : hold
        ? '先卸到本港，再组装。'
        : '请停靠交割站后提取。'
  return `<div class="hull-pickup" data-await="${id}"><div><b>${facts.join('　·　')}</b><small>${message}</small></div>${buttons.join('')}</div>`
}
