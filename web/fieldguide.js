import { vehicleSpec } from './capspec.js'
import { portSignal, portWorker } from './harborcraft.js'
import { recordID, wovenForms, vesselPortrait, vesselID, vesselInfo } from './vessels.js'
import { icon, actions as activity, dist, num, escapeHTML as esc } from './icons.js'
import { actions, cols, section, inset, listItem, fly, go, tab } from './controls.js'
import { modelImage } from './ui.js'
import { craft, tracing, serverTick, shipCode } from './timetable.js'

const order = [9, 19, 20, 21, 10, 16, 17, 18, 11, 12, 13, 14, 15, 8, ...wovenForms]
function transponder(s, e, selected) {
  const target = s.entities.find((x) => x.id === e.target)
  const activityLabel = { ...activity, patrol: '巡弋', link: '修复中' }[e.action] || '在轨'
  const service = e.id.startsWith('pc') && s.scene.lines?.find((l) => shipCode(l) === e.id)
  const action = portWorker(e) ? esc(portSignal(e, s.entities)) : service
    ? tracing(service, serverTick(s)).status + ' · 定期班轮'
    : activityLabel +
      (target ? ' · ' + esc(target.name) : '') +
      (vesselID(e) === 16 ? ' · 已装 ' + (e.units || 0) + '/24' : '')
  return `<div data-key="echo-${e.id}" class="vessel-signal" aria-current="${e.id === selected}">
   <div class="vessel-call"><b>${esc(e.name)}</b><small>${action}</small></div>
   <div><b>${dist(e.distance)}</b><small>相对距离</small></div>
   ${!portWorker(e) && vesselID(e) === 18 ? '<div><b>TT-41</b><small>载人搜救</small></div>' : !portWorker(e) && vesselID(e) === 17 ? '<div><b>LN-07</b><small>港务接引</small></div>' : `<div><b>${num(e.shield)} / ${num(e.hp)}</b><small>护盾 / 舰体</small></div>`}
   ${!s.self.docked ? fly('focusTarget', icon('focus', 14) + ' 跟随', e.id, 'small primary') : ''}
  </div>`
}
function ruler(s, hull) {
  const my = s.self.class || 0,
    own = vehicleSpec(s.catalog, my)
  const width = Math.max(hull.length, own.length)
  const line = (meta, cls) =>
    `<div class="size-line ${cls}"><span>${meta.name}</span><i><u style="width:${(meta.length / width) * 100}%"></u></i><b>${num(meta.length)} m</b></div>`
  return `<div class="length-study">${line(hull, '')}${line(own, 'local')}</div>`
}
export function render(s, v) {
  const available = order.filter((id) => vesselInfo(id, s.catalog))
  const n = available.includes(v.item) ? v.item : 9
  const h = vesselInfo(n, s.catalog)
  if (!h) return inset('当前服务端没有舰船资料，请重新连接。')
  const roster = new Map()
  for (const e of s.entities) {
    const id = recordID(e)
    if (!available.includes(id)) continue
    if (!roster.has(id)) roster.set(id, [])
    roster.get(id).push(e)
  }
  const live = roster.get(n) || []
  // Keep a named contact pinned. Leaving the grid must never redirect
  // an approach, orbit or viewing command to a different ship.
  const contact = v.target ? live.find((e) => e.id === v.target) : live[0]
  const selectedLine = n === 10 && s.scene.lines?.find((l) => shipCode(l) === v.target)
  if (contact && v.target) live.sort((a, b) => Number(b === contact) - Number(a === contact))
  const choices = available
    .map((id) => {
      const meta = vesselInfo(id, s.catalog),
        presence = roster.has(id)
      const marker = presence
        ? `<i class="beacon-on ${id === 9 || id === 10 || (id >= 16 && id < 7615) ? 'neutral' : ''}" title="本地可见"></i>`
        : ''
      return listItem(modelImage(id), meta.name, meta.family, n === id, { item: id, target: null }, marker)
    })
    .join('')
  const side =
    section('舰型识别', `<small>${roster.size} / ${available.length}　在轨</small>`) +
    `<div class="shelf-track">${choices}</div>`
  const station = s.self.docked
  const departed =
    v.target && !contact ? (selectedLine ? craft(selectedLine) : '选定舰船') + ' 不在本地航区' : ''
  const note = departed || (!live.length ? '本地暂未探测到此舰型' : '')
  const liveStatus = `<div class="live-vessels">${note ? `<div class="no-signal">${icon('scan', 15)} ${note}</div>` : ''}${live.map((e) => transponder(s, e, v.target)).join('')}</div>`
  const lineButton = selectedLine
    ? go('cargo', '查看班次', { tab: 'packets', line: selectedLine.code }, 'small primary')
    : ''
  const role = selectedLine ? '定期班轮' : h.role
  const tactic = selectedLine
    ? '按时刻表在港口间运送货物。折航时可从时刻表打开航段跟踪，抵达后在收件站提货。'
    : h.tactic
  const link = wovenForms.includes(n)
    ? go('scan', '深空探测', { tab: 'signal' })
    : n >= 19 || n === 9
      ? go('ship', '查看治安记录', { tab: 'battery', records: true }, 'small primary')
      : n === 18
        ? s.features?.rescue
          ? fly('rescue', '打开搜救信道', null)
          : ''
        : n === 17
          ? s.features?.pilotage
            ? fly('pilotage', s.self.pilotage ? '联系领航艇' : '呼叫领航艇', null)
            : ''
          : n === 16
            ? go('market', '查看矿物行情')
            : n === 8 || n > 12
              ? tab('rift', '查看裂隙行动')
              : n === 10
                ? go('market', '查看星港行情')
                : go('tasks', '查看悬赏委托', { tab: 'offers' })
  const main = `<div class="vessel-record" style="--paint:#${h.paint};--drive:#${h.drive}">
  <div class="schematic">
    <div class="yard-heading">
      <div><span>${h.code}　/　${h.family}</span><h3>${h.name}</h3></div>
      <span class="yard-state">${h.maker}</span>
    </div>
    <div data-persist data-model="${n}" class="model-holder" style="--portrait:url('${vesselPortrait(n)}')" role="img" aria-label="${h.name}船体模型"></div>
    <div class="dimension">${num(h.length)} m</div>
    <small class="viewportHint">${s.saver ? '节能预览' : '拖动旋转　滚轮缩放'}</small>
  </div>
  ${liveStatus}
  ${inset(`<div class="vessel-notes"><div>${section('识别记录')}<p>${h.memo}</p></div>
   <div>${section('行动特征', '<small>' + role + '</small>')}<p>${tactic}</p></div></div>
   ${ruler(s, h)}
   ${actions(lineButton, link, ...(contact && !station ? [fly('approach', '接近目标', contact.id), fly('orbit', '环绕目标', contact.id)] : []))}`)}
  </div>`
  return cols(side, main, 'fieldguide')
}
export function after({ v }) {
  if (v._shown === v.item) return
  v._shown = v.item
  const track = document.querySelector('.fieldguide .shelf-track')
  const chosen = track?.querySelector('.chosen')
  if (!chosen) return
  if (track.scrollWidth > track.clientWidth) track.scrollLeft = chosen.offsetLeft - 12
  else if (track.clientHeight < track.scrollHeight)
    track.scrollTop = chosen.offsetTop - (track.clientHeight - chosen.clientHeight) / 2
}
